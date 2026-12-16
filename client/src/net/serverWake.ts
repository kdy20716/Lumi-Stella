// 서버 절전 슬립 해제 및 콜드 스타트 대기 전용 페이지
// - 접속자가 없을 때 절전 슬립 중인 서버(또는 콜드 스타트 중인 서버)에 첫 유저가 로그인하면
//   전용 "서버가 켜지는 중..." 화면을 띄우고 /wake + /health 를 폴링해 준비되면 자동 입장한다.

export interface ServerHealthInfo {
  ok: boolean;
  state: 'ready' | 'sleeping' | 'waking';
  online?: number;
  sleepingSince?: number | null;
  idleSleepMs?: number;
}

const STYLE_ID = 'lumi-server-wake-style';
const OVERLAY_ID = 'server-wake-page';

function ensureWakeStyles() {
  if (document.getElementById(STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = STYLE_ID;
  style.textContent = `
    #${OVERLAY_ID} {
      position: fixed;
      inset: 0;
      z-index: 99999;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background:
        radial-gradient(circle at 20% 20%, rgba(124, 158, 255, 0.18), transparent 42%),
        radial-gradient(circle at 80% 78%, rgba(255, 212, 118, 0.14), transparent 46%),
        linear-gradient(160deg, #0b1322 0%, #132036 52%, #1a2d44 100%);
      color: #f4f7ff;
      font-family: 'DungGeunMo', 'Galmuri11', 'Pretendard', system-ui, sans-serif;
      opacity: 0;
      transition: opacity 0.28s ease;
    }
    #${OVERLAY_ID}.visible { opacity: 1; }
    #${OVERLAY_ID} .wake-stars {
      position: absolute;
      inset: 0;
      pointer-events: none;
      overflow: hidden;
    }
    #${OVERLAY_ID} .wake-star {
      position: absolute;
      width: 4px;
      height: 4px;
      background: #fff6c9;
      box-shadow: 0 0 8px rgba(255, 240, 170, 0.9);
      animation: lumiWakeTwinkle 2.4s infinite ease-in-out;
    }
    @keyframes lumiWakeTwinkle {
      0%, 100% { opacity: 0.2; transform: scale(0.8); }
      50% { opacity: 1; transform: scale(1.25); }
    }
    #${OVERLAY_ID} .wake-card {
      position: relative;
      width: min(440px, 100%);
      padding: 32px 28px 26px;
      border-radius: 20px;
      background: rgba(16, 26, 44, 0.88);
      border: 2px solid rgba(160, 198, 255, 0.32);
      box-shadow: 0 22px 60px rgba(0, 0, 0, 0.55), inset 0 1px 0 rgba(255, 255, 255, 0.12);
      text-align: center;
      backdrop-filter: blur(10px);
    }
    #${OVERLAY_ID} .wake-orb {
      width: 76px;
      height: 76px;
      margin: 0 auto 18px;
      border-radius: 50%;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 36px;
      background: radial-gradient(circle at 35% 30%, #ffe699, #f5b942 58%, #7350b8 100%);
      box-shadow: 0 0 32px rgba(255, 214, 112, 0.45);
      animation: lumiWakeFloat 2.6s infinite ease-in-out;
    }
    #${OVERLAY_ID} .wake-orb.ready {
      background: radial-gradient(circle at 35% 30%, #b8ffd6, #43d691 65%, #1d8a64 100%);
      box-shadow: 0 0 34px rgba(67, 214, 145, 0.55);
    }
    @keyframes lumiWakeFloat {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-6px); }
    }
    #${OVERLAY_ID} .wake-badge {
      display: inline-block;
      padding: 4px 12px;
      margin-bottom: 10px;
      border-radius: 999px;
      font-size: 12px;
      letter-spacing: 0.04em;
      color: #ffd97d;
      background: rgba(255, 217, 125, 0.14);
      border: 1px solid rgba(255, 217, 125, 0.35);
    }
    #${OVERLAY_ID} .wake-title {
      margin: 0 0 8px;
      font-size: 22px;
      font-weight: 700;
      color: #ffffff;
    }
    #${OVERLAY_ID} .wake-status {
      margin: 0 0 18px;
      font-size: 14px;
      color: #b7d0f5;
      min-height: 20px;
    }
    #${OVERLAY_ID} .wake-bar-track {
      width: 100%;
      height: 12px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.09);
      border: 1px solid rgba(160, 198, 255, 0.22);
      overflow: hidden;
      margin-bottom: 12px;
    }
    #${OVERLAY_ID} .wake-bar-fill {
      height: 100%;
      width: 16%;
      border-radius: 999px;
      background: linear-gradient(90deg, #64a8ff, #ffd97d, #7cf0bd);
      background-size: 200% 100%;
      animation: lumiWakeShimmer 2s linear infinite;
      transition: width 0.35s ease;
    }
    @keyframes lumiWakeShimmer {
      0% { background-position: 0% 50%; }
      100% { background-position: 200% 50%; }
    }
    #${OVERLAY_ID} .wake-meta {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      color: #8da6cc;
      margin-bottom: 16px;
    }
    #${OVERLAY_ID} .wake-tip {
      margin: 0 0 18px;
      padding: 12px 14px;
      border-radius: 12px;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.08);
      font-size: 12.5px;
      line-height: 1.55;
      color: #cbd9ee;
    }
    #${OVERLAY_ID} .wake-cancel {
      padding: 9px 18px;
      border-radius: 10px;
      border: 1px solid rgba(255, 255, 255, 0.22);
      background: rgba(255, 255, 255, 0.07);
      color: #d8e5fa;
      font-family: inherit;
      font-size: 13px;
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease;
    }
    #${OVERLAY_ID} .wake-cancel:hover {
      background: rgba(255, 255, 255, 0.15);
      border-color: rgba(255, 255, 255, 0.4);
    }
  `;
  document.head.appendChild(style);
}

interface WakeScreenController {
  setStatus(text: string, pct: number, ready?: boolean): void;
  close(): void;
}

function showWakeScreen(onCancel: () => void): WakeScreenController {
  ensureWakeStyles();
  document.getElementById(OVERLAY_ID)?.remove();

  const el = document.createElement('div');
  el.id = OVERLAY_ID;

  const starsHtml = Array.from({ length: 22 }, (_, i) => {
    const left = (i * 37 + 11) % 96;
    const top = (i * 53 + 7) % 92;
    const delay = ((i * 0.31) % 2.2).toFixed(2);
    return `<span class="wake-star" style="left:${left}%;top:${top}%;animation-delay:${delay}s"></span>`;
  }).join('');

  el.innerHTML = `
    <div class="wake-stars">${starsHtml}</div>
    <div class="wake-card" role="status" aria-live="polite">
      <div class="wake-orb" id="wake-orb">🌙</div>
      <div class="wake-badge">ECO SLEEP · 절전 자동 기동</div>
      <h2 class="wake-title">서버가 켜지는 중이에요...</h2>
      <p class="wake-status" id="wake-status">절전 슬립 모드에서 서버를 깨우고 있어요</p>
      <div class="wake-bar-track"><div class="wake-bar-fill" id="wake-bar-fill"></div></div>
      <div class="wake-meta">
        <span id="wake-step">1단계 · 서버 신호 전송</span>
        <span id="wake-elapsed">경과 0:00</span>
      </div>
      <p class="wake-tip">
        접속자가 없을 때는 서버 비용 절감을 위해 잠시 절전 모드로 쉬고 있어요.<br>
        첫 접속자가 로그인하면 자동으로 켜지며, 준비가 끝나면 바로 입장합니다!
      </p>
      <button type="button" class="wake-cancel" id="wake-cancel-btn">타이틀로 돌아가기</button>
    </div>
  `;
  document.body.appendChild(el);
  requestAnimationFrame(() => el.classList.add('visible'));

  const statusEl = el.querySelector<HTMLElement>('#wake-status')!;
  const barEl = el.querySelector<HTMLElement>('#wake-bar-fill')!;
  const stepEl = el.querySelector<HTMLElement>('#wake-step')!;
  const elapsedEl = el.querySelector<HTMLElement>('#wake-elapsed')!;
  const orbEl = el.querySelector<HTMLElement>('#wake-orb')!;
  const cancelBtn = el.querySelector<HTMLButtonElement>('#wake-cancel-btn')!;

  const startedAt = Date.now();
  const tickTimer = window.setInterval(() => {
    const sec = Math.floor((Date.now() - startedAt) / 1000);
    const m = Math.floor(sec / 60);
    const s = String(sec % 60).padStart(2, '0');
    elapsedEl.textContent = `경과 ${m}:${s}`;
  }, 500);

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    clearInterval(tickTimer);
    el.classList.remove('visible');
    window.setTimeout(() => el.remove(), 260);
  };

  cancelBtn.addEventListener('click', () => {
    close();
    onCancel();
  });

  return {
    setStatus(text: string, pct: number, ready = false) {
      if (closed) return;
      statusEl.textContent = text;
      barEl.style.width = `${Math.max(8, Math.min(100, pct))}%`;
      if (ready) {
        orbEl.textContent = '✨';
        orbEl.classList.add('ready');
        stepEl.textContent = '완료 · 별빛 마을 입장 중';
      } else if (pct >= 65) {
        orbEl.textContent = '☀️';
        stepEl.textContent = '2단계 · 월드 데이터 불러오는 중';
      } else {
        stepEl.textContent = '1단계 · 서버 깨우는 중';
      }
    },
    close,
  };
}

async function fetchJsonWithTimeout<T>(url: string, init: RequestInit, timeoutMs: number): Promise<T | null> {
  const ctrl = new AbortController();
  const timer = window.setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, { ...init, signal: ctrl.signal, cache: 'no-store' });
    if (!res.ok) return null;
    const ct = res.headers.get('content-type') ?? '';
    if (!ct.includes('application/json')) {
      // 구버전 서버(plain text /health) 호환
      return { ok: true, state: 'ready' } as unknown as T;
    }
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 멀티플레이 서버 연결 전 상태를 점검한다.
 * - 이미 켜져 있으면(ready) 즉시 통과
 * - 슬립 중(sleeping/waking)이거나 콜드 스타트 중(응답 없음/502/503)이면
 *   전용 "서버가 켜지는 중..." 화면을 띄우고 깨어난 뒤 완료한다.
 */
export async function ensureServerAwake(baseUrl: string, maxWaitMs = 90_000): Promise<void> {
  const cleanUrl = baseUrl.replace(/\/+$/, '');
  const initial = await fetchJsonWithTimeout<ServerHealthInfo>(
    `${cleanUrl}/health?format=json`,
    { method: 'GET', headers: { Accept: 'application/json' } },
    3_500,
  );
  if (initial?.ok && initial.state === 'ready') return;

  let cancelled = false;
  const screen = showWakeScreen(() => { cancelled = true; });
  const deadline = Date.now() + maxWaitMs;
  let attempt = 0;

  try {
    if (initial?.state === 'sleeping') {
      screen.setStatus('절전 슬립 모드에서 서버를 깨우고 있어요...', 32);
    } else if (initial?.state === 'waking') {
      screen.setStatus('월드와 루미 데이터를 불러오는 중이에요...', 68);
    } else {
      screen.setStatus('잠들어 있는 서버를 깨우는 중이에요... (잠시만 기다려 주세요)', 22);
    }

    while (!cancelled && Date.now() < deadline) {
      attempt += 1;
      const wakeRes = await fetchJsonWithTimeout<ServerHealthInfo>(
        `${cleanUrl}/wake`,
        { method: 'POST', headers: { Accept: 'application/json' } },
        4_500,
      );

      if (cancelled) throw new Error('서버 접속을 취소했어요.');

      if (wakeRes?.ok && wakeRes.state === 'ready') {
        screen.setStatus('서버가 깨어났어요! 별빛 마을로 입장합니다...', 100, true);
        await new Promise((r) => setTimeout(r, 450));
        return;
      }

      if (wakeRes?.ok && wakeRes.state === 'waking') {
        screen.setStatus('월드와 루미 데이터를 불러오는 중이에요...', Math.min(88, 62 + attempt * 8));
      } else {
        const pct = Math.min(78, 22 + attempt * 6);
        screen.setStatus(
          attempt < 4
            ? '서버에 기동 신호를 보내고 있어요...'
            : '서버가 부팅 중이에요... 조금만 더 기다려 주세요!',
          pct,
        );
      }

      await new Promise((r) => setTimeout(r, 1_200));
    }

    if (cancelled) throw new Error('서버 접속을 취소했어요.');
    throw new Error('서버 기동 시간이 초과되었어요. 잠시 후 다시 시도해 주세요.');
  } finally {
    screen.close();
  }
}

/** UI 프리뷰 전용 (?wakePreview) */
export function showWakePreview() {
  const screen = showWakeScreen(() => {
    location.search = '';
  });
  screen.setStatus('절전 슬립 모드에서 서버를 깨우고 있어요...', 38);
  window.setTimeout(() => screen.setStatus('월드와 루미 데이터를 불러오는 중이에요...', 74), 1800);
  window.setTimeout(() => screen.setStatus('서버가 깨어났어요! 별빛 마을로 입장합니다...', 100, true), 3600);
}
