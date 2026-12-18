#!/usr/bin/env bash
# Oracle Cloud Always Free (Ubuntu 22.04 / 24.04, ARM 또는 AMD) 원클릭 서버 세팅 스크립트
#   실행: sudo bash setup-oracle.sh [도메인_선택]
#   - 도메인을 생략하면 공인 IP 기반 무료 HTTPS 도메인(<ip-with-dashes>.sslip.io)을 자동 설정합니다.
set -euo pipefail

APP_DIR="/opt/lumi-stella"
DATA_DIR="/opt/lumi-stella-data/saves"
REPO_URL="https://github.com/kdy20716/Lumi-Stella.git"
CUSTOM_DOMAIN="${1:-}"

echo "=== 1/8. 2GB 스왑 메모리 설정 (1GB RAM AMD VM OOM 방지) ==="
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "=== 2/8. 기본 패키지 · Node.js 22 LTS · Caddy 설치 ==="
apt-get update -y
apt-get install -y curl git ca-certificates gnupg debian-keyring debian-archive-keyring apt-transport-https iptables-persistent

if ! command -v node >/dev/null 2>&1 || [ "$(node -v | cut -d. -f1 | tr -d v)" -lt 22 ]; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
fi

if ! command -v caddy >/dev/null 2>&1; then
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
  curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | tee /etc/apt/sources.list.d/caddy-stable.list >/dev/null
  apt-get update -y
  apt-get install -y caddy
fi

npm install -g pm2

echo "=== 3/8. Oracle Ubuntu 방화벽 포트 80 · 443 개방 ==="
iptables -C INPUT -p tcp --dport 80 -j ACCEPT 2>/dev/null || iptables -I INPUT 6 -m state --state NEW -p tcp --dport 80 -j ACCEPT
iptables -C INPUT -p tcp --dport 443 -j ACCEPT 2>/dev/null || iptables -I INPUT 6 -m state --state NEW -p tcp --dport 443 -j ACCEPT
netfilter-persistent save || true

echo "=== 4/8. 루미 스텔라 서버 코드 클론 및 의존성 설치 ==="
mkdir -p "$DATA_DIR"
if [ -d "$APP_DIR/.git" ]; then
  cd "$APP_DIR"
  git pull --ff-only
else
  git clone --depth 1 "$REPO_URL" "$APP_DIR"
  cd "$APP_DIR"
fi

npm install --omit=dev

echo "=== 5/8. 서버 .env 기본 구성 ==="
if [ ! -f "$APP_DIR/.env" ]; then
  cat > "$APP_DIR/.env" <<EOF
NODE_ENV=production
PORT=2567
CLIENT_ORIGIN=https://lumistella.vercel.app,http://localhost:5173
SAVE_DIR=$DATA_DIR
EOF
fi

echo "=== 6/8. PM2 무중단 실행 & 재부팅 자동 시작 등록 ==="
pm2 delete lumi-stella-server >/dev/null 2>&1 || true
pm2 start npm --name lumi-stella-server --cwd "$APP_DIR" -- run server
pm2 save
pm2 startup systemd -u root --hp /root | tail -n 1 | bash || true

echo "=== 7/8. Caddy 무료 HTTPS 자동 발급 & Socket.io 프록시 ==="
PUB_IP="$(curl -4 -fsSL https://api.ipify.org)"
DOMAIN="${CUSTOM_DOMAIN:-$(echo "$PUB_IP" | tr '.' '-').sslip.io}"

cat > /etc/caddy/Caddyfile <<EOF
$DOMAIN {
    encode gzip
    reverse_proxy 127.0.0.1:2567
}
EOF

systemctl enable caddy
systemctl restart caddy

echo "=== 8/8. GitHub 푸시 자동 배포 (1분마다 main 확인) ==="
bash "$APP_DIR/scripts/oracle-autodeploy.sh" install

echo ""
echo "=============================================================="
echo " ✔ 루미 스텔라 Oracle Cloud 서버 설치 완료!"
echo "   HTTPS 주소 : https://$DOMAIN"
echo "   상태 확인  : https://$DOMAIN/health"
echo "   Vercel 환경변수 VITE_SERVER_URL 에 위 주소를 입력하세요."
echo "   자동 배포  : main 에 푸시하면 1분 안에 적용 (기록: tail -n 50 /var/log/lumi-autodeploy.log)"
echo "=============================================================="
