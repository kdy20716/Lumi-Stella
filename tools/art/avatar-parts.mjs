// 스타일 공방(캐쉬 전용 커스터마이징) 파츠: 얼굴 · 헤어 · 상의 · 하의 · 신발 · 모자 · 액세서리
// char.mjs 가 look.avatar / look.face 등이 있을 때만 호출 → 기존 NPC·기본 캐릭터 그림은 그대로
// 좌표는 char.mjs 와 같은 32x32 디자인 좌표 (머리 11..20 × 8..17, 몸통 12..19 × 18..23, 발 29..30)
import { mix, darken } from './lib/img-core.mjs';
import { P } from './lib/palette.mjs';

const WHITE = '#fbf7ef';
const lace = '#fffaf2';

// ── 얼굴 ────────────────────────────────────────────────
/** 정면 눈 · 볼 · 입. face: handsome(훈훈) · cool(시크) · pretty(반짝) · cute(말랑) */
export function drawFaceFront(p, look, pose) {
  const { skin } = look, f = look.face;
  const iris = look.eye ?? '#3a2a24', irisD = darken(iris, 0.35), hl = WHITE, ink = '#2a1712';
  const girl = f === 'pretty' || f === 'cute';
  if (pose.blink) {
    for (const x of [13, 14, 17, 18]) p.px(x, 14, ink);
    if (girl) { p.px(12, 13, ink); p.px(19, 13, ink); }
  } else if (f === 'cool') {
    // 살짝 내리깐 눈매: 두꺼운 윗선 + 2줄 눈동자
    p.px(12, 12, ink); p.px(13, 12, ink); p.px(14, 12, ink); p.px(17, 12, ink); p.px(18, 12, ink); p.px(19, 12, ink);
    p.px(13, 13, iris); p.px(14, 13, hl); p.px(17, 13, hl); p.px(18, 13, iris);
    p.px(13, 14, irisD); p.px(14, 14, iris); p.px(17, 14, iris); p.px(18, 14, irisD);
  } else {
    // 2×3 큰 눈: 윗선(속눈썹) · 하이라이트 · 눈동자
    for (const x of [13, 14, 17, 18]) p.px(x, 12, ink);
    p.px(13, 13, hl); p.px(14, 13, iris); p.px(17, 13, hl); p.px(18, 13, iris);
    p.px(13, 14, iris); p.px(14, 14, irisD); p.px(17, 14, iris); p.px(18, 14, irisD);
    if (f === 'pretty') { p.px(12, 12, ink); p.px(19, 12, ink); p.px(12, 11, ink); p.px(19, 11, ink); }
    if (f === 'cute') { p.px(14, 13, hl); p.px(13, 13, iris); p.px(18, 13, hl); p.px(17, 13, iris); p.px(12, 13, ink); p.px(19, 13, ink); }
    if (f === 'handsome') { p.px(12, 12, darken(skin.d, 0.1)); p.px(19, 12, darken(skin.d, 0.1)); }
  }
  // 볼 · 입
  const blush = mix(skin.b, '#ff6f8a', girl ? 0.5 : 0.22);
  if (girl) { p.px(12, 15, blush); p.px(13, 15, blush); p.px(18, 15, blush); p.px(19, 15, blush); }
  else if (f === 'handsome') { p.px(12, 15, blush); p.px(19, 15, blush); }
  const lip = mix(skin.d, girl ? '#e0506a' : '#a3473f', girl ? 0.55 : 0.35);
  if (f === 'cute') { p.px(15, 16, lip); p.px(16, 16, lip); }
  else p.px(girl ? 16 : 15, 16, lip);
  if (!girl) p.px(16, 15, mix(skin.b, skin.d, 0.6)); // 콧대 그림자
}

