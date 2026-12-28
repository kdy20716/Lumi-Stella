// DOM 오버레이 UI: 로딩 / 타이틀 / HUD(시계·골드·에너지) / 손에 든 도구 / 대화창 / 토스트 / 힌트 / 하루 전환 / 채팅
import { ITEMS, NPCS, RECIPES, SPECIES, TYPE_COLORS } from '@shared/data';
import { characterTier, illustFrameColors, illustHtml } from './Illust';
import { playerFrameClass } from '@shared/data/playerFrames';
import { serverUrl } from '../net/serverUrl';
import { josa } from '@shared/josa';
import { creator, emoteWheel, invitePrompt, mailbox } from './Social';
import { sfx } from '../audio/Sfx';
import { onLangChange, t as i18, typeName } from '../i18n';
import { music } from '../audio/Music';
import { type CreatureInst, type InventorySlot, type PlayerState, type ShopDef, type WorldTime } from '@shared/types';

const root = () => document.getElementById('ui')!;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '') => {
  const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e;
};
let ICON_IDS: string[] = [];
export const setIconIds = (ids: string[]) => { ICON_IDS = ids; };
export const iconStyle = (id: string, size = 48) => {
  const i = Math.max(0, ICON_IDS.indexOf(id));
  return `background-size:${ICON_IDS.length * size}px ${size}px;background-position:-${i * size}px 0;width:${size}px;height:${size}px`;
};
const SEASON_KO: Record<string, string> = { spring: '봄', summer: '여름', fall: '가을', winter: '겨울' };
const WEEK = ['월', '화', '수', '목', '금', '토', '일'];
export const formatTime = (m: number) => {
  const h = Math.floor(m / 60) % 24, mm = m % 60;
  return `${h < 12 ? '오전' : '오후'} ${((h + 11) % 12) + 1}:${String(mm).padStart(2, '0')}`;
};

// ── 로딩 ────────────────────────────────────────────────
const loading = {
  node: null as HTMLDivElement | null, bar: null as HTMLDivElement | null,
  show() {
    if (this.node) return;
    this.node = el('div', 'fixed inset-0 flex flex-col items-center justify-center gap-6 bg-[#14201a] text-[#f3dfb4] z-50 transition-opacity duration-500');
    this.node.innerHTML = `<div class="text-4xl px-outline text-[#ffe58a] tracking-widest">루미 스텔라</div>
      <div class="w-72 h-5 border-4 border-[#5e3620] bg-[#3b2414]"><div class="h-full bg-[#7cc45a] w-0 transition-all"></div></div>
      <div class="text-sm opacity-70">픽셀을 심는 중...</div>`;
    this.bar = this.node.querySelector('div > div > div');
    document.body.appendChild(this.node);
  },
  progress(v: number) { if (this.bar) this.bar.style.width = `${Math.round(v * 100)}%`; },
  done() { const n = this.node; if (!n) return; n.style.opacity = '0'; setTimeout(() => n.remove(), 500); this.node = null; },
};

// ── 타이틀 ──────────────────────────────────────────────
export const GAME_VERSION = '0.0.0[beta]';
/** 공식 SNS 링크 (URL 확정 시 아래 문자열만 채우면 바로 연결됨) */
export const SOCIAL_LINKS = {
  youtube: 'https://www.youtube.com/@LunaOwl_games',
  discord: 'https://discord.gg/ebuPBUBMMR',
  twitter: 'https://x.com/Luna__Owl',
} as const;
export interface TitleHandle { close: () => void; error: (m: string) => void; busy: (m: string) => void; setUser: (name: string | null) => void }
const title = {
  show(o: { onGoogle: (mode: 'public' | 'story') => void; onLogout: () => void }): TitleHandle & { url: () => string } {
    const n = el('div', 'fixed inset-0 z-40 flex flex-col items-center justify-center pointer-events-auto vignette');
    // 서버 주소는 화면에 보이지 않음: VITE_SERVER_URL → ?server= → 같은 PC 2567 (net/serverUrl.ts)
    const defUrl = serverUrl();
    const ytSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.5 12 3.5 12 3.5s-7.5 0-9.4.6A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.6 9.4.6 9.4.6s7.5 0 9.4-.6a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8zM9.6 15.6V8.4l6.3 3.6-6.3 3.6z"/></svg>`;
    const dcSvg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor" aria-hidden="true"><path d="M20.3 4.4A19.8 19.8 0 0 0 15.4 3c-.2.4-.4.9-.6 1.3a18.3 18.3 0 0 0-5.6 0C9 3.9 8.8 3.4 8.6 3a19.8 19.8 0 0 0-4.9 1.4C.6 9-.2 13.5.2 18a19.9 19.9 0 0 0 6 3c.5-.7.9-1.4 1.3-2.1-.7-.3-1.4-.6-2-.9.2-.1.3-.3.5-.4 3.9 1.8 8.2 1.8 12.1 0 .2.1.3.3.5.4-.6.4-1.3.7-2 .9.4.7.8 1.4 1.3 2.1a19.9 19.9 0 0 0 6-3c.5-5.2-.8-9.7-3.6-13.6zM8 15.3c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4zm8 0c-1.2 0-2.1-1.1-2.1-2.4s.9-2.4 2.1-2.4 2.2 1.1 2.1 2.4c0 1.3-.9 2.4-2.1 2.4z"/></svg>`;
    const twSvg = `<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>`;
    n.innerHTML = `
      <div class="title-top-right">
        <button data-a="solaris-banner" type="button" class="title-newregion-banner" aria-label="신지역 추가 솔라리스 군도 안내 보기">
          <span class="tnb-thumb" style="background-image:url(assets/ui/solaris_banner_illust.jpg)"></span>
          <span class="tnb-copy">
            <span class="tnb-badge"><i class="tnb-dot"></i>NEW UPDATE · PART 2</span>
            <strong class="tnb-title">신지역 추가 · 솔라리스 군도</strong>
            <span class="tnb-sub">Lv.60~150 · 144종 루미 · 10시간 대서사 ›</span>
          </span>
        </button>
        <button data-a="logout" class="hidden px-btn text-base !py-1.5">로그아웃</button>
      </div>
      <div class="title-float flex flex-col items-center mb-8">
        <div class="text-[64px] leading-none text-[#ffe58a] px-outline tracking-[0.12em]" style="text-shadow:-4px 0 #3b2414,4px 0 #3b2414,0 -4px #3b2414,0 4px #3b2414,4px 4px #3b2414,6px 8px 0 rgba(0,0,0,.35)">루미 스텔라</div>
        <div class="mt-2 text-3xl text-[#bff0e0] px-outline tracking-[0.3em]">별빛의 씨앗</div>
        <div class="mt-2 text-sm text-[#fff8ec] px-outline tracking-[0.35em] opacity-90">LUMI STELLA · SEEDS OF STARLIGHT</div>
      </div>
      <div class="px-panel flex flex-col items-center gap-3 w-[min(380px,92cqw)]">
        <div data-c="user" class="text-sm text-[#8a5a32] min-h-5">로그인 상태 확인 중...</div>
        <button data-a="google" class="px-btn green text-xl w-full flex items-center justify-center gap-2"><span class="inline-flex w-7 h-7 rounded-full bg-white text-[#4285f4] font-bold items-center justify-center text-lg">G</span><span data-c="gtext">멀티 플레이</span></button>
        <div class="-mt-2 text-[11px] text-[#8a5a32]">접속한 모든 사람과 같은 서버에서 함께해요 · 자유 모험</div>
        <button data-a="solo" class="px-btn text-xl w-full">스토리 모드</button>
        <div class="-mt-2 text-[11px] text-[#8a5a32] text-center">로그인 없이 게스트로 바로 시작해요 · 휴대폰을 받으면 설정에서 구글 계정 연동 가능!<br>혼자서 본편 이야기를 엔딩까지 즐겨 보세요</div>
        <div data-e class="text-[#c8453c] text-sm min-h-5 text-center"></div>
      </div>
      <div class="title-ver">${GAME_VERSION}</div>
      <div class="title-socials" aria-label="공식 커뮤니티 링크">
        <a data-soc="youtube" href="${SOCIAL_LINKS.youtube || '#'}" ${SOCIAL_LINKS.youtube ? 'target="_blank" rel="noopener noreferrer"' : ''} class="title-soc-btn yt" title="YouTube" aria-label="YouTube">${ytSvg}</a>
        <a data-soc="discord" href="${SOCIAL_LINKS.discord || '#'}" ${SOCIAL_LINKS.discord ? 'target="_blank" rel="noopener noreferrer"' : ''} class="title-soc-btn dc" title="Discord" aria-label="Discord">${dcSvg}</a>
        <a data-soc="twitter" href="${SOCIAL_LINKS.twitter || '#'}" ${SOCIAL_LINKS.twitter ? 'target="_blank" rel="noopener noreferrer"' : ''} class="title-soc-btn tw" title="Twitter (X)" aria-label="Twitter">${twSvg}</a>
      </div>
      <div class="title-footer-hint absolute bottom-4 flex flex-wrap items-center justify-center gap-x-2 gap-y-1 px-3 text-xs text-[#fff8ec] opacity-85 px-outline">
        <span>로그인하면 모험이 자동 저장돼요 · WASD 이동 · E 상호작용 · Tab 감정표현 · H 도움말 · F 전체화면</span>
        <a href="/intro/" class="underline text-[#ffe58a] hover:text-white pointer-events-auto">📖 게임 소개·가이드</a>
        <a href="/privacy/" class="underline text-[#d8e6d0] hover:text-white pointer-events-auto">개인정보처리방침</a>
      </div>`;
    root().appendChild(n);
    const q = <T extends HTMLElement>(s: string) => n.querySelector<T>(s)!;
    n.querySelectorAll<HTMLAnchorElement>('[data-soc]').forEach((a) => {
      a.onclick = (e) => {
        const key = a.dataset.soc as keyof typeof SOCIAL_LINKS;
        if (!SOCIAL_LINKS[key]) {
          e.preventDefault();
          sfx.play('tap');
          toast.push('공식 링크는 곧 연결될 예정이에요!', 'heart');
        }
      };
    });
    const url = () => defUrl;
    const close = () => { n.style.transition = 'opacity .4s'; n.style.opacity = '0'; setTimeout(() => n.remove(), 400); };
    const err = q<HTMLDivElement>('[data-e]');
    q<HTMLButtonElement>('[data-a=google]').onclick = () => { sfx.play('confirm'); err.textContent = ''; o.onGoogle('public'); };
    q<HTMLButtonElement>('[data-a=solo]').onclick = () => { sfx.play('confirm'); err.textContent = ''; o.onGoogle('story'); };
    q<HTMLButtonElement>('[data-a=logout]').onclick = () => o.onLogout();
    q<HTMLButtonElement>('[data-a=solaris-banner]').onclick = () => {
      sfx.play('confirm');
      const modal = el('div', 'sol-modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-3 pointer-events-auto');
      modal.innerHTML = `
        <div class="sol-modal-card" role="dialog" aria-modal="true" aria-label="신지역 추가 솔라리스 군도 안내">
          <button data-close type="button" class="sol-modal-x" aria-label="닫기">×</button>
          <div class="sol-modal-hero">
            <img src="assets/ui/solaris_banner_illust.jpg" alt="솔라리스 군도 대륙 일러스트" class="sol-modal-map" />
            <div class="sol-modal-scrim"></div>
            <div class="sol-modal-stars" aria-hidden="true"></div>
            <div class="sol-modal-pins" aria-hidden="true">
              <span style="left:17%;top:79%">⛵ 에메랄드 산호항</span>
              <span style="left:50%;top:89%">🌸 벚빛 하나비 마을</span>
              <span style="left:51%;top:22%">💎 자수정 시티</span>
              <span style="left:85%;top:74%">☀️ 태양신전 오아시스</span>
              <span style="left:19%;top:18%">🌌 오로라 빙하 마을</span>
              <span style="left:83%;top:18%">✨ 아스트랄 성채</span>
            </div>
            <div class="sol-modal-center">
              <span class="sol-modal-pill">✦ PART 2 · GRAND EXPANSION ✦</span>
              <h2 class="sol-modal-title">신지역 추가</h2>
              <p class="sol-modal-sub">솔라리스 군도 · 일곱 개의 별씨앗과 잊힌 계절 (Lv.60 ~ Lv.150)</p>
            </div>
          </div>
          <div class="sol-modal-body">
            <div class="sol-modal-grid">
              <div class="sol-modal-feat"><span class="sol-feat-ic">🗺️</span><div><b>49개 신지역 맵 · 5대 바이옴</b><span>산호해 · 벚꽃숲 · 자수정 · 황금사막 · 오로라 · 물결항 5번 도로 보트 출항</span></div></div>
              <div class="sol-modal-feat"><span class="sol-feat-ic">📖</span><div><b>10시간 2부 메인 · 사이드 서사</b><span>9~14장 메인 스토리 20편 · 8개 마을 고유 사이드 스토리</span></div></div>
              <div class="sol-modal-feat"><span class="sol-feat-ic">🌱</span><div><b>신대륙 작물 8종 · 성좌 도구 3종</b><span>사계절 신작물 · 프리즘 3×3 낫 · 태양빛 랜턴 · 성좌 나침반</span></div></div>
              <div class="sol-modal-feat"><span class="sol-feat-ic">✨</span><div><b>신규 루미 144종 · 6대 성좌 시련</b><span>40개 3단 진화 계열 · 이클립스 녹티스 · 신화 루미 솔라리온</span></div></div>
            </div>
            <div class="sol-modal-actions">
              <a href="${SOCIAL_LINKS.discord}" target="_blank" rel="noopener noreferrer" class="sol-modal-discord">${dcSvg}<span>자세한 내용은 디스코드에서 보기</span></a>
              <button data-close type="button" class="sol-modal-closebtn">닫기</button>
            </div>
          </div>
        </div>`;
      const closeModal = () => { sfx.play('tap'); modal.remove(); window.removeEventListener('keydown', onKey); };
      const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape') closeModal(); };
      window.addEventListener('keydown', onKey);
      modal.onclick = (ev) => { if (ev.target === modal) closeModal(); };
      modal.querySelectorAll<HTMLButtonElement>('[data-close]').forEach((b) => { b.onclick = closeModal; });
      root().appendChild(modal);
    };
    return {
      close, url,
      error: (m) => { err.style.color = '#c8453c'; err.textContent = m; },
      busy: (m) => { err.style.color = '#2f7a3a'; err.textContent = m; },
      setUser: (name) => {
        q('[data-c=user]').textContent = name ? `${name} 님으로 로그인됨 · 아래 버튼을 눌러 시작해요` : '로그인하면 진행상황이 자동 저장돼요';
        q('[data-c=gtext]').textContent = '멀티 플레이';
        q('[data-a=logout]').classList.toggle('hidden', !name);
      },
    };
  },
};

