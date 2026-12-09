// 휴대폰 캐쉬 상점 · ✨ 스타일 공방 탭
// 얼굴 · 헤어 · 상의 · 하의 · 신발 · 모자 · 액세서리를 자유롭게 입어 보고(무료 미리보기),
// 마음에 들면 아직 없는 유료 파츠만 캐쉬로 한 번에 사서 바로 입음. 색상은 무료.
import { BM_PRODUCT_MAP, formatCash, isBmUnlocked, type BmProduct } from '@shared/bmShop';
import {
  STYLE_COLORS, STYLE_PARTS, STYLE_SLOTS, avatarPaidProducts, defaultAvatar, encodeAvatar, isAvatarLook,
  parseAvatar, stylePart, styleProductId, type AvatarSpec, type StyleSlot,
} from '@shared/style';
import type { PlayerState } from '@shared/types';
import { buildAvatarPreview, type AvatarPreview } from '../art/avatarSheet';
import { sfx } from '../audio/Sfx';

type Dir = 'down' | 'left' | 'up' | 'right';
const DIRS: Dir[] = ['down', 'left', 'up', 'right'];
type ColorField = 'skin' | 'eye' | 'hc' | 'tc' | 'bc' | 'sc' | 'ac';

export interface StudioCtx {
  isAdmin(): boolean;
  buyStyleSet?(products: BmProduct[]): Promise<boolean>;
  equipStyle?(look: string): void;
  goCash(): void;
}

const S = {
  draft: null as AvatarSpec | null,
  slot: 'face' as StyleSlot,
  dir: 'down' as Dir,
  walk: true,
  busy: false,
  timer: 0,
};
const previews = new Map<string, AvatarPreview>();
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** 슬롯별로 고를 수 있는 색 (포인트 색은 리본 · 넥타이 · 모자 · 헤드폰 · 머플러 · 트윈테일 끈에 쓰임) */
function colorRows(slot: StyleSlot, d: AvatarSpec): { field: ColorField; label: string }[] {
  switch (slot) {
    case 'face': return [{ field: 'skin', label: '피부' }, { field: 'eye', label: '눈동자' }];
    case 'hair': return [{ field: 'hc', label: '머리 색' }, ...(d.hair === 'twin' ? [{ field: 'ac' as const, label: '머리끈 (포인트 색)' }] : [])];
    case 'top': return [{ field: 'tc', label: d.top === 'onepiece' ? '원피스 색' : '상의 색' }, ...(['blouse', 'suit', 'onepiece'].includes(d.top) ? [{ field: 'ac' as const, label: d.top === 'suit' ? '넥타이 (포인트 색)' : '리본 (포인트 색)' }] : [])];
    case 'bottom': return [{ field: 'bc', label: '하의 색' }];
    case 'shoes': return [{ field: 'sc', label: '신발 색' }];
    default: return [{ field: 'ac', label: '포인트 색' }];
  }
}

function swatches(field: ColorField, d: AvatarSpec) {
  const pal = field === 'skin' ? STYLE_COLORS.skin : field === 'hc' ? STYLE_COLORS.hair : field === 'eye' ? STYLE_COLORS.eye : STYLE_COLORS.cloth;
  return pal.map((c, i) => {
    const bg = 'c' in c ? c.c : `linear-gradient(135deg, ${c.l} 0 30%, ${c.b} 30% 70%, ${c.d} 70%)`;
    return `<button data-stcolor="${field}:${i}" class="st-sw ${d[field] === i ? 'on' : ''}" title="${esc(c.name)}" style="background:${bg}"></button>`;
  }).join('');
}

const owns = (me: PlayerState, pid: string) => (me.ownedOutfits ?? []).includes(pid);