/** 측면(왼쪽 보기) 눈 · 볼 · 입 */
export function drawFaceSide(p, look, pose) {
  const { skin } = look, f = look.face;
  const iris = look.eye ?? '#3a2a24', ink = '#2a1712';
  const girl = f === 'pretty' || f === 'cute';
  if (pose.blink) { p.px(12, 14, ink); p.px(13, 14, ink); }
  else {
    p.px(12, 12, ink); p.px(13, 12, ink);
    p.px(12, 13, iris); p.px(13, 13, WHITE);
    p.px(12, 14, darken(iris, 0.35)); p.px(13, 14, iris);
    if (f === 'pretty') p.px(14, 11, ink);
    if (f === 'cool') p.px(14, 12, ink);
  }
  if (girl) { p.px(13, 15, mix(skin.b, '#ff6f8a', 0.5)); p.px(14, 15, mix(skin.b, '#ff6f8a', 0.4)); }
  p.px(11, 16, mix(skin.d, girl ? '#e0506a' : '#a3473f', 0.45));
}

// ── 헤어 (기본 그리기 위에 스타일별 디테일) ────────────────
/** view: down | up | side */
export function drawHairExtra(p, look, view) {
  const h = look.hair, st = look.hairStyle;
  if (st === 'swept') { // 댄디 가르마: 이마를 사선으로 덮는 앞머리 + 볼륨
    p.rect(13, 6, 5, 1, h.b); p.px(14, 6, h.l); p.px(15, 6, h.l);
    if (view === 'down') {
      p.rect(11, 11, 5, 1, h.b); p.px(16, 11, h.d); p.px(11, 12, h.b); p.px(12, 12, h.d);
      p.px(13, 9, h.l); p.px(14, 9, h.l); p.px(15, 8, h.l); p.px(18, 9, h.d);
    } else if (view === 'side') { p.px(10, 10, h.b); p.px(10, 11, h.b); p.px(11, 12, h.d); p.px(14, 9, h.l); }
    return;
  }
  if (st === 'wolf') { // 울프컷: 들쭉날쭉 앞머리 + 길게 떨어지는 뒷머리
    p.px(12, 6, h.b); p.px(15, 5, h.l); p.px(16, 6, h.b); p.px(19, 6, h.b);
    if (view === 'down') {
      for (const x of [12, 15, 19]) p.px(x, 12, h.b);
      p.rect(10, 13, 1, 4, h.b); p.rect(21, 13, 1, 4, h.d); p.px(10, 17, h.d); p.px(21, 17, h.d);
      p.px(14, 8, h.l); p.px(17, 9, h.l);
    } else if (view === 'up') {
      p.rect(11, 16, 10, 2, h.b); for (const x of [11, 13, 15, 17, 19]) p.px(x, 18, h.d); p.px(14, 10, h.l);
    } else { p.rect(16, 16, 5, 2, h.b); p.px(17, 18, h.d); p.px(19, 18, h.d); p.px(10, 11, h.b); }
    return;
  }
  if (st === 'twin') { // 트윈테일: 양옆으로 묶은 머리 + 리본 끈
    const tie = look.accent?.b ?? '#ff6f9a';
    const tail = (x0, mirror) => {
      const dx = (i) => (mirror ? x0 - i : x0 + i);
      for (let y = 10; y <= 21; y++) {
        const w = y < 12 || y > 19 ? 2 : 3;
        for (let i = 0; i < w; i++) p.px(dx(i), y, i === w - 1 ? h.d : h.b);
      }
      p.px(dx(1), 14, h.l); p.px(dx(0), 17, h.l);
      p.px(dx(0), 10, tie); p.px(dx(1), 10, tie); p.px(dx(0), 11, darken(tie, 0.25));
    };
    if (view === 'side') { tail(21, false); return; }
    tail(9, true); tail(22, false);
    if (view === 'down') { p.px(14, 8, h.l); p.px(15, 8, h.l); }
    return;
  }
  if (st === 'wavy') { // 웨이브 롱: 물결치는 옆선 + 결 하이라이트
    if (view === 'down') {
      for (const y of [13, 17, 21]) { p.px(9, y, h.b); p.px(22, y, h.d); }
      p.px(10, 15, h.l); p.px(11, 19, h.l); p.px(21, 16, h.l);
      p.rect(11, 11, 4, 1, h.b); p.px(15, 11, h.d); p.px(13, 9, h.l); p.px(14, 8, h.l);
    } else if (view === 'up') {
      for (const y of [14, 18, 22]) { p.px(10, y, h.b); p.px(21, y, h.d); }
      p.rect(12, 23, 8, 1, h.b); p.px(13, 24, h.d); p.px(18, 24, h.d); p.px(14, 19, h.l); p.px(17, 15, h.l);
    } else { p.px(21, 17, h.b); p.px(22, 20, h.d); p.px(17, 19, h.l); p.rect(16, 23, 4, 1, h.d); }
    return;
  }
  if (st === 'hime') { // 히메컷: 일자 앞머리 + 볼 옆 일자 단발 + 긴 뒷머리
    if (view === 'down') {
      p.rect(11, 11, 10, 1, h.b); p.px(14, 11, h.d); p.px(17, 11, h.d);
      p.rect(10, 11, 2, 7, h.b); p.rect(20, 11, 2, 7, h.b); p.rect(10, 17, 2, 1, h.d); p.rect(20, 17, 2, 1, h.d);
      p.px(11, 13, h.l); p.px(13, 8, h.l); p.px(14, 8, h.l);
    } else if (view === 'side') { p.rect(10, 11, 4, 1, h.b); p.px(13, 11, h.d); p.px(17, 13, h.l); }
    else { p.px(14, 12, h.l); p.px(17, 18, h.l); }
  }
}