// ── HUD ────────────────────────────────────────────────
const hud = {
  node: null as HTMLDivElement | null,
  noticeBtn: null as HTMLButtonElement | null,
  hubCb: null as (() => void) | null,
  onChampionsHub(cb: () => void) { this.hubCb = cb; },
  mount() {
    const n = el('div', 'absolute top-3 right-3 flex flex-col items-end gap-2');
    n.innerHTML = `
      <div class="px-panel min-w-[230px] text-lg leading-tight">
        <div class="flex items-center justify-between gap-3"><span data-h="date"></span><span data-h="weather" class="px-icon" style=""></span></div>
        <div class="flex items-center justify-between gap-3 text-2xl"><span data-h="time"></span></div>
        <div class="mt-1 flex items-center justify-end gap-2 bg-[#e6cb93] px-2 py-0.5 border-2 border-[#a8683a]"><span class="px-icon" style="${iconStyle('gold', 24)}"></span><span data-h="gold" class="text-xl tabular-nums"></span></div>
        <div data-h="foodwrap" class="mt-1 flex items-center gap-2 bg-[#f3e2bc] px-2 py-0.5 border-2 border-[#a8683a]" title="${i18('hud.foodTip')}">
          <span class="px-icon shrink-0" style="${iconStyle('food_bowl', 20)}"></span>
          <div class="flex-1 h-2.5 bg-[#3b2414]/25 border border-[#8a5a32] overflow-hidden"><div data-h="foodbar" class="h-full transition-all" style="width:80%;background:#5fc04a"></div></div>
          <span data-h="foodtxt" class="text-xs font-bold tabular-nums text-[#5a3a22]">80%</span>
        </div>
        <div data-h="energywrap" class="mt-1 flex items-center gap-2 bg-[#f3e2bc] px-2 py-0.5 border-2 border-[#a8683a]" title="${i18('hud.energyTip')}">
          <span class="px-icon shrink-0" style="${iconStyle('energy', 20)}"></span>
          <div class="flex-1 h-2.5 bg-[#3b2414]/25 border border-[#8a5a32] overflow-hidden"><div data-h="energybar" class="h-full transition-all" style="width:100%;background:#3fa8e0"></div></div>
          <span data-h="energytxt" class="text-xs font-bold tabular-nums text-[#5a3a22]">100%</span>
        </div>
      </div>
      <div class="flex items-center gap-1.5">
        <button data-h="hub" type="button" class="hidden pointer-events-auto px-2.5 py-1 rounded-lg border-2 text-xs font-bold shadow cursor-pointer transition-all" style="background:linear-gradient(180deg,#4338ca,#312e81);border-color:#fbbf24;color:#fef3c7;" title="협동 레이드 · 배틀 타워 · 루미 부화장 · 일일 의뢰 · 길드 · 시즌 축제 · 하우징">🏆 챔피언스</button>
        <button data-h="jazz" type="button" class="hidden pointer-events-auto px-2.5 py-1 rounded-lg border-2 text-xs font-bold shadow cursor-pointer transition-all flex items-center gap-1.5" style="background:${music.jazz ? 'linear-gradient(180deg,#2c3e68,#1b2744)' : 'rgba(59,36,20,0.86)'};border-color:${music.jazz ? '#ffd86b' : '#b8864b'};color:${music.jazz ? '#ffe999' : '#f5e2bc'};" title="겨울 시즌 재즈 테마 BGM 켜기/끄기 (모든 배경음악을 편안한 재즈 편곡으로 감상)">${music.jazz ? '🎷 재즈: ON ❄️' : '🎷 재즈: OFF'}</button>
      </div>
      <button data-h="notice" class="hud-notice-btn hidden"></button>`;
    root().appendChild(n);
    this.node = n;
    this.noticeBtn = n.querySelector<HTMLButtonElement>('[data-h=notice]');
    const hubBtn = n.querySelector<HTMLButtonElement>('[data-h=hub]');
    if (hubBtn) hubBtn.onclick = () => { sfx.play('tap'); this.hubCb?.(); };
    const jazzBtn = n.querySelector<HTMLButtonElement>('[data-h=jazz]');
    const syncJazzBtn = (on: boolean) => {
      if (!jazzBtn) return;
      jazzBtn.textContent = on ? '🎷 재즈: ON ❄️' : '🎷 재즈: OFF';
      jazzBtn.style.background = on ? 'linear-gradient(180deg,#2c3e68,#1b2744)' : 'rgba(59,36,20,0.86)';
      jazzBtn.style.borderColor = on ? '#ffd86b' : '#b8864b';
      jazzBtn.style.color = on ? '#ffe999' : '#f5e2bc';
    };
    if (jazzBtn) {
      jazzBtn.onclick = () => {
        sfx.play('tap');
        const next = !music.jazz;
        music.setJazz(next);
        if (next && !music.on) music.setOn(true);
        toast.push(next ? '🎷❄️ 겨울 시즌 재즈 BGM 활성화! 모든 음악이 편안한 재즈 버전으로 연주돼요.' : '🎵 기본 오리지널 BGM으로 돌아왔어요.', 'heart');
      };
      music.onJazzChange(syncJazzBtn);
    }
    onLangChange(() => this.relabel());
  },
  notices(unread: number, hasFine: boolean, onClick?: () => void) {
    if (!this.noticeBtn) return;
    if (unread <= 0) {
      this.noticeBtn.classList.add('hidden');
      this.noticeBtn.onclick = null;
      return;
    }
    this.noticeBtn.classList.remove('hidden');
    this.noticeBtn.textContent = hasFine ? `⚖️ 벌금 고지서 도착 (${unread}) · R` : `📨 새 메시지 (${unread}) · R`;
    this.noticeBtn.onclick = () => onClick?.();
  },
  time(t: WorldTime) {
    if (!this.node) return;
    (this.node.querySelector('[data-h=date]') as HTMLElement).textContent = `${SEASON_KO[t.season]} ${t.day}일 (${WEEK[(t.day - 1) % 7]})`;
    (this.node.querySelector('[data-h=time]') as HTMLElement).textContent = formatTime(t.minutes);
    (this.node.querySelector('[data-h=weather]') as HTMLElement).setAttribute('style', iconStyle(t.weather === 'rain' ? 'rain' : 'sun', 32));
  },
  gold(g: number) { const n = this.node?.querySelector('[data-h=gold]'); if (n) n.textContent = `${g.toLocaleString()}G`; },
  /** 언어가 바뀌면 HUD 안내 문구(툴팁)만 다시 씀 — mount() 안에서 한 번 연결 */
  relabel() {
    if (!this.node) return;
    this.node.querySelector<HTMLElement>('[data-h=foodwrap]')?.setAttribute('title', i18('hud.foodTip'));
    this.node.querySelector<HTMLElement>('[data-h=energywrap]')?.setAttribute('title', i18('hud.energyTip'));
  },
  /** 기력(피로도) 게이지 */
  energy(v: number, max: number) {
    if (!this.node) return;
    const bar = this.node.querySelector<HTMLElement>('[data-h=energybar]');
    const txt = this.node.querySelector<HTMLElement>('[data-h=energytxt]');
    const wrap = this.node.querySelector<HTMLElement>('[data-h=energywrap]');
    if (!bar || !txt || !wrap) return;
    const pct = Math.max(0, Math.min(100, Math.round((v / Math.max(1, max)) * 100)));
    bar.style.width = `${pct}%`;
    bar.style.background = pct >= 50 ? '#3fa8e0' : pct >= 20 ? '#e8a838' : pct > 0 ? '#ea580c' : '#dc2626';
    txt.textContent = `${pct}%`;
    wrap.classList.toggle('hud-vital-empty', pct <= 0);
  },
  /** 허기(포만감) 게이지 — 편한 모드는 없어졌음 */
  food(v = 80) {
    if (!this.node) return;
    const bar = this.node.querySelector<HTMLElement>('[data-h=foodbar]');
    const txt = this.node.querySelector<HTMLElement>('[data-h=foodtxt]');
    const wrap = this.node.querySelector<HTMLElement>('[data-h=foodwrap]');
    if (!bar || !txt || !wrap) return;
    const pct = Math.max(0, Math.min(100, Math.round(v)));
    bar.style.width = `${pct}%`;
    bar.style.background = pct >= 70 ? '#5fc04a' : pct >= 30 ? '#e8a838' : pct >= 10 ? '#ea580c' : '#dc2626';
    txt.textContent = `${pct}%`;
    wrap.classList.toggle('hud-vital-empty', pct <= 0);
  },
};

