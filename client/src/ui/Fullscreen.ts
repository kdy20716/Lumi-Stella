// 전체화면: 휴대폰 설정 버튼 · 단축키(F · F11) 공용. 들어가고 나올 때 화면 크기에 맞춰 UI 비율도 다시 맞춤
type FsDoc = Document & { webkitFullscreenElement?: Element; webkitExitFullscreen?: () => Promise<void> };
type FsEl = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };

const doc = document as FsDoc;
const root = () => document.documentElement as FsEl;

/** 이 브라우저가 전체화면을 지원하는가 (아이폰 Safari 등은 미지원) */
export const fullscreenSupported = () => !!(root().requestFullscreen ?? root().webkitRequestFullscreen);
export const isFullscreen = () => !!(doc.fullscreenElement ?? doc.webkitFullscreenElement);

export async function enterFullscreen() {
  const el = root();
  const req = el.requestFullscreen?.bind(el) ?? el.webkitRequestFullscreen?.bind(el);
  if (!req) return;
  try {
    await req({ navigationUI: 'hide' } as FullscreenOptions);
    lockEscape();
    // 안드로이드: 전체화면이 되면 가로로 고정 (지원하는 브라우저만)
    await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> })?.lock?.('landscape').catch(() => {});
  } catch { /* 사용자가 거절 · 미지원 */ }
}

/** PC(크롬 · 엣지): 전체화면에서 Esc 를 게임이 받도록 잠금 → Esc 는 창 닫기, 전체화면 해제는 Esc 길게 누르기 · F 키
 *  (Keyboard Lock API 를 지원하지 않는 브라우저는 그대로) */
export function lockEscape() {
  const kb = (navigator as Navigator & { keyboard?: { lock?: (keys?: string[]) => Promise<void> } }).keyboard;
  void kb?.lock?.(['Escape']).catch(() => {});
}

export async function exitFullscreen() {
  try { await (doc.exitFullscreen?.bind(doc) ?? doc.webkitExitFullscreen?.bind(doc))?.(); } catch { /* 이미 풀림 */ }
}

export function toggleFullscreen() { return isFullscreen() ? exitFullscreen() : enterFullscreen(); }

/** 단축키: F 또는 F11 → 전체화면 켜기/끄기 (채팅 · 입력 칸에 쓰는 중에는 무시) */
export function installFullscreenHotkey() {
  window.addEventListener('keydown', (e) => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
    if (e.key === 'F11' || e.key === 'f' || e.key === 'F') {
      if (!fullscreenSupported()) return;
      e.preventDefault();
      void toggleFullscreen();
    }
  }, true);
}
