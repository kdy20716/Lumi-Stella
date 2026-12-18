#!/usr/bin/env bash
# Oracle 서버 자동 배포: GitHub main 에 푸시하면 1분 안에 서버에 적용
#   - systemd 타이머가 1분마다 이 스크립트를 실행 → 새 커밋이 있으면 받아 옴
#   - 서버 코드(server/ · shared/ · 맵 · package*.json)가 바뀐 경우에만 서버 재시작 (마케팅 · 클라이언트만 바뀌면 재시작 X)
#   - 재시작 뒤 /health 가 응답하지 않으면 이전 커밋으로 되돌리고 다시 시작
#   - 기록: /var/log/lumi-autodeploy.log
#
#   처음 한 번 설치:  sudo bash /opt/lumi-stella/scripts/oracle-autodeploy.sh install
#   지금 바로 실행:   sudo bash /opt/lumi-stella/scripts/oracle-autodeploy.sh
#   기록 보기:        tail -n 50 /var/log/lumi-autodeploy.log
#   자동 배포 끄기:   sudo systemctl disable --now lumi-autodeploy.timer
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/lumi-stella}"
BRANCH="${BRANCH:-main}"
PM2_NAME="lumi-stella-server"
HEALTH_URL="http://127.0.0.1:2567/health"
LOG="/var/log/lumi-autodeploy.log"
FAILED_FILE="/var/lib/lumi-autodeploy.failed"   # 되돌린 커밋 (같은 커밋으로 1분마다 재시작하지 않게)
INSTALLED="/usr/local/bin/lumi-autodeploy"   # 타이머는 저장소 밖 복사본을 실행 (스크립트가 없는 커밋이어도 멈추지 않게)
SERVER_PATHS='^(server/|shared/|client/public/assets/maps/|package\.json|package-lock\.json|tsconfig\.json)'

log() { echo "[$(date '+%F %T')] $*" | tee -a "$LOG"; }

if [ "${1:-}" = "install" ]; then
  install -m 755 "$APP_DIR/scripts/oracle-autodeploy.sh" "$INSTALLED"
  SCRIPT="$INSTALLED"
  cat > /etc/systemd/system/lumi-autodeploy.service <<EOF
[Unit]
Description=Lumi Stella auto deploy (GitHub $BRANCH -> server)
After=network-online.target

[Service]
Type=oneshot
Environment=PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
Environment=HOME=/root
ExecStart=/bin/bash $SCRIPT
EOF
  cat > /etc/systemd/system/lumi-autodeploy.timer <<EOF
[Unit]
Description=Check GitHub for new Lumi Stella commits every minute

[Timer]
OnBootSec=2min
OnUnitActiveSec=1min
Unit=lumi-autodeploy.service

[Install]
WantedBy=timers.target
EOF
  systemctl daemon-reload
  systemctl enable --now lumi-autodeploy.timer
  touch "$LOG"
  log "자동 배포 타이머 설치 완료 (1분마다 $BRANCH 확인)"
  systemctl list-timers lumi-autodeploy.timer --no-pager || true
  exit 0
fi

# 같은 시각에 두 번 돌지 않게
exec 9>/var/lock/lumi-autodeploy.lock
flock -n 9 || exit 0

cd "$APP_DIR"
git config --global --add safe.directory "$APP_DIR" >/dev/null 2>&1 || true
git fetch --quiet origin "$BRANCH"

OLD="$(git rev-parse HEAD)"
NEW="$(git rev-parse "origin/$BRANCH")"
[ "$OLD" = "$NEW" ] && exit 0
[ -f "$FAILED_FILE" ] && [ "$(cat "$FAILED_FILE")" = "$NEW" ] && exit 0

CHANGED="$(git diff --name-only "$OLD" "$NEW" 2>/dev/null || echo 'server/ (비교 불가 → 전체 적용)')"
log "새 커밋 ${NEW:0:7} ($(git log -1 --format=%s "$NEW" | cut -c1-80))"

# 배포 폴더는 GitHub 와 똑같이 맞춤 (.env 같은 추적 안 되는 파일은 그대로)
git reset --hard --quiet "$NEW"

# 이 스크립트가 바뀌었으면 복사본도 새로 (다음 실행부터 적용)
if [ -f "$APP_DIR/scripts/oracle-autodeploy.sh" ] && ! cmp -s "$APP_DIR/scripts/oracle-autodeploy.sh" "$INSTALLED"; then
  install -m 755 "$APP_DIR/scripts/oracle-autodeploy.sh" "$INSTALLED" && log "자동 배포 스크립트 갱신"
fi

if ! echo "$CHANGED" | grep -Eq "$SERVER_PATHS"; then
  log "서버 코드 변경 없음 → 재시작 안 함"
  exit 0
fi

if echo "$CHANGED" | grep -Eq '^package(-lock)?\.json$'; then
  log "의존성 변경 → npm install"
  npm install --omit=dev --no-audit --no-fund >>"$LOG" 2>&1
fi

restart_and_check() {
  pm2 restart "$PM2_NAME" --update-env >>"$LOG" 2>&1 || pm2 start npm --name "$PM2_NAME" --cwd "$APP_DIR" -- run server >>"$LOG" 2>&1
  for _ in $(seq 1 30); do
    sleep 3
    if curl -fsS -m 5 "$HEALTH_URL" >/dev/null 2>&1; then return 0; fi
  done
  return 1
}

if restart_and_check; then
  pm2 save >/dev/null 2>&1 || true
  rm -f "$FAILED_FILE"
  log "✔ 서버 적용 완료 (${OLD:0:7} → ${NEW:0:7})"
else
  log "✘ 새 서버가 응답하지 않음 → ${OLD:0:7} 로 되돌림"
  echo "$NEW" > "$FAILED_FILE"
  git reset --hard --quiet "$OLD"
  if echo "$CHANGED" | grep -Eq '^package(-lock)?\.json$'; then npm install --omit=dev --no-audit --no-fund >>"$LOG" 2>&1 || true; fi
  if restart_and_check; then log "되돌린 버전으로 서버 복구됨 (다음 커밋이 올라오면 다시 시도)"; else log "‼ 되돌린 버전도 응답 없음 — pm2 logs $PM2_NAME 확인 필요"; fi
  exit 1
fi