// 손에 든 도구 표시 (핫바 대신 — Q · 1~6 으로 빠르게 전환하거나 휴대폰 › 가방에서 선택)
const hotbar = {
  node: null as HTMLDivElement | null,
  onClick: () => {},
  mount() {
    if (this.node) return;
    this.node = el('div', 'held-badge');
    this.node.title = '클릭: 휴대폰 가방 열기 · Q: 도구 순환 · 1~6: 빠른 선택';
    this.node.onclick = () => this.onClick();
    root().appendChild(this.node);
  },
  render(all: InventorySlot[], selected: number) {
    if (!this.node) return;
    const s = all[selected]; const it = s?.itemId ? ITEMS[s.itemId] : null;
    const durTag = it?.durability
      ? ` <span class="q">${s.dur ?? it.durability}/${it.durability}</span>`
      : it && it.type !== 'tool'
        ? ` <span class="q">×${s.quantity}</span>`
        : '';
    this.node.innerHTML = it
      ? `<span class="px-icon" style="${iconStyle(it.icon, 32)}"></span><div><div class="nm">${it.name}${durTag}</div><div class="sub">Space 사용 · Q 전환 · 1~6 빠른선택 · R 가방</div></div>`
      : '<span class="px-icon" style="opacity:.4;' + iconStyle('craft', 32) + '"></span><div><div class="nm">빈손</div><div class="sub">Q 도구 들기 · E 채광/벌목/수확 · R 가방</div></div>';
  },
};

// ── 예/아니오 선택창 ───────────────────────────────────
export const confirmBox = {
  node: null as HTMLDivElement | null,
  get open() { return !!this.node; },
  show(text: string, onYes: () => void, o: { yes?: string; no?: string; onNo?: () => void } = {}) {
    this.close();
    const n = el('div', 'fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-40 w-[min(460px,92cqw)] pointer-events-auto toast-in');
    n.innerHTML = `<div class="px-panel text-center"><div class="text-xl leading-relaxed whitespace-pre-wrap mb-3">${text}</div>
      <div class="flex gap-3 justify-center"><button data-c="no" class="px-btn text-base">${o.no ?? '아니요'}</button><button data-c="yes" class="px-btn green text-base">${o.yes ?? '네'}</button></div></div>`;
    n.querySelector<HTMLButtonElement>('[data-c=yes]')!.onclick = () => { this.close(); onYes(); };
    n.querySelector<HTMLButtonElement>('[data-c=no]')!.onclick = () => { this.close(); o.onNo?.(); };
    root().appendChild(n); this.node = n;
  },
  close() { this.node?.remove(); this.node = null; },
};