export function styleStudioHtml(me: PlayerState, isAdmin: boolean): string {
  const d = (S.draft ??= defaultAvatar(me.look));
  const look = encodeAvatar(d);
  const unowned = avatarPaidProducts(d).filter((pid) => !owns(me, pid)).map((pid) => BM_PRODUCT_MAP[pid]).filter(Boolean);
  const total = unowned.reduce((s, p) => s + p.priceKrw, 0);
  const cash = me.cash ?? 0;
  const lock = unowned.length ? isBmUnlocked(unowned[0], me, isAdmin) : { unlocked: true, reason: '' };
  const wearing = me.look === look;

  const slotTabs = STYLE_SLOTS.map((s) => `<button data-stslot="${s.id}" class="${S.slot === s.id ? 'on' : ''}">${s.icon} ${s.name}</button>`).join('');
  const cur = String(d[S.slot as keyof AvatarSpec]);
  const parts = STYLE_PARTS[S.slot].map((p) => {
    const pid = styleProductId(S.slot, p.id);
    const tag = p.price === 0 ? '<span class="st-tag free">기본</span>'
      : owns(me, pid) ? '<span class="st-tag own">보유</span>'
      : `<span class="st-tag cash">💎 ${p.price.toLocaleString('ko-KR')}</span>`;
    const g = p.gender ? `<span class="st-g">${p.gender === 'f' ? '♀' : '♂'}</span>` : '';
    return `<button data-stpart="${p.id}" class="st-part ${cur === p.id ? 'on' : ''}" title="${esc(p.desc ?? p.name)}"><b>${esc(p.name)}${g}</b>${tag}</button>`;
  }).join('');
  const colors = colorRows(S.slot, d).map((r) => `<div class="st-crow"><span>${r.label}</span><div class="st-sws">${swatches(r.field, d)}</div></div>`).join('');
  const sel = stylePart(S.slot, cur);

  let cart: string;
  if (unowned.length) {
    const can = cash >= total;
    cart = `<div class="st-cart">
      <div class="ph-small" style="line-height:1.45">아직 없는 파츠 <b>${unowned.length}개</b>: ${unowned.map((p) => esc(p.name.replace(/^.+? · /, ''))).join(', ')}</div>
      <div class="ph-row" style="justify-content:space-between;margin-top:4px">
        <span class="ph-small">합계 <b>${formatCash(total)}</b> · 보유 ${formatCash(cash)}</span>
        ${!lock.unlocked ? `<span class="bm-lock">🔒 ${esc(lock.reason)}</span>`
          : can ? `<button data-stbuy class="bm-pay-pill" ${S.busy ? 'disabled' : ''}>💎 ${formatCash(total)}로 사고 입기</button>`
          : '<button data-stcash class="bm-pay-pill">💎 캐쉬 충전하기</button>'}
      </div></div>`;
  } else {
    cart = `<div class="st-cart"><div class="ph-row" style="justify-content:space-between">
      <span class="ph-small">${wearing ? '✨ 지금 입고 있는 코디예요!' : '모든 파츠를 가지고 있어요. 바로 입을 수 있어요!'}</span>
      ${wearing ? '' : '<button data-stwear class="ph-btn sm">✨ 이 코디로 입기</button>'}
    </div></div>`;
  }
  const back = isAvatarLook(me.look)
    ? '<button data-stbasic class="ph-btn ghost sm">기본 캐릭터로 돌아가기</button>' : '';

  return `<div class="st-wrap">
    <div class="st-stage">
      <canvas data-stcv width="32" height="40" class="st-cv"></canvas>
      <div class="st-dirs">
        <button data-strot="-1" class="ph-btn ghost sm" title="왼쪽으로 돌리기">◀</button>
        <button data-stwalk class="ph-btn ghost sm">${S.walk ? '🚶 걷는 중' : '🧍 멈춤'}</button>
        <button data-strot="1" class="ph-btn ghost sm" title="오른쪽으로 돌리기">▶</button>
      </div>
      <div class="ph-acts" style="justify-content:center;flex-wrap:wrap;gap:4px">
        <button data-streset class="ph-btn ghost sm">↺ 처음으로</button>${back}
      </div>
    </div>
    <div class="st-panel">
      <div class="ph-tabs st-slots">${slotTabs}</div>
      <div class="st-parts">${parts}</div>
      ${sel?.desc ? `<div class="ph-small st-desc">${esc(sel.desc)}</div>` : ''}
      ${colors}
    </div>
  </div>
  <div class="ph-small" style="margin:4px 0 2px;line-height:1.4">입어 보기와 색 바꾸기는 <b>무료</b>예요. 얼굴 파츠를 포함해 아직 없는 유료 파츠만 캐쉬로 사면 2D · 2.5D · 멀티 모두에 그대로 보여요.</div>
  ${cart}`;
}

