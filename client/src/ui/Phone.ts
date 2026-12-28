// 휴대폰 (R · 지도는 M): 화면 오른쪽에 뜨는 루미폰. 지도 · 나의 루미 · 가방 · 도감 · 제작 노트 · 배지 · 친구 · 설정 · 도움말을 모두 여기서.
//   - 폰이 열려 있어도 걸어 다닐 수 있음 (지도만 가로 화면으로 넓어짐)
//   - Esc: 앱 → 홈 → 닫기 / M: 열기·닫기 / P: 나의 루미 / H: 도움말
import { BM_ALL_TOTAL_KRW, BM_CASH_PACK_MAP, BM_CASH_PACKS, BM_PRODUCT_MAP, BM_PRODUCTS, CHAT_BUBBLES, STARTER_LUMI_IDS, STARTER_LUMI_SET, UI_THEMES, formatCash, formatKrw, formatUsd, isBmUnlocked, remainingBmCostKrw, type BmCashPack, type BmCategory, type BmProduct } from '@shared/bmShop';
import { subQuestTracker } from './SubQuestTracker';
import { fullscreenSupported, isFullscreen, toggleFullscreen } from './Fullscreen';
import { gfx, setGfx } from '../three/PostFx';
import { renderAdminProgress } from './AdminStatus';
import { openAdminStoryPage } from './AdminStoryPage';
import { openAdminBreedPage } from './AdminBreedPage';
import { openAdminBgmPage } from './AdminBgmPage';
import { openAdminSpawnDex } from './AdminSpawnDex';
import { DEX_ORDER, ITEMS, RECIPES, REGION_MAPS, SKILLS, SPECIES, NPCS, TYPE_COLORS } from '@shared/data';
import { MAX_LEVEL, stats } from '@shared/sim/Battle';
import { formatBanUntil, formatMuteRemaining } from '@shared/sim/antiCheat';
import { lifeDexSummary } from '@shared/sim/lifeDex';
import { FLY_MOVE, MAIL_FEE, TAXI_FARE, flyerIndex, mailSeedCatalog } from '@shared/sim/adventure';
import { LEGEND_QUESTS, lqDone, lqProgress, lqUnlocked } from '@shared/sim/legendQuest';
import { TOWN_STORIES, townDoneFlag, townStoryProgress } from '@shared/sim/townStory';
import { SOLARIS_SIDE_QUESTS, isSolarisQuestDone, solarisSideProgress } from '@shared/sim/solarisSideStory';
import { lqLoc, lqNeedLoc, lqTimeLoc } from '../i18n/legendQuests';
import { getStoryGuide, shortMapName } from '@shared/storyGuide';
import { MAP_META, type ActionIntent, type CreatureInst, type MapId, type MapMeta, type PlayerState, type StatKey, type WorldTime } from '@shared/types';
import type { FriendReqEntry, FriendView } from '@shared/protocol';
import { activePartyPassives, lumiPassive } from '@shared/sim/partyPassives';
import { NATURES } from '@shared/sim/lumiRpg';
import { sfx } from '../audio/Sfx';
import { music } from '../audio/Music';
import { renderLifeDexApp, type LifeDexSubTab } from './LifeDexView';
import { renderLumiDetailView, type LumiDetailTab } from './LumiDetailView';
import { lumiCoordBadgeHtml, lumiSheetUrl } from './LumiCoord';
import { lookPortrait } from './Social';
import { ads } from './Ads';
import { stopStyleStudio, styleStudioHtml, wireStyleStudio } from './StyleStudio';
import { iconStyle, formatTime } from './UI';
import { LANGS, getLang, setLang, t, typeName } from '../i18n';
import type { AdminCmd } from '@shared/protocol';
import type { AdminReply } from '../net/Authority';
import type { PgSystemTestResult } from '../net/bmApi';

export type PhoneApp = 'home' | 'messages' | 'journal' | 'map' | 'party' | 'bag' | 'dex' | 'shop' | 'recipes' | 'badges' | 'friends' | 'settings' | 'help' | 'bug' | 'admin';

export interface PhoneCtx {
  me(): PlayerState;
  time(): WorldTime;
  /** 지도에서 표시할 현재 위치 (실내면 건물이 있는 바깥 맵) + 친구 농장 표시 */
  here(): { id: string; owner: string };
  mapUnlocked(): boolean;
  roster(): { id: string; name: string; where: string; me?: boolean }[];
  online(): boolean;
  isGuest?(): boolean;
  linkGoogle?(): Promise<void>;
  storage(): string;
  canSave(): boolean;
  setPartner(index: number): void;
  partySwap?(a: number, b: number): void;
  boxSwap?(partyIndex: number, boxIndex: number): Promise<boolean>;
  boxDeposit?(partyIndex: number): Promise<boolean>;
  boxWithdraw?(boxIndex: number): Promise<boolean>;
  boxRelease?(boxIndex: number): Promise<boolean>;
  useBagItem?(itemId: string, partyIndex: number): Promise<boolean>;
  /** 아이템 창고 넣기/빼기 · 우편 씨앗 주문 */
  adventure?(a: Extract<ActionIntent, { kind: 'store' | 'unstore' | 'mailOrder' }>): Promise<boolean>;
  fastTravel?(to: MapId, taxi?: boolean): Promise<boolean>;
  escapeCave?(): Promise<boolean>;
  inCave?(): boolean;
  /** 체육관 안인가 (퍼즐에 막혔을 때 입구로 돌아가기 버튼) */
  inGym?(): boolean;
  gymEntrance?(): Promise<boolean>;
  save(): void;
  reset(): void;
  toTitle(): void;
  /** 손에 든 가방 칸 */
  held(): number;
  /** 가방 칸을 눌렀을 때 할 수 있는 일 */
  bagActions(slot: number): { label: string; run: () => void; primary?: boolean }[];
  /** 버그·유저 신고 · 관리자 (서버가 확인한 관리자만 화면에 나옴 — 실제 권한 검사는 서버) */
  report(text: string, extra?: { kind?: 'bug' | 'user'; targetUid?: string; targetName?: string }): boolean;
  markNoticesRead?(): void;
  friends?(): FriendView[];
  friendRequests?(): FriendReqEntry[];
  replyFriend?(fromUid: string, accept: boolean): void;
  removeFriend?(uid: string): void;
  fetchFriends?(): void;
  isAdmin(): boolean;
  admin(cmd: AdminCmd): Promise<AdminReply>;
  /** 캐쉬 충전 외부 PG 이동 · 캐쉬로 상점 상품 구매 · 코스메틱 적용 · 어드민 PG 점검 */
  buyCashPack?(pack: BmCashPack): void;
  buyBm?(product: BmProduct): Promise<boolean>;
  /** 스타일 공방: 미보유 유료 파츠 묶음 캐쉬 구매 */
  buyStyleSet?(products: BmProduct[]): Promise<boolean>;
  equipBm?(category: BmCategory, itemId: string): void;
  previewBm?(category: BmCategory | '', itemId: string): void;
  changeName?(newName: string): Promise<{ ok: boolean; name?: string; error?: string }>;
  useCandy?(partyIndex: number, candyId?: 'star_candy' | 'astral_candy'): Promise<boolean>;
  buyAllBmCash?(): Promise<{ ok: boolean; error?: string; boughtCount?: number }>;
  testPgSystem?(): Promise<PgSystemTestResult>;
  claimDexMilestone?(milestoneId: string): Promise<boolean>;
  trainLumi?(where: 'party' | 'box', index: number, itemId: string, targetStat?: StatKey): Promise<boolean>;
  equipHeldItem?(where: 'party' | 'box', index: number, itemId: string): Promise<boolean>;
  learnLumiMove?(where: 'party' | 'box', index: number, moveId: string, replaceSlot?: number): Promise<boolean>;
  openChampionsHub?(tab?: 'raid' | 'tower' | 'breed' | 'quest' | 'festival'): void;
  giftLumi?(targetUid: string, where: 'party' | 'box', index: number): void;
}

const APPS: { id: Exclude<PhoneApp, 'home'>; name: string; bg: string; glyph: () => string }[] = [
  { id: 'messages', name: '메시지', bg: 'linear-gradient(160deg,#ff8080,#c82838)', glyph: () => '<span class="ph-emoji">📨</span>' },
  { id: 'journal', name: '모험 수첩', bg: 'linear-gradient(160deg,#7ec89a,#2d7a54)', glyph: () => '<span class="ph-emoji">🧭</span>' },
  { id: 'map', name: '지도', bg: 'linear-gradient(160deg,#6fc3e8,#2f7ab8)', glyph: () => '<span class="ph-emoji">🗺️</span>' },
  { id: 'party', name: '나의 루미', bg: 'linear-gradient(160deg,#ffd27a,#e8892e)', glyph: () => `<span class="px-icon" style="${iconStyle('lumi', 40)}"></span>` },
  { id: 'bag', name: '가방', bg: 'linear-gradient(160deg,#e8a86a,#a8683a)', glyph: () => `<span class="px-icon" style="${iconStyle('lumi_ball', 40)}"></span>` },
  { id: 'dex', name: '도감', bg: 'linear-gradient(160deg,#f2706a,#b83a3a)', glyph: () => '<span class="ph-emoji">📖</span>' },
  { id: 'shop', name: '상점', bg: 'linear-gradient(160deg,#ffe066,#d4881c)', glyph: () => '<span class="ph-emoji">💳</span>' },
  { id: 'recipes', name: '제작 노트', bg: 'linear-gradient(160deg,#9ad27a,#3f8a3e)', glyph: () => `<span class="px-icon" style="${iconStyle('potion', 40)}"></span>` },
  { id: 'badges', name: '배지', bg: 'linear-gradient(160deg,#c8a8ff,#6a4ab8)', glyph: () => `<span class="px-icon" style="${iconStyle('badge_star', 40)}"></span>` },
  { id: 'friends', name: '친구', bg: 'linear-gradient(160deg,#ffb0c8,#d0547a)', glyph: () => `<span class="px-icon" style="${iconStyle('heart', 40)}"></span>` },
  { id: 'settings', name: '설정', bg: 'linear-gradient(160deg,#c8d0dc,#6a7486)', glyph: () => '<span class="ph-emoji">⚙️</span>' },
  { id: 'help', name: '도움말', bg: 'linear-gradient(160deg,#fff0a8,#d8b03a)', glyph: () => '<span class="ph-emoji">❔</span>' },
  { id: 'bug', name: '신고하기', bg: 'linear-gradient(160deg,#ffb27a,#d8573a)', glyph: () => '<span class="ph-emoji">🚨</span>' },
];
const ADMIN_APP = { id: 'admin' as const, name: '관리자', bg: 'linear-gradient(160deg,#4a4a5a,#14141c)', glyph: () => '<span class="ph-emoji">🛡️</span>' };
const TITLE: Record<PhoneApp, string> = { home: '', messages: '메시지 · 벌금 고지서', journal: '모험 수첩', map: '루미나 지방 지도', party: '나의 루미 · PC 보관함', bag: '가방', dex: '도감 (루미 · 생활)', shop: '캐쉬 상점', recipes: '제작 · 요리 노트', badges: '배지 케이스', friends: '친구', settings: '설정', help: '도움말', bug: '유저 · 버그 신고', admin: '관리자 (admin)' };