// ── 대화창 ─────────────────────────────────────────────
export interface DialogueChoice { label: string; run: () => void; primary?: boolean }
const dialogue = {
  node: null as HTMLDivElement | null, pages: [] as string[], page: 0, typing: 0, full: '', shown: 0, onClose: null as (() => void) | null,
  choices: [] as DialogueChoice[], choicesShown: false,
  get open() { return !!this.node; },
  get waitingChoice() { return !!this.node && this.choicesShown && this.choices.length > 0; },
  /** 하단 대화창. sprite(=인물 id)가 있으면 오른쪽에 흰 바탕 맞춤 테두리 초상화, frame 이 있으면 유저 구매용 테두리 적용 */
  show(o: { name: string; title?: string; sprite?: string; color?: string; frame?: string; pages: string[]; hearts?: number; choices?: DialogueChoice[] }, onClose?: () => void) {
    this.close(false);
    this.pages = o.pages.map(josa); this.page = 0; this.onClose = onClose ?? null;
    this.choices = o.choices ?? []; this.choicesShown = false;
    const n = el('div', 'fixed left-1/2 -translate-x-1/2 bottom-3 w-[min(980px,97cqw)] z-30 pointer-events-auto dlg-in');
    const hearts = o.hearts !== undefined ? `<div class="flex gap-0.5 items-center">${Array.from({ length: 5 }, (_, i) => `<span class="px-icon" style="${iconStyle('heart', 14)};${i < o.hearts! ? '' : 'filter:grayscale(1) opacity(.45)'}"></span>`).join('')}</div>` : '';
    const ill = o.sprite ? illustHtml(o.sprite) : '';
    const fc = illustFrameColors(o.sprite, o.color);
    const tier = characterTier(o.sprite, o.name);
    const frameCls = playerFrameClass(o.frame);
    // 오른쪽 칸 = 흰 바탕 + 각 캐릭터 맞춤 테두리 프레임 (대화창 고정 세로 크기에 딱 맞춤)
    const portrait = o.sprite
      ? `<div class="dlg-ill ${frameCls}" style="--pc:${fc.base};--pc-d:${fc.dark};--pc-l:${fc.light}">${ill || `<img src="assets/portraits/${o.sprite}.png" alt="" onerror="this.style.display='none'">`}</div>`
      : '';
    const nameBadge = o.name
      ? `<div class="self-start -mt-0.5 mb-1 flex items-center gap-2 shrink-0"><div class="dlg-nameplate dlg-np-${tier}" style="--pc:${o.color && o.color !== '#a8683a' ? o.color : fc.base};--pc-d:${fc.dark};--pc-l:${fc.light}"><span>${o.name}</span></div>${hearts}</div>`
      : '';
    n.innerHTML = `<div class="px-panel dlg-panel relative flex gap-4 items-stretch ${o.sprite ? 'dlg-has-ill' : ''}">
      <div class="flex-1 flex flex-col min-w-0 min-h-0">
        ${nameBadge}
        ${o.title ? `<div class="text-sm text-[#8a5a32] shrink-0 mb-0.5">${o.title}</div>` : ''}
        <div data-d="text" class="dlg-text text-[21px] leading-relaxed whitespace-pre-wrap flex-1 min-h-0 overflow-y-auto"></div>
        <div data-d="choices" class="hidden flex-wrap gap-2 mt-1.5 shrink-0"></div>
        <div data-d="caret" class="self-end text-[#a8683a] bob text-lg shrink-0 leading-none">▼</div>
      </div>
      ${portrait}
    </div>`;
    n.onclick = () => { if (!this.waitingChoice) this.advance(); };
    root().appendChild(n);
    this.node = n;
    this.type();
  },
  /** 컷신용: 대화가 끝날 때까지 기다림 */
  say(o: { name: string; title?: string; sprite?: string; color?: string; pages: string[]; hearts?: number }): Promise<void> {
    return new Promise((res) => this.show(o, res));
  },
  showChoices() {
    if (!this.node || !this.choices.length || this.choicesShown) return;
    this.choicesShown = true;
    const box = this.node.querySelector<HTMLElement>('[data-d=choices]')!;
    const caret = this.node.querySelector<HTMLElement>('[data-d=caret]');
    if (caret) caret.style.display = 'none';
    box.classList.remove('hidden');
    box.classList.add('flex');
    box.innerHTML = this.choices.map((c, i) => `<button data-ch="${i}" class="px-btn ${c.primary ? 'green' : ''} text-base !py-1.5 !px-4"><span class="opacity-75 mr-1">${i + 1}.</span>${c.label}</button>`).join('');
    box.querySelectorAll<HTMLButtonElement>('[data-ch]').forEach((b) => {
      b.onclick = (e) => { e.stopPropagation(); this.pickChoice(Number(b.dataset.ch)); };
    });
  },
  pickChoice(idx: number) {
    const c = this.choices[idx];
    if (!c) return;
    sfx.play('confirm');
    this.close(true);
    c.run();
  },
  type() {
    this.full = this.pages[this.page] ?? ''; this.shown = 0;
    clearInterval(this.typing);
    const t = this.node!.querySelector('[data-d=text]') as HTMLElement;
    const onDone = () => {
      clearInterval(this.typing);
      if (this.page >= this.pages.length - 1 && this.choices.length > 0) this.showChoices();
    };
    if (!this.full.length) { t.textContent = ''; onDone(); return; }
    this.typing = window.setInterval(() => {
      this.shown++; t.textContent = this.full.slice(0, this.shown);
      if (this.shown % 3 === 1 && this.full[this.shown - 1]?.trim()) sfx.play('talk');
      if (this.shown >= this.full.length) onDone();
    }, 28);
  },
  /** 반환값: 대화가 끝났으면 true */
  advance(): boolean {
    if (!this.node) return true;
    if (this.shown < this.full.length) {
      this.shown = this.full.length;
      (this.node.querySelector('[data-d=text]') as HTMLElement).textContent = this.full;
      clearInterval(this.typing);
      if (this.page >= this.pages.length - 1 && this.choices.length > 0) this.showChoices();
      return false;
    }
    if (this.waitingChoice) return false;
    sfx.play('blip');
    this.page++;
    if (this.page >= this.pages.length) { this.close(); return true; }
    this.type(); return false;
  },
  close(fire = true) {
    clearInterval(this.typing);
    this.node?.remove(); this.node = null;
    this.choices = []; this.choicesShown = false;
    const cb = this.onClose; this.onClose = null;
    if (fire) cb?.();
  },
};

// ── 토스트 / 힌트 / 하루 전환 / 채팅 / 도움말 ─────────────
const toast = {
  node: null as HTMLDivElement | null,
  mount() { this.node = el('div', 'absolute left-4 bottom-24 flex flex-col gap-2 items-start'); this.node.dataset.ui = 'toast'; root().appendChild(this.node); },
  push(text: string, icon?: string) {
    if (!this.node) return;
    // 같은 글이 이미 떠 있으면 새로 쌓지 않고 그 알림의 시간만 늘림 (버튼 연타 때 같은 알림 5줄 방지)
    const same = [...this.node.children].find((c) => (c as HTMLElement).dataset.text === text && (c as HTMLElement).style.opacity !== '0') as HTMLElement | undefined;
    if (same) { same.dataset.until = String(Date.now() + 3800); return; }
    const t = el('div', 'toast-in flex items-center gap-2 px-3 py-2 bg-[#fff8ec] border-4 border-[#a8683a] shadow-[0_4px_0_rgba(0,0,0,.3)] text-base');
    t.innerHTML = `${icon ? `<span class="px-icon" style="${iconStyle(icon, 32)}"></span>` : ''}<span>${josa(text)}</span>`;
    if (icon) sfx.play(icon === 'gold' ? 'coin' : 'pickup');
    t.dataset.text = text; t.dataset.until = String(Date.now() + 3800);
    this.node.appendChild(t);
    while (this.node.children.length > 5) this.node.firstElementChild?.remove();
    const fade = () => {
      const left = Number(t.dataset.until) - Date.now();
      if (left > 30) { setTimeout(fade, left); return; }
      t.style.transition = 'opacity .5s, transform .5s'; t.style.opacity = '0'; t.style.transform = 'translateX(-20px)'; setTimeout(() => t.remove(), 500);
    };
    setTimeout(fade, 3800);
  },
};

const hint = {
  node: null as HTMLDivElement | null,
  mount() { this.node = el('div', 'absolute left-1/2 -translate-x-1/2 bottom-[96px] px-3 py-1 bg-[#3b2414]/85 text-[#fff8ec] text-base opacity-0 transition-opacity'); root().appendChild(this.node); },
  set(text: string | null) {
    if (!this.node) return;
    if (text) { this.node.innerHTML = text; this.node.style.opacity = '1'; } else this.node.style.opacity = '0';
  },
};

const transition = {
  async run(text: string, sub: string, mid: () => void) {
    const n = el('div', 'fixed inset-0 z-30 bg-[#0b0d18] flex flex-col items-center justify-center gap-3 text-[#fff8ec] opacity-0 transition-opacity duration-700 pointer-events-auto');
    n.innerHTML = `<div class="text-4xl px-outline text-[#ffe58a]">${text}</div><div class="text-lg opacity-90">${sub}</div>`;
    root().appendChild(n);
    await new Promise((r) => requestAnimationFrame(() => { n.style.opacity = '1'; setTimeout(r, 800); }));
    mid();
    await new Promise((r) => setTimeout(r, 1600));
    n.style.opacity = '0';
    setTimeout(() => n.remove(), 800);
  },
};

const chat = {
  node: null as HTMLDivElement | null, input: null as HTMLInputElement | null, onSend: (_t: string) => {},
  get typing() { return document.activeElement === this.input; },
  mount() {
    const n = el('div', 'absolute left-4 top-4 w-[340px] flex flex-col gap-1');
    n.dataset.ui = 'chat';
    n.innerHTML = `<div data-c="log" class="flex flex-col gap-0.5 text-sm text-white px-outline max-h-[200px] overflow-hidden"></div>
      <input data-c="in" maxlength="80" placeholder="메시지 입력 후 Enter (Esc 취소)" class="pointer-events-auto hidden w-full px-2 py-1 bg-[#fff8ec]/90 border-2 border-[#a8683a] outline-none text-sm font-[inherit]" />`;
    root().appendChild(n);
    this.node = n; this.input = n.querySelector('[data-c=in]');
    this.input!.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.key === 'Enter') { const v = this.input!.value.trim(); if (v) this.onSend(v); this.input!.value = ''; this.toggle(false); }
      if (e.key === 'Escape') this.toggle(false);
    });
  },
  toggle(on: boolean) { if (!this.input) return; this.input.classList.toggle('hidden', !on); if (on) this.input.focus(); else this.input.blur(); },
  add(name: string, text: string, color = '#ffe58a') {
    const log = this.node?.querySelector('[data-c=log]'); if (!log) return;
    const line = el('div', 'toast-in'); line.innerHTML = `<span style="color:${color}">${name}</span>: ${text.replace(/</g, '&lt;')}`;
    log.appendChild(line); while (log.children.length > 8) log.firstElementChild?.remove();
    setTimeout(() => { line.style.transition = 'opacity 1s'; line.style.opacity = '0.0'; }, 12000);
  },
};