function drawLoop(n: HTMLElement) {
  cancelAnimationFrame(S.timer);
  const cv = n.querySelector<HTMLCanvasElement>('[data-stcv]');
  if (!cv || !S.draft) return;
  const key = encodeAvatar(S.draft);
  let pv = previews.get(key);
  if (!pv) {
    pv = buildAvatarPreview(S.draft);
    if (previews.size > 24) previews.clear();
    previews.set(key, pv);
  }
  const g = cv.getContext('2d')!;
  g.imageSmoothingEnabled = false;
  const t0 = performance.now();
  const step = () => {
    if (!cv.isConnected) return;
    const t = (performance.now() - t0) / 1000;
    const { sx, sy } = pv!.frame(S.walk ? 'walk' : 'idle', S.dir, t);
    g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(pv!.canvas, sx + 8, sy + 4, 32, 40, 0, 0, 32, 40);
    S.timer = requestAnimationFrame(step);
  };
  step();
}

export function wireStyleStudio(n: HTMLElement, me: PlayerState, ctx: StudioCtx, rerender: () => void) {
  if (!n.querySelector('[data-stcv]')) return;
  const d = (S.draft ??= defaultAvatar(me.look));
  drawLoop(n);
  const on = (sel: string, fn: (b: HTMLButtonElement) => void) => n.querySelectorAll<HTMLButtonElement>(sel).forEach((b) => { b.onclick = () => fn(b); });
  on('[data-stslot]', (b) => { sfx.play('tap'); S.slot = b.dataset.stslot as StyleSlot; rerender(); });
  on('[data-stpart]', (b) => {
    sfx.play('tap');
    (d as unknown as Record<string, string>)[S.slot] = b.dataset.stpart!;
    rerender();
  });
  on('[data-stcolor]', (b) => {
    const [f, i] = b.dataset.stcolor!.split(':');
    sfx.play('tap');
    (d as unknown as Record<string, number>)[f] = Number(i);
    rerender();
  });
  on('[data-strot]', (b) => { sfx.play('tap'); S.dir = DIRS[(DIRS.indexOf(S.dir) + Number(b.dataset.strot) + 4) % 4]; drawLoop(n); });
  on('[data-stwalk]', () => { sfx.play('tap'); S.walk = !S.walk; rerender(); });
  on('[data-streset]', () => { sfx.play('tap'); S.draft = defaultAvatar(me.look); rerender(); });
  on('[data-stcash]', () => { sfx.play('tap'); ctx.goCash(); });
  on('[data-stbasic]', () => {
    sfx.play('confirm');
    ctx.equipStyle?.(parseAvatar(me.look) && stylePart('face', parseAvatar(me.look)!.face)?.gender === 'f' ? 'f1' : 'm1');
  });
  on('[data-stwear]', () => { sfx.play('confirm'); ctx.equipStyle?.(encodeAvatar(d)); });
  on('[data-stbuy]', () => {
    if (S.busy) return;
    const prods = avatarPaidProducts(d).filter((pid) => !owns(me, pid)).map((pid) => BM_PRODUCT_MAP[pid]).filter(Boolean);
    if (!prods.length || !ctx.buyStyleSet) return;
    S.busy = true; sfx.play('confirm'); rerender();
    const look = encodeAvatar(d);
    void ctx.buyStyleSet(prods).then((ok) => {
      S.busy = false;
      if (ok) ctx.equipStyle?.(look);
      rerender();
    });
  });
}

/** 상점을 닫거나 다른 탭으로 갈 때 미리보기 애니메이션 정지 */
export function stopStyleStudio() { cancelAnimationFrame(S.timer); }
