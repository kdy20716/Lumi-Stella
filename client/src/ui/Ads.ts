/**
 * 게임 내 광고 모듈 (Google AdSense 연동 지원 + 미연동 시 프리뷰 배너 자동 표시)
 *
 * 노출 위치 3곳:
 *  1) 배틀 패배 시 (`ads.showDefeatAd()`): 3초 카운트다운 후 닫기 가능한 패배 안내 + 박스 광고
 *  2) 일반 휴대폰(접힌 상태) 상단 배너 (`ads.phoneBannerHtml(false)`)
 *  3) 폴더블폰(펼친 상태) 상단 와이드 배너 (`ads.phoneBannerHtml(true)`)
 *
 * 실제 구글 애드센스 연결 방법 (.env 또는 Vercel 환경 변수):
 *  - VITE_ADSENSE_CLIENT=ca-pub-XXXXXXXXXXXXXXXX
 *  - VITE_ADSENSE_SLOT_PHONE=1234567890
 *  - VITE_ADSENSE_SLOT_FOLD=2345678901
 *  - VITE_ADSENSE_SLOT_DEFEAT=3456789012
 */
import { sfx } from '../audio/Sfx';

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
const ADSENSE_CLIENT = (env.VITE_ADSENSE_CLIENT ?? 'ca-pub-6447676826673071').trim();
const SLOTS = {
  phone: (env.VITE_ADSENSE_SLOT_PHONE ?? '5846289121').trim(),
  fold: (env.VITE_ADSENSE_SLOT_FOLD ?? '4533207454').trim(),
  defeat: (env.VITE_ADSENSE_SLOT_DEFEAT ?? '1287776217').trim(),
};