const help = {
  node: null as HTMLDivElement | null,
  toggle() {
    if (this.node) { this.node.remove(); this.node = null; return; }
    const n = el('div', 'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 px-panel text-lg leading-relaxed pointer-events-auto min-w-[420px]');
    n.innerHTML = `<div class="text-2xl mb-2 text-[#8a5a32]">조작법</div>
      <table class="w-full"><tbody>
      ${[['WASD / 방향키', '이동 (Shift 달리기)'], ['Space / 좌클릭', '손에 든 도구 사용 · 씨앗 심기 · 낚시'], ['E / 우클릭', '대화 · 채광 · 벌목 · 수확 · 물 주기 · 출하 · 조사'], ['Q / 1~6 / 0', '보유 도구·씨앗 빠르게 전환 (0: 빈손)'], ['R', '휴대폰 홈 화면 (가방 · 모험 수첩 · 도감)'], ['M', '지도 바로 열기 (비전 기술 공중날기)'], ['P', '휴대폰 › 나의 루미 & PC 보관함'], ['B', '고속 자전거 타고 내리기'], ['H', '도움말'], ['Esc', '휴대폰 뒤로 · 닫기 / 일시정지'], ['Enter', '채팅'], ['Tab', '감정표현 휠']]
        .map(([k, v]) => `<tr><td class="pr-6 text-[#a8683a]">${k}</td><td>${v}</td></tr>`).join('')}
      </tbody></table>
      <div class="mt-3 text-sm text-[#8a5a32]">모험: 별빛 마을 <b>마을회관</b>에서 오 이장님께 파트너 루미를 받고, 풀숲에서 야생 루미를 만나 루미볼로 잡아요. 트레이너와 눈이 마주치면 배틀! 도장 8곳을 돌아 배지를 모으면 루미 리그로.<br>자급자족: 밭에 <b>루미풀·불꽃고추·단단콩</b>을 키우고, 채석장에서 <b>돌·구리·철</b>을 캐서 집 <b>작업대</b>에서 회복약 · 도핑약 · 루미볼을 직접 만들어요. 배지를 모을수록 민수(볼 공방)와 한별 박사(연구소)가 새 제작법을 가르쳐 줘요.<br>편의: 루미 센터의 <b>PC 단말기</b>나 휴대폰 › 나의 루미에서 보관함을 관리하고, 바람 배지와 함께 받는 비전머신으로 바람 타입 루미에게 <b>하늘날기</b>를 가르치면 지도 앱에서 가 본 마을과 집으로 날아갈 수 있어요! (날 루미가 기절했거나 보관함에 있으면 택시 3,000G)</div>`;
    n.onclick = () => this.toggle();
    root().appendChild(n); this.node = n;
  },
};

// ── 상점 (사기 + 작물/광석 즉시 팔기 + AI 일러스트 초상) ───────
interface ShopState {
  def: ShopDef;
  gold: number;
  tab: 'buy' | 'sell';
  onBuy: (itemId: string, qty: number) => void;
  onSell?: (slot: number, qty: number) => void;
  me?: () => PlayerState;
  keeper?: { sprite: string; portrait?: string; name: string };
}
const shopPortraitHtml = (k?: { sprite: string; portrait?: string; name: string }) => {
  if (!k) return '';
  const pid = k.portrait ?? k.sprite;
  const ill = illustHtml(pid);
  const fc = illustFrameColors(pid);
  if (ill) return `<div class="shop-ill shrink-0" style="--pc:${fc.base};--pc-d:${fc.dark};--pc-l:${fc.light}">${ill}</div>`;
  return `<div class="portrait shrink-0" style="width:84px;height:84px;background-image:url(assets/characters/${k.sprite}.png);background-size:${384 * 3}px auto;background-position:-${9 * 3}px -${8 * 3}px"></div>`;
};
const shop = {
  node: null as HTMLDivElement | null,
  st: null as ShopState | null,
  /** 상점 또는 작업대 창이 열려 있으면 true (둘 다 이동·도구를 막는 창) */
  get open() { return !!this.node || craft.open; },
  show(
    def: ShopDef,
    gold: number,
    onBuy: (itemId: string, qty: number) => void,
    keeper?: { sprite: string; portrait?: string; name: string },
    opts?: { me?: () => PlayerState; onSell?: (slot: number, qty: number) => void; tab?: 'buy' | 'sell'; title?: string; greeting?: string },
  ) {
    this.close();
    const patched: ShopDef = { ...def, name: opts?.title ?? def.name, greeting: opts?.greeting ?? def.greeting };
    this.st = { def: patched, gold, tab: opts?.tab ?? 'buy', onBuy, onSell: opts?.onSell, me: opts?.me, keeper };
    this.render();
  },
  render() {
    const st = this.st;
    if (!st) return;
    const { def, gold, tab, keeper } = st;
    const inv = st.me?.().inventory ?? [];
    const ownedIds = new Set(inv.map((s) => s.itemId).filter(Boolean) as string[]);
    const sellables = inv
      .map((s, idx) => ({ s, idx, d: s.itemId ? ITEMS[s.itemId] : null }))
      .filter((x): x is { s: InventorySlot; idx: number; d: NonNullable<typeof x.d> } => !!x.d && x.s.quantity > 0 && x.d.sellPrice > 0 && x.d.type !== 'tool' && x.d.type !== 'key');

    const buyRows = def.items.map((it) => {
      const d = ITEMS[it.itemId];
      if (!d) return '';
      const isTool = d.type === 'tool';
      const hasIt = isTool && ownedIds.has(d.id);
      return `<div class="flex items-center gap-3 bg-[#fff8ec]/75 border-2 border-[#d8b67c] px-2 py-1">
        <span class="px-icon shrink-0" style="${iconStyle(d.icon, 40)}"></span>
        <div class="flex-1 min-w-0">
          <div class="text-lg flex items-center gap-1.5"><span>${d.name}</span>${hasIt ? '<span class="text-[11px] px-1.5 py-0.5 rounded bg-[#dff4e4] text-[#2f7a3a] border border-[#8ac89a]">보유 중</span>' : ''}</div>
          <div class="text-xs text-[#8a5a32] truncate">${d.description}</div>
        </div>
        <div class="text-lg tabular-nums w-16 text-right">${it.price}G</div>
        ${isTool
          ? `<button data-buy="${it.itemId}" data-q="1" class="px-btn green text-sm !px-3 !py-1">${hasIt ? '추가 구매' : '구매'}</button>`
          : `<button data-buy="${it.itemId}" data-q="1" class="px-btn text-sm !px-3 !py-1">1개</button>
             <button data-buy="${it.itemId}" data-q="5" class="px-btn green text-sm !px-3 !py-1">5개</button>`}
      </div>`;
    }).join('');

    const sellRows = sellables.length
      ? sellables.map(({ s, idx, d }) => `<div class="flex items-center gap-3 bg-[#fff8ec]/75 border-2 border-[#d8b67c] px-2 py-1">
          <span class="px-icon shrink-0" style="${iconStyle(d.icon, 40)}"></span>
          <div class="flex-1 min-w-0">
            <div class="text-lg">${d.name} <span class="text-sm text-[#8a5a32]">×${s.quantity}</span></div>
            <div class="text-xs text-[#8a5a32]">개당 ${d.sellPrice}G · 전부 팔면 ${(d.sellPrice * s.quantity).toLocaleString()}G</div>
          </div>
          <button data-sell="${idx}" data-q="1" class="px-btn text-sm !px-3 !py-1">1개</button>
          <button data-sell="${idx}" data-q="${s.quantity}" class="px-btn green text-sm !px-3 !py-1">모두 팔기</button>
        </div>`).join('')
      : `<div class="text-center py-8 text-base text-[#8a5a32]">지금 팔 수 있는 작물·광석·물고기가 가방에 없어요.<br><span class="text-xs">농장 밭에서 작물을 수확하거나 바위터에서 광석을 캐 와 보세요!</span></div>`;

    const tabs = st.onSell
      ? `<div class="flex gap-2 mb-2">
          <button data-tab="buy" class="px-btn ${tab === 'buy' ? 'green' : ''} text-sm !py-1 !px-4 flex-1">🛒 물건 사기</button>
          <button data-tab="sell" class="px-btn ${tab === 'sell' ? 'green' : ''} text-sm !py-1 !px-4 flex-1">💰 작물 · 광석 팔기 (${sellables.length})</button>
        </div>`
      : '';

    const prevList = this.node?.querySelector<HTMLElement>('[data-shop-list]');
    const keepScroll = prevList && this.node?.dataset.tab === tab ? prevList.scrollTop : 0;
    const n = this.node ?? el('div', 'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(680px,95cqw)] pointer-events-auto toast-in');
    n.dataset.tab = tab;
    n.innerHTML = `<div class="px-panel">
      <div class="flex items-center gap-4 mb-3">
        ${shopPortraitHtml(keeper)}
        <div class="flex-1 min-w-0"><div class="text-2xl text-[#8a5a32]">${def.name}${keeper ? ` <span class="text-sm text-[#5e3620]">· ${keeper.name}</span>` : ''}</div><div class="text-sm leading-snug">${def.greeting}</div></div>
        <div class="flex items-center gap-1 bg-[#e6cb93] px-2 py-1 border-2 border-[#a8683a] shrink-0"><span class="px-icon" style="${iconStyle('gold', 24)}"></span><span data-s="gold" class="text-xl">${gold.toLocaleString()}G</span></div>
      </div>
      ${tabs}
      <div data-shop-list class="flex flex-col gap-2 max-h-[45cqh] overflow-y-auto pr-1">${tab === 'buy' ? buyRows : sellRows}</div>
      <div class="mt-3 flex justify-between items-center text-sm text-[#8a5a32]"><span>영업시간 ${String(def.open).replace(/(\d+)(\d\d)$/, '$1:$2')} ~ ${String(def.close).replace(/(\d+)(\d\d)$/, '$1:$2')}</span><button data-close class="px-btn text-base !py-1">닫기 (Esc)</button></div>
    </div>`;
    n.querySelectorAll<HTMLButtonElement>('[data-tab]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); sfx.play('tap'); st.tab = b.dataset.tab as 'buy' | 'sell'; this.render(); }; });
    n.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); st.onBuy(b.dataset.buy!, Number(b.dataset.q)); }; });
    n.querySelectorAll<HTMLButtonElement>('[data-sell]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); st.onSell?.(Number(b.dataset.sell), Number(b.dataset.q)); }; });
    n.querySelector<HTMLButtonElement>('[data-close]')!.onclick = () => this.close();
    if (!this.node) { root().appendChild(n); this.node = n; }
    const nextList = n.querySelector<HTMLElement>('[data-shop-list]');
    if (nextList && keepScroll) nextList.scrollTop = keepScroll;
  },
  gold(g: number) { if (this.st) this.st.gold = g; const e = this.node?.querySelector('[data-s=gold]'); if (e) e.textContent = `${g.toLocaleString()}G`; },
  refresh() { if (this.node && this.st) this.render(); },
  close() { this.node?.remove(); this.node = null; this.st = null; craft.close(); },
};