/** 도장 순서 */
const BADGES: [string, string, string, string][] = [
  ['badge_wind', '바람골 마을', '세나', '바람'], ['badge_water', '물결항', '파도', '물'], ['badge_leaf', '단풍골', '단비', '풀'], ['badge_earth', '쇳불 도시', '무쇠', '땅'],
  ['badge_flame', '잿빛 마을', '화련', '불'], ['badge_light', '빛누리 시티', '샛별', '빛'], ['badge_normal', '서리 마을', '설아', '노말'], ['badge_star', '별마루 마을', '천문', '혼합'],
];
/** 솔라리스 군도 성좌 시련 인장 6종 */
const SOLARIS_SEALS: [string, string, string, string][] = [
  ['seal_coral', '에메랄드 산호항', '코랄', '물·요정'], ['seal_sakura', '벚빛 하나비 마을', '카에데', '풀·바람'],
  ['seal_crystal', '자수정 시티', '크롬', '땅·강철'], ['seal_solar', '황금 사원 오아시스', '라미아', '불·격투'],
  ['seal_aurora', '오로라 빙하 마을', '노르드', '얼음·전기'], ['seal_sky', '천공 관측소', '아스트라야', '드래곤·암흑'],
];
const worldmapImg = new Image();
worldmapImg.src = 'assets/ui/worldmap.png';
const worldmapSolarisImg = new Image();
worldmapSolarisImg.src = 'assets/ui/worldmap_solaris.png';
const SEASON_KO: Record<string, string> = { spring: '봄', summer: '여름', fall: '가을', winter: '겨울' };
const esc = (s: string) => s.replace(/[<&>"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' })[c]!);
const typeChip = (t: string) => `<span class="ph-chip" style="background:${TYPE_COLORS[t as keyof typeof TYPE_COLORS] ?? '#8a7aa8'}">${typeName(t)}</span>`;
const maxHpOf = (c: CreatureInst) => stats(c).maxHp;
const countItem = (p: PlayerState, id: string) => p.inventory.reduce((n, s) => n + (s.itemId === id ? s.quantity : 0), 0) + (p.bag[id] ?? 0);

export const phone = {
  node: null as HTMLDivElement | null,
  app: 'home' as PhoneApp,
  ctx: null as PhoneCtx | null,
  confirmReset: false,
  bagPick: '' as string,
  partyTab: 'party' as 'party' | 'box',
  inspectTarget: null as null | { where: 'party' | 'box'; index: number },
  swapBoxIdx: null as number | null,
  releaseConfirmIdx: null as number | null,
  mapPick: '' as string,
  mapRegion: '' as '' | 'lumina' | 'solaris',
  shopTab: 'style' as 'cash' | BmCategory,
  boutiqueMode: false,
  shopPreviewId: '' as string,
  shopDetailId: '' as string,
  dexMode: 'lumi' as 'lumi' | 'life',
  lifeDexTab: 'farm' as LifeDexSubTab,
  recipeTab: 'all' as 'all' | 'workbench' | 'kitchen',
  lumiTab: 'stats' as LumiDetailTab,
  lumiMoveSlot: 0,
  lumiCapStat: 'atk' as StatKey,
  lumiWide: true,
  wasWide: false,
  unfold: false,
  unfoldTimer: 0,
  get open() { return !!this.node; },
  setCtx(c: PhoneCtx) { this.ctx = c; },

  openBox() {
    this.partyTab = 'box';
    this.inspectTarget = null;
    this.swapBoxIdx = null;
    this.releaseConfirmIdx = null;
    this.show('party');
  },
  toggle(app?: PhoneApp) { if (this.node && (!app || app === this.app)) this.close(); else this.show(app ?? this.app); },
  openBoutique() {
    this.boutiqueMode = true;
    this.shopTab = 'outfit';
    this.shopDetailId = '';
    this.show('shop', true);
  },
  show(app: PhoneApp = 'home', keepBoutique = false) {
    if (!this.ctx) return;
    if (!keepBoutique) this.boutiqueMode = false;
    const fresh = !this.node;
    if (this.app === 'shop' && app !== 'shop') {
      this.shopPreviewId = '';
      this.shopDetailId = '';
      this.ctx.previewBm?.('', '');
    }
    if (fresh) this.wasWide = false;
    if (app === 'admin') this.adminData = null;
    if (app === 'messages') { this.ctx.markNoticesRead?.(); this.ctx.fetchFriends?.(); }
    if (app === 'friends') this.ctx.fetchFriends?.();
    if (app !== 'party') { this.inspectTarget = null; this.swapBoxIdx = null; this.releaseConfirmIdx = null; }
    if (app !== 'map') { this.mapPick = ''; this.mapRegion = ''; }
    this.app = app; this.confirmReset = false; this.bagPick = '';
    if (fresh) {
      sfx.play('phone_open');
      const n = document.createElement('div');
      n.className = 'ph-wrap pointer-events-auto';
      document.getElementById('ui')!.appendChild(n); this.node = n;
    } else sfx.play('tap');
    this.render();
  },
  go(app: PhoneApp) { this.show(app); },
  /** Esc: 상세 탭이면 목록으로, 앱이면 홈으로, 홈이면 닫기 */
  back() {
    if (!this.node) return false;
    if (this.app === 'shop' && this.shopDetailId) {
      sfx.play('tap');
      this.shopDetailId = '';
      this.render();
      return true;
    }
    if (this.app === 'party' && (this.inspectTarget || this.swapBoxIdx !== null)) {
      sfx.play('tap');
      this.inspectTarget = null;
      this.swapBoxIdx = null;
      this.releaseConfirmIdx = null;
      this.render();
      return true;
    }
    if (this.app === 'shop' && this.boutiqueMode) {
      this.close();
      return true;
    }
    if (this.app !== 'home') this.show('home');
    else this.close();
    return true;
  },
  close() {
    if (!this.node) return;
    if (this.app === 'shop') {
      this.shopPreviewId = '';
      this.shopDetailId = '';
      this.ctx?.previewBm?.('', '');
    }
    sfx.play('phone_close');
    ads.unmountPhoneBanner();
    this.wasWide = false;
    const n = this.node;
    this.node = null;
    n.classList.add('ph-out');
    setTimeout(() => n.remove(), 180);
  },
  refresh(force = false) {
    if (!this.node) return;
    // 사용자가 드롭다운·입력창을 조작 중일 때 백그라운드 갱신으로 초기화되는 문제 차단
    if (!force) {
      const ae = document.activeElement;
      if (ae && this.node.contains(ae) && (ae.tagName === 'SELECT' || ae.tagName === 'INPUT' || ae.tagName === 'TEXTAREA')) return;
    }
    this.render();
  },
  /** 상단 골드 숫자만 즉시 갱신 (스크롤/선택 상태 유지) */
  updateGold(gold: number) {
    const g = this.node?.querySelector<HTMLElement>('[data-ph=gold]');
    if (g) g.textContent = `${gold.toLocaleString()}G`;
  },
  /** 시계만 갱신 (매 10분) */
  tick(t: WorldTime) { const s = this.node?.querySelector('[data-ph=clock]'); if (s) s.textContent = formatTime(t.minutes); },

  render() {
    const n = this.node!, c = this.ctx!, me = c.me(), t = c.time();
    const wide = this.app === 'map' || this.app === 'shop' || (this.app === 'party' && !!this.inspectTarget && this.lumiWide);
    // 접힌 상태 → 펼친 상태(지도 · 상점 · 루미 상세) 전환 시 왼쪽 3D 경첩 펼침 모션 실행
    if (wide && !this.wasWide) this.unfold = true;
    this.wasWide = wide;
    // 같은 앱을 다시 그릴 때는 모든 스크롤 위치 + select/input 선택값을 온전히 보존
    const sameApp = n.dataset.app === this.app;
    const prev = n.querySelector<HTMLElement>('.ph-content'), keep = prev && sameApp ? prev.scrollTop : 0;
    const prevUlist = sameApp ? (n.querySelector<HTMLElement>('[data-ulist]')?.scrollTop ?? 0) : 0;
    const savedInputs = new Map<string, string>();
    if (sameApp) {
      n.querySelectorAll<HTMLSelectElement | HTMLInputElement | HTMLTextAreaElement>('select, input, textarea').forEach((inp, idx) => {
        const key = inp.getAttribute('data-item') ? `item:${inp.getAttribute('data-item')}`
          : inp.getAttribute('data-qty') ? `qty:${inp.getAttribute('data-qty')}`
          : inp.getAttribute('data-map') ? `map:${inp.getAttribute('data-map')}`
          : inp.getAttribute('data-gold') ? `gold:${inp.getAttribute('data-gold')}`
          : inp.getAttribute('data-cash') ? `cash:${inp.getAttribute('data-cash')}`
          : inp.getAttribute('data-mm') ? `mm:${inp.getAttribute('data-mm')}`
          : inp.getAttribute('data-bd') ? `bd:${inp.getAttribute('data-bd')}`
          : inp.hasAttribute('data-usearch') ? 'usearch'
          : inp.hasAttribute('data-bug') ? 'bug'
          : `idx:${inp.tagName}:${idx}`;
        savedInputs.set(key, inp.value);
      });
    }
    n.dataset.app = this.app;
    n.classList.toggle('ph-wide', wide);
    if (this.unfold) {
      this.unfold = false;
      n.classList.remove('ph-unfold'); void n.offsetWidth; n.classList.add('ph-unfold');
      sfx.play('unfold');
      clearTimeout(this.unfoldTimer);
      this.unfoldTimer = window.setTimeout(() => {
        n.classList.remove('ph-unfold');
        n.querySelector('.ph-fold')?.remove();
        n.querySelector('.ph-glint')?.remove();
        // Chromium 3D transform-style/clip-path 종료 후 우측 GPU 컴포지터 잔상 방지
        const stage = n.querySelector<HTMLElement>('.ph-stage');
        if (stage) {
          stage.style.transform = 'translateZ(0)';
          void stage.offsetHeight;
          stage.style.transform = '';
        }
      }, 1080);
    }
    const unfolding = n.classList.contains('ph-unfold');
    const foldOverlay = unfolding
      ? `<div class="ph-fold"><i class="front"><span class="ph-f-screen"></span></i><i class="back"><span class="ph-cam"><em class="lens"></em><em class="lens"></em><em class="lens"></em><em class="flash"></em></span><span class="ph-crest">✦</span></i></div><div class="ph-glint"></div>`
      : '';
    n.innerHTML = `<div class="ph-stage"><div class="ph-body">
      <div class="ph-speaker"></div>
      ${wide ? '<div class="ph-hinge" aria-hidden="true"></div>' : ''}
      <div class="ph-screen ${this.app === 'home' ? 'ph-wall' : ''}">
        <div class="ph-status"><span data-ph="clock">${formatTime(t.minutes)}</span><span>${SEASON_KO[t.season]} ${t.day}일 ${t.weather === 'rain' ? '☂' : '☀'}</span><span class="ph-gold"><span class="px-icon" style="${iconStyle('gold', 16)}"></span><span data-ph="gold">${me.gold.toLocaleString()}G</span></span></div>
        ${this.app === 'home' ? '' : `<div class="ph-head"><button data-ph="back" class="ph-back" title="뒤로 (Esc)">‹</button><span>${TITLE[this.app]}</span><button data-ph="x" class="ph-back" title="닫기 (R)">×</button></div>`}
        ${ads.phoneBannerHtml(wide)}
        <div class="ph-content">${this.body(me)}</div>
        <button data-ph="home" class="ph-homebar" title="홈"></button>
      </div></div>${foldOverlay}</div>`;
    ads.mountPhoneBanner(n);
    n.querySelector<HTMLButtonElement>('[data-ph=back]')?.addEventListener('click', () => this.back());
    n.querySelector<HTMLButtonElement>('[data-ph=x]')?.addEventListener('click', () => this.close());
    n.querySelector<HTMLButtonElement>('[data-ph=home]')!.onclick = () => (this.app === 'home' ? this.close() : this.show('home'));
    n.querySelectorAll<HTMLButtonElement>('[data-app]').forEach((b) => { b.onclick = () => this.show(b.dataset.app as PhoneApp); });
    const content = n.querySelector<HTMLElement>('.ph-content'); if (content && keep) content.scrollTop = keep;
    const nextUlist = n.querySelector<HTMLElement>('[data-ulist]'); if (nextUlist && prevUlist) nextUlist.scrollTop = prevUlist;
    if (savedInputs.size) {
      n.querySelectorAll<HTMLSelectElement | HTMLInputElement | HTMLTextAreaElement>('select, input, textarea').forEach((inp, idx) => {
        const key = inp.getAttribute('data-item') ? `item:${inp.getAttribute('data-item')}`
          : inp.getAttribute('data-qty') ? `qty:${inp.getAttribute('data-qty')}`
          : inp.getAttribute('data-map') ? `map:${inp.getAttribute('data-map')}`
          : inp.getAttribute('data-gold') ? `gold:${inp.getAttribute('data-gold')}`
          : inp.getAttribute('data-cash') ? `cash:${inp.getAttribute('data-cash')}`
          : inp.getAttribute('data-mm') ? `mm:${inp.getAttribute('data-mm')}`
          : inp.getAttribute('data-bd') ? `bd:${inp.getAttribute('data-bd')}`
          : inp.hasAttribute('data-usearch') ? 'usearch'
          : inp.hasAttribute('data-bug') ? 'bug'
          : `idx:${inp.tagName}:${idx}`;
        const v = savedInputs.get(key);
        if (v !== undefined) inp.value = v;
      });
    }
    this.wire(n, me);
    if (this.app === 'map') this.drawFog(n, me);
  },

  body(me: PlayerState): string {
    switch (this.app) {
      case 'home': return this.home(me);
      case 'messages': return this.messagesApp(me);
      case 'journal': return this.journalApp(me);
      case 'map': return this.mapApp(me);
      case 'party': return this.partyApp(me);
      case 'bag': return this.bagApp(me);
      case 'dex': return this.dexApp(me);
      case 'shop': return this.shopApp(me);
      case 'recipes': return this.recipeApp(me);
      case 'badges': return this.badgeApp(me);
      case 'friends': return this.friendApp();
      case 'settings': return this.settingsApp();
      case 'help': return HELP_HTML;
      case 'bug': return this.bugApp();
      case 'admin': return this.adminApp(me);
    }
  },

  // ── 메시지 · 친구 신청 · 친구 접속 상태 · 벌금 고지서 ──
  formatFriendStatus(f: FriendView) {
    if (f.online) {
      return `<span style="color:#16a34a;font-weight:800">🟢 로그인 중</span>${f.where ? ` · ${esc(f.where)}` : ''}`;
    }
    if (!f.lastLoginAt) return `<span style="color:#64748b">⚪ 오프라인 · 접속 기록 없음</span>`;
    const diffDays = Math.max(0, Math.floor((Date.now() - f.lastLoginAt) / (24 * 60 * 60 * 1000)));
    const label = diffDays === 0 ? '오늘 마지막 로그인' : `마지막 로그인 ${diffDays}일 전`;
    return `<span style="color:#64748b">⚪ 오프라인 · ${label}</span>`;
  },
  renderFriendsSection(friends: FriendView[]) {
    if (!friends.length) return '';
    return `<div class="ph-sec">💬 내 친구 <span>${friends.length}명</span></div>
      <div class="ph-list">${friends.map((f) => `<div class="ph-card" style="gap:8px">
        <span class="ph-avatar" style="${f.online ? 'background:#16a34a;color:#fff' : ''}">${esc(f.name.slice(0, 1))}</span>
        <div class="flex-1 min-w-0">
          <b>${esc(f.name)}</b>
          <div class="ph-small">${this.formatFriendStatus(f)}</div>
        </div>
        <button data-frem="${esc(f.uid)}" class="ph-btn sm ghost" title="친구 삭제">삭제</button>
      </div>`).join('')}</div>`;
  },
  messagesApp(me: PlayerState) {
    const reqs = this.ctx!.friendRequests?.() ?? [];
    const friends = this.ctx!.friends?.() ?? [];
    const list = me.notices ?? [];
    const reqHtml = reqs.length
      ? `<div class="ph-sec">👥 받은 친구 신청 <span>${reqs.length}건</span></div>
        <div class="ph-list">${reqs.map((r) => `<div class="ph-card ph-col" style="gap:6px;background:rgba(99,102,241,0.12);border-color:rgba(99,102,241,0.45)">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
            <b>👥 ${esc(r.fromName)}님의 친구 신청</b>
            <span class="ph-small">${new Date(r.at).toLocaleDateString('ko-KR')}</span>
          </div>
          <div class="ph-acts">
            <button data-facc="${esc(r.fromUid)}" class="ph-btn sm">✅ 수락</button>
            <button data-fdec="${esc(r.fromUid)}" class="ph-btn sm ghost">거절</button>
          </div>
        </div>`).join('')}</div>`
      : '';
    const friendsHtml = this.renderFriendsSection(friends);
    const noticesHtml = list.length
      ? `<div class="ph-sec">📨 알림 · 고지서 <span>${list.length}</span></div>
        <div class="ph-list">${list.map((ntc) => {
          const dt = new Date(ntc.at).toLocaleString('ko-KR');
          if (ntc.kind === 'fine') {
            return `<div class="ph-card ph-col ph-notice-fine">
              <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
                <b style="color:#b91c1c;font-size:13px">${esc(ntc.title)}</b>
                <span class="ph-small" style="color:#7f1d1d">${esc(dt)}</span>
              </div>
              <div class="ph-fine-grid">
                <div class="ph-fine-cell">
                  <div class="ph-small" style="color:#7f1d1d">보유 골드</div>
                  <b style="color:#dc2626;font-size:14px">0G</b>
                  ${typeof ntc.prevGold === 'number' ? `<div class="ph-small" style="opacity:.7">(기존 ${ntc.prevGold.toLocaleString('ko-KR')}G 몰수)</div>` : ''}
                </div>
                <div class="ph-fine-cell">
                  <div class="ph-small" style="color:#7f1d1d">보유 캐쉬</div>
                  <b style="color:#dc2626;font-size:14px">0원</b>
                  ${typeof ntc.prevCash === 'number' ? `<div class="ph-small" style="opacity:.7">(기존 ${ntc.prevCash.toLocaleString('ko-KR')}원 몰수)</div>` : ''}
                </div>
              </div>
              <div class="ph-small" style="white-space:pre-wrap;color:#450a0a;line-height:1.45">${esc(ntc.body)}</div>
            </div>`;
          }
          return `<div class="ph-card ph-col">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
              <b>${esc(ntc.title)}</b>
              <span class="ph-small">${esc(dt)}</span>
            </div>
            <div class="ph-small" style="white-space:pre-wrap;line-height:1.45">${esc(ntc.body)}</div>
          </div>`;
        }).join('')}</div>`
      : '';
    if (!reqHtml && !friendsHtml && !noticesHtml) {
      return `<div class="ph-empty">도착한 메시지나 친구 신청이 없어요.<br><span class="ph-small">멀티플레이에서 다른 플레이어에게 다가가 E를 눌러 친구를 신청해 보세요!</span></div>`;
    }
    return `${reqHtml}${friendsHtml}${noticesHtml}`;
  },

  // ── 유저 · 버그 신고 ──
  reportKind: 'user' as 'user' | 'bug',
  bugApp() {
    if (!this.ctx!.online() && !this.ctx!.isAdmin()) return '<div class="ph-empty">신고 기능은 멀티플레이(구글 로그인)에서 보낼 수 있어요.<br>혼자 하기 중이라면 개발자에게 직접 알려 주세요!</div>';
    const roster = this.ctx!.roster();
    const userOpts = [
      '<option value="">(직접 닉네임 입력 또는 대상 없음)</option>',
      ...roster.map((r) => `<option value="${esc(r.id)}" data-rname="${esc(r.name)}">${esc(r.name)} (${esc(r.where)})</option>`),
    ].join('');
    return `<div class="ph-card ph-col">
      <b>🚨 신고하기</b>
      <div class="ph-tabs" style="margin:4px 0">
        <button data-rkind="user" class="${this.reportKind === 'user' ? 'on' : ''}">유저 신고</button>
        <button data-rkind="bug" class="${this.reportKind === 'bug' ? 'on' : ''}">버그 신고</button>
      </div>
      ${this.reportKind === 'user' ? `<div class="ph-col" style="gap:4px;margin-bottom:4px">
        <div class="ph-small">신고할 유저를 고르거나 닉네임을 적어 주세요. (관리자가 확인 후 채팅 금지 · 접속 금지 · 감옥 수감을 결정합니다)</div>
        <select data-bugtarget class="ph-input sm">${userOpts}</select>
        <input data-bugtname class="ph-input sm" type="text" maxlength="24" placeholder="대상 닉네임 (목록에 없을 때 직접 입력)">
      </div>` : '<div class="ph-small">어디서 · 무엇을 하다가 · 어떻게 됐는지 적어 주면 고치기 쉬워요. (지금 위치는 자동으로 함께 보내져요)</div>'}
      <textarea data-bug class="ph-input" rows="5" maxlength="500" placeholder="${this.reportKind === 'user' ? '예) 욕설/도배 또는 비정상 치트 사용이 의심돼요' : '예) 바람골 도장 앞 계단에서 위로 올라가면 캐릭터가 멈춰요'}"></textarea>
      <div class="ph-acts"><button data-bugsend class="ph-btn">신고 보내기</button></div>${this.bugSent ? '<div class="ph-small" style="color:#2f8a3a">✔ 신고를 보냈어요. 관리자가 확인 후 조치할 거예요!</div>' : ''}</div>`;
  },
  bugSent: false,
  newReports: 0,
  // ── 관리자 ── (목록 · 버튼은 화면일 뿐, 모든 명령은 서버가 관리자 계정인지 확인한 뒤 처리)
  adminTab: 'progress' as 'progress' | 'story' | 'users' | 'reports' | 'bm',
  adminData: null as null | AdminReply,
  adminMsg: '',
  adminLoading: false,
  adminUserQuery: '',
  adminItemQuery: '',
  adminSelUid: '',
  pendingNameInput: '',
  pgTestRes: null as null | PgSystemTestResult,
  pgTestBusy: false,
  adminApp(me: PlayerState) {
    if (!this.ctx!.isAdmin()) return '<div class="ph-empty">권한이 없어요.</div>';
    const d = this.adminData;
    const section = this.adminTab === 'progress' || this.adminTab === 'story' ? 'status' : 'manage';
    const top = `<div class="ph-tabs" style="margin-bottom:2px">
      <button data-atab="progress" class="${section === 'status' ? 'on' : ''}">📊 운영 현황</button>
      <button data-atab="users" class="${section === 'manage' ? 'on' : ''}">👥 유저 관리${this.newReports ? ` (${this.newReports})` : ''}</button>
    </div>`;
    if (section === 'status') {
      const sub = `<div class="ph-tabs" style="display:grid;grid-template-columns:1fr 1fr;gap:4px">
        <button data-atab="progress" class="${this.adminTab === 'progress' ? 'on' : ''}">구현 진행도</button>
        <button data-storypage title="스토리 전체 대본을 새 탭에서 열기">📜 스토리 흐름 ↗</button>
        <button data-bgmpage title="누구 · 어디 · 언제 어떤 배경음악이 나오는지 (새 탭 · 미리듣기)">🎵 BGM 표 ↗</button>
        <button data-breedpage title="교배 되는 종 · 안 되는 종 (알 그룹 · 새 탭)">🥚 교배 문서 ↗</button>
        <button data-spawndex title="마을 · 도로 · 단계별 야생 루미 출현표 (전체 화면)">📖 출현 도감</button>
      </div>`;
      return `${top}${sub}<div class="ph-list">${renderAdminProgress()}</div>`;
    }
    const tabs = `${top}<div class="ph-tabs">
      <button data-atab="users" class="${this.adminTab === 'users' ? 'on' : ''}">접속 유저</button>
      <button data-atab="reports" class="${this.adminTab === 'reports' ? 'on' : ''}">🚨 신고 내역${this.newReports ? ` (${this.newReports})` : ''}</button>
      <button data-atab="bm" class="${this.adminTab === 'bm' ? 'on' : ''}">💎 캐쉬·PG</button>
      <button data-arefresh>↻</button>
    </div>`;
    const msg = this.adminMsg ? `<div class="ph-small" style="margin:4px 0">${esc(this.adminMsg)}</div>` : '';
    if (this.adminTab === 'bm') {
      const remCost = remainingBmCostKrw(me);
      const stepsHtml = this.pgTestRes
        ? `<div class="ph-col" style="margin-top:6px;gap:4px">
            <div class="${this.pgTestRes.ok ? 'ph-ok' : 'ph-bad'}" style="font-weight:700">${this.pgTestRes.ok ? '✔ PayPal · 캐쉬 시스템 전체 점검 정상' : '✖ PayPal 설정/항목 확인 필요'} (모드: ${esc(this.pgTestRes.mode)})</div>
            ${this.pgTestRes.steps.map((s) => `<div class="ph-small" style="line-height:1.35"><b class="${s.ok ? 'ph-ok' : 'ph-bad'}">${s.ok ? '✔' : '✖'} ${esc(s.name)}</b><br>${esc(s.detail)}</div>`).join('')}
          </div>`
        : '<div class="ph-small">아래 버튼을 눌러 PayPal 실결제 링크 연동, OAuth 인증, 캐쉬 충전 및 상점 배송을 점검할 수 있어요.</div>';

      return `${tabs}${msg}
        <div class="ph-card ph-col">
          <b>💎 관리자 캐쉬 관리</b>
          <div class="ph-small">현재 보유: <b>${formatCash(me.cash ?? 0)}</b> · 미보유 상품 전부 구매 필요: <b>${formatCash(remCost)}</b> (전체 ${BM_PRODUCTS.length}종 합계 ${formatCash(BM_ALL_TOTAL_KRW)})</div>
          <div class="ph-acts" style="flex-wrap:wrap">
            <button data-admact="addcash" class="ph-btn sm">+1,000,000 캐쉬</button>
            <button data-admact="ensurecash" class="ph-btn sm">전 품목 캐쉬 채우기</button>
            <button data-admact="buyall" class="ph-btn sm">전 품목 일괄 구매</button>
            <button data-admact="resetbm" class="ph-btn sm ghost">상점·우편함 초기화</button>
          </div>
        </div>
        <div class="ph-card ph-col">
          <b>🅿️ PayPal 결제 연동 관리</b>
          <div class="ph-small">캐쉬 상품을 누르면 실제 PayPal 결제 URL로 바로 이동하고, 승인 완료 시 계정에 캐쉬가 즉시 지급됩니다.</div>
          <div class="ph-acts" style="flex-wrap:wrap">
            <button data-admtopup="cash_10000" class="ph-btn sm">🅿️ PayPal 결제창 열기</button>
            <button data-admpgtest class="ph-btn sm" ${this.pgTestBusy ? 'disabled' : ''}>${this.pgTestBusy ? '점검 중…' : '🛡️ PayPal 연동 점검 실행'}</button>
          </div>
          ${stepsHtml}
        </div>`;
    }
    if (!d) return `${tabs}${msg}<div class="ph-empty">불러오는 중…</div>`;
    if (this.adminTab === 'reports') {
      const list = (d.reports ?? []).map((r) => {
        const key = `rep_${r.id}`;
        const defaultUid = r.targetUid || r.uid;
        const targetSelector = r.targetUid && r.targetUid !== r.uid
          ? `<select data-rtarget="${esc(key)}" class="ph-input sm" style="flex:1">
              <option value="${esc(r.targetUid)}">피신고자: ${esc(r.targetName || r.targetUid)}</option>
              <option value="${esc(r.uid)}">신고자: ${esc(r.name)}</option>
            </select>`
          : `<input data-rtarget="${esc(key)}" type="hidden" value="${esc(defaultUid)}"><span class="ph-small">제재 대상: <b>${esc(r.targetName || r.name)}</b> (${esc(defaultUid)})</span>`;
        return `<div class="ph-card ph-col ${r.resolved ? 'ph-dim' : ''}">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:4px">
            <b>${r.kind === 'user' ? '🚨 유저 신고' : '🐞 버그 신고'} · ${esc(r.name)}</b>
            <span class="ph-small">${new Date(r.at).toLocaleString('ko-KR')}</span>
          </div>
          ${r.targetName ? `<div class="ph-small" style="color:#b91c1c;font-weight:700">🎯 신고 대상: ${esc(r.targetName)}${r.targetUid ? ` (${esc(r.targetUid)})` : ''}</div>` : ''}
          <div class="ph-small">${esc(r.where)}</div>
          <div style="white-space:pre-wrap;padding:4px 6px;background:rgba(0,0,0,0.05);border-radius:6px">${esc(r.text)}</div>
          <div class="ph-mod-box">
            <div class="ph-mod-row">${targetSelector}</div>
            <div class="ph-mod-row">
              <input data-mm="${esc(key)}" class="ph-input sm" type="number" min="1" max="10080" value="10" style="width:54px" title="채팅 금지 시간(분) - 접속 중일 때만 감소">
              <span class="ph-small">분</span>
              <button data-rop="mute" data-rkey="${esc(key)}" data-rid="${esc(r.id)}" class="ph-btn sm">🔇 채팅 금지</button>
              <button data-rop="unmute" data-rkey="${esc(key)}" data-rid="${esc(r.id)}" class="ph-btn sm ghost">해제</button>
            </div>
            <div class="ph-mod-row">
              <input data-bd="${esc(key)}" class="ph-input sm" type="number" min="1" max="3650" value="3" style="width:54px" title="접속 금지 기간(일) - 세상시간 기준">
              <span class="ph-small">일</span>
              <button data-rop="ban" data-rkey="${esc(key)}" data-rid="${esc(r.id)}" class="ph-btn sm danger">⛔ 접속 금지</button>
              <button data-rop="jail" data-rkey="${esc(key)}" data-rid="${esc(r.id)}" class="ph-btn sm" style="background:#7f1d1d;color:#fff">⛓️ 감옥 보내기</button>
            </div>
          </div>
          ${r.resolved ? '<span class="ph-small" style="margin-top:4px;color:#2f8a3a">✔ 처리 완료됨</span>' : `<div class="ph-acts" style="margin-top:4px"><button data-resolve="${esc(r.id)}" class="ph-btn sm ghost">✔ 처리 완료</button></div>`}
        </div>`;
      }).join('');
      return `${tabs}${msg}${list || '<div class="ph-empty">접수된 신고가 없어요</div>'}`;
    }
    const itemQ = this.adminItemQuery.trim().toLowerCase();
    const filteredItems = itemQ
      ? Object.values(ITEMS).filter((it) => it.name.toLowerCase().includes(itemQ) || it.id.toLowerCase().includes(itemQ))
      : Object.values(ITEMS);
    const items = filteredItems.length
      ? filteredItems.map((it) => `<option value="${it.id}">${esc(it.name)}</option>`).join('')
      : '<option value="">검색 결과 없음</option>';
    const maps = Object.entries(REGION_MAPS).map(([id, rm]) => `<option value="${esc(id)}">${esc(rm.name)} (${esc(id)})</option>`).join('');
    const allUsers = d.users ?? [];
    const q = this.adminUserQuery.trim().toLowerCase();
    const filtered = q ? allUsers.filter((u) => u.name.toLowerCase().includes(q) || u.uid.toLowerCase().includes(q)) : allUsers;
    const sel = filtered.find((u) => u.uid === this.adminSelUid) ?? filtered[0] ?? null;
    if (sel) this.adminSelUid = sel.uid;

    const searchBar = `<div style="display:flex;gap:4px;align-items:center;margin-bottom:4px">
      <input data-usearch class="ph-input sm" type="text" placeholder="🔍 닉네임 검색 (예: 민초맛츄르, 민초맛츄르2)" value="${esc(this.adminUserQuery)}" style="flex:1">
      <span class="ph-small">${filtered.length}/${allUsers.length}명</span>
    </div>
    <div style="display:flex;gap:4px;align-items:center;margin-bottom:6px;flex-wrap:wrap">
      <span class="ph-small">🕒 시각 조절:</span>
      <button data-atime="600" class="ph-btn sm ghost">☀️ 낮 10:00</button>
      <button data-atime="1200" class="ph-btn sm">🌙 밤 20:00</button>
    </div>`;

    const nameList = filtered.length
      ? `<div data-ulist style="max-height:140px;overflow-y:auto;display:flex;flex-direction:column;gap:3px;padding:3px;border:1px solid rgba(255,255,255,0.16);border-radius:6px;margin-bottom:6px">
          ${filtered.map((u) => {
            const on = sel?.uid === u.uid;
            const tags = `${u.jailed ? ' <span class="ph-tag-jail">수감</span>' : ''}${(u.muteRemainingSec ?? 0) > 0 ? ` <span class="ph-tag-mute">채금 ${esc(formatMuteRemaining(u.muteRemainingSec!))}</span>` : ''}`;
            return `<button data-usel="${esc(u.uid)}" class="ph-btn sm ${on ? '' : 'ghost'}" style="display:flex;align-items:center;justify-content:space-between;width:100%;padding:4px 8px;text-align:left">
              <span style="font-weight:700">${esc(u.name)}${tags}</span>
              <span class="ph-small" style="opacity:.85">${esc(u.mapName)}</span>
            </button>`;
          }).join('')}
        </div>`
      : '<div class="ph-empty" style="padding:12px 0">일치하는 닉네임의 유저가 없어요</div>';

    const selCard = sel
      ? `<div class="ph-card ph-col">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:4px">
            <b>👤 ${esc(sel.name)}${sel.jailed ? ' <span class="ph-tag-jail">⛓️ 수감 중</span>' : ''}</b>
            <span class="ph-small">${esc(sel.mapName)} · ${esc(sel.world)}</span>
          </div>
          <div class="ph-small">${sel.gold.toLocaleString()}G · ${formatCash(sel.cash ?? 0)} · 배지 ${sel.badges} · ${esc(sel.party || '루미 없음')}</div>
          ${(sel.muteRemainingSec ?? 0) > 0 ? `<div class="ph-small" style="color:#b45309;font-weight:700">🔇 채팅 금지 남음: ${esc(formatMuteRemaining(sel.muteRemainingSec!))} (접속 시간 기준)</div>` : ''}
          <div class="ph-small" style="opacity:.6">UID: ${esc(sel.uid)}</div>
          <div class="ph-acts"><button data-aop="goto" data-uid="${esc(sel.uid)}" class="ph-btn sm">가기</button><button data-aop="bring" data-uid="${esc(sel.uid)}" class="ph-btn sm">데려오기</button><button data-aop="kick" data-uid="${esc(sel.uid)}" class="ph-btn sm ghost">강퇴</button></div>
          <div class="ph-mod-box">
            <b class="ph-small" style="color:#991b1b">⚖️ 제재 · 처벌 관리</b>
            <div class="ph-mod-row">
              <input data-mm="${esc(sel.uid)}" class="ph-input sm" type="number" min="1" max="10080" value="10" style="width:56px" title="접속 중일 때만 시간이 흐르는 채팅 금지(분)">
              <span class="ph-small">분</span>
              <button data-aop="mute" data-uid="${esc(sel.uid)}" class="ph-btn sm">🔇 채팅 금지</button>
              <button data-aop="unmute" data-uid="${esc(sel.uid)}" class="ph-btn sm ghost">해제</button>
            </div>
            <div class="ph-mod-row">
              <input data-bd="${esc(sel.uid)}" class="ph-input sm" type="number" min="0" max="3650" value="3" style="width:56px" title="세상시간 기준 접속 금지 일수 (0=영구)">
              <span class="ph-small">일(0=영구)</span>
              <button data-aop="ban" data-uid="${esc(sel.uid)}" class="ph-btn sm danger">⛔ 접속 금지</button>
            </div>
            <div class="ph-mod-row">
              <button data-aop="jail" data-uid="${esc(sel.uid)}" class="ph-btn sm" style="background:#7f1d1d;color:#fff">⛓️ 감옥으로 보내기</button>
              ${sel.jailed ? `<button data-aop="unjail" data-uid="${esc(sel.uid)}" class="ph-btn sm">🔓 석방</button>` : ''}
            </div>
          </div>
          <div class="ph-col" style="gap:4px;padding:6px;border:1px solid rgba(120,85,45,0.22);border-radius:8px;background:rgba(255,255,255,0.45)">
            <b class="ph-small">🎁 아이템 지급 · 회수</b>
            <input data-aitemsearch="${esc(sel.uid)}" class="ph-input sm" type="text" placeholder="🔍 아이템 검색 (예: 이로치, 드링크, 볼)" value="${esc(this.adminItemQuery)}" style="width:100%">
            <div class="ph-acts" style="flex-wrap:nowrap">
              <select data-gi="${esc(sel.uid)}" class="ph-input sm" style="flex:1;min-width:0;max-width:100%">${items}</select>
              <input data-gq="${esc(sel.uid)}" class="ph-input sm" type="number" min="1" max="999" value="1" style="width:46px;flex-shrink:0">
              <button data-aop="give" data-uid="${esc(sel.uid)}" class="ph-btn sm" style="flex-shrink:0">지급</button>
              <button data-aop="take" data-uid="${esc(sel.uid)}" class="ph-btn sm danger" style="flex-shrink:0">회수</button>
            </div>
          </div>
          <div class="ph-col" style="gap:4px;padding:6px;border:1px solid rgba(120,85,45,0.22);border-radius:8px;background:rgba(255,255,255,0.45)">
            <b class="ph-small">💰 골드 · 💎 캐쉬 지급</b>
            <div class="ph-acts">
              <input data-gg="${esc(sel.uid)}" class="ph-input sm" type="number" value="10000" style="width:92px">
              <button data-aop="goldAdd" data-uid="${esc(sel.uid)}" class="ph-btn sm">💰 골드 지급</button>
              <button data-aop="goldSub" data-uid="${esc(sel.uid)}" class="ph-btn sm ghost">차감</button>
            </div>
            <div class="ph-acts">
              <button data-aop="goldQuick" data-gamt="10000" data-uid="${esc(sel.uid)}" class="ph-btn sm ghost">+1만G</button>
              <button data-aop="goldQuick" data-gamt="100000" data-uid="${esc(sel.uid)}" class="ph-btn sm ghost">+10만G</button>
              <button data-aop="grantCash" data-uid="${esc(sel.uid)}" class="ph-btn sm">💎 캐쉬 +100만</button>
            </div>
          </div>
          <div class="ph-acts" style="flex-wrap:nowrap"><select data-gm="${esc(sel.uid)}" class="ph-input sm" style="flex:1;min-width:0;max-width:100%">${maps}</select><button data-aop="warp" data-uid="${esc(sel.uid)}" class="ph-btn sm" style="flex-shrink:0">장소 이동</button></div>
        </div>`
      : '';

    const bans = (d.bans ?? []).map((b) => `<div class="ph-card ph-col ph-dim">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:4px">
        <b>⛔ ${esc(b.name)}</b>
        <span class="ph-small" style="color:#991b1b">${esc(formatBanUntil(b.until))}</span>
      </div>
      <span class="ph-small">${esc(b.reason || '사유 없음')}</span>
      <div class="ph-acts"><button data-aop="unban" data-uid="${esc(b.uid)}" class="ph-btn sm">접속 금지 해제</button></div>
    </div>`).join('');
    // 운영자 본인이 교도소에 갇혀 있으면(테스트 등) 목록에서 찾지 않고 바로 풀려날 수 있게
    const selfJail = me.jailed
      ? `<div class="ph-card ph-col" style="border-color:#7f1d1d">
          <b>⛓️ 지금 내 캐릭터가 교도소에 수감 중이에요</b>
          <div class="ph-small">운영자 권한으로 벌금 없이 바로 석방되고 별빛 마을로 돌아가요.</div>
          <div class="ph-acts"><button data-admact="unjailme" class="ph-btn sm">🔓 나 석방하기</button></div>
        </div>`
      : '';
    return `${tabs}${msg}${selfJail}${searchBar}${nameList}${selCard}${bans ? `<div class="ph-sec">접속 금지된 계정 (${d.bans?.length ?? 0})</div>${bans}` : ''}`;
  },
  async adminLoad() {
    const r = await this.ctx!.admin(this.adminTab === 'reports' ? { op: 'reports' } : { op: 'users' });
    this.adminData = r.ok ? r : this.adminData; if (!r.ok) this.adminMsg = r.message ?? '실패';
    if (this.adminTab === 'reports') this.newReports = 0;
    if (this.app === 'admin') this.render();
  },
  async adminRun(cmd: AdminCmd) {
    const r = await this.ctx!.admin(cmd);
    this.adminMsg = r.message ?? (r.ok ? '완료' : '실패');
    await this.adminLoad();
  },
  /** 새 버그 신고가 오면 관리자 휴대폰 아이콘에 숫자 */
  onReport() { this.newReports++; if (this.app === 'admin' && this.adminTab === 'reports') void this.adminLoad(); else if (this.app === 'home') this.refresh(); },

  home(me: PlayerState) {
    const lead = me.party[0];
    const sp = lead ? SPECIES[lead.species] : null;
    const leadSheet = lead ? lumiSheetUrl(lead.species, me.lumiCoord) : '';
    const guide = getStoryGuide(me);
    const notices = me.notices ?? [];
    const unreadNotices = notices.filter((x) => !x.read);
    const friendReqs = this.ctx!.friendRequests?.() ?? [];
    const msgBadgeCount = unreadNotices.length + friendReqs.length;
    const latestUnread = unreadNotices[0];
    const pushBanner = latestUnread
      ? `<button data-app="messages" class="ph-push-banner" title="메시지함 열기">
          <span style="font-size:20px">${latestUnread.kind === 'fine' ? '⚖️' : '📨'}</span>
          <div style="min-width:0;flex:1">
            <div style="font-size:12px;font-weight:700">${esc(latestUnread.title)}</div>
            <div style="font-size:10px;opacity:.92;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${latestUnread.kind === 'fine' ? '벌금 집행으로 골드·캐쉬가 0원으로 초기화되었습니다 (눌러서 확인 ›)' : esc(latestUnread.body.split('\n')[0] ?? '')}</div>
          </div>
        </button>`
      : friendReqs.length
        ? `<button data-app="messages" class="ph-push-banner" title="메시지함 열기">
            <span style="font-size:20px">👥</span>
            <div style="min-width:0;flex:1">
              <div style="font-size:12px;font-weight:700">새 친구 신청 ${friendReqs.length}건!</div>
              <div style="font-size:10px;opacity:.92;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(friendReqs[0].fromName)}님이 친구를 신청했어요 (눌러서 수락 ›)</div>
            </div>
          </button>`
        : '';
    return `${pushBanner}<div class="ph-hello">
        ${sp ? `<span class="lumi-icon lumi-bounce" style="background-image:url(${leadSheet});width:56px;height:56px;background-size:336px 56px"></span>` : '<span class="ph-emoji" style="font-size:34px">✨</span>'}
        <div><div class="ph-name">${esc(me.name)}</div><div class="ph-sub">${sp ? `파트너 ${sp.name} · Lv.${lead!.level}` : '아직 파트너가 없어요'} · 배지 ${me.badges.length}/8${(me.evilStack ?? 0) > 0 ? ` · 😈 악행 ${me.evilStack}/100` : ''}</div></div>
      </div>
      <button data-app="journal" class="ph-quest-banner" title="모험 수첩 열기">
        <span class="ph-qb-tag">🧭 ${esc(guide.chapter)}</span>
        <span class="ph-qb-title">${esc(guide.title)} ›</span>
        <span class="ph-qb-next">📍 ${esc(guide.here)} → 🎯 ${esc(shortMapName(guide.targetMap))}${guide.route.length > 2 ? ` ${t('quest.stops', { n: guide.route.length - 1 })}` : ''}</span>
      </button>
      <div class="ph-grid">${[...APPS, ...(this.ctx!.isAdmin() ? [ADMIN_APP] : [])].map((a) => {
        const badge = a.id === 'admin' && this.newReports ? this.newReports : a.id === 'messages' && msgBadgeCount ? msgBadgeCount : 0;
        return `<button data-app="${a.id}" class="ph-app"><span class="ph-tile" style="background:${a.bg}">${a.glyph()}</span><span class="ph-label">${t(`app.${a.id}`)}</span>${badge ? `<i class="ph-badge">${badge}</i>` : ''}</button>`;
      }).join('')}</div>
      <div class="ph-foot">R 닫기 · M 지도 · P 나의 루미 · Esc 뒤로</div>`;
  },

  // ── 모험 수첩 (스토리 · 퀘스트 가이드) ──
  journalApp(me: PlayerState) {
    const g = getStoryGuide(me);
    const targetName = MAP_META[g.targetMap]?.name ?? g.targetMap;
    const pct = Math.round((g.mainDone / Math.max(1, g.mainTotal)) * 100);
    const renderStep = (s: typeof g.steps[number]) => `<div class="ph-card ph-col ${s.current ? 'lead' : s.done ? 'ph-dim' : ''}" style="padding:7px 9px;gap:3px">
      <div class="ph-row" style="gap:6px">
        <span style="font-size:13px">${s.done ? '✅' : s.current ? '🧭' : '🔒'}</span>
        <b style="font-size:12px">${esc(s.chapter)}</b>
        ${s.current ? '<span class="ml-auto ph-ok" style="font-size:10px;font-weight:700">진행 중</span>' : s.done ? '<span class="ml-auto ph-small">완료</span>' : ''}
      </div>
      <div style="font-size:12px;font-weight:600;color:#4a2f1a">${esc(s.title)}</div>
      ${s.current ? `<div class="ph-small" style="line-height:1.4">${esc(s.detail)}</div>` : ''}
    </div>`;
    const mainList = g.steps.filter((s) => !s.side);
    const sideList = g.steps.filter((s) => s.side);
    const subs = subQuestTracker.active(me);
    const subCard = subs.length
      ? `<div class="ph-card ph-col" style="gap:4px;border-color:#d8b06a;background:#fff7e0">
          <div class="ph-row"><b>📋 서브 퀘스트 (수락한 의뢰)</b><button data-subguide class="ph-btn sm ml-auto">📍 안내</button></div>
          ${subs.map((q) => `<div class="ph-row ph-small" style="gap:6px"><span>${q.progress >= q.goal ? '✅' : '▫️'}</span><span>${esc(q.title)}</span><b class="ml-auto">${Math.min(q.progress, q.goal)}/${q.goal}</b></div>`).join('')}
          <div class="ph-small" style="line-height:1.4">다 채우면 마을 게시판이나 도시 길드 회관에서 보상을 받아요. [📍 안내]를 누르면 왼쪽 위 창이 다시 보여요.</div>
        </div>`
      : '';
    return subCard + `<div class="ph-card ph-col lead" style="gap:5px">
        <div class="ph-row"><b>🧭 ${esc(g.chapter)}</b><span class="ml-auto ph-small">${t('quest.mainProgress', { done: g.mainDone, total: g.mainTotal, pct })}</span></div>
        <div style="font-size:13px;font-weight:700;color:#2f6b3a">${esc(g.title)}</div>
        <div class="ph-small" style="line-height:1.45">${esc(g.detail)}</div>
        <div class="ph-quest-where">
          <div><span>${t('quest.here')}</span><b>${esc(g.here)}</b></div>
          <div><span>${t('quest.target')}</span><b>${esc(shortMapName(g.targetMap))}</b></div>
          ${g.recLevel ? `<div><span>${t('quest.recLevel')}</span><b class="${g.partyLevel >= g.recLevel ? 'ph-ok' : 'ph-warn'}">${t('quest.levelLine', { rec: g.recLevel, mine: g.partyLevel })}</b></div>` : ''}
        </div>
        ${g.route.length > 1
          ? `<div class="ph-quest-route" title="${t('quest.route')}">${g.route.map((n, i) => `<span class="${i === 0 ? 'from' : i === g.route.length - 1 ? 'to' : ''}">${esc(n)}</span>`).join('<i>›</i>')}</div>
             ${g.route.length > 5 ? `<div class="ph-small">${t('quest.taxiTip')}</div>` : ''}`
          : g.route.length === 1 ? `<div class="ph-small ph-ok">${t('quest.arrived')}</div>` : ''}
        <div class="ph-progress" style="margin-top:2px"><i style="width:${pct}%"></i><span>${pct}%</span></div>
        <div class="ph-acts" style="margin-top:4px">
          ${this.ctx!.mapUnlocked() ? `<button data-app="map" class="ph-btn sm">🗺️ 지도에서 [${esc(targetName.split(' · ')[0])}] 보기</button>` : '<span class="ph-small">마을회관에서 지도 앱을 받으면 목표 핀이 보여요!</span>'}
        </div>
      </div>
      <div class="ph-sec">본편 여정 <span>${g.mainDone}/${g.mainTotal}</span></div>
      <div class="ph-list">${mainList.map(renderStep).join('')}</div>
      <div class="ph-sec" style="margin-top:8px">포스트게임 · 전설 여정 <span>${sideList.filter((s) => s.done).length}/${sideList.length}</span></div>
      <div class="ph-list">${sideList.map(renderStep).join('')}</div>
      ${this.legendQuestList(me)}`;
  },
  /** 전설 루미 사이드 스토리: 퀘스트마다 지금 할 일 · 장소 · 진행도 */
  legendQuestList(me: PlayerState) {
    const tp = townStoryProgress(me.flags);
    const townBar = `<div class="ph-card ph-col ${tp.allDone ? '' : 'lead'}" style="padding:7px 9px;gap:4px;margin-bottom:6px;border-left:4px solid ${tp.allDone ? '#2f8a3e' : '#a855f7'}">
      <div class="ph-row">
        <b>🏛️ 마을 고난 스토리 · 별의 미궁 해금</b>
        <span class="ml-auto ph-small">전체 <b>${tp.allDoneCount}/${tp.allTotal}</b> · 미궁 <b>${tp.done.length}/${tp.total}</b></span>
      </div>
      <div class="ph-progress" style="height:8px"><i style="width:${Math.round((tp.done.length / Math.max(1, tp.total)) * 100)}%;background:${tp.allDone ? '#2f8a3e' : '#a855f7'}"></i></div>
      <div class="ph-small" style="line-height:1.5">
        ${tp.allDone
          ? '<span class="ph-ok">✨ 5개 전설 마을 완결! 별마루산 「별의 미궁」 입장 가능!</span><br/>'
          : '전설 5개 마을(쇳불·잿빛·바람골·꽃구름·솔방울) 완결 시 미궁 개방 · 각 마을 고난 해결 시 큰 보상!<br/>'}
        ${Object.values(TOWN_STORIES).map((ts) => `${me.flags.includes(townDoneFlag(ts.id)) ? '✅' : '⬜'} ${esc(ts.title)}${ts.crisis ? `(${esc(ts.crisis.replace(/^[^\s]+\s/, ''))})` : ''}`).join(' · ')}
      </div>
    </div>`;
    const qs = Object.values(LEGEND_QUESTS);
    const doneN = qs.filter((q) => lqDone(me, q.id)).length;
    const card = (q0: (typeof qs)[number]) => {
      const q = lqLoc(q0);
      const n = lqProgress(me, q.id), total = q.steps.length, done = n >= total, open = lqUnlocked(me, q.id);
      const s = q.steps[Math.min(n, total - 1)], sp = SPECIES[q.species];
      const where = shortMapName(s.map), first = q.steps[0];
      const body = done ? `<div class="ph-small ph-ok">${esc(t('lq.complete', { name: sp?.name ?? '' }))}</div>`
        : !open ? `<div class="ph-small">${esc(t('lq.lockedCard', { need: lqNeedLoc(q), map: shortMapName(first.map), name: first.name }))}</div>`
          : `<div class="ph-small" style="line-height:1.45">${esc(s.hint)}</div>
             <div class="ph-small">📍 ${esc(where)}${s.time ? ` · 🕒 ${lqTimeLoc(s.time)}` : ''}</div>`;
      return `<div class="ph-card ph-col ${open && !done ? 'lead' : done ? 'ph-dim' : ''}" style="padding:7px 9px;gap:3px;border-left:4px solid ${q.color}">
        <div class="ph-row" style="gap:6px"><span style="font-size:13px">${q.icon}</span><b style="font-size:12px">${esc(q.title)}</b>
          <span class="ml-auto ph-small">${esc(t('lq.cardMeta', { type: sp?.type ?? '', level: q.level, n: Math.min(n, total), total }))}</span></div>
        <div class="ph-progress" style="height:8px"><i style="width:${Math.round((Math.min(n, total) / total) * 100)}%;background:${q.color}"></i></div>
        ${body}
      </div>`;
    };
    const sp = solarisSideProgress(me.flags);
    const solarisSideBar = `<div class="ph-card ph-col ${sp.allDone ? '' : 'lead'}" style="padding:7px 9px;gap:5px;margin-top:8px;border-left:4px solid #38bdf8">
      <div class="ph-row">
        <b>⛵ 솔라리스 군도 · 8개 마을 사이드 스토리</b>
        <span class="ml-auto ph-small">완료 <b>${sp.done.length}/${sp.total}</b></span>
      </div>
      <div class="ph-progress" style="height:8px"><i style="width:${Math.round((sp.done.length / Math.max(1, sp.total)) * 100)}%;background:linear-gradient(90deg,#38bdf8,#a855f7)"></i></div>
      <div class="ph-small" style="line-height:1.45">솔라리스 신작물·광석·어종을 모아 각 마을 주민을 도우면 <b>프리즘 성좌 낫 · 태양빛 랜턴 · 성좌 나침반</b> 등 고유 보물을 얻어요!</div>
      ${SOLARIS_SIDE_QUESTS.map((q) => {
        const done = isSolarisQuestDone(me.flags, q.id);
        const reqTxt = Object.entries(q.req).map(([id, n]) => `${ITEMS[id]?.name ?? id} ×${n}`).join(' · ');
        const rewTxt = Object.entries(q.reward.items).map(([id, n]) => `${ITEMS[id]?.name ?? id}×${n}`).join(', ');
        return `<div class="ph-small" style="padding:4px 6px;border-radius:6px;background:${done ? 'rgba(47,138,62,0.1)' : 'rgba(56,189,248,0.08)'};line-height:1.35">
          <b>${done ? '✅' : '⬜'} [${esc(q.townName)}] ${esc(q.title)}</b> (${esc(q.npcName)})<br/>
          ${done ? '<span class="ph-ok">완료됨!</span>' : `필요: ${esc(reqTxt)} · 보상: ${q.reward.gold.toLocaleString()}G, ${esc(rewTxt)}`}
        </div>`;
      }).join('')}
    </div>`;
    return `<div class="ph-sec" style="margin-top:8px">${t('lq.section')} <span>${doneN}/${qs.length}</span></div>
      ${townBar}
      <div class="ph-list">${qs.map(card).join('')}</div>
      ${solarisSideBar}`;
  },

  // ── 지도 (목표 ★ 핀 + 루미나/솔라리스 대륙 탭 + 비전 기술 하늘날기 · 택시 + 동굴 탈출) ──
  mapApp(me: PlayerState) {
    if (!this.ctx!.mapUnlocked()) return '<div class="ph-empty">아직 지도 앱이 없어요.<br>마을회관에서 이장님을 만나면 설치해 주실 거예요!</div>';
    const { id: here, owner } = this.ctx!.here();
    const curReg = (MAP_META[here as keyof typeof MAP_META]?.region ?? 'lumina') as 'lumina' | 'solaris';
    const reg = (this.mapRegion || curReg) as 'lumina' | 'solaris';
    const guide = getStoryGuide(me);
    const seen = new Set([...(me.visited ?? []), here]);
    const places = Object.entries(MAP_META).filter(([id, m]) => ((m.region ?? 'lumina') === reg) && ((!m.interior && m.kind !== 'room') || (id === here && m.x > 0)));
    const known = places.filter(([id]) => seen.has(id));
    const towns = places.filter(([, m]) => m.kind === 'town').length, knownTowns = known.filter(([, m]) => m.kind === 'town').length;
    const gymType: Record<string, string> = {
      windvale: '바람', harbor: '물', maple: '풀', forge: '땅', ember: '불', lumina: '빛', summit: '혼합', frost: '노말',
      sol_port: '물', sol_sakura: '요정', sol_crystal: '강철', sol_oasis: '불', sol_aurora: '얼음', sol_sky: '드래곤',
    };
    const inCave = !!this.ctx!.inCave?.();
    // 비전 기술 하늘날기: 바람 배지 + 비전머신으로 배운 루미가 파티에서 기운이 남아 있어야 함. 아니면 택시(3,000G)
    const hasBadge = me.badges.includes(SKILLS.fly.badge) || !!me.isAdmin;
    const fi = flyerIndex(me);
    const canFly = hasBadge && (fi >= 0 || !!me.isAdmin);
    const taxi = hasBadge && !canFly;
    const flyer = canFly ? SPECIES[me.party[Math.max(0, fi)]?.species ?? '']?.name ?? '루미' : '';
    const fainted = me.party.find((c) => c.moves.includes(FLY_MOVE) && c.hp <= 0);
    const flyNeed = !hasBadge
      ? '바람골 도장의 바람 배지를 받으면 비전머신 「하늘날기」를 받아요.'
      : fainted ? `${SPECIES[fainted.species]?.name ?? '루미'}이(가) 기절해서 날 수 없어요.` : '하늘날기를 아는 루미가 파티에 없어요. (가방의 비전머신으로 가르치거나 보관함에서 데려오세요)';
    const fare = `${TAXI_FARE.toLocaleString()}G`;
    const flyable = (id: string, m: MapMeta) => id === 'farm' || (m.kind === 'town' && seen.has(id));
    const pin = (id: string, m: MapMeta) => {
      const cur = id === here;
      const town = m.kind === 'town' || m.kind === 'farm';
      const canFlyPin = flyable(id, m);
      const picked = this.mapPick === id;
      const name = m.name.split(' · ')[0];
      if (m.kind === 'route' && !cur) return '';
      const style = `left:${(m.x / 360) * 100}%;top:${(m.y / 240) * 100}%`;
      if (town) {
        const ring = id === 'crown' || id === 'sol_citadel' ? '#f0c84a' : gymType[id] ? (TYPE_COLORS[gymType[id] as keyof typeof TYPE_COLORS] ?? '#a88ad8') : '#fff8ec';
        const trialTag = id.startsWith('sol_') && gymType[id] ? ` · ${gymType[id]} 시련` : gymType[id] ? ` · ${gymType[id]} 도장` : id === 'crown' ? ' · 루미 리그' : id === 'sol_citadel' ? ' · 아스트랄 성채' : '';
        return `<div class="ph-pin town ${cur ? 'cur' : ''} ${picked ? 'picked' : ''}" ${canFlyPin ? `data-mappick="${id}"` : ''} style="${style};${canFlyPin ? 'cursor:pointer' : ''}" data-tip="${esc(name)}${trialTag}${canFlyPin ? ' (클릭: 빠른 이동)' : ''}">
          <span class="dot" style="--ring:${ring}"></span><span class="lbl">${esc(name)}</span>${cur ? '<span class="here">▼</span>' : ''}</div>`;
      }
      return `<div class="ph-pin spot ${m.kind} ${cur ? 'cur' : ''}" style="${style}" data-tip="${esc(name)}"><span class="dot"></span>${cur ? `<span class="lbl">${esc(name)}</span><span class="here">▼</span>` : ''}</div>`;
    };
    const goalMeta = MAP_META[guide.targetMap];
    const goalPin = goalMeta && goalMeta.x > 0 && (goalMeta.region ?? 'lumina') === reg
      ? `<div class="ph-pin goal" style="left:${(goalMeta.x / 360) * 100}%;top:${(goalMeta.y / 240) * 100}%" data-tip="★ 다음 목표: ${esc(guide.title)} (${esc(goalMeta.name.split(' · ')[0])})"><span class="goal-star">★</span></div>`
      : '';
    const pickMeta = this.mapPick ? MAP_META[this.mapPick] : null;
    const travelList = known.filter(([id, m]) => flyable(id, m)).sort((a, b) => (a[0] === 'farm' ? -1 : b[0] === 'farm' ? 1 : (a[1].tier ?? 0) - (b[1].tier ?? 0)));
    const regionTabs = `<div class="ph-tabs" style="margin-bottom:4px">
      <button data-mapregion="lumina" class="${reg === 'lumina' ? 'on' : ''}">🗺️ 루미나 본토</button>
      <button data-mapregion="solaris" class="${reg === 'solaris' ? 'on' : ''}">⛵ 솔라리스 군도 (Lv.60+)</button>
    </div>`;
    const solarisHint = reg === 'solaris' && known.length === 0
      ? `<div class="ph-small" style="margin-bottom:4px;padding:5px 8px;border-radius:6px;background:rgba(56,189,248,0.14);color:#1d4ed8">⛵ <b>5번 도로(물결항 인근) 남쪽 해변 부두</b>에서 Lv.60 이상 루미를 데리고 해오름 선장님의 쾌속선을 타면 솔라리스 군도로 출항할 수 있어요!</div>`
      : '';
    const mapSrc = reg === 'solaris' ? 'assets/ui/worldmap_solaris.png' : 'assets/ui/worldmap.png';
    return `${regionTabs}${solarisHint}<div class="ph-map">
        <img src="${mapSrc}" alt="">
        <canvas class="ph-map-bg" width="720" height="480"></canvas>
        <canvas class="ph-map-fog" width="360" height="240"></canvas>
        ${known.map(([id, m]) => pin(id, m)).join('')}
        ${goalPin}
        <div class="ph-tip" hidden></div>
      </div>
      <div class="ph-mapbar"><span>📍 <b>${esc(MAP_META[here as keyof typeof MAP_META]?.name ?? '?')}${esc(owner)}</b> · ★ ${esc(goalMeta?.name.split(' · ')[0] ?? '')}</span><span>마을 ${knownTowns}/${towns} · 탐험 ${known.length}/${places.length}</span></div>
      ${this.ctx!.inGym?.() ? `<div class="ph-flybar"><span class="ph-small">퍼즐에 막혔나요?</span><button data-gym-exit class="ph-btn sm">🚪 도장 입구로 돌아가기</button></div>` : ''}
      <div class="ph-flybar">
        ${inCave
          ? `<span class="ph-small">동굴 안에서는 날아오를 수 없어요.</span><button data-escape-cave class="ph-btn sm">🪢 동굴 탈출 (가까운 마을로)</button>`
          : !hasBadge
            ? `<span class="ph-small">🕊️ 하늘날기: ${esc(flyNeed)}</span>`
          : pickMeta
            ? `<span>${taxi ? '🚕' : '🕊️'} <b>${esc(pickMeta.name.split(' · ')[0])}</b></span><div class="ph-acts">${taxi
              ? `<button data-taxito="${this.mapPick}" class="ph-btn sm" ${me.gold < TAXI_FARE ? 'disabled' : ''}>🚕 택시 (${fare})</button>`
              : `<button data-flyto="${this.mapPick}" class="ph-btn sm">${esc(flyer)}의 하늘날기</button>`}<button data-mappick="" class="ph-btn sm ghost">취소</button></div>`
            : taxi
              ? `<span class="ph-small">🚕 ${esc(flyNeed)} 택시(${fare})로 갈 수 있어요${me.gold < TAXI_FARE ? ' — 돈이 모자라요' : ''}:</span><div class="ph-flychips">${travelList.map(([id, m]) => `<button data-taxito="${id}" class="ph-flychip ${id === here ? 'cur' : ''}" ${me.gold < TAXI_FARE ? 'disabled' : ''} title="${esc(m.name)}(으)로 택시 (${fare})">${esc(m.name.split(' · ')[0])}</button>`).join('')}</div>`
              : `<span class="ph-small">🕊️ ${esc(flyer)}의 하늘날기:</span><div class="ph-flychips">${travelList.map(([id, m]) => `<button data-flyto="${id}" class="ph-flychip ${id === here ? 'cur' : ''}" title="${esc(m.name)}으로 즉시 이동">${esc(m.name.split(' · ')[0])}</button>`).join('')}</div>`}
      </div>`;
  },
  /** 안개: 구름 무늬(3단 + 디더 가장자리), 가 본 곳 주변만 걷힘 */
  drawFog(n: HTMLElement, me: PlayerState) {
    const { id: here } = this.ctx!.here();
    const curReg = (MAP_META[here as keyof typeof MAP_META]?.region ?? 'lumina') as 'lumina' | 'solaris';
    const reg = (this.mapRegion || curReg) as 'lumina' | 'solaris';
    const mapImg = reg === 'solaris' ? worldmapSolarisImg : worldmapImg;
    const bg = n.querySelector<HTMLCanvasElement>('.ph-map canvas.ph-map-bg');
    if (bg) {
      const paintBg = () => { if (mapImg.complete && mapImg.naturalWidth > 0) bg.getContext('2d')?.drawImage(mapImg, 0, 0, 720, 480); };
      if (mapImg.complete && mapImg.naturalWidth > 0) paintBg();
      else mapImg.addEventListener('load', paintBg, { once: true });
    }
    const cv = n.querySelector<HTMLCanvasElement>('.ph-map canvas.ph-map-fog'); if (!cv) return;
    const g = cv.getContext('2d')!, W = 360, H = 240, img = g.createImageData(W, H);
    const seen = new Set([...(me.visited ?? []), here]);
    // 각 칸은 '가장 가까운 장소'를 따름: 가 본 곳이 더 가까우면 걷힘 → 모두 가 보면 바다까지 전부 보임
    const pts = Object.entries(MAP_META).filter(([, m]) => (m.region ?? 'lumina') === reg && m.x > 0 && m.kind !== 'room');
    const vis = pts.filter(([id]) => seen.has(id)).map(([, m]) => [m.x, m.y] as const);
    const unv = pts.filter(([id]) => !seen.has(id)).map(([, m]) => [m.x, m.y] as const);
    const B = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const tones = [[184, 196, 216], [214, 222, 236], [236, 241, 249], [250, 252, 255]];
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let dv = 1e9, du = 1e9;
      for (const [px, py] of vis) dv = Math.min(dv, Math.hypot(x - px, (y - py) * 1.1));
      for (const [px, py] of unv) du = Math.min(du, Math.hypot(x - px, (y - py) * 1.1));
      // 가 본 곳에서 너무 멀면(바다 끝) 아직 안개, 경계는 8칸에 걸쳐 디더
      const wob = 5 * Math.sin(x / 9 + Math.sin(y / 7) * 1.8) * Math.cos(y / 11 - x / 23) + 2.5 * Math.sin((x + y * 1.3) / 4.7);   // 구름 경계를 구불구불하게
      const open = Math.min((du - dv + wob) / 8 + 0.5, (34 - dv + wob) / 8 + 0.5);
      const b = (B[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
      const fog = unv.length ? 1 - Math.max(0, Math.min(1, open)) : 0;
      const i = (y * W + x) * 4;
      if (fog <= 0 || fog < b * 0.9) { img.data[i + 3] = 0; continue; }
      const v = 0.5 + 0.28 * Math.sin(x / 11 + Math.sin(y / 15) * 2.2) * Math.cos(y / 12 - x / 33) + 0.16 * Math.sin((x * 0.7 + y) / 6.5) + 0.08 * Math.sin(x / 3.1 - y / 4.3);
      const edge = fog < 0.55;
      const k = edge ? 0 : v < 0.38 ? 1 : v < 0.62 ? 2 : 3;
      const [r, gg, bb] = tones[k];
      img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = bb; img.data[i + 3] = 250;
    }
    g.putImageData(img, 0, 0);
  },

  // ── 나의 루미 · PC 보관함 · 상세 정보 (폴더블 와이드 수치 그래프 · 능력치작 · 기술 · 도구 · 루미 양도) ──
  lumiSummary(me: PlayerState, c: CreatureInst, where: 'party' | 'box', idx: number) {
    const detail = renderLumiDetailView(me, c, where, idx, this.lumiTab, this.lumiMoveSlot, this.lumiCapStat, this.lumiWide);
    const ctx = this.ctx;
    const isOnline = !!ctx?.online();
    const others = isOnline ? ctx!.roster().filter((r) => r.id !== me.id) : [];
    const blockedLast = where === 'party' && me.party.length <= 1;
    const giftBar = `<div class="ph-card ph-col" style="margin-top:8px;padding:8px 10px;gap:6px;background:rgba(255,247,232,0.95);border:1px solid #d4a65a">
      <div class="ph-row" style="justify-content:space-between">
        <b class="ph-small">🎁 루미 양도 (다른 플레이어에게 선물)</b>
        <span class="ph-small" style="opacity:.75">${isOnline ? `접속 중 ${others.length}명` : '멀티플레이 전용'}</span>
      </div>
      ${!isOnline
        ? `<div class="ph-small" style="opacity:.78">멀티플레이에 접속하면 다른 플레이어에게 이 루미를 양도할 수 있어요! (근처 플레이어에게 <b>E</b> 키로도 가능)</div>`
        : blockedLast
          ? `<div class="ph-small" style="color:#b45309">파티의 마지막 1마리 루미는 양도할 수 없어요. 다른 루미를 파티에 추가해 주세요!</div>`
          : others.length === 0
            ? `<div class="ph-small" style="opacity:.78">현재 서버에 양도할 다른 접속 플레이어가 없어요. 친구가 접속하면 여기나 근접 E 메뉴에서 양도할 수 있어요!</div>`
            : `<div class="ph-row" style="gap:6px;flex-wrap:wrap">
                <select data-lgift-target class="ph-in" style="flex:1;min-width:130px;padding:4px 8px;font-size:12px">
                  ${others.map((o) => `<option value="${esc(o.id)}">${esc(o.name)}</option>`).join('')}
                </select>
                <button type="button" data-lgift-send="${where}:${idx}" class="ph-btn sm">🎁 양도 신청</button>
              </div>`}
    </div>`;
    return `${detail}${giftBar}`;
  },

  partyApp(me: PlayerState) {
    if (!me.party.length && !me.box.length) return '<div class="ph-empty">아직 파트너가 없어요.<br>별빛 마을 <b>마을회관</b>의 오 이장님을 찾아가 보세요!</div>';
    if (this.inspectTarget) {
      const list = this.inspectTarget.where === 'party' ? me.party : me.box;
      const target = list[this.inspectTarget.index];
      if (target) return this.lumiSummary(me, target, this.inspectTarget.where, this.inspectTarget.index);
      this.inspectTarget = null;
    }
    const tabs = `<div class="ph-tabs">
      <button data-ptab="party" class="${this.partyTab === 'party' ? 'on' : ''}">파티 (${me.party.length}/6)</button>
      <button data-ptab="box" class="${this.partyTab === 'box' ? 'on' : ''}">💻 PC 보관함 (${me.box.length})</button>
    </div>`;
    if (this.partyTab === 'box') {
      const boxHeader = `<div class="ph-heldbar">💻 PC 보관함 <b>${me.box.length}마리</b><span>파티 ${me.party.length}/6 · 상세/교체/꺼내기</span></div>`;
      if (!me.box.length) {
        return `${tabs}${boxHeader}<div class="ph-empty">PC 보관함이 비어 있어요.<br>파티가 6마리 가득 찬 상태에서 새 루미를 잡거나,<br>파티에서 <b>[보관]</b>을 누르면 여기에 안전하게 보관돼요!</div>`;
      }
      return `${tabs}${boxHeader}<div class="ph-list">${me.box.map((c, i) => {
        const sp = SPECIES[c.species], max = maxHpOf(c), r = Math.max(0, c.hp / max);
        const swapping = this.swapBoxIdx === i;
        const releasing = this.releaseConfirmIdx === i;
        return `<div class="ph-card ph-col" style="gap:5px">
          <div class="ph-row" style="gap:8px">
            <span class="lumi-icon" style="background-image:url(assets/lumi/${c.species}.png);width:44px;height:44px;background-size:264px 44px;flex-shrink:0"></span>
            <div class="flex-1 min-w-0">
              <div class="ph-row"><b>${sp?.name ?? c.species}</b>${sp ? typeChip(sp.type) : ''}<span class="ml-auto">Lv.${c.level}</span></div>
              <div class="ph-hp"><i style="width:${r * 100}%;background:${r > 0.5 ? '#5fc04a' : r > 0.2 ? '#f0c84a' : '#e0473b'}"></i></div>
              <div class="ph-row ph-small"><span>HP ${c.hp}/${max}</span><span class="ml-auto">${sp?.kind ?? ''}</span></div>
            </div>
          </div>
          <div class="ph-acts" style="flex-wrap:wrap">
            <button data-insp="box:${i}" class="ph-btn sm ghost">상세</button>
            ${me.party.length < 6 ? `<button data-box-out="${i}" class="ph-btn sm">파티로 꺼내기</button>` : ''}
            <button data-box-swapopen="${i}" class="ph-btn sm ${swapping ? '' : 'ghost'}">${swapping ? '교체 취소' : '파티와 교체'}</button>
            ${releasing
              ? `<button data-box-relyes="${i}" class="ph-btn sm" style="background:#c8453c;border-color:#7a201a">정말 놓아주기</button><button data-box-relno class="ph-btn sm ghost">취소</button>`
              : `<button data-box-rel="${i}" class="ph-btn sm ghost">놓아주기</button>`}
          </div>
          ${swapping ? `<div class="ph-swapbox"><div class="ph-small" style="margin-bottom:3px">어느 파티 루미와 바꿀까요?</div><div class="ph-acts" style="flex-wrap:wrap">${me.party.map((pc, pi) => `<button data-box-swap="${pi}:${i}" class="ph-btn sm ghost">${pi + 1}. ${esc(SPECIES[pc.species]?.name ?? pc.species)} Lv.${pc.level}</button>`).join('')}</div></div>` : ''}
        </div>`;
      }).join('')}</div>
      <div class="ph-foot">루미 센터 PC 단말기 · 휴대폰에서 언제든 관리할 수 있어요</div>`;
    }
    const candyCount = countItem(me, 'star_candy');
    const astralCandyCount = countItem(me, 'astral_candy');
    const activePassives = activePartyPassives(me.party);
    const passiveBar = activePassives.length
      ? `<div class="ph-card ph-col" style="padding:7px 9px;gap:4px;margin-bottom:6px;background:rgba(255,250,232,0.92)">
          <b class="ph-small">✨ 파티 ${me.party.length}마리 적용 패시브 (PC 보관함 제외 · 레벨 비례)</b>
          <div style="display:flex;flex-wrap:wrap;gap:4px">${activePassives.map((ap) => `<span class="ph-small" style="padding:2px 6px;border-radius:6px;background:rgba(168,104,58,0.14);border:1px solid rgba(168,104,58,0.28)" title="${esc(ap.desc)}">${ap.icon} ${esc(ap.name)} +${ap.pct}%</span>`).join('')}</div>
        </div>`
      : '';
    return `${tabs}${passiveBar}<div class="ph-list">${me.party.map((c, i) => {
      const sp = SPECIES[c.species], max = maxHpOf(c), r = Math.max(0, c.hp / max);
      const sheetUrl = lumiSheetUrl(c.species, i === 0 ? me.lumiCoord : '');
      const natName = c.nature ? NATURES[c.nature]?.name : '';
      const heldName = c.heldItem ? ITEMS[c.heldItem]?.name : '';
      const shinyCss = c.shiny ? ';filter:hue-rotate(38deg) saturate(1.3)' : '';
      const pas = lumiPassive(c.species, c.level);
      return `<div class="ph-card ${i === 0 ? 'lead' : ''}">
        <span class="lumi-icon" style="background-image:url(${sheetUrl});width:48px;height:48px;background-size:288px 48px;cursor:pointer${shinyCss}" data-insp="party:${i}" title="눌러서 상세 · 능력치작 열기"></span>
        <div class="flex-1 min-w-0">
          <div class="ph-row"><b>${i === 0 ? '★ ' : ''}${c.shiny ? '✨' : ''}${sp.name}</b>${typeChip(sp.type)}<span class="ml-auto">Lv.${c.level}</span></div>
          <div class="ph-hp"><i style="width:${r * 100}%;background:${r > 0.5 ? '#5fc04a' : r > 0.2 ? '#f0c84a' : '#e0473b'}"></i></div>
          <div class="ph-row ph-small"><span>HP ${c.hp}/${max}</span><span class="ml-auto">${natName ? `${natName}` : sp.kind}${heldName ? ` · 🎒${heldName}` : ''}</span></div>
          <div class="ph-small ph-help1">${esc(pas.text)}</div>
          <div class="ph-acts" style="margin-top:3px;flex-wrap:wrap">
            <button data-insp="party:${i}" class="ph-btn sm ghost">상세</button>
            ${i > 0 ? `<button data-partner="${i}" class="ph-btn sm">대표</button>` : '<span class="ph-small ph-ok">★ 파트너</span>'}
            ${i > 0 ? `<button data-pswap="${i}:${i - 1}" class="ph-btn sm ghost" title="위로">▲</button>` : ''}
            ${i < me.party.length - 1 ? `<button data-pswap="${i}:${i + 1}" class="ph-btn sm ghost" title="아래로">▼</button>` : ''}
            ${me.party.length > 1 ? `<button data-box-in="${i}" class="ph-btn sm ghost">보관</button>` : ''}
            ${candyCount > 0 && c.level < MAX_LEVEL ? `<button data-usecandy="${i}:star_candy" class="ph-btn sm">🍬 Lv.+1 (${candyCount})</button>` : ''}
            ${astralCandyCount > 0 && c.level < MAX_LEVEL ? `<button data-usecandy="${i}:astral_candy" class="ph-btn sm">🌟 Lv.+3 (${astralCandyCount})</button>` : ''}
          </div>
        </div></div>`;
    }).join('')}</div>
    <div class="ph-foot">보관함 ${me.box.length}마리 · 파티는 최대 6마리 (상세 버튼으로 기술 · 능력치 확인)</div>`;
  },

  // ── 가방 ──
  bagApp(me: PlayerState) {
    const c = this.ctx!, held = c.held();
    // 칸 키: 's:<가방 칸>' (소지품) · 'b:<아이템>' (모험 가방)
    // 도구는 아래에 내구도 막대 (초록 → 노랑 → 빨강)
    const durBar = (key: string, id: string) => {
      const max = ITEMS[id]?.durability; if (!max || !key.startsWith('s:')) return '';
      const cur = me.inventory[Number(key.slice(2))]?.dur ?? max, r = Math.max(0, Math.min(1, cur / max));
      return `<em class="ph-dur"><u style="width:${Math.round(r * 100)}%;background:${r > 0.5 ? '#5ec85a' : r > 0.2 ? '#e8c03a' : '#e0473b'}"></u></em>`;
    };
    const cell = (key: string, id: string, q: number, on = false) => {
      const shinyGlow = id === 'shiny_lumi_ball' ? 'background:radial-gradient(circle,#fffbe0 0%,#ffe58a 58%,#ffd070 100%);border-color:#e8a820;box-shadow:0 0 8px rgba(255,216,80,0.85)' : '';
      return `<button class="ph-cell ${this.bagPick === key ? 'on' : ''} ${on ? 'held' : ''}" data-item="${key}" style="${shinyGlow}" title="${esc(ITEMS[id]?.name ?? id)}"><span class="px-icon" style="${iconStyle(ITEMS[id]?.icon ?? id, 32)}"></span>${q > 1 ? `<b>${q}</b>` : ''}${on ? '<i>✋</i>' : ''}${durBar(key, id)}</button>`;
    };
    const groups: [string, (t: string) => boolean][] = [['도구', (t) => t === 'tool'], ['씨앗', (t) => t === 'seed'], ['육성 · 지닌 도구', (t) => t === 'held' || t === 'train'], ['작물 · 재료 · 음식', (t) => t === 'crop' || t === 'material' || t === 'food'], ['설치물', (t) => t === 'placeable'], ['중요한 물건', (t) => t === 'key']];
    const slots = me.inventory.map((s, i) => ({ s, i })).filter(({ s }) => s.itemId && s.quantity > 0 && ITEMS[s.itemId]);
    const used = slots.length;
    const sec = groups.map(([name, f]) => { const list = slots.filter(({ s }) => f(ITEMS[s.itemId!].type)); return list.length ? `<div class="ph-sec">${name} <span>${list.length}칸</span></div><div class="ph-cells">${list.map(({ s, i }) => cell(`s:${i}`, s.itemId!, s.quantity, i === held)).join('')}</div>` : ''; }).join('');
    const adv = Object.entries(me.bag).filter(([, q]) => q > 0);
    // 선택한 아이템 설명 + 할 수 있는 일
    let detail = '<span class="ph-small">아이템을 누르면 설명과 할 수 있는 일이 나와요</span>';
    if (this.bagPick) {
      const [kind, v] = this.bagPick.split(':');
      const id = kind === 's' ? me.inventory[Number(v)]?.itemId : v;
      const it = id ? ITEMS[id] : null;
      if (it) {
        const acts = kind === 's' ? c.bagActions(Number(v)) : [];
        const dur = kind === 's' && it.durability ? ` · 내구도 ${me.inventory[Number(v)]?.dur ?? it.durability}/${it.durability}` : '';
        const fieldHealHtml = kind === 'b' && (it.heal || it.revive) && me.party.length
          ? `<div class="ph-small" style="margin-top:6px;font-weight:700">${it.revive ? '✨ 깨울 루미 선택:' : '💚 필드에서 바로 회복할 루미 선택:'}</div>
            <div class="ph-acts" style="flex-wrap:wrap;margin-top:4px">${me.party.map((pc, pi) => {
              const sp = SPECIES[pc.species], max = maxHpOf(pc), full = pc.hp >= max, ko = pc.hp <= 0;
              const off = it.revive ? !ko : full || ko;
              return `<button data-bagheal="${it.id}:${pi}" class="ph-btn sm ${off ? 'ghost' : ''}" ${off ? 'disabled' : ''}>${esc(sp?.name ?? pc.species)} ${pc.hp}/${max}${ko ? ' (기절)' : full ? ' (가득)' : ''}</button>`;
            }).join('')}</div>`
          : kind === 'b' && it.field
            ? `<div class="ph-acts" style="margin-top:4px"><button data-bagfield="${it.id}" class="ph-btn sm">${it.field.kind === 'shinyBall' ? '✨ 열기' : '사용하기'}</button></div>`
            : '';
        const storable = kind === 's' && it.type !== 'tool' && it.type !== 'key';
        const storeHtml = storable ? `<div class="ph-acts" style="margin-top:4px"><button data-store="${v}" class="ph-btn sm ghost">📦 창고에 넣기 (전부)</button></div>` : '';
        detail = `<b>${it.name}</b> <span class="ph-small">보유 ${countItem(me, it.id)}개${it.sellPrice ? ` · 출하 ${it.sellPrice}G` : ''}${dur}</span><br>${esc(it.description)}
          ${acts.length ? `<div class="ph-acts">${acts.map((a, k) => `<button data-act="${k}" class="ph-btn sm ${a.primary ? '' : 'ghost'}">${esc(a.label)}</button>`).join('')}</div>` : fieldHealHtml || (kind === 'b' ? '<div class="ph-small" style="margin-top:4px">배틀 중 가방에서 써요</div>' : '')}
          ${storeHtml}`;
      } else if (id) {
        detail = `<b>신규 아이템 (${esc(id)})</b><br><span class="ph-small">🔄 최신 업데이트가 반영된 아이템이에요! 브라우저를 새로고침(F5)하면 아이콘과 열기 버튼이 정상 표시됩니다.</span>`;
      } else this.bagPick = '';
    }
    const h = me.inventory[held]?.itemId ? ITEMS[me.inventory[held].itemId!] : null;
    // 지금 켜진 효과 (기피 · 유인)
    const effects = [
      (me.repelMin ?? 0) > 0 ? `🧴 기피 ${me.repelMin}분` : '',
      (me.lureMin ?? 0) > 0 ? `🌸 유인 ${me.lureMin}분` : '',
    ].filter(Boolean);
    // 아이템 창고 · 우편 주문
    const stored = Object.entries(me.storage ?? {}).filter(([id, q]) => q > 0 && ITEMS[id]);
    const catalog = mailSeedCatalog(me);
    const orders = me.mailOrders ?? [];
    return `<div class="ph-heldbar">✋ 손에 든 것: <b>${h ? h.name : '없음'}</b><span>Space · 좌클릭으로 사용</span></div>
      ${effects.length ? `<div class="ph-quest-route">${effects.map((e) => `<span>${e}</span>`).join('')}</div>` : ''}
      ${sec || '<div class="ph-none">소지품이 비어 있어요. 마을 소라네 루미 마트에서 도구를 사 보세요!</div>'}
      <div class="ph-sec">모험 가방 <span>배틀 · 필드에서 사용</span></div>
      <div class="ph-cells">${adv.map(([id, q]) => cell(`b:${id}`, id, q)).join('') || '<div class="ph-none">비어 있어요</div>'}</div>
      <div class="ph-detail">${detail}</div>
      <div class="ph-sec">📦 아이템 창고 <span>${stored.length}종 · 어디서나 넣고 빼기</span></div>
      <div class="ph-cells">${stored.map(([id, q]) => `<button class="ph-cell" data-unstore="${id}" title="${esc(ITEMS[id].name)} — 눌러서 가방으로"><span class="px-icon" style="${iconStyle(ITEMS[id].icon, 32)}"></span>${q > 1 ? `<b>${q}</b>` : ''}</button>`).join('') || '<div class="ph-none">비어 있어요. 소지품을 누르고 "창고에 넣기"</div>'}</div>
      <div class="ph-sec">📮 우편 씨앗 주문 <span>가 본 마을 마트 씨앗 · 내일 아침 도착 · 배송비 ${MAIL_FEE}G</span></div>
      ${orders.length ? `<div class="ph-small">배송 중: ${orders.map((o) => `${esc(ITEMS[o.itemId]?.name ?? o.itemId)} ×${o.qty}`).join(' · ')}</div>` : ''}
      <div class="ph-acts" style="flex-wrap:wrap">${catalog.map((e) => `<button data-mail="${e.itemId}" class="ph-btn sm ghost" title="${esc(ITEMS[e.itemId].description)}"><span class="px-icon" style="${iconStyle(ITEMS[e.itemId].icon, 16)}"></span> ${esc(ITEMS[e.itemId].name)} ×5 · ${e.price * 5 + MAIL_FEE}G</button>`).join('') || '<div class="ph-none">마을에 가 보면 그 마을 씨앗을 주문할 수 있어요</div>'}</div>
      <div class="ph-foot">소지품 ${used}/${me.inventory.length}칸</div>`;
  },

  // ── 도감 (루미 도감 · 생활 도감 90종 & 마을 특산물) ──
  dexApp(me: PlayerState) {
    const all = DEX_ORDER;   // 전설 · 환상은 맨 뒤 번호
    const seen = new Set(me.seen), caught = new Set(me.caught);
    const goal = all.filter((sp) => sp.legend !== 'myth'), done = goal.filter((sp) => caught.has(sp.id)).length;
    const lsum = lifeDexSummary(me);
    const modeTabs = `<div class="ph-tabs" style="margin-bottom:6px">
      <button data-dexmode="lumi" class="${this.dexMode === 'lumi' ? 'on' : ''}">🐾 루미 도감 (${caught.size}/${all.length})</button>
      <button data-dexmode="life" class="${this.dexMode === 'life' ? 'on' : ''}">🌿 생활 도감 (${lsum.total}/${lsum.max})</button>
    </div>`;
    if (this.dexMode === 'life') {
      return `${modeTabs}${renderLifeDexApp(me, this.lifeDexTab)}`;
    }
    return `${modeTabs}<div class="ph-dexhead"><span>본 루미 <b>${seen.size}</b></span><span>잡은 루미 <b>${caught.size}</b></span><span>완성 <b>${done}/${goal.length}</b></span></div>
      ${done >= goal.length ? '<div class="ph-heldbar">🏆 루미 도감 완성! 별의 요람에서 루미 마스터가 기다리고 있어요.</div>' : ''}
      <div class="ph-dex">${all.map((sp, i) => {
        const s = seen.has(sp.id) || caught.has(sp.id), c = caught.has(sp.id);
        return `<div class="ph-dexcell ${s ? '' : 'unk'}" title="${s ? `${sp.name} · ${typeName(sp.type)} · ${esc(sp.description)}` : '??? — 아직 한 번도 겨뤄 보지 못한 루미'}">
          <span class="no">${String(i + 1).padStart(3, '0')}</span>
          <span class="lumi-icon" style="background-image:url(assets/lumi/${sp.id}.png);width:40px;height:40px;background-size:240px 40px;${s ? (sp.legend ? 'filter:drop-shadow(0 0 3px rgba(255,216,96,0.9))' : '') : 'filter:brightness(0)'}"></span>
          <span class="nm">${s ? sp.name : '???'}</span>${sp.legend && s ? `<span class="ph-small" style="color:${sp.legend === 'myth' ? '#d0547a' : '#6a4ab8'}">${sp.legend === 'myth' ? '환상' : '전설'}</span>` : ''}${c ? `<span class="ball px-icon" style="${iconStyle('lumi_ball', 14)}"></span>` : ''}</div>`;
      }).join('')}</div>
      <div class="ph-foot">상단 [🌿 생활 도감] 탭에서 농사·채광·낚시 90종과 마을 특산물을 확인하세요!</div>`;
  },

  // ── 제작 · 요리 노트 ──
  recipeApp(me: PlayerState) {
    const allList = Object.values(RECIPES).sort((x, y) => Number(!!y.starter) - Number(!!x.starter) || (x.badges ?? 0) - (y.badges ?? 0));
    const list = allList.filter((r) => this.recipeTab === 'all' ? true : this.recipeTab === 'kitchen' ? r.station === 'kitchen' : r.station !== 'kitchen');
    const rtabs = `<div class="ph-tabs" style="margin-bottom:6px">
      <button data-rtab="all" class="${this.recipeTab === 'all' ? 'on' : ''}">전체 (${allList.length})</button>
      <button data-rtab="workbench" class="${this.recipeTab === 'workbench' ? 'on' : ''}">🔨 공방 (${allList.filter((r) => r.station !== 'kitchen').length})</button>
      <button data-rtab="kitchen" class="${this.recipeTab === 'kitchen' ? 'on' : ''}">🍳 요리 (${allList.filter((r) => r.station === 'kitchen').length})</button>
    </div>`;
    return `${rtabs}<div class="ph-list">${list.map((r) => {
      const out = ITEMS[r.out];
      const known = me.recipes.includes(r.id) || (!!r.autoUnlockByBadge && me.badges.length >= (r.badges ?? 0));
      const ok = known && Object.entries(r.in).every(([id, q]) => countItem(me, id) >= q);
      const mats = Object.entries(r.in).map(([id, q]) => { const h = countItem(me, id); return `<span class="${h >= q ? '' : 'ph-bad'}"><span class="px-icon" style="${iconStyle(ITEMS[id].icon, 16)}"></span>${ITEMS[id].name} ${h}/${q}</span>`; }).join('');
      const isCook = r.station === 'kitchen';
      const lockMsg = r.autoUnlockByBadge
        ? `🔒 배지 ${r.badges ?? 0}개 달성 시 자동 해금`
        : `🔒 ${NPCS[r.teacher ?? '']?.name ?? '공방'}에게 배우기 · 배지 ${r.badges ?? 0}개`;
      const statBadge = known && out.food ? `<span class="ph-small" style="color:#2d7a44">🍚+${out.food}${out.partyHeal ? ` · 💚+${out.partyHeal}` : ''}</span>` : '';
      return `<div class="ph-card ${known ? '' : 'locked'}">
        <span class="px-icon" style="${iconStyle(out.icon, 36)}${known ? '' : ';filter:grayscale(1) brightness(.6)'}"></span>
        <div class="flex-1 min-w-0"><div class="ph-row" style="gap:4px"><b>${known ? out.name : '???'}</b>${r.qty > 1 ? `<span class="ph-small">×${r.qty}</span>` : ''}${isCook ? '<span class="ph-small" style="color:#b85a1c">🍳요리</span>' : ''}${statBadge}${ok ? '<span class="ml-auto ph-ok">제작 가능</span>' : ''}</div>
          <div class="ph-mats">${known ? mats : lockMsg}</div></div></div>`;
    }).join('')}</div>
    <div class="ph-foot">제작: 집 작업대 · 볼 공방 · 연구소 / 요리: 집 부엌 · 마을 모닥불</div>`;
  },

  // ── 배지 & 솔라리스 성좌 인장 ──
  badgeApp(me: PlayerState) {
    const has = new Set(me.badges);
    const luminaGot = BADGES.filter(([id]) => has.has(id)).length;
    const solarisGot = SOLARIS_SEALS.filter(([id]) => has.has(id)).length;
    return `<div class="ph-sec" style="margin-top:0">루미나 지방 도장 배지 <span>${luminaGot} / 8</span></div>
    <div class="ph-badges">${BADGES.map(([id, town, leader, type], i) => {
      const got = has.has(id);
      return `<div class="ph-badge ${got ? 'got' : ''}"><span class="px-icon" style="${iconStyle(ITEMS[id]?.icon ?? id, 32)}${got ? '' : ';filter:brightness(0) opacity(.3)'}"></span>
        <span class="nm">${got ? ITEMS[id]?.name ?? '' : `${i + 1}번째`}</span><span class="ph-small">${town}<br>${leader} · ${type}</span></div>`;
    }).join('')}</div>
    <div class="ph-progress"><i style="width:${(luminaGot / 8) * 100}%"></i><span>${luminaGot} / 8</span></div>
    <div class="ph-sec" style="margin-top:10px">⛵ 솔라리스 군도 성좌 인장 <span>${solarisGot} / 6</span></div>
    <div class="ph-badges">${SOLARIS_SEALS.map(([id, town, leader, type], i) => {
      const got = has.has(id);
      return `<div class="ph-badge ${got ? 'got' : ''}"><span class="px-icon" style="${iconStyle(ITEMS[id]?.icon ?? id, 32)}${got ? '' : ';filter:brightness(0) opacity(.3)'}"></span>
        <span class="nm">${got ? ITEMS[id]?.name ?? '' : `제${i + 1}시련`}</span><span class="ph-small">${town}<br>${leader} · ${type}</span></div>`;
    }).join('')}</div>
    <div class="ph-progress"><i style="width:${(solarisGot / 6) * 100}%;background:linear-gradient(90deg,#38bdf8,#a855f7)"></i><span>${solarisGot} / 6</span></div>
    <div class="ph-foot">배지 8개 → 왕관 시티 리그 · 성좌 인장 6개 → 아스트랄 성채 (최대 Lv.150)</div>`;
  },

  /** 말풍선 스킨 HTML 미리보기 생성 */
  bubblePreviewHtml(bubbleId: string, sampleText = '안녕! 반가워요 ✨', compact = false): string {
    const skin = CHAT_BUBBLES[bubbleId] ?? CHAT_BUBBLES.default;
    const pad = compact ? '3px 8px' : '6px 14px';
    const fs = compact ? '10px' : '12px';
    return `<span style="display:inline-flex;align-items:center;gap:4px;padding:${pad};border-radius:9px;background:linear-gradient(180deg,${skin.bgTop},${skin.bgBottom});border:2px solid ${skin.borderOuter};box-shadow:inset 0 0 0 1.5px ${skin.borderInner},0 2px 4px rgba(0,0,0,0.22);color:${skin.textColor};font-weight:700;font-size:${fs};white-space:nowrap">${esc(sampleText)}</span>`;
  },

  /** 상점 내 구매 확인 전용 상세 탭 (상세 내용물 이미지 + 가격/잔액 + 구매/취소 버튼) */
  shopDetailView(me: PlayerState, prod: BmProduct): string {
    const cash = me.cash ?? 0;
    const afterCash = cash - prod.priceKrw;
    const canAfford = afterCash >= 0;
    const baseLook = me.look || 'm1';

    let showcase = '';
    if (prod.category === 'outfit') {
      // 정면 · 측면 · 뒷면 3방향 큰 캐릭터 도트 프리뷰
      showcase = `<div style="display:flex;align-items:center;justify-content:center;gap:18px;padding:14px;background:linear-gradient(180deg,#fffaf0,#f3dfb4);border:2px solid #d8b67c;border-radius:12px">
        <div style="text-align:center"><span style="${lookPortrait(prod.id, 2)}"></span><div class="ph-small" style="margin-top:4px">정면 모습</div></div>
        <div style="text-align:center"><span style="display:inline-block;width:60px;height:80px;background-image:url(assets/characters/${prod.id}.png);background-size:768px auto;background-position:-18px -100px;background-repeat:no-repeat;image-rendering:pixelated"></span><div class="ph-small" style="margin-top:4px">측면 모습</div></div>
        <div style="text-align:center"><span style="display:inline-block;width:60px;height:80px;background-image:url(assets/characters/${prod.id}.png);background-size:768px auto;background-position:-18px -292px;background-repeat:no-repeat;image-rendering:pixelated"></span><div class="ph-small" style="margin-top:4px">뒷면 모습</div></div>
      </div>`;
    } else if (prod.category === 'lumi') {
      // 기본 스타팅 루미 3종(새록·찰랑·모락) 착용 모습 전체 상세 프리뷰
      const names: Record<string, string> = { saerok: '🌱 새록', chalang: '💧 찰랑', morak: '🔥 모락' };
      showcase = `<div style="display:flex;flex-direction:column;align-items:center;gap:6px;padding:12px;background:linear-gradient(180deg,#f4fbf0,#dfeed8);border:2px solid #8fc97a;border-radius:12px">
        <div class="ph-small" style="font-weight:700;color:#2f6a35">🌱💧🔥 기본 스타팅 루미 3종 전용 치장 적용 모습</div>
        <div style="display:flex;align-items:center;justify-content:center;gap:20px">
          ${STARTER_LUMI_IDS.map((sp) => `<div style="display:flex;flex-direction:column;align-items:center;gap:2px">
            <span class="lumi-icon lumi-bounce" style="display:inline-block;background-image:url(${lumiSheetUrl(sp, prod.id)});width:56px;height:56px;background-size:336px 56px;image-rendering:pixelated"></span>
            <span class="ph-small"><b>${names[sp]}</b></span>
          </div>`).join('')}
        </div>
      </div>`;
    } else if (prod.category === 'bubble') {
      showcase = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px;background:linear-gradient(180deg,#2a3550,#182030);border:2px solid #6b7fd8;border-radius:12px">
        ${this.bubblePreviewHtml(prod.id, `${me.name}: 오늘도 별빛 마을에서 즐거운 하루 보내요! ✨`, false)}
        <span style="${lookPortrait(baseLook, 1.5)}"></span>
        <div class="ph-small" style="color:#d8e4ff">채팅 입력 시 캐릭터 머리 위에 표시되는 실제 말풍선 모습</div>
      </div>`;
    } else if (prod.category === 'theme') {
      const th = UI_THEMES[prod.id] ?? UI_THEMES.rural;
      showcase = `<div style="padding:12px;border-radius:12px;background:${th.bg};border:3px solid ${th.border};box-shadow:inset 0 0 0 2px ${th.borderBright}">
        <div style="padding:10px;border-radius:8px;background:${th.panel};color:${th.text};border:2px solid ${th.borderBright}">
          <div style="font-weight:700;font-size:13px;margin-bottom:4px">✨ ${esc(th.name)} 미리보기</div>
          <div style="font-size:11px;color:${th.textDim};margin-bottom:8px">${esc(th.desc)}</div>
          <div style="display:flex;gap:6px">
            <span style="padding:3px 10px;border-radius:6px;background:${th.accent};color:#fff;font-size:11px;font-weight:700">확인 버튼</span>
            <span style="padding:3px 10px;border-radius:6px;background:${th.panelAlt};color:#202438;font-size:11px">정보 패널</span>
          </div>
        </div>
      </div>`;
    } else {
      const iconId = prod.id === 'star_candy' ? 'star_candy' : 'name_ticket';
      const effectText = prod.id === 'star_candy'
        ? '원하는 루미의 레벨을 즉시 +1 올려 주며, 레벨업 기술 습득과 진화까지 바로 진행됩니다!'
        : '원하는 새 트레이너 닉네임으로 즉시 변경할 수 있습니다! (중복 시 자동 번호 부여)';
      showcase = `<div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;padding:16px;background:linear-gradient(180deg,#fffdf6,#f3e2bc);border:2px solid #d49a35;border-radius:12px">
        <span class="px-icon lumi-bounce" style="${iconStyle(iconId, 56)}"></span>
        <div class="ph-small" style="text-align:center;font-weight:700;color:#5e3620">${esc(effectText)}</div>
      </div>`;
    }

    return `<div class="ph-card ph-col" style="padding:10px 12px;gap:8px">
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px dashed #d8b67c;padding-bottom:6px">
        <div>
          <span class="bm-lock">${prod.category === 'theme' ? 'UI 테마' : prod.category === 'outfit' ? '트레이너 의상' : prod.category === 'lumi' ? '기본 루미 3종 전용 치장' : prod.category === 'bubble' ? '채팅 말풍선' : '특별 아이템'}</span>
          <div style="font-size:15px;font-weight:700;margin-top:2px">${esc(prod.name)}</div>
        </div>
        <button data-bmcancel class="ph-btn sm ghost">‹ 목록으로</button>
      </div>
      ${showcase}
      <div class="ph-small" style="line-height:1.45">${esc(prod.desc)}</div>
      <div class="bm-pay-summary" style="flex-direction:column;align-items:stretch;gap:4px">
        <div style="display:flex;justify-content:space-between;font-size:12px"><span>상품 가격</span><b>💎 ${formatCash(prod.priceKrw)}${prod.priceUsd ? ` (≈ ${formatUsd(prod.priceUsd)})` : ''}</b></div>
        <div style="display:flex;justify-content:space-between;font-size:12px"><span>현재 보유 캐쉬</span><span>${formatCash(cash)}</span></div>
        <div style="display:flex;justify-content:space-between;font-size:12px;border-top:1px solid #d8b67c;padding-top:4px">
          <span>구매 후 잔액</span>
          <b class="${canAfford ? 'ph-ok' : 'ph-bad'}">${canAfford ? formatCash(afterCash) : `캐쉬 부족 (${formatCash(Math.abs(afterCash))} 더 필요)`}</b>
        </div>
      </div>
      <div style="display:flex;gap:8px;margin-top:4px">
        <button data-bmcancel class="ph-btn ghost" style="flex:1">취소 (뒤로)</button>
        ${canAfford
          ? `<button data-bmconfirm="${prod.id}" class="ph-btn" style="flex:1.4">💎 구매하기 (즉시 적용)</button>`
          : `<button data-bmtab="cash" class="ph-btn" style="flex:1.4">💎 캐쉬 충전하러 가기</button>`}
      </div>
    </div>`;
  },

  // ── 캐쉬 상점 (폴더블 와이드 화면 · 클릭 시 미리보기 · 구매 버튼 클릭 시 상세 탭 확인) ──
  shopApp(me: PlayerState) {
    if (this.shopDetailId && BM_PRODUCT_MAP[this.shopDetailId]) {
      return this.shopDetailView(me, BM_PRODUCT_MAP[this.shopDetailId]);
    }
    if (!this.boutiqueMode && (this.shopTab === 'outfit' || this.shopTab === 'lumi')) {
      this.shopTab = 'item';
    }
    if (this.boutiqueMode && !['outfit', 'lumi', 'cash'].includes(this.shopTab)) {
      this.shopTab = 'outfit';
    }

    const tabs = this.boutiqueMode
      ? `<div class="ph-card" style="margin-bottom:4px;padding:6px 8px;background:linear-gradient(90deg,#fff0f6,#fff8ec);border-color:#e87ca8">
          <b class="ph-small" style="color:#9e2a5c">👗 별빛 옷가게</b>
          <span class="ph-small" style="margin-left:auto">트레이너 의상 · 루미 의상 전문</span>
        </div>
        <div class="ph-tabs" style="margin-bottom:4px">
          <button data-bmtab="outfit" class="${this.shopTab === 'outfit' ? 'on' : ''}">👗 트레이너 의상</button>
          <button data-bmtab="lumi" class="${this.shopTab === 'lumi' ? 'on' : ''}">🎀 루미 의상</button>
          <button data-bmtab="cash" class="${this.shopTab === 'cash' ? 'on' : ''}">💎 캐쉬 충전</button>
        </div>`
      : `<div class="ph-tabs" style="margin-bottom:4px">
          <button data-bmtab="cash" class="${this.shopTab === 'cash' ? 'on' : ''}">💎 캐쉬</button>
          <button data-bmtab="style" class="${this.shopTab === 'style' ? 'on' : ''}">✨ 스타일 공방</button>
          <button data-bmtab="item" class="${this.shopTab === 'item' ? 'on' : ''}">🎁 아이템</button>
          <button data-bmtab="theme" class="${this.shopTab === 'theme' ? 'on' : ''}">UI</button>
          <button data-bmtab="bubble" class="${this.shopTab === 'bubble' ? 'on' : ''}">💬 말풍선</button>
        </div>
        <div class="ph-small" style="margin-bottom:4px;padding:4px 8px;border-radius:6px;background:rgba(244,108,152,0.12);color:#8a2a52">👗 트레이너 의상 · 🎀 루미 의상은 마을의 <b>별빛 옷가게</b>에서 구매할 수 있어요!</div>`;
    const isAdmin = this.ctx!.isAdmin();
    const remCost = remainingBmCostKrw(me);
    const walletBar = `<div class="ph-card" style="margin-bottom:4px;padding:6px 8px">
      <div class="flex-1 min-w-0">
        <div class="ph-small"><b>💎 보유 캐쉬</b>: <span class="ph-ok">${formatCash(me.cash ?? 0)}</span>${isAdmin ? ' · 🛡️ 어드민 해금' : ''}</div>
      </div>
      ${this.shopTab !== 'cash' ? '<button data-bmtab="cash" class="ph-btn sm">+ 캐쉬 충전</button>' : ''}
    </div>`;
    const adminBanner = isAdmin && remCost > 0
      ? `<div class="ph-card ph-col" style="margin-bottom:4px">
          <div class="ph-small">관리자 전용 · 미보유 코스메틱 합계 ${formatCash(remCost)}</div>
          <div class="ph-acts"><button data-bmbuyall class="ph-btn sm">💎 미보유 전 상품 캐쉬 일괄 구매</button></div>
        </div>`
      : '';

    if (this.shopTab === 'cash') {
      const cashNotice = `<div class="ph-small" style="line-height:1.4">캐쉬 상품을 누르고 <b>결제 수단</b>(국내 카드·간편결제 / 해외 PayPal)을 고르면 결제 창이 열려요. 결제가 끝나면 바로 캐쉬가 지급돼요.</div>`;
      const packCards = BM_CASH_PACKS.map((pk) => `<div class="ph-card">
        <span class="bm-swatch" style="background:linear-gradient(135deg,#5aa9ff,#2f5fd0);color:#fff;font-size:18px">💎</span>
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-1 flex-wrap"><b class="text-xs">${esc(pk.name)}</b>${pk.badge ? `<span class="bm-lock">${esc(pk.badge)}</span>` : ''}</div>
          <div class="ph-small" style="line-height:1.3">지급 <b>${formatCash(pk.totalCash)}</b> · 해외 ${formatUsd(pk.priceUsd)}</div>
        </div>
        <button data-bmpack="${pk.id}" class="bm-pay-pill">${formatKrw(pk.priceKrw)}</button>
      </div>`).join('');
      return `${tabs}${walletBar}${adminBanner}${cashNotice}<div class="ph-list">${packCards}</div>`;
    }

    if (this.shopTab === 'item') {
      const candyCount = countItem(me, 'star_candy');
      const ticketCount = countItem(me, 'name_ticket');
      const candyProd = BM_PRODUCT_MAP.star_candy;
      const ticketProd = BM_PRODUCT_MAP.name_ticket;

      const candyTargets = me.party.length
        ? `<div class="ph-acts" style="flex-wrap:wrap;margin-top:4px">${me.party.map((c, idx) => `<button data-usecandy="${idx}:star_candy" class="ph-btn sm" ${candyCount < 1 || c.level >= MAX_LEVEL ? 'disabled' : ''}>🍬 ${esc(SPECIES[c.species].name)} Lv.${c.level}${c.level >= MAX_LEVEL ? ' (MAX)' : ` → Lv.${c.level + 1} 적용`}</button>`).join('')}</div>`
        : `<div class="ph-small" style="margin-top:4px">파트너 루미를 받은 뒤 바로 레벨업에 사용할 수 있어요.</div>`;

      const itemCards = `
        <div class="ph-card ph-col">
          <div style="display:flex;align-items:center;gap:8px;width:100%">
            <span class="bm-swatch" style="background:#eef7ff"><span class="px-icon" style="${iconStyle('star_candy', 28)}"></span></span>
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-1 flex-wrap"><b class="text-xs">${esc(candyProd.name)}</b><span class="bm-lock">≈ $1.00</span><span class="ph-small">· 보유 ${candyCount}개</span></div>
              <div class="ph-small" style="line-height:1.3">${esc(candyProd.desc)}</div>
            </div>
            <button data-bmbuy="star_candy" class="bm-pay-pill">💎 ${candyProd.priceKrw.toLocaleString('ko-KR')} 구매</button>
          </div>
          ${candyTargets}
        </div>
        <div class="ph-card ph-col">
          <div style="display:flex;align-items:center;gap:8px;width:100%">
            <span class="bm-swatch" style="background:#fff6de"><span class="px-icon" style="${iconStyle('name_ticket', 28)}"></span></span>
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-1 flex-wrap"><b class="text-xs">${esc(ticketProd.name)}</b><span class="bm-lock">≈ $4.00</span><span class="ph-small">· 보유 ${ticketCount}장</span></div>
              <div class="ph-small" style="line-height:1.3">${esc(ticketProd.desc)}</div>
            </div>
            <button data-bmbuy="name_ticket" class="bm-pay-pill">💎 ${ticketProd.priceKrw.toLocaleString('ko-KR')} 구매</button>
          </div>
          <div class="ph-small" style="margin-top:2px">현재 닉네임: <b>${esc(me.name)}</b> (멀티플레이 중복 시 2, 3… 자동 부여)</div>
          <div class="ph-acts" style="width:100%;margin-top:2px">
            <input data-nameinp class="ph-input sm" type="text" maxlength="10" placeholder="새 닉네임 입력 (현재: ${esc(me.name)})" value="${esc(this.pendingNameInput)}" style="flex:1">
            <button data-usename class="ph-btn sm" ${ticketCount < 1 ? 'disabled' : ''}>${ticketCount > 0 ? '티켓 1장 사용하여 변경' : '변경권 구매 필요'}</button>
          </div>
        </div>`;
      return `${tabs}${walletBar}<div class="ph-small" style="line-height:1.4;margin-bottom:4px">구매 버튼을 누르면 <b>상세 내용물 확인 창</b>이 열리며, 구매 즉시 그 자리에서 바로 사용할 수 있어요!</div><div class="ph-list">${itemCards}</div>`;
    }

    if (this.shopTab === 'style') return `${tabs}${walletBar}${styleStudioHtml(me, isAdmin)}`;

    const owned = new Set(
      this.shopTab === 'theme' ? (me.ownedThemes ?? ['rural']) :
      this.shopTab === 'outfit' ? (me.ownedOutfits ?? []) :
      this.shopTab === 'bubble' ? (me.ownedBubbles ?? ['default']) :
      (me.ownedLumiCoords ?? []),
    );
    const curTheme = me.uiTheme ?? 'rural';
    const curLumi = me.lumiCoord ?? '';
    const curBubble = me.chatBubble ?? 'default';
    const leadSp = me.party[0]?.species ?? 'saerok';
    const previewStarter = STARTER_LUMI_SET.has(leadSp) ? leadSp : 'saerok';

    const tabList = BM_PRODUCTS.filter((p) => p.category === this.shopTab);
    const activePreviewProd = tabList.find((p) => p.id === this.shopPreviewId) ?? tabList[0];

    // 상단 실시간 미리보기 스테이지 (항목을 하나하나 눌러 적용 모습을 먼저 확인)
    let previewBox = '';
    if (activePreviewProd) {
      let pvVisual = '';
      if (activePreviewProd.category === 'outfit') {
        pvVisual = `<span style="${lookPortrait(activePreviewProd.id, 1.5)}"></span>`;
      } else if (activePreviewProd.category === 'lumi') {
        pvVisual = `<div style="display:flex;gap:8px;align-items:center">${STARTER_LUMI_IDS.map((sp) => `<span class="lumi-icon" style="display:inline-block;background-image:url(${lumiSheetUrl(sp, activePreviewProd.id)});width:40px;height:40px;background-size:240px 40px;image-rendering:pixelated"></span>`).join('')}</div>`;
      } else if (activePreviewProd.category === 'bubble') {
        pvVisual = this.bubblePreviewHtml(activePreviewProd.id, '안녕! 반가워요 ✨', true);
      } else {
        const th = UI_THEMES[activePreviewProd.id] ?? UI_THEMES.rural;
        pvVisual = `<span style="padding:6px 10px;border-radius:8px;background:${th.panel};color:${th.text};border:2px solid ${th.borderBright};font-size:11px;font-weight:700">${esc(th.name)}</span>`;
      }
      previewBox = `<div class="ph-card" style="background:rgba(255,248,236,0.95);border:2px solid #e0a43a;margin-bottom:5px;padding:6px 10px;gap:10px">
        ${pvVisual}
        <div class="flex-1 min-w-0">
          <div class="ph-small" style="color:#8a5a32;font-weight:700">🔍 미리보기 중: ${esc(activePreviewProd.name)}</div>
          <div class="ph-small" style="line-height:1.3">아래 목록을 하나씩 눌러 적용 모습을 먼저 확인하고, <b>[구매]</b>를 눌러 상세 창에서 구매하세요!</div>
        </div>
      </div>`;
    }

    const notice = this.shopTab === 'lumi'
      ? `<div class="ph-card" style="background:rgba(95,192,74,0.14);border-color:#5fc04a;padding:5px 8px;margin-bottom:4px"><div class="ph-small" style="line-height:1.3">🌱💧🔥 <b>기본 스타팅 루미 3종 (새록 · 찰랑 · 모락) 전용 치장 아이템</b> — 새록·찰랑·모락 스프라이트에 직접 그려진 전용 모습으로 적용됩니다!</div></div>`
      : '';

    let extra = '';
    if (this.shopTab === 'theme') {
      const r = UI_THEMES.rural;
      const on = curTheme === 'rural';
      extra = `<div class="ph-card ${on ? 'lead' : ''}">
        <span class="bm-swatch" style="background:linear-gradient(135deg,${r.panel},${r.border})"></span>
        <div class="flex-1 min-w-0"><b>${esc(r.name)}</b><div class="ph-small">${esc(r.desc)}</div></div>
        ${on ? '<span class="ph-ok">✔ 적용 중</span>' : '<button data-bmeq="theme:rural" class="ph-btn sm">적용하기</button>'}
      </div>`;
    } else if (this.shopTab === 'outfit') {
      const isBasic = !me.look.startsWith('bm_');
      const baseLook = me.look.startsWith('f') ? 'f1' : 'm1';
      extra = `<div class="ph-card ${isBasic ? 'lead' : ''}">
        <span class="bm-swatch" style="background:#f3dfb4"><span style="${lookPortrait(isBasic ? me.look : baseLook, 1)}"></span></span>
        <div class="flex-1 min-w-0"><b>기본 트레이너 의상</b><div class="ph-small">언제든 기본 의상(남/여)으로 즉시 돌아갈 수 있어요.</div></div>
        <div class="ph-acts">
          <button data-bmeq="outfit:m1" class="ph-btn sm ${me.look === 'm1' ? '' : 'ghost'}">남(기본)</button>
          <button data-bmeq="outfit:f1" class="ph-btn sm ${me.look === 'f1' ? '' : 'ghost'}">여(기본)</button>
        </div>
      </div>`;
    } else if (this.shopTab === 'lumi') {
      extra = `<div class="ph-card ${!curLumi ? 'lead' : ''}">
        <span class="bm-swatch" style="background:#eef5ea"><span class="lumi-icon" style="display:inline-block;background-image:url(assets/lumi/${previewStarter}.png);width:32px;height:32px;background-size:192px 32px"></span></span>
        <div class="flex-1 min-w-0"><b>기본 스타팅 루미 모습</b><div class="ph-small">현재 치장: ${curLumi ? esc(BM_PRODUCT_MAP[curLumi]?.name ?? curLumi) : '없음 (기본 모습)'}</div></div>
        ${curLumi ? '<button data-bmeq="lumi:" class="ph-btn sm ghost">치장 해제</button>' : '<span class="ph-ok">✔ 기본</span>'}
      </div>`;
    } else if (this.shopTab === 'bubble') {
      const d = CHAT_BUBBLES.default;
      const on = curBubble === 'default';
      extra = `<div class="ph-card ${on ? 'lead' : ''}">
        ${this.bubblePreviewHtml('default', '안녕!', true)}
        <div class="flex-1 min-w-0"><b>${esc(d.name)}</b><div class="ph-small">${esc(d.desc)}</div></div>
        ${on ? '<span class="ph-ok">✔ 적용 중</span>' : '<button data-bmeq="bubble:default" class="ph-btn sm">적용하기</button>'}
      </div>`;
    }

    const cards = tabList.map((p) => {
      const isOwned = owned.has(p.id);
      const u = isBmUnlocked(p, me, isAdmin);
      const isEq =
        (p.category === 'theme' && curTheme === p.id) ||
        (p.category === 'outfit' && me.look === p.id) ||
        (p.category === 'lumi' && curLumi === p.id) ||
        (p.category === 'bubble' && curBubble === p.id);
      const isPreview = activePreviewProd?.id === p.id;
      const thumb =
        p.category === 'outfit' ? `<span class="bm-swatch" style="background:#f3dfb4"><span style="${lookPortrait(p.id, 1)}"></span></span>` :
        p.category === 'lumi' ? `<span class="bm-swatch" style="background:#eef5ea">${lumiCoordBadgeHtml(p.id, 32, previewStarter)}</span>` :
        p.category === 'bubble' ? this.bubblePreviewHtml(p.id, '안녕♪', true) :
        `<span class="bm-swatch" style="background:linear-gradient(135deg,${p.previewColor},${p.accentColor})"></span>`;
      const action = isEq
        ? '<span class="ph-ok">✔ 적용 중</span>'
        : isOwned
          ? `<button data-bmeq="${p.category}:${p.id}" class="ph-btn sm">적용하기</button>`
          : !u.unlocked
            ? `<span class="bm-lock">🔒 ${esc(p.town)}</span>`
            : `<button data-bmbuy="${p.id}" class="bm-pay-pill">💎 ${p.priceKrw.toLocaleString('ko-KR')} 구매</button>`;
      return `<div data-bmpreview="${p.id}" class="ph-card ${isEq ? 'lead' : !u.unlocked && !isOwned ? 'locked' : ''}" style="cursor:pointer;${isPreview ? 'outline:2px solid #e0a43a;' : ''}">
        ${thumb}
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-1 flex-wrap"><b class="text-xs">${esc(p.name)}</b>${p.category === 'lumi' ? '<span class="bm-lock">기본 루미 3종 전용</span>' : `<span class="ph-small">· ${esc(p.town)}</span>`}</div>
          <div class="ph-small" style="line-height:1.3">${esc(u.unlocked || isOwned ? p.desc : u.reason)}</div>
        </div>
        ${action}
      </div>`;
    }).join('');
    return `${tabs}${walletBar}${adminBanner}${previewBox}${notice}<div class="ph-list">${extra}${cards}</div>`;
  },

  // ── 친구 ──
  friendApp() {
    const friends = this.ctx!.friends?.() ?? [];
    const list = this.ctx!.roster();
    const myFriendsHtml = friends.length
      ? this.renderFriendsSection(friends)
      : `<div class="ph-sec">💬 내 친구 <span>0명</span></div><div class="ph-card ph-small" style="padding:10px;text-align:center">아직 등록된 친구가 없어요. 다른 플레이어 앞에서 E를 눌러 친구 신청을 보내 보세요!</div>`;
    return `${myFriendsHtml}
      <div class="ph-sec">${this.ctx!.online() ? '🌐 현재 접속 중' : '혼자 하기'} <span>${list.length}명</span></div>
      <div class="ph-list">${list.map((p) => `<div class="ph-card"><span class="ph-avatar">${p.me ? '★' : esc(p.name.slice(0, 1))}</span><div class="flex-1 min-w-0"><b>${esc(p.name)}</b><div class="ph-small">${esc(p.where)}</div></div></div>`).join('')}</div>
      <div class="ph-foot">가까이 있는 플레이어에게 E를 눌러 친구 · 교환 · 배틀 신청을 할 수 있어요</div>`;
  },

  // ── 설정 ──
  settingsApp() {
    const c = this.ctx!;
    if (this.confirmReset) return `<div class="ph-empty">${t('settings.resetAsk')}<br><span class="ph-bad">${t('settings.resetWarn')}</span></div>
      <div class="ph-stack"><button data-set="yes" class="ph-btn danger">${t('settings.resetYes')}</button><button data-set="no" class="ph-btn">${t('settings.resetNo')}</button></div>`;
    const sw = (k: string, label: string, on: boolean) => `<button data-set="${k}" class="ph-switch ${on ? 'on' : ''}"><span>${label}</span><i></i></button>`;
    const sfxPct = Math.round(sfx.volume * 100);
    const bgmPct = Math.round(music.volume * 100);
    const lang = getLang();
    return `<div class="ph-sec">${t('settings.language')}</div>
      <div class="ph-stack">
        <div class="ph-acts" style="flex-wrap:wrap">${LANGS.map((l) => `<button data-lang="${l.code}" class="ph-btn sm ${l.code === lang ? '' : 'ghost'}">${esc(l.name)}</button>`).join('')}</div>
        <div class="ph-small">${t('settings.languageNote')}</div>
      </div>
      <div class="ph-stack">
        ${sw('sound', t('settings.sound'), !sfx.muted)}
        <div class="ph-card" style="padding:8px 12px;display:flex;align-items:center;gap:8px">
          <span class="text-xs" style="min-width:74px">${t('settings.sfxVolume')}</span>
          <input data-phvol="sfx" type="range" min="0" max="100" value="${sfxPct}" style="flex:1;accent-color:#5fc04a" />
          <b data-phvollbl="sfx" class="text-xs" style="min-width:34px;text-align:right">${sfxPct}%</b>
        </div>
        ${sw('steps', t('settings.steps'), sfx.stepsOn)}
        ${sw('music', t('settings.music'), music.on)}
        ${sw('jazz', '🎷 겨울 시즌 재즈 BGM (전곡 편곡)', music.jazz)}
        <div class="ph-card ph-small" style="padding:7px 11px;line-height:1.4;color:#5a4028">❄️ 활성화하면 마을 · 도로 · 실내 · 배틀 등 모든 배경음악이 로즈 피아노 · 워킹 베이스 · 브러시 드럼의 편안한 겨울 재즈 버전으로 연주돼요!</div>
        <div class="ph-card" style="padding:8px 12px;display:flex;align-items:center;gap:8px">
          <span class="text-xs" style="min-width:74px">${t('settings.musicVolume')}</span>
          <input data-phvol="music" type="range" min="0" max="100" value="${bgmPct}" style="flex:1;accent-color:#5fc04a" />
          <b data-phvollbl="music" class="text-xs" style="min-width:34px;text-align:right">${bgmPct}%</b>
        </div>
        <div class="ph-card ph-small" style="padding:8px 12px;line-height:1.45">${t('settings.vitalsHelp')}</div>
      </div>
      <div class="ph-sec">${t('settings.screen')}</div>
      <div class="ph-stack">
        ${fullscreenSupported() ? `${sw('fullscreen', t('settings.fullscreen'), isFullscreen())}
        <div class="ph-small">${t('settings.fullscreenKey')}</div>` : ''}
        ${sw('gfx_light', t('settings.lighting'), gfx.light)}
        ${sw('gfx_tilt', t('settings.tiltShift'), gfx.tilt)}
        ${sw('gfx_bloom', t('settings.bloom'), gfx.bloom)}
        <div class="ph-small">${t('settings.gfxNote')}</div>
      </div>
      <div class="ph-sec">구글 계정 연동 <span>${c.online() ? '연동됨' : '게스트'}</span></div>
      <div class="ph-stack">
        ${c.isGuest?.()
          ? `<div class="ph-card ph-small" style="padding:8px 12px;line-height:1.45">지금은 <b>게스트</b>로 플레이 중이에요. 구글 계정을 연동하면 PC·모바일 어디서든 진행상황이 클라우드에 자동 저장되고, 기존 기록이 있다면 원하는 진행도를 고를 수 있어요!</div>
             <button data-set="linkGoogle" class="ph-btn" style="background:linear-gradient(180deg,#4285f4,#2b6cd4);color:#fff;border-color:#1e4fa3">G 구글 계정 연동하기</button>`
          : `<div class="ph-card ph-small" style="padding:8px 12px;color:#2f7a3a;font-weight:700;text-align:center">✅ 구글 계정과 연동되어 자동 저장 중이에요</div>`}
      </div>
      <div class="ph-sec">${t('settings.save')} <span>${esc(c.storage())}</span></div>
      <div class="ph-stack">
        ${c.canSave() ? `<button data-set="save" class="ph-btn">${t('settings.saveNow')}</button>` : `<div class="ph-small" style="text-align:center">${t('settings.autoSave')}</div>`}
        <button data-set="reset" class="ph-btn danger">${t('settings.reset')}</button>
        <button data-set="title" class="ph-btn ghost">${t('settings.toTitle')}</button>
      </div>`;
  },

  wire(n: HTMLElement, me: PlayerState) {
    // 캐쉬 상점 · 스타일 공방
    if (this.app === 'shop' && this.shopTab === 'style') {
      const c = this.ctx!;
      wireStyleStudio(n, me, {
        isAdmin: () => c.isAdmin(),
        buyStyleSet: c.buyStyleSet ? (prods) => c.buyStyleSet!(prods) : undefined,
        equipStyle: (look) => c.equipBm?.('style', look),
        goCash: () => { this.shopTab = 'cash'; this.render(); },
      }, () => this.render());
    } else stopStyleStudio();
    // 유저 · 버그 신고
    n.querySelectorAll<HTMLButtonElement>('[data-rkind]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); this.reportKind = b.dataset.rkind as 'user' | 'bug'; this.render(); };
    });
    n.querySelector<HTMLButtonElement>('[data-bugsend]')?.addEventListener('click', () => {
      const ta = n.querySelector<HTMLTextAreaElement>('[data-bug]'); const text = ta?.value.trim() ?? '';
      if (!text) { sfx.play('error'); return; }
      const sel = n.querySelector<HTMLSelectElement>('[data-bugtarget]');
      const inpName = n.querySelector<HTMLInputElement>('[data-bugtname]');
      const targetUid = this.reportKind === 'user' ? (sel?.value || undefined) : undefined;
      const selName = sel?.selectedOptions?.[0]?.dataset.rname || '';
      const targetName = this.reportKind === 'user' ? (selName || inpName?.value.trim() || undefined) : undefined;
      if (this.ctx!.report(text, { kind: this.reportKind, targetUid, targetName })) {
        sfx.play('confirm');
        this.bugSent = true;
        this.render();
        setTimeout(() => { this.bugSent = false; }, 30000);
      }
    });
    n.querySelector<HTMLTextAreaElement>('[data-bug]')?.addEventListener('keydown', (e) => e.stopPropagation());
    n.querySelector<HTMLInputElement>('[data-bugtname]')?.addEventListener('keydown', (e) => e.stopPropagation());
    // 관리자
    if (this.app === 'admin') {
      if ((this.adminTab === 'users' || this.adminTab === 'reports') && !this.adminData && !this.adminLoading) { this.adminLoading = true; void this.adminLoad().finally(() => { this.adminLoading = false; }); }
      n.querySelectorAll<HTMLButtonElement>('[data-atab]').forEach((b) => { b.onclick = () => { this.adminTab = b.dataset.atab as typeof this.adminTab; if (this.adminTab === 'users' || this.adminTab === 'reports') this.adminData = null; this.render(); }; });
      n.querySelector<HTMLButtonElement>('[data-arefresh]')?.addEventListener('click', () => { this.adminMsg = ''; void this.adminLoad(); });
      // 관리자 전용 스토리 대본: 휴대폰이 아니라 새 브라우저 탭으로 (클릭 안에서 바로 열어야 팝업이 안 막힘)
      n.querySelector<HTMLButtonElement>('[data-storypage]')?.addEventListener('click', () => {
        if (this.ctx!.isAdmin() && !openAdminStoryPage()) alert('브라우저가 새 탭(팝업)을 막았어요. 주소창 오른쪽의 팝업 차단 아이콘에서 허용해 주세요.');
      });
      n.querySelector<HTMLButtonElement>('[data-breedpage]')?.addEventListener('click', () => {
        if (this.ctx!.isAdmin() && !openAdminBreedPage()) alert('브라우저가 새 탭(팝업)을 막았어요. 주소창 오른쪽의 팝업 차단 아이콘에서 허용해 주세요.');
      });
      n.querySelector<HTMLButtonElement>('[data-bgmpage]')?.addEventListener('click', () => {
        if (this.ctx!.isAdmin() && !openAdminBgmPage()) alert('브라우저가 새 탭(팝업)을 막았어요. 주소창 오른쪽의 팝업 차단 아이콘에서 허용해 주세요.');
      });
      // 관리자 전용 야생 루미 출현 도감 (전체 화면 페이지)
      n.querySelector<HTMLButtonElement>('[data-spawndex]')?.addEventListener('click', (e) => {
        e.stopPropagation();
        if (this.ctx!.isAdmin()) openAdminSpawnDex(true);
      });
      n.querySelectorAll<HTMLButtonElement>('[data-resolve]').forEach((b) => { b.onclick = () => void this.adminRun({ op: 'resolve', id: b.dataset.resolve! }); });
      n.querySelectorAll<HTMLInputElement | HTMLSelectElement>('.ph-input').forEach((el) => el.addEventListener('keydown', (e) => e.stopPropagation()));
      // 신고 내역 카드 안의 직접 제재 버튼 (채팅 금지 분 · 접속 금지 일 · 감옥 보내기)
      n.querySelectorAll<HTMLButtonElement>('[data-rop]').forEach((b) => {
        b.onclick = () => {
          const op = b.dataset.rop!, rkey = b.dataset.rkey!;
          const targetEl = n.querySelector<HTMLInputElement | HTMLSelectElement>(`[data-rtarget="${CSS.escape(rkey)}"]`);
          const uid = targetEl?.value ?? '';
          if (!uid) { this.adminMsg = '제재할 대상 UID가 없어요.'; this.render(); return; }
          if (op === 'mute') {
            const mins = Math.max(1, Number(n.querySelector<HTMLInputElement>(`[data-mm="${CSS.escape(rkey)}"]`)?.value ?? 10));
            void this.adminRun({ op: 'mute', uid, minutes: mins, reason: '신고 접수에 따른 채팅 금지' });
            return;
          }
          if (op === 'unmute') { void this.adminRun({ op: 'unmute', uid }); return; }
          if (op === 'ban') {
            const days = Math.max(1, Number(n.querySelector<HTMLInputElement>(`[data-bd="${CSS.escape(rkey)}"]`)?.value ?? 3));
            void this.adminRun({ op: 'ban', uid, days, reason: `신고 접수에 따른 ${days}일 접속 금지` });
            return;
          }
          if (op === 'jail') {
            void this.adminRun({ op: 'jail', uid, reason: '신고 접수에 따른 교도소 수감', fine: true });
            return;
          }
        };
      });
      const uSearch = n.querySelector<HTMLInputElement>('[data-usearch]');
      if (uSearch) {
        uSearch.addEventListener('input', () => {
          this.adminUserQuery = uSearch.value;
          const pos = uSearch.selectionStart ?? uSearch.value.length;
          this.render();
          const nextInp = this.node?.querySelector<HTMLInputElement>('[data-usearch]');
          if (nextInp) { nextInp.focus(); nextInp.setSelectionRange(pos, pos); }
        });
      }
      n.querySelectorAll<HTMLButtonElement>('[data-usel]').forEach((b) => {
        b.onclick = () => {
          sfx.play('tap');
          this.adminSelUid = b.dataset.usel ?? '';
          this.render();
        };
      });
      n.querySelectorAll<HTMLButtonElement>('[data-atime]').forEach((b) => {
        b.onclick = () => {
          sfx.play('tap');
          void this.adminRun({ op: 'setTime', minutes: Number(b.dataset.atime ?? 1200) });
        };
      });
      n.querySelectorAll<HTMLInputElement>('[data-aitemsearch]').forEach((inp) => {
        inp.addEventListener('input', () => {
          this.adminItemQuery = inp.value;
          const uid = inp.dataset.aitemsearch ?? '';
          const selEl = n.querySelector<HTMLSelectElement>(`[data-gi="${CSS.escape(uid)}"]`);
          if (!selEl) return;
          const q = inp.value.trim().toLowerCase();
          const prevVal = selEl.value;
          const list = q
            ? Object.values(ITEMS).filter((it) => it.name.toLowerCase().includes(q) || it.id.toLowerCase().includes(q))
            : Object.values(ITEMS);
          selEl.innerHTML = list.length
            ? list.map((it) => `<option value="${it.id}">${esc(it.name)}</option>`).join('')
            : '<option value="">검색 결과 없음</option>';
          if (list.some((it) => it.id === prevVal)) selEl.value = prevVal;
        });
      });
      n.querySelectorAll<HTMLButtonElement>('[data-aop]').forEach((b) => {
        b.onclick = () => {
          const op = b.dataset.aop!, uid = b.dataset.uid!;
          if (op === 'kick' && !window.confirm('강퇴할까요?')) return;
          if (op === 'ban') {
            const days = Math.max(0, Number(n.querySelector<HTMLInputElement>(`[data-bd="${CSS.escape(uid)}"]`)?.value ?? 3));
            const label = days > 0 ? `${days}일 접속 금지` : '영구 이용 정지';
            if (!window.confirm(`${label}를 적용할까요?`)) return;
            void this.adminRun({ op: 'ban', uid, days, reason: `관리자 ${label}` });
            return;
          }
          if (op === 'mute') {
            const mins = Math.max(1, Number(n.querySelector<HTMLInputElement>(`[data-mm="${CSS.escape(uid)}"]`)?.value ?? 10));
            void this.adminRun({ op: 'mute', uid, minutes: mins, reason: `관리자 ${mins}분 채팅 금지` });
            return;
          }
          if (op === 'unmute') { void this.adminRun({ op: 'unmute', uid }); return; }
          if (op === 'jail') { void this.adminRun({ op: 'jail', uid, reason: '관리자 교도소 수감', fine: true }); return; }
          if (op === 'unjail') { void this.adminRun({ op: 'unjail', uid }); return; }
          if (op === 'give') { const it = n.querySelector<HTMLSelectElement>(`[data-gi="${CSS.escape(uid)}"]`)?.value ?? ''; if (!it) return; const q = Number(n.querySelector<HTMLInputElement>(`[data-gq="${CSS.escape(uid)}"]`)?.value ?? 1); void this.adminRun({ op: 'give', uid, itemId: it, qty: q }); return; }
          if (op === 'take') { const it = n.querySelector<HTMLSelectElement>(`[data-gi="${CSS.escape(uid)}"]`)?.value ?? ''; if (!it) return; const q = Number(n.querySelector<HTMLInputElement>(`[data-gq="${CSS.escape(uid)}"]`)?.value ?? 1); void this.adminRun({ op: 'take', uid, itemId: it, qty: q }); return; }
          if (op === 'gold' || op === 'goldAdd') { const a = Math.abs(Number(n.querySelector<HTMLInputElement>(`[data-gg="${CSS.escape(uid)}"]`)?.value ?? 0)); if (!a) return; void this.adminRun({ op: 'gold', uid, amount: a }); return; }
          if (op === 'goldSub') { const a = Math.abs(Number(n.querySelector<HTMLInputElement>(`[data-gg="${CSS.escape(uid)}"]`)?.value ?? 0)); if (!a) return; void this.adminRun({ op: 'gold', uid, amount: -a }); return; }
          if (op === 'goldQuick') { const a = Number(b.dataset.gamt ?? 0); if (!a) return; void this.adminRun({ op: 'gold', uid, amount: a }); return; }
          if (op === 'grantCash') { void this.adminRun({ op: 'grantCash', uid, amount: 1_000_000 }); return; }
          if (op === 'warp') { const mp = (n.querySelector<HTMLSelectElement>(`[data-gm="${CSS.escape(uid)}"]`)?.value ?? '') as MapId; void this.adminRun({ op: 'warp', uid, map: mp }); return; }
          void this.adminRun({ op: op as 'goto' | 'bring' | 'kick' | 'unban', uid });
        };
      });
      n.querySelectorAll<HTMLButtonElement>('[data-admact]').forEach((b) => {
        b.onclick = () => {
          const act = b.dataset.admact!;
          if (act === 'addcash') { void this.adminRun({ op: 'grantCash', uid: me.id, amount: 1_000_000 }); return; }
          if (act === 'ensurecash') { void this.adminRun({ op: 'grantCash', uid: me.id, amount: 0, mode: 'ensureAll' }); return; }
          if (act === 'resetbm') { void this.adminRun({ op: 'resetBm', uid: me.id }); return; }
          if (act === 'unjailme') { void this.adminRun({ op: 'unjail', uid: me.id }); return; }
          if (act === 'buyall') {
            void this.ctx!.buyAllBmCash?.().then((r) => {
              this.adminMsg = r.ok ? `전 상품(${r.boughtCount ?? 0}종) 캐쉬 구매 완료! 우편함을 확인하세요.` : r.error ?? '일괄 구매 실패';
              this.render();
            });
          }
        };
      });
      n.querySelector<HTMLButtonElement>('[data-admtopup]')?.addEventListener('click', (ev) => {
        const packId = (ev.currentTarget as HTMLButtonElement).dataset.admtopup ?? 'cash_10000';
        const pack = BM_CASH_PACK_MAP[packId] ?? BM_CASH_PACKS[2];
        if (pack) { sfx.play('tap'); this.ctx?.buyCashPack?.(pack); }
      });
      n.querySelector<HTMLButtonElement>('[data-admpgtest]')?.addEventListener('click', () => {
        if (!this.ctx?.testPgSystem) return;
        this.pgTestBusy = true;
        this.render();
        void this.ctx.testPgSystem().then((res) => {
          this.pgTestRes = res;
          this.adminMsg = res.ok ? '외부 PG · 캐쉬 시스템 점검 완료!' : res.error ?? '점검 항목을 확인하세요.';
        }).finally(() => {
          this.pgTestBusy = false;
          if (this.app === 'admin') this.render();
        });
      });
    }
    const c = this.ctx!;
    n.querySelectorAll<HTMLButtonElement>('[data-bmbuyall]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); void c.buyAllBmCash?.().then(() => this.render()); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-bmpack]').forEach((b) => {
      b.onclick = () => { const pk = BM_CASH_PACK_MAP[b.dataset.bmpack!]; if (pk) { sfx.play('tap'); c.buyCashPack?.(pk); } };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-bmtab]').forEach((b) => {
      b.onclick = () => {
        sfx.play('tap');
        this.shopTab = b.dataset.bmtab as 'cash' | BmCategory;
        this.shopDetailId = '';
        this.shopPreviewId = '';
        c.previewBm?.('', '');
        this.render();
      };
    });
    n.querySelectorAll<HTMLElement>('[data-bmpreview]').forEach((card) => {
      card.onclick = (ev) => {
        if ((ev.target as HTMLElement).closest('button')) return;
        const pid = card.dataset.bmpreview!;
        const prod = BM_PRODUCT_MAP[pid];
        if (!prod) return;
        sfx.play('tap');
        this.shopPreviewId = pid;
        c.previewBm?.(prod.category, prod.id);
        this.render();
      };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-bmbuy]').forEach((b) => {
      b.onclick = (ev) => {
        ev.stopPropagation();
        const prod = BM_PRODUCT_MAP[b.dataset.bmbuy!];
        if (!prod) return;
        sfx.play('tap');
        this.shopPreviewId = prod.id;
        c.previewBm?.(prod.category, prod.id);
        this.shopDetailId = prod.id;
        this.render();
      };
    });
    n.querySelector<HTMLButtonElement>('[data-bmcancel]')?.addEventListener('click', () => {
      sfx.play('tap');
      this.shopDetailId = '';
      this.render();
    });
    n.querySelectorAll<HTMLButtonElement>('[data-bmcancel]').forEach((b) => {
      b.onclick = () => {
        sfx.play('tap');
        this.shopDetailId = '';
        this.render();
      };
    });
    n.querySelector<HTMLButtonElement>('[data-bmconfirm]')?.addEventListener('click', (ev) => {
      const pid = (ev.currentTarget as HTMLButtonElement).dataset.bmconfirm!;
      const prod = BM_PRODUCT_MAP[pid];
      if (!prod) return;
      sfx.play('confirm');
      void c.buyBm?.(prod).then((ok) => {
        if (ok) this.shopDetailId = '';
        this.render();
      });
    });
    n.querySelectorAll<HTMLButtonElement>('[data-bmeq]').forEach((b) => {
      b.onclick = (ev) => {
        ev.stopPropagation();
        const [cat, id] = b.dataset.bmeq!.split(':');
        sfx.play('confirm');
        c.equipBm?.(cat as BmCategory, id ?? '');
      };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-usecandy]').forEach((b) => {
      b.onclick = () => {
        const [idxStr, candyStr] = (b.dataset.usecandy ?? '0').split(':');
        const idx = Number(idxStr ?? 0);
        const candyId = candyStr === 'astral_candy' ? 'astral_candy' : 'star_candy';
        void c.useCandy?.(idx, candyId).then(() => this.render());
      };
    });
    const nameInp = n.querySelector<HTMLInputElement>('[data-nameinp]');
    if (nameInp) {
      const syncVal = () => { this.pendingNameInput = nameInp.value; };
      nameInp.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
          e.preventDefault();
          syncVal();
          n.querySelector<HTMLButtonElement>('[data-usename]')?.click();
        }
      });
      nameInp.addEventListener('input', syncVal);
      nameInp.addEventListener('change', syncVal);
      nameInp.addEventListener('keyup', syncVal);
    }
    n.querySelector<HTMLButtonElement>('[data-usename]')?.addEventListener('click', () => {
      const inpEl = n.querySelector<HTMLInputElement>('[data-nameinp]');
      const val = (inpEl?.value || this.pendingNameInput).trim();
      if (!val) { sfx.play('error'); return; }
      void c.changeName?.(val).then((r) => {
        if (r?.ok) {
          this.pendingNameInput = '';
          this.adminData = null;
          this.render();
        }
      });
    });
    n.querySelectorAll<HTMLButtonElement>('[data-partner]').forEach((b) => { b.onclick = () => { sfx.play('confirm'); c.setPartner(Number(b.dataset.partner)); }; });
    n.querySelectorAll<HTMLButtonElement>('[data-ptab]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); this.partyTab = b.dataset.ptab as 'party' | 'box'; this.inspectTarget = null; this.swapBoxIdx = null; this.releaseConfirmIdx = null; this.render(); };
    });
    n.querySelectorAll<HTMLElement>('[data-insp]').forEach((b) => {
      b.onclick = () => { const [w, idx] = b.dataset.insp!.split(':'); sfx.play('tap'); this.inspectTarget = { where: w as 'party' | 'box', index: Number(idx) }; this.lumiTab = 'stats'; this.lumiMoveSlot = 0; if (this.lumiWide) this.unfold = true; this.render(); };
    });
    n.querySelector<HTMLButtonElement>('[data-insp-close]')?.addEventListener('click', () => { sfx.play('tap'); this.inspectTarget = null; this.render(); });
    n.querySelector<HTMLButtonElement>('[data-lwide]')?.addEventListener('click', () => {
      this.lumiWide = !this.lumiWide;
      if (this.lumiWide) this.unfold = true; else sfx.play('tap');
      this.render();
    });
    n.querySelectorAll<HTMLButtonElement>('[data-ltab]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); this.lumiTab = b.dataset.ltab as LumiDetailTab; this.render(); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-lcapstat]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); this.lumiCapStat = b.dataset.lcapstat as StatKey; this.render(); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-ltrain]').forEach((b) => {
      b.onclick = () => {
        if (!this.inspectTarget) return;
        const [itemId, stat] = b.dataset.ltrain!.split(':');
        void c.trainLumi?.(this.inspectTarget.where, this.inspectTarget.index, itemId, (stat || undefined) as StatKey | undefined).then(() => this.render());
      };
    });
    n.querySelectorAll<HTMLElement>('[data-lmvslot]').forEach((el) => {
      el.onclick = () => { sfx.play('tap'); this.lumiMoveSlot = Number(el.dataset.lmvslot ?? 0); this.render(); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-llearn]').forEach((b) => {
      b.onclick = () => {
        if (!this.inspectTarget) return;
        void c.learnLumiMove?.(this.inspectTarget.where, this.inspectTarget.index, b.dataset.llearn!, this.lumiMoveSlot).then(() => this.render());
      };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-lheld]').forEach((b) => {
      b.onclick = () => {
        if (!this.inspectTarget) return;
        void c.equipHeldItem?.(this.inspectTarget.where, this.inspectTarget.index, b.dataset.lheld ?? '').then(() => this.render());
      };
    });
    n.querySelector<HTMLButtonElement>('[data-lgift-send]')?.addEventListener('click', (ev) => {
      const btn = ev.currentTarget as HTMLButtonElement;
      const sel = n.querySelector<HTMLSelectElement>('[data-lgift-target]');
      const targetUid = sel?.value;
      if (!targetUid) return;
      const [w, idxStr] = (btn.dataset.lgiftSend ?? '').split(':');
      sfx.play('confirm');
      c.giftLumi?.(targetUid, w === 'box' ? 'box' : 'party', Number(idxStr));
    });
    n.querySelectorAll<HTMLButtonElement>('[data-pswap]').forEach((b) => {
      b.onclick = () => { const [a, bb] = b.dataset.pswap!.split(':').map(Number); sfx.play('tap'); c.partySwap?.(a, bb); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-box-in]').forEach((b) => {
      b.onclick = () => { void c.boxDeposit?.(Number(b.dataset.boxIn)).then(() => this.render()); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-box-out]').forEach((b) => {
      b.onclick = () => { void c.boxWithdraw?.(Number(b.dataset.boxOut)).then(() => this.render()); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-box-swapopen]').forEach((b) => {
      b.onclick = () => { const idx = Number(b.dataset.boxSwapopen); sfx.play('tap'); this.swapBoxIdx = this.swapBoxIdx === idx ? null : idx; this.releaseConfirmIdx = null; this.render(); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-box-swap]').forEach((b) => {
      b.onclick = () => { const [pi, bi] = b.dataset.boxSwap!.split(':').map(Number); void c.boxSwap?.(pi, bi).then((ok) => { if (ok) this.swapBoxIdx = null; this.render(); }); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-box-rel]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); this.releaseConfirmIdx = Number(b.dataset.boxRel); this.swapBoxIdx = null; this.render(); };
    });
    n.querySelector<HTMLButtonElement>('[data-box-relno]')?.addEventListener('click', () => { sfx.play('tap'); this.releaseConfirmIdx = null; this.render(); });
    n.querySelectorAll<HTMLButtonElement>('[data-box-relyes]').forEach((b) => {
      b.onclick = () => { void c.boxRelease?.(Number(b.dataset.boxRelyes)).then(() => { this.releaseConfirmIdx = null; this.render(); }); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-bagheal]').forEach((b) => {
      b.onclick = () => { const [itemId, pi] = b.dataset.bagheal!.split(':'); void c.useBagItem?.(itemId, Number(pi)).then(() => this.render()); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-bagfield]').forEach((b) => {
      b.onclick = () => { void c.useBagItem?.(b.dataset.bagfield!, 0).then((ok) => { if (ok) this.bagPick = ''; this.render(); }); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-store]').forEach((b) => {
      b.onclick = () => { void c.adventure?.({ kind: 'store', slot: Number(b.dataset.store), qty: 0 }).then((ok) => { if (ok) this.bagPick = ''; this.render(); }); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-unstore]').forEach((b) => {
      b.onclick = () => { void c.adventure?.({ kind: 'unstore', itemId: b.dataset.unstore!, qty: 0 }).then(() => this.render()); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-mail]').forEach((b) => {
      b.onclick = () => { void c.adventure?.({ kind: 'mailOrder', itemId: b.dataset.mail!, qty: 5 }).then(() => this.render()); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-mapregion]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); this.mapRegion = b.dataset.mapregion as 'lumina' | 'solaris'; this.mapPick = ''; this.render(); };
    });
    n.querySelectorAll<HTMLElement>('[data-mappick]').forEach((el) => {
      el.onclick = () => { sfx.play('tap'); this.mapPick = el.dataset.mappick ?? ''; this.render(); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-flyto]').forEach((b) => {
      b.onclick = () => { const to = b.dataset.flyto!; void c.fastTravel?.(to).then((ok) => { if (ok) this.close(); }); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-taxito]').forEach((b) => {
      b.onclick = () => { const to = b.dataset.taxito!; void c.fastTravel?.(to, true).then((ok) => { if (ok) this.close(); }); };
    });
    n.querySelector<HTMLButtonElement>('[data-gym-exit]')?.addEventListener('click', () => {
      sfx.play('tap');
      void this.ctx!.gymEntrance?.().then((ok) => { if (ok) this.close(); });
    });
    n.querySelector<HTMLButtonElement>('[data-escape-cave]')?.addEventListener('click', () => {
      void c.escapeCave?.().then((ok) => { if (ok) this.close(); });
    });
    n.querySelectorAll<HTMLButtonElement>('[data-item]').forEach((b) => { b.onclick = () => { sfx.play('tap'); this.bagPick = this.bagPick === b.dataset.item ? '' : b.dataset.item!; this.render(); }; });
    n.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((b) => {
      b.onclick = () => {
        const [kind, v] = this.bagPick.split(':'); if (kind !== 's') return;
        const act = c.bagActions(Number(v))[Number(b.dataset.act)];
        act?.run(); this.render();
      };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-dexmode]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); this.dexMode = b.dataset.dexmode as 'lumi' | 'life'; this.render(); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-ldextab]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); this.lifeDexTab = b.dataset.ldextab as LifeDexSubTab; this.render(); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-dexclaim]').forEach((b) => {
      b.onclick = () => { const id = b.dataset.dexclaim!; void c.claimDexMilestone?.(id).then(() => this.render()); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-rtab]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); this.recipeTab = b.dataset.rtab as 'all' | 'workbench' | 'kitchen'; this.render(); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-facc]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); c.replyFriend?.(b.dataset.facc!, true); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-fdec]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); c.replyFriend?.(b.dataset.fdec!, false); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-frem]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); c.removeFriend?.(b.dataset.frem!); };
    });
    n.querySelector<HTMLButtonElement>('[data-subguide]')?.addEventListener('click', () => { sfx.play('confirm'); subQuestTracker.show(); this.close(); });
    n.querySelectorAll<HTMLButtonElement>('[data-open-hub]').forEach((b) => {
      b.onclick = () => { sfx.play('confirm'); this.close(); c.openChampionsHub?.((b.dataset.openHub as 'raid') || 'raid'); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-lang]').forEach((b) => {
      b.onclick = () => { sfx.play('tap'); setLang(b.dataset.lang!); this.render(); };
    });
    n.querySelectorAll<HTMLButtonElement>('[data-set]').forEach((b) => {
      b.onclick = () => {
        sfx.play('tap');
        const k = b.dataset.set;
        if (k === 'sound') sfx.setMuted(!sfx.muted);
        else if (k === 'steps') sfx.setSteps(!sfx.stepsOn);
        else if (k === 'music') music.setOn(!music.on);
        else if (k === 'jazz') { const nx = !music.jazz; music.setJazz(nx); if (nx && !music.on) music.setOn(true); }
        else if (k === 'gfx_tilt') setGfx('tilt', !gfx.tilt);
        else if (k === 'gfx_bloom') setGfx('bloom', !gfx.bloom);
        else if (k === 'gfx_light') setGfx('light', !gfx.light);
        else if (k === 'fullscreen') { void toggleFullscreen().then(() => setTimeout(() => this.render(), 150)); return; }
        else if (k === 'save') c.save();
        else if (k === 'linkGoogle') { void c.linkGoogle?.(); return; }
        else if (k === 'reset') this.confirmReset = true;
        else if (k === 'no') this.confirmReset = false;
        else if (k === 'yes') { this.close(); c.reset(); return; }
        else if (k === 'title') { this.close(); c.toTitle(); return; }
        this.render();
      };
    });
    n.querySelectorAll<HTMLInputElement>('[data-phvol]').forEach((inp) => {
      inp.addEventListener('input', () => {
        const v = Number(inp.value) / 100;
        const k = inp.dataset.phvol;
        if (k === 'sfx') sfx.setVolume(v);
        else if (k === 'music') music.setVolume(v);
        const lbl = n.querySelector<HTMLElement>(`[data-phvollbl="${k}"]`);
        if (lbl) lbl.textContent = `${Math.round(v * 100)}%`;
      });
    });
    const tip = n.querySelector<HTMLDivElement>('.ph-tip');
    if (tip) n.querySelectorAll<HTMLElement>('.ph-pin').forEach((p) => {
      p.onmouseenter = () => { tip.hidden = false; tip.textContent = p.dataset.tip ?? ''; tip.style.left = p.style.left; tip.style.top = p.style.top; };
      p.onmouseleave = () => { tip.hidden = true; };
    });
    void me;
  },
};

const HELP_HTML = `<table class="ph-help"><tbody>
  ${[['WASD / 방향키', '이동 (Shift 달리기 · B 자전거 타기/내리기)'], ['Space / 좌클릭', '손에 든 도구 사용 · 씨앗 · 낚시'], ['E / 우클릭', '대화 · 수확 · 출하 · 잡초 뽑기 · 조사'], ['R', '휴대폰 홈 화면 (가방에서 도구 바꾸기)'], ['M', '지도 바로 열기'], ['P', '휴대폰 › 나의 루미'], ['H', '휴대폰 › 도움말'], ['Esc', '휴대폰 뒤로 · 닫기'], ['Enter', '채팅'], ['Tab', '감정표현 휠 (톡 누르고 클릭 · 누른 채 고르고 떼기)'], ['L', '접속자 목록 접기'], ['F / F11', '전체화면 켜기 · 끄기 (휴대폰 › 설정에도 있어요)']]
    .map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}
  </tbody></table>
  <div class="ph-note"><b>내 농장 일구기</b>: 마을 소라네 루미 마트에서 괭이 · 물뿌리개 · 도끼 · 곡괭이 · 망치를 사요. 잡초는 E 로 뽑고, 안쪽 나무는 도끼로(5번), 돌은 곡괭이로 치운 뒤 괭이로 땅을 갈아요. 가방에서 씨앗을 누르면 주변 밭에 심고, 매일 물을 주면 자라요. 작업대에서 만든 울타리 · 상자는 가방에서 설치하고 망치로 부숴요.<br><b>모험 보급</b>: 루미풀 · 불꽃고추 · 단단콩과 돌 · 구리 · 철로 회복약 · 도핑약 · 루미볼을 만들어요.</div>`;