// ── 상의 ────────────────────────────────────────────────
/** 정면/뒷면 몸통 (char.mjs drawTorsoFront 대체) */
export function drawTorsoFrontAv(p, look, back) {
  const { shirt, skin } = look, a = look.accent ?? shirt, top = look.top;
  p.rect(12, 18, 8, 6, shirt.b);
  p.rect(13, 18, 6, 1, shirt.l); p.rect(19, 18, 1, 6, shirt.d);
  p.rect(12, 23, 8, 1, shirt.d);
  if (top === 'onepiece') {
    if (!back) { p.rect(14, 18, 4, 1, lace); p.px(15, 19, a.b); p.px(16, 19, a.b); }
    p.rect(12, 21, 8, 1, a.b);
    p.rect(11, 23, 10, 3, shirt.b); p.rect(12, 22, 8, 1, shirt.b);
    p.rect(20, 23, 1, 3, shirt.d); p.rect(12, 23, 2, 1, shirt.l); p.px(14, 24, shirt.d); p.px(17, 24, shirt.d);
    for (let x = 11; x <= 20; x++) p.px(x, 26, x % 2 ? lace : mix(lace, shirt.b, 0.4));
    return;
  }
  if (!back && top !== 'suit' && top !== 'hoodie' && top !== 'knit') { p.px(15, 18, skin.b); p.px(16, 18, skin.b); }
  if (top === 'hoodie') {
    if (back) { p.rect(13, 17, 6, 3, shirt.l); p.rect(13, 19, 6, 1, shirt.d); p.px(15, 18, shirt.d); p.px(16, 18, shirt.d); }
    else {
      p.rect(13, 18, 6, 1, shirt.d); p.px(12, 18, shirt.l); p.px(19, 18, shirt.l);
      p.px(14, 19, WHITE); p.px(14, 20, WHITE); p.px(17, 19, WHITE); p.px(17, 21, WHITE);
      p.rect(13, 21, 6, 2, shirt.d); p.rect(14, 21, 4, 1, mix(shirt.d, shirt.b, 0.5));
    }
  } else if (top === 'jacket') {
    if (back) { p.px(15, 19, shirt.d); p.px(15, 21, shirt.d); p.px(16, 20, shirt.d); }
    else {
      const inner = look.inner ?? tone3('#cfc8ba', '#f1ece2', '#ffffff');
      p.rect(14, 18, 4, 6, inner.b); p.rect(17, 18, 1, 6, inner.d);
      p.px(13, 18, shirt.l); p.px(18, 18, shirt.l); p.px(13, 19, shirt.l); p.px(18, 19, shirt.d);
      p.px(13, 22, P.metal.l1); p.px(18, 22, P.metal.base);
    }
  } else if (top === 'blouse') {
    if (!back) {
      p.px(14, 18, lace); p.px(17, 18, lace);
      p.px(14, 19, a.b); p.px(15, 19, a.d); p.px(16, 19, a.d); p.px(17, 19, a.b); p.px(15, 20, a.b); p.px(16, 20, a.b);
      p.px(15, 22, lace); p.px(16, 22, lace);
    } else p.rect(13, 18, 6, 1, lace);
  } else if (top === 'knit') {
    p.rect(13, 18, 6, 1, shirt.d);
    for (let y = 19; y <= 22; y++) { p.px(14, y, y % 2 ? shirt.l : shirt.d); p.px(17, y, y % 2 ? shirt.d : shirt.l); }
    for (let x = 12; x <= 19; x += 2) p.px(x, 23, shirt.b);
  } else if (top === 'suit') {
    if (!back) {
      p.rect(14, 18, 4, 2, WHITE); p.px(15, 20, WHITE); p.px(16, 20, WHITE);
      p.px(15, 19, a.d); p.px(16, 19, a.d); p.rect(15, 20, 2, 2, a.b); p.px(15, 22, a.d); p.px(16, 22, a.d);
      p.px(14, 19, shirt.l); p.px(17, 19, shirt.l); p.px(13, 20, shirt.d); p.px(18, 20, shirt.d);
      p.px(14, 22, P.gold.l1);
    } else { p.px(15, 22, shirt.d); p.px(16, 22, shirt.d); }
  }
  if (top !== 'hoodie' && top !== 'knit') { p.rect(12, 23, 8, 1, darken(look.pants.d, 0.2)); if (!back && top !== 'suit') p.px(15, 23, P.gold.base); }
}