// ── 작업대 제작 · 부엌/모닥불 요리 ─────────────────────────────────────────
interface CraftArgs { title: string; sub: string; me: () => PlayerState; onCraft: (id: string, times: number) => void; keeper?: { sprite: string; portrait?: string; name: string }; teacher?: string; station?: 'workbench' | 'kitchen'; icon?: string }
const craft = {
  node: null as HTMLDivElement | null,
  args: null as CraftArgs | null,
  get open(): boolean { return !!this.node; },
  show(a: CraftArgs) { this.close(); this.args = a; this.render(); },
  refresh() { if (this.node) this.render(); },
  render() {
    const a = this.args!; const me = a.me();
    const isKitchen = a.station === 'kitchen';
    const have = (id: string) => me.inventory.reduce((n, s) => n + (s.itemId === id ? s.quantity : 0), 0);
    const list = Object.values(RECIPES)
      .filter((r) => (isKitchen ? r.station === 'kitchen' : r.station !== 'kitchen'))
      .sort((x, y) => Number(!!y.starter) - Number(!!x.starter) || (x.badges ?? 0) - (y.badges ?? 0))
      .filter((r) => !a.teacher || r.teacher === a.teacher || me.recipes.includes(r.id));
    const rows = list.map((r) => {
      const out = ITEMS[r.out]; const known = me.recipes.includes(r.id) || (!!r.autoUnlockByBadge && me.badges.length >= (r.badges ?? 0));
      const mats = Object.entries(r.in).map(([id, n]) => { const h = have(id); return `<span class="inline-flex items-center gap-0.5 ${h >= n ? '' : 'text-[#c8453c]'}"><span class="px-icon" style="${iconStyle(ITEMS[id].icon, 20)}"></span>${ITEMS[id].name} ${h}/${n}</span>`; }).join(' ');
      const can = known && Object.entries(r.in).every(([id, n]) => have(id) >= n);
      const lock = r.autoUnlockByBadge
        ? `배지 ${r.badges ?? 0}개 달성 시 자동 해금`
        : r.teacher ? `${NPCS[r.teacher]?.name ?? '공방'}에게 배우기 · 배지 ${r.badges ?? 0}개 필요` : '';
      const foodTag = known && out.food ? `<span class="text-xs text-[#2d7a44] ml-1.5">🍚+${out.food}${out.partyHeal ? ` · 💚+${out.partyHeal}` : ''}</span>` : '';
      return `<div class="flex items-center gap-3 border-2 px-2 py-1 ${known ? 'bg-[#fff8ec]/70 border-[#d8b67c]' : 'bg-[#e8dcc4]/60 border-[#c8b08a] opacity-80'}">
        <span class="px-icon shrink-0" style="${iconStyle(out.icon, 40)}${known ? '' : ';filter:grayscale(1) brightness(.7)'}"></span>
        <div class="flex-1 min-w-0"><div class="text-lg">${known ? out.name : '???'} ${r.qty > 1 ? `<span class="text-sm">×${r.qty}</span>` : ''}${foodTag}</div>
          <div class="text-xs text-[#5a3a22] flex flex-wrap gap-x-2">${known ? mats : `🔒 ${lock}`}</div></div>
        ${known ? `<button data-c="${r.id}" data-t="1" class="px-btn ${can ? 'green' : ''} text-sm !px-3 !py-1" ${can ? '' : 'disabled style="opacity:.5"'}>${isKitchen ? '요리하기' : '만들기'}</button>
        <button data-c="${r.id}" data-t="5" class="px-btn text-sm !px-3 !py-1" ${Object.entries(r.in).every(([id, n]) => have(id) >= n * 5) ? '' : 'disabled style="opacity:.5"'}>×5</button>` : ''}
      </div>`;
    }).join('');
    const prevCraftList = this.node?.querySelector<HTMLElement>('[data-craft-list]');
    const keepCraftScroll = prevCraftList ? prevCraftList.scrollTop : 0;
    const n = this.node ?? el('div', 'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(680px,94cqw)] pointer-events-auto toast-in');
    n.innerHTML = `<div class="px-panel">
      <div class="flex items-center gap-4 mb-3">
        ${a.keeper ? shopPortraitHtml(a.keeper) : `<span class="px-icon shrink-0" style="${iconStyle(a.icon ?? (isKitchen ? 'food_bowl' : 'craft'), 64)}"></span>`}
        <div class="flex-1"><div class="text-2xl text-[#8a5a32]">${a.title}</div><div class="text-base">${a.sub}</div></div>
      </div>
      <div data-craft-list class="flex flex-col gap-2 max-h-[52cqh] overflow-y-auto pr-1">${rows}</div>
      <div class="mt-3 flex justify-between items-center text-sm text-[#8a5a32]"><span>${isKitchen ? '특산 작물과 물고기로 든든한 도시락을 만들어요' : '재료는 농사 · 채집 · 채광으로 모아요'}</span><button data-close class="px-btn text-base !py-1">닫기 (Esc)</button></div>
    </div>`;
    n.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); if (b.disabled) return; a.onCraft(b.dataset.c!, Number(b.dataset.t)); }; });
    n.querySelector<HTMLButtonElement>('[data-close]')!.onclick = () => this.close();
    if (!this.node) { root().appendChild(n); this.node = n; }
    const nextCraftList = n.querySelector<HTMLElement>('[data-craft-list]');
    if (nextCraftList && keepCraftScroll) nextCraftList.scrollTop = keepCraftScroll;
  },
  close() { this.node?.remove(); this.node = null; this.args = null; },
};

// ── 접속자 목록 (멀티플레이) ────────────────────────────
const roster = {
  node: null as HTMLDivElement | null, collapsed: false,
  mount() {
    if (this.node) return;
    this.node = el('div', 'ui-roster absolute right-3 top-[178px] min-w-[190px] px-3 py-2 bg-[#3b2414]/80 text-[#fff8ec] text-sm pointer-events-auto cursor-pointer');
    this.node.onclick = () => { this.collapsed = !this.collapsed; this.node!.querySelector('[data-r=list]')?.classList.toggle('hidden', this.collapsed); };
    root().appendChild(this.node);
  },
  unmount() {
    this.node?.remove();
    this.node = null;
  },
  render(players: { id: string; name: string; where: string; me?: boolean }[]) {
    if (!this.node) return;
    this.node.innerHTML = `<div class="flex justify-between gap-3"><span class="text-[#ffe58a]">접속 중 ${players.length}명</span><span class="opacity-60">L</span></div>
      <div data-r="list" class="mt-1 flex flex-col gap-0.5 ${this.collapsed ? 'hidden' : ''}">${players.map((p) =>
        `<div class="flex justify-between gap-3"><span>${p.me ? '★ ' : ''}${p.name.replace(/</g, '&lt;')}</span><span class="opacity-75">${p.where.replace(/</g, '&lt;')}</span></div>`).join('')}</div>`;
  },
  toggle() { this.node?.click(); },
};

