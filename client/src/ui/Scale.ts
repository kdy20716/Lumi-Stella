// UI 비율 맞춤: DOM UI(#ui)를 PC 화면(1280×720) 기준으로 그린 뒤 화면 크기에 맞춰 통째로 확대 · 축소
//  → 휴대폰은 PC 와 같은 비율로 줄이고, 큰 모니터 · 전체화면에서는 창 · 메뉴가 화면에 맞게 커짐
//  터치 컨트롤러(body 직속)는 손가락 크기 그대로 둠
export const UI_BASE_W = 1280;
export const UI_BASE_H = 720;

let scale = 1;
let mobile = false;
let installed = false;
/** 현재 UI 확대 · 축소 비율 (1280×720 화면 = 1) */
export const uiScale = () => scale;

/** 화면 크기에 맞는 비율: 휴대폰은 0.45 ~ 1 (축소만), PC 는 0.8 ~ 2.4 (큰 화면이면 확대) */
function pickScale(w: number, h: number) {
  const fit = Math.min(w / UI_BASE_W, h / UI_BASE_H);
  if (mobile) return Math.max(0.45, Math.min(1, fit));
  const s = Math.max(0.8, Math.min(2.4, fit));
  // 1 근처는 그대로 (글자가 흐려지지 않게), 나머지는 0.05 단위로 맞춰 미세한 떨림 방지
  return Math.abs(s - 1) < 0.06 ? 1 : Math.round(s * 20) / 20;
}

/** on = 휴대폰 크기 화면 (생략하면 마지막 값 유지). #ui 를 (화면 ÷ 비율) 크기로 만들고 transform 으로 맞춤 */
export function applyUiScale(on?: boolean) {
  if (on !== undefined) mobile = on;
  installAutoScale();
  const root = document.getElementById('ui');
  if (!root) return;
  const vv = window.visualViewport;
  const w = Math.max(1, Math.round(vv?.width || window.innerWidth));
  const h = Math.max(1, Math.round(vv?.height || window.innerHeight));
  scale = pickScale(w, h);
  document.documentElement.style.setProperty('--uis', String(scale));
  if (scale === 1) {
    root.style.width = ''; root.style.height = ''; root.style.transform = ''; root.style.right = ''; root.style.bottom = '';
    return;
  }
  // transform 이 있으면 안쪽 fixed 요소들의 기준이 #ui 가 됨 → (화면/비율) 크기의 가상 PC 화면
  root.style.right = 'auto'; root.style.bottom = 'auto';
  root.style.width = `${w / scale}px`; root.style.height = `${h / scale}px`;
  root.style.transformOrigin = '0 0';
  root.style.transform = `scale(${scale})`;
}

/** 창 크기 · 전체화면이 바뀔 때마다 다시 맞춤 (한 번만 등록) */
function installAutoScale() {
  if (installed) return;
  installed = true;
  const again = () => requestAnimationFrame(() => applyUiScale());
  window.addEventListener('resize', again);
  window.addEventListener('orientationchange', () => { again(); window.setTimeout(again, 160); });
  window.visualViewport?.addEventListener('resize', again);
  document.addEventListener('fullscreenchange', again);
  document.addEventListener('webkitfullscreenchange', again);
}