/** 측면 몸통 (char.mjs drawTorsoSide 대체) */
export function drawTorsoSideAv(p, look) {
  const { shirt } = look, a = look.accent ?? shirt, top = look.top;
  p.rect(13, 18, 6, 6, shirt.b); p.rect(13, 18, 1, 5, shirt.l); p.rect(18, 18, 1, 6, shirt.d); p.rect(13, 23, 6, 1, shirt.d);
  p.rect(14, 18, 4, 1, shirt.l);
  if (top === 'onepiece') {
    p.rect(13, 21, 6, 1, a.b); p.rect(12, 23, 8, 3, shirt.b); p.rect(19, 23, 1, 3, shirt.d);
    for (let x = 12; x <= 19; x++) p.px(x, 26, x % 2 ? lace : mix(lace, shirt.b, 0.4));
    return;
  }
  if (top === 'hoodie') { p.rect(18, 17, 2, 3, shirt.l); p.px(19, 19, shirt.d); p.rect(13, 21, 3, 2, shirt.d); }
  else if (top === 'jacket') { const inner = look.inner ?? tone3('#cfc8ba', '#f1ece2', '#ffffff'); p.rect(13, 18, 1, 6, inner.b); p.px(14, 18, shirt.l); }
  else if (top === 'blouse') { p.px(12, 19, a.b); p.px(13, 19, a.d); p.px(13, 18, lace); }
  else if (top === 'knit') { for (let y = 19; y <= 22; y++) p.px(15, y, y % 2 ? shirt.l : shirt.d); }
  else if (top === 'suit') { p.px(13, 18, WHITE); p.px(13, 19, a.d); p.px(13, 20, a.b); p.px(13, 21, a.b); p.px(14, 19, shirt.l); }
  if (top !== 'hoodie' && top !== 'knit') p.rect(13, 23, 6, 1, darken(look.pants.d, 0.2));
}