// ── 지역 이름 배너 ─────────────────────────────────────
const banner = {
  show(title: string, sub = '') {
    const n = el('div', 'absolute left-1/2 top-[18%] -translate-x-1/2 flex flex-col items-center transition-all duration-700 opacity-0');
    n.innerHTML = `<div class="text-4xl text-[#ffe58a] px-outline tracking-widest">${title}</div>${sub ? `<div class="text-base text-[#fff8ec] px-outline mt-1">${sub}</div>` : ''}`;
    root().appendChild(n);
    requestAnimationFrame(() => { n.style.opacity = '1'; n.style.transform = 'translate(-50%, -6px)'; });
    setTimeout(() => { n.style.opacity = '0'; setTimeout(() => n.remove(), 800); }, 2600);
  },
};

// ── 스타터 선택 ────────────────────────────────────────
const typeChip = (t: string) => `<span class="px-2 text-xs text-white" style="background:${TYPE_COLORS[t as keyof typeof TYPE_COLORS] ?? '#888'}">${typeName(t)}</span>`;
const HELP_TEXT: Record<string, string> = { farm: '농사 도우미: 아침마다 작물에 물을 줘요', fish: '낚시 도우미: 희귀 물고기↑, 물뿌리개 에너지 0', mine: '채광 도우미: 광석 +1, 곡괭이 에너지 절약', forage: '채집 도우미: 채집물 2배', energy: '응원단: 도구 에너지 -1', exp: '배움 도우미: 경험치 +25%' };
const starter = {
  show(ids: string[], onPick: (id: string) => void, sub = '한별 박사: "셋 다 좋은 아이들이라네. 마음이 가는 아이를 데려가게!"') {
    const n = el('div', 'fixed inset-0 z-30 flex items-center justify-center bg-[#0b0d18]/60 pointer-events-auto toast-in');
    n.innerHTML = `<div class="px-panel w-[min(900px,96cqw)]">
      <div class="text-center text-2xl text-[#8a5a32] mb-1">함께할 파트너 루미를 골라 주세요</div>
      <div class="text-center text-sm mb-4">${sub}</div>
      <div class="grid grid-cols-3 gap-4">${ids.map((id) => { const sp = SPECIES[id]; return `
        <button data-id="${id}" class="group flex flex-col items-center gap-2 p-3 bg-[#fff8ec] border-4 border-[#d8b67c] hover:border-[#e0a43a] hover:-translate-y-1 transition-all">
          <span class="lumi-icon xl " style="background-image:url(assets/lumi/${id}.png)"></span>
          <span class="text-2xl">${sp.name}</span>
          <span class="flex gap-2 items-center">${typeChip(sp.type)}<span class="text-xs text-[#8a5a32]">${sp.kind}</span></span>
          <span class="text-xs leading-snug text-left min-h-[48px]">${sp.description}</span>
          <span class="grid grid-cols-4 gap-1 text-[11px] w-full text-center">${(['hp', 'atk', 'def', 'spd'] as const).map((k) => `<span class="bg-[#efe3c4] py-0.5">${{ hp: '체력', atk: '공격', def: '방어', spd: '속도' }[k]}<br><b>${sp.base[k]}</b></span>`).join('')}</span>
          <span class="text-xs text-[#2f7a3a]">${HELP_TEXT[sp.helps]}</span>
        </button>`; }).join('')}</div>
      <div class="text-center text-xs mt-3 text-[#8a5a32]">상성: 풀 ▶ 물 ▶ 불 ▶ 풀</div></div>`;
    n.querySelectorAll<HTMLButtonElement>('[data-id]').forEach((b) => { b.onmouseenter = () => sfx.play('blip'); b.onclick = () => { n.remove(); onPick(b.dataset.id!); }; });
    root().appendChild(n);
  },
};

// ── 파티 / 도감 패널 (P) ──────────────────────────────
const party = {
  node: null as HTMLDivElement | null,
  get open() { return !!this.node; },
  toggle(p: PlayerState, onPartner: (i: number) => void) { if (this.node) this.close(); else this.show(p, onPartner); },
  show(p: PlayerState, onPartner: (i: number) => void) {
    this.close();
    const statsOf = (c: CreatureInst) => { const b = SPECIES[c.species].base, L = c.level; return { maxHp: Math.floor((b.hp * 2 * L) / 100) + L + 10 }; };
    const n = el('div', 'absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[min(760px,96cqw)] pointer-events-auto toast-in');
    n.innerHTML = `<div class="px-panel">
      <div class="flex items-center justify-between mb-2"><span class="text-2xl text-[#8a5a32]">나의 루미</span>
        <span class="text-sm">도감: 본 루미 ${p.seen.length} · 잡은 루미 ${p.caught.length} / ${Object.keys(SPECIES).length}</span></div>
      ${p.party.length ? '' : '<div class="text-center py-6">아직 파트너가 없어요. 별빛 마을 <b>마을회관</b>의 오 이장님을 찾아가 보세요!</div>'}
      <div class="grid grid-cols-2 gap-2">${p.party.map((c, i) => { const sp = SPECIES[c.species], max = statsOf(c).maxHp, r = c.hp / max; return `
        <div class="flex items-center gap-2 p-2 bg-[#fff8ec] border-2 ${i === 0 ? 'border-[#e0a43a]' : 'border-[#d8b67c]'}">
          <span class="lumi-icon lg" style="background-image:url(assets/lumi/${c.species}.png);width:64px;height:64px;background-size:384px 64px"></span>
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2"><span class="text-lg">${i === 0 ? '★ ' : ''}${sp.name}</span>${typeChip(sp.type)}<span class="ml-auto">Lv.${c.level}</span></div>
            <div class="h-2.5 bg-[#3b2414] mt-1"><div class="h-full" style="width:${r * 100}%;background:${r > 0.5 ? '#5fc04a' : r > 0.2 ? '#f0c84a' : '#e0473b'}"></div></div>
            <div class="flex justify-between text-xs mt-0.5"><span>${c.hp}/${max}</span><span class="text-[#8a5a32]">${HELP_TEXT[sp.helps].split(':')[0]}</span></div>
            ${i > 0 ? `<button data-partner="${i}" class="px-btn text-xs !px-2 !py-0.5 mt-1">파트너로 함께 걷기</button>` : '<div class="text-xs text-[#2f7a3a] mt-1">함께 걷는 중 · ' + HELP_TEXT[sp.helps].split(': ')[1] + '</div>'}
          </div></div>`; }).join('')}</div>
      <div class="flex flex-wrap gap-3 items-center mt-3 text-sm">
        <span>가방:</span>${Object.entries(p.bag).filter(([, q]) => q > 0).map(([id, q]) => `<span class="flex items-center gap-1"><span class="px-icon" style="${iconStyle(ITEMS[id].icon, 24)}"></span>${ITEMS[id].name} ×${q}</span>`).join('') || '<span class="opacity-60">비어 있음</span>'}
        <span class="ml-auto">배지:</span>${p.badges.map((b) => `<span class="px-icon" title="${ITEMS[b].name}" style="${iconStyle(ITEMS[b].icon, 28)}"></span>`).join('') || '<span class="opacity-60">없음</span>'}
      </div>
      <div class="text-right text-xs mt-2 text-[#8a5a32]">P 또는 Esc 로 닫기 · 보관함 ${p.box.length}마리</div></div>`;
    n.querySelectorAll<HTMLButtonElement>('[data-partner]').forEach((b) => { b.onclick = () => { onPartner(Number(b.dataset.partner)); this.close(); }; });
    root().appendChild(n); this.node = n;
  },
  close() { this.node?.remove(); this.node = null; },
};

// ── 낚시 찌 표시 ──────────────────────────────────────
const fishing = {
  node: null as HTMLDivElement | null,
  show(text: string) { if (!this.node) { this.node = el('div', 'absolute left-1/2 top-[30%] -translate-x-1/2 text-5xl px-outline text-[#ffe58a] transition-transform'); root().appendChild(this.node); } this.node.textContent = text; this.node.style.transform = 'translate(-50%,0) scale(1.2)'; setTimeout(() => { if (this.node) this.node.style.transform = 'translate(-50%,0) scale(1)'; }, 120); },
  hide() { this.node?.remove(); this.node = null; },
};