let scriptLoaded = false;
function ensureAdSenseScript() {
  if (!ADSENSE_CLIENT || scriptLoaded || typeof document === 'undefined') return;
  if (document.querySelector('script[src*="pagead2.googlesyndication.com/pagead/js/adsbygoogle.js"]')) {
    scriptLoaded = true;
    return;
  }
  scriptLoaded = true;
  const s = document.createElement('script');
  s.async = true;
  s.crossOrigin = 'anonymous';
  s.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(ADSENSE_CLIENT)}`;
  document.head.appendChild(s);
}

function pushAdSlot(host: HTMLElement | null) {
  if (!host || !ADSENSE_CLIENT) return;
  const ins = host.querySelector('ins.adsbygoogle');
  if (!ins || ins.getAttribute('data-ad-pushed') === '1') return;
  ins.setAttribute('data-ad-pushed', '1');
  try {
    const w = window as unknown as { adsbygoogle?: unknown[] };
    w.adsbygoogle = w.adsbygoogle || [];
    w.adsbygoogle.push({});
  } catch { /* AdSense 미로드 또는 광고 차단기 환경 무시 */ }
}

const PREVIEW_TIPS = [
  { tag: 'SPONSORED', title: '루미 스텔라 공식 후원 배너 영역', sub: 'AdSense 승인 후 실제 배너 광고가 자동 송출됩니다' },
  { tag: 'AD', title: '별빛 마을 모험가 지원 광고 슬롯', sub: '무료 멀티플레이 서버 운영에 큰 힘이 됩니다' },
  { tag: 'SPONSORED', title: '루미나 지방 추천 파트너 배너', sub: 'VITE_ADSENSE_CLIENT 설정 시 구글 광고로 즉시 전환' },
];
let tipIdx = 0;

function renderAdUnit(kind: 'phone' | 'fold' | 'defeat'): string {
  const slot = SLOTS[kind];
  if (ADSENSE_CLIENT && slot) {
    if (kind === 'phone') {
      // 고정 320×50 배너: data-ad-format="auto" 제거로 250px 사각형 팽창 및 휴대폰 밀림 방지
      return `<ins class="adsbygoogle" style="display:inline-block;width:320px;height:50px" data-ad-client="${ADSENSE_CLIENT}" data-ad-slot="${slot}"></ins>`;
    }
    if (kind === 'fold') {
      // 고정 와이드 배너: 최대 높이 68px 유지 (폴더블폰 상단 잘림 방지)
      return `<ins class="adsbygoogle" style="display:inline-block;width:728px;max-width:100%;height:68px" data-ad-client="${ADSENSE_CLIENT}" data-ad-slot="${slot}"></ins>`;
    }
    return `<ins class="adsbygoogle" style="display:block;width:100%;min-height:280px" data-ad-client="${ADSENSE_CLIENT}" data-ad-slot="${slot}" data-ad-format="auto" data-full-width-responsive="true"></ins>`;
  }
  const tip = PREVIEW_TIPS[tipIdx++ % PREVIEW_TIPS.length];
  if (kind === 'defeat') {
    return `<div class="ad-mock ad-mock-rect">
      <div class="ad-mock-badge">AD · ${tip.tag}</div>
      <div class="ad-mock-icon">✨</div>
      <div class="ad-mock-title">${tip.title}</div>
      <div class="ad-mock-sub">${tip.sub}</div>
      <div class="ad-mock-dim">336 × 280 배틀 패배 광고 슬롯</div>
    </div>`;
  }
  const dim = kind === 'fold' ? '폴더블 상단 와이드 배너 (728×68)' : '휴대폰 상단 배너 (320×50)';
  return `<div class="ad-mock ad-mock-${kind}">
    <span class="ad-mock-badge">AD</span>
    <div class="ad-mock-copy">
      <b>${tip.title}</b>
      <span>${dim}</span>
    </div>
    <span class="ad-mock-pill">광고</span>
  </div>`;
}

export const ads = {
  defeatNode: null as HTMLDivElement | null,
  timer: 0,
  canClose: false,
  get open() { return !!this.defeatNode; },

  init() {
    ensureAdSenseScript();
  },

  /** 휴대폰(접힘: false) · 폴더블폰(펼침: true) 상단 배너 HTML */
  phoneBannerHtml(wide: boolean): string {
    const kind = wide ? 'fold' : 'phone';
    return `<div class="ph-ad-bar ${wide ? 'ph-ad-wide' : 'ph-ad-compact'}" data-ad-kind="${kind}" aria-label="배너 광고">
      ${renderAdUnit(kind)}
    </div>`;
  },

  /** 렌더된 휴대폰 DOM 안의 AdSense 슬롯 활성화 */
  mountPhoneBanner(root: HTMLElement | null) {
    if (!root) return;
    ensureAdSenseScript();
    pushAdSlot(root.querySelector<HTMLElement>('.ph-ad-bar'));
  },

  /** 배틀에서 졌을 때 표시되는 패배 광고 모달 (3초 카운트다운 후 닫기) */
  showDefeatAd(onClose?: () => void) {
    this.closeDefeatAd(false);
    ensureAdSenseScript();
    const uiRoot = document.getElementById('ui');
    if (!uiRoot) { onClose?.(); return; }

    this.canClose = false;
    const n = document.createElement('div');
    n.className = 'ad-defeat-backdrop pointer-events-auto';
    n.innerHTML = `
      <div class="px-panel ad-defeat-card">
        <div class="ad-defeat-head">
          <span class="ad-defeat-tag">AD</span>
          <b>배틀에서 패배했어요… 루미 센터로 이동 중</b>
        </div>
        <div class="ad-defeat-slot">${renderAdUnit('defeat')}</div>
        <div class="ad-defeat-foot">
          <span class="ad-defeat-hint">잠시 숨을 고른 뒤 모험을 이어갈 수 있어요</span>
          <button type="button" data-ad-close class="px-btn ad-defeat-btn" disabled>3초 후 닫기</button>
        </div>
      </div>`;
    uiRoot.appendChild(n);
    this.defeatNode = n;
    pushAdSlot(n.querySelector<HTMLElement>('.ad-defeat-slot'));

    const btn = n.querySelector<HTMLButtonElement>('[data-ad-close]')!;
    let left = 3;
    const unlock = () => {
      this.canClose = true;
      btn.disabled = false;
      btn.classList.add('green');
      btn.textContent = '✓ 닫고 모험 이어가기';
    };
    this.timer = window.setInterval(() => {
      left--;
      if (left <= 0) {
        clearInterval(this.timer);
        this.timer = 0;
        unlock();
      } else {
        btn.textContent = `${left}초 후 닫기`;
      }
    }, 1000);

    btn.onclick = () => {
      if (!this.canClose) return;
      sfx.play('tap');
      this.closeDefeatAd(true, onClose);
    };
  },

  closeDefeatAd(fire = true, cb?: () => void) {
    clearInterval(this.timer);
    this.timer = 0;
    this.canClose = false;
    this.defeatNode?.remove();
    this.defeatNode = null;
    if (fire) cb?.();
  },
};