// ── 하의 · 신발 ─────────────────────────────────────────
function shoe(p, look, x, y, w, far = false) {
  const s = look.shoes, st = look.shoeStyle;
  if (st === 'boots') { p.rect(x, y - 1, w, 1, far ? s.d : s.b); p.px(x + w - 1, y - 1, s.d); }
  p.rect(x, y, w, 2, far ? s.d : s.b);
  if (!far) p.rect(x, y, Math.min(2, w), 1, s.l);
  if (st === 'sneakers') { p.rect(x, y + 1, w, 1, '#f4f1ea'); if (!far) p.px(x + 1, y, WHITE); }
  else if (st === 'loafer') { p.px(x + 1, y, P.gold.l1); p.rect(x, y + 1, w, 1, darken(s.d, 0.25)); }
  else p.px(x + w - 1, y + 1, s.d);
}

/** 정면/뒷면 다리 (char.mjs drawLegsFront 대체) */
export function drawLegsFrontAv(p, look, pose, back) {
  const { pants, skin } = look, bot = look.top === 'onepiece' ? 'bare' : look.bottom;
  const lL = pose.liftL ?? 0, lR = pose.liftR ?? 0;
  if (bot === 'bare' || bot === 'skirt') {
    for (const [x, lift] of [[13, lL], [17, lR]]) {
      p.rect(x, 25, 2, 4 - lift, skin.b); p.px(x + 1, 25, skin.d);
      shoe(p, look, x - 1 + (x > 15 ? 1 : 0), 29 - lift, 3);
    }
    if (bot === 'skirt') {
      p.rect(11, 24, 10, 3, pants.b); p.rect(12, 23, 8, 1, pants.b);
      for (let x = 12; x <= 19; x += 2) { p.px(x, 25, pants.d); p.px(x, 26, pants.d); }
      p.rect(11, 26, 10, 1, pants.d); p.rect(20, 24, 1, 3, pants.d); p.px(13, 24, pants.l); p.px(17, 24, pants.l);
    }
    return;
  }
  p.rect(12, 24, 8, 2, pants.b); p.px(19, 24, pants.d); p.px(19, 25, pants.d);
  for (const [x, lift] of [[12, lL], [17, lR]]) {
    const h = 3 - lift;
    if (bot === 'shorts') {
      p.rect(x, 26, 3, 1, pants.b); p.px(x + 2, 26, pants.d);
      p.rect(x, 27, 3, h - 1, skin.b); p.rect(x + 2, 27, 1, h - 1, skin.d);
      if (!back) p.px(x + 1, 25, pants.d);
    } else {
      p.rect(x, 26, 3, h, pants.b); p.rect(x + 2, 26, 1, h, pants.d);
      if (!back) p.px(x, 26, pants.l);
      if (bot === 'jeans') { p.rect(x, 28 - lift, 3, 1, pants.l); p.px(x + 1, 26, pants.l); }
      if (bot === 'slacks' && !back) p.rect(x + 1, 26, 1, h, pants.l);
    }
    shoe(p, look, x, 29 - lift, 3);
  }
  if (bot === 'jeans' && !back) { p.px(13, 24, pants.l); p.px(18, 24, pants.l); }
}