// ── 일시정지 메뉴 (Esc) ────────────────────────────────
const menu = {
  node: null as HTMLDivElement | null,
  get open() { return !!this.node; },
  show(o: { storage: string; canSave: boolean; onSave: () => void; onReset: () => void; onTitle: () => void }) {
    this.close();
    sfx.play('menu');
    const n = el('div', 'fixed inset-0 z-40 flex items-center justify-center bg-[#0b0d18]/55 pointer-events-auto toast-in');
    const render = (confirm = false) => {
      n.innerHTML = `<div class="px-panel w-[min(380px,92cqw)] flex flex-col gap-3 items-stretch">
        <div class="text-center text-2xl text-[#8a5a32]">일시정지</div>
        <div class="text-center text-xs text-[#8a5a32]">저장: ${o.storage}</div>
        ${confirm ? `<div class="text-center text-base">정말 처음부터 다시 시작할까요?<br><span class="text-sm text-[#c8453c]">캐릭터 · 가방 · 루미 · 농장이 모두 지워져요.</span></div>
          <button data-a="yes" class="px-btn text-lg" style="background:linear-gradient(#e8705a,#c8453c)">네, 초기화할게요</button>
          <button data-a="no" class="px-btn green text-lg">아니요</button>` : `
          <button data-a="resume" class="px-btn green text-lg">계속하기</button>
          ${o.canSave ? '<button data-a="save" class="px-btn text-lg">지금 저장하기</button>' : ''}
          <button data-a="sound" class="px-btn text-lg">효과음: ${sfx.muted ? '끔 🔇' : '켬 🔊'}</button>
          <div class="flex items-center gap-2 px-1 text-sm text-[#5e3620]">
            <span class="w-24 shrink-0">효과음 볼륨</span>
            <input data-vol="sfx" type="range" min="0" max="100" value="${Math.round(sfx.volume * 100)}" class="flex-1 accent-[#4e8c3e]" />
            <span data-vollbl="sfx" class="w-10 text-right tabular-nums">${Math.round(sfx.volume * 100)}%</span>
          </div>
          <button data-a="music" class="px-btn text-lg">배경음악: ${music.on ? '켬 🎵' : '끔 🔇'}</button>
          <div class="flex items-center gap-2 px-1 text-sm text-[#5e3620]">
            <span class="w-24 shrink-0">배경음 볼륨</span>
            <input data-vol="music" type="range" min="0" max="100" value="${Math.round(music.volume * 100)}" class="flex-1 accent-[#4e8c3e]" />
            <span data-vollbl="music" class="w-10 text-right tabular-nums">${Math.round(music.volume * 100)}%</span>
          </div>
          <button data-a="reset" class="px-btn text-lg" style="background:linear-gradient(#e8705a,#c8453c)">저장 초기화</button>
          <button data-a="title" class="px-btn text-base !py-1.5">타이틀로</button>`}
      </div>`;
      const on = (k: string, f: () => void) => { const b = n.querySelector<HTMLButtonElement>(`[data-a=${k}]`); if (b) b.onclick = () => { sfx.play('blip'); f(); }; };
      on('resume', () => this.close()); on('save', () => { o.onSave(); this.close(); });
      on('sound', () => { sfx.setMuted(!sfx.muted); render(); }); on('music', () => { music.setOn(!music.on); render(); }); on('jazz', () => { const nx = !music.jazz; music.setJazz(nx); if (nx && !music.on) music.setOn(true); render(); }); on('reset', () => render(true));
      on('no', () => render()); on('yes', () => { this.close(); o.onReset(); }); on('title', () => { this.close(); o.onTitle(); });
      n.querySelectorAll<HTMLInputElement>('[data-vol]').forEach((inp) => {
        inp.addEventListener('input', () => {
          const v = Number(inp.value) / 100;
          const k = inp.dataset.vol;
          if (k === 'sfx') sfx.setVolume(v);
          else if (k === 'music') music.setVolume(v);
          const lbl = n.querySelector<HTMLElement>(`[data-vollbl="${k}"]`);
          if (lbl) lbl.textContent = `${Math.round(v * 100)}%`;
        });
      });
    };
    render();
    root().appendChild(n); this.node = n;
  },
  close() { this.node?.remove(); this.node = null; },
};

// ── 오카리나 연출 (안개 · 별 · 하얀 빛) ─────────────────
const mythFx = () => {
  const n = el('div', 'fixed inset-0 z-50 pointer-events-none myth-fx');
  n.innerHTML = '<div class="myth-sky"></div><div class="myth-fog a"></div><div class="myth-fog b"></div><div class="myth-stars"></div><div class="myth-flash"></div>';
  root().appendChild(n);
  requestAnimationFrame(() => n.classList.add('on'));
  return {
    fog: () => n.classList.add('fog'),
    flash: () => n.classList.add('flash'),
    done: () => { n.classList.add('out'); setTimeout(() => n.remove(), 900); },
  };
};

// ── 정기선 (항구 ↔ 섬) ────────────────────────────────
const ferry = (dest: string) => new Promise<void>((resolve) => {
  const n = el('div', 'fixed inset-0 z-50 pointer-events-auto ferry-fx');
  n.innerHTML = `<div class="ferry-sea"></div><div class="ferry-boat">⛴️</div><div class="ferry-text">⛵ 정기선 출항!<span>${dest}(으)로 가는 중…</span></div>`;
  root().appendChild(n);
  sfx.play('horn'); setTimeout(() => sfx.play('waves'), 600);
  setTimeout(() => { n.classList.add('out'); setTimeout(() => { n.remove(); }, 500); resolve(); }, 2600);
});

// ── 구글 연동 진행도 선택 모달 ─────────────────────────
export interface SaveSummaryView {
  name: string;
  mapName: string;
  badges: number;
  gold: number;
  caught: number;
  partyCount: number;
  topLevel: number;
}
const savePicker = {
  node: null as HTMLDivElement | null,
  show(local: SaveSummaryView, cloud: SaveSummaryView, accountLabel: string): Promise<'local' | 'cloud' | 'cancel'> {
    this.close();
    return new Promise((resolve) => {
      const n = el('div', 'fixed inset-0 z-50 flex items-center justify-center bg-black/60 pointer-events-auto p-3');
      const card = (tag: string, badgeBg: string, s: SaveSummaryView) => `
        <div class="flex-1 bg-[#fdf4df] border-2 border-[#a8683a] p-3 flex flex-col gap-1.5 text-left">
          <div class="inline-block self-start px-2 py-0.5 text-xs font-bold text-white rounded" style="background:${badgeBg}">${tag}</div>
          <div class="text-lg font-bold text-[#3b2414]">${s.name}</div>
          <div class="text-xs text-[#6b4423] leading-relaxed">
            📍 위치: <b>${s.mapName}</b><br/>
            🏅 배지: <b>${s.badges}개</b> · 📖 도감: <b>${s.caught}종</b><br/>
            🐾 파티: <b>${s.partyCount}마리</b>${s.topLevel > 0 ? ` (최고 Lv.${s.topLevel})` : ''}<br/>
            💰 골드: <b>${s.gold.toLocaleString()}G</b>
          </div>
        </div>`;
      n.innerHTML = `<div class="px-panel w-[min(600px,95cqw)] text-center flex flex-col gap-3">
        <div class="text-xl font-bold text-[#3b2414]">🔗 구글 계정에 기존 진행상황이 있어요!</div>
        <div class="text-xs text-[#6b4423]"><b>${accountLabel}</b> 계정에 이미 저장된 모험 기록이 있습니다.<br/>어느 진행상황으로 계속할지 선택해 주세요.</div>
        <div class="flex flex-col sm:flex-row gap-3">
          ${card('📱 현재 게스트 진행도', '#2f7a4a', local)}
          ${card('☁️ 구글 계정 기존 진행도', '#3b6ea5', cloud)}
        </div>
        <div class="flex flex-col sm:flex-row gap-2 justify-center mt-1">
          <button data-sp="local" class="px-btn green text-sm flex-1">현재 게스트 진행도로 저장</button>
          <button data-sp="cloud" class="px-btn text-sm flex-1">구글 계정 진행도 불러오기</button>
        </div>
        <button data-sp="cancel" class="px-btn text-xs opacity-80 self-center !py-1 !px-4">취소 (게스트 유지)</button>
      </div>`;
      const finish = (choice: 'local' | 'cloud' | 'cancel') => {
        sfx.play(choice === 'cancel' ? 'tap' : 'confirm');
        this.close();
        resolve(choice);
      };
      n.querySelector<HTMLButtonElement>('[data-sp=local]')!.onclick = () => finish('local');
      n.querySelector<HTMLButtonElement>('[data-sp=cloud]')!.onclick = () => finish('cloud');
      n.querySelector<HTMLButtonElement>('[data-sp=cancel]')!.onclick = () => finish('cancel');
      root().appendChild(n);
      this.node = n;
    });
  },
  close() { this.node?.remove(); this.node = null; },
};

let mounted = false;
export const ui = {
  confirm: confirmBox,
  savePicker,
  creator, emoteWheel, mailbox, invitePrompt, menu, mythFx, ferry,
  loading, title, hud, hotbar, dialogue, toast, hint, transition, chat, help, shop, craft, roster, banner, starter, party, fishing,
  mountGame() { if (mounted) return; mounted = true; hud.mount(); hotbar.mount(); toast.mount(); hint.mount(); chat.mount(); },
};