/** 측면 다리 (char.mjs drawLegsSide 대체) */
export function drawLegsSideAv(p, look, s, pose) {
  const { pants, skin } = look, bot = look.top === 'onepiece' ? 'bare' : look.bottom;
  const bare = bot === 'bare' || bot === 'skirt';
  if (!bare) { p.rect(13, 24, 6, 2, pants.b); p.rect(18, 24, 1, 2, pants.d); }
  const leg = (off, lift, far) => {
    const x = 14 + off, legCol = bare || bot === 'shorts' ? skin : pants;
    const col = far ? darken(legCol.b, 0.18) : legCol.b;
    p.line(15, 26, x + 1, 28 - lift, col, 2);
    p.rect(x, 26 + (Math.abs(off) > 1 ? 1 : 0), 3, 3 - lift - (Math.abs(off) > 1 ? 1 : 0), col);
    if (bot === 'shorts') p.rect(x, 26, 3, 1, far ? pants.d : pants.b);
    if (bot === 'jeans') p.rect(x, 28 - lift, 3, 1, far ? pants.b : pants.l);
    shoe(p, look, x - 1, 29 - lift, 4, far);
  };
  leg(s, pose.liftF ?? 0, true);
  leg(-s, pose.liftN ?? 0, false);
  if (bot === 'skirt') { p.rect(12, 23, 8, 3, pants.b); p.rect(19, 23, 1, 3, pants.d); p.px(14, 24, pants.d); p.px(17, 24, pants.d); p.rect(12, 25, 8, 1, pants.d); }
}

// ── 모자 · 액세서리 ──────────────────────────────────────
/** char.mjs drawHat 에서 ribbon · catband 처리 */
export function drawHatAv(p, look, dir) {
  const c = look.accent;
  if (look.hat === 'ribbon') {
    const x0 = dir === 'side' ? 15 : 17;
    p.rect(x0, 5, 2, 3, c.b); p.rect(x0 + 4, 5, 2, 3, c.b); p.px(x0, 5, c.l); p.px(x0 + 4, 5, c.l);
    p.rect(x0 + 2, 6, 2, 1, c.d); p.px(x0 + 1, 7, c.d); p.px(x0 + 5, 7, c.d);
    p.px(x0 + 2, 7, c.b); p.px(x0 + 3, 8, c.b);
  } else if (look.hat === 'catband') {
    const inner = mix(c.l, '#ff9fb8', 0.55);
    const ear = (x) => { p.px(x, 4, c.d); p.rect(x, 5, 2, 1, c.b); p.rect(x, 6, 3, 1, c.b); p.px(x + 1, 6, inner); };
    if (dir === 'side') { ear(15); p.rect(13, 7, 7, 1, c.d); }
    else { ear(11); p.px(20, 4, c.d); p.rect(19, 5, 2, 1, c.b); p.rect(18, 6, 3, 1, c.b); p.px(19, 6, inner); p.rect(11, 7, 10, 1, c.d); }
  }
}

/** 헤드폰 (모자 다음에 그림) · 안경은 look.glasses 로 기존 그림 사용 */
export function drawAccHead(p, look, view) {
  if (look.acc !== 'headphones') return;
  const c = look.accent, band = '#3a3644';
  if (view === 'side') {
    p.rect(15, 5, 4, 1, band); p.px(14, 6, band); p.px(19, 6, band); p.rect(15, 11, 3, 4, c.b); p.rect(15, 11, 3, 1, c.l); p.px(17, 14, c.d);
    return;
  }
  p.rect(12, 5, 8, 1, band); p.px(11, 6, band); p.px(20, 6, band); p.rect(10, 7, 1, 4, band); p.rect(21, 7, 1, 4, band);
  p.rect(9, 11, 2, 4, c.b); p.rect(21, 11, 2, 4, c.b); p.px(9, 11, c.l); p.px(22, 14, c.d); p.px(10, 14, c.d);
}

/** 머플러 (몸통 다음 · 머리 전에 그림) */
export function drawScarf(p, look, view) {
  if (look.acc !== 'scarf') return;
  const c = look.accent;
  if (view === 'side') { p.rect(13, 17, 6, 2, c.b); p.rect(13, 17, 6, 1, c.l); p.rect(17, 19, 2, 3, c.d); return; }
  p.rect(12, 17, 8, 2, c.b); p.rect(12, 17, 8, 1, c.l); p.px(19, 18, c.d);
  if (view === 'down') { p.rect(16, 19, 2, 3, c.b); p.px(17, 21, c.d); p.px(16, 22, c.l); p.px(17, 22, c.d); }
  else { p.rect(14, 19, 2, 2, c.d); }
}

function tone3(d, b, l) { return { d, b, l }; }
