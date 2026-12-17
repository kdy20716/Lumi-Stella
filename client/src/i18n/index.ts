// 다국어(i18n) — 언어팩은 locales/<언어코드>/<영역>.json 파일로 영역별 분리 (common · battle · world · legends)
//  - locales/ko/*.json 이 기준(원본) 언어팩: 새 문구는 항상 ko 에 먼저 추가하고, 다른 언어팩에 같은 키로 번역을 넣는다.
//  - 키는 "영역.이름" 점 표기 (예: hud.food, center.lodge). 파일 단위로 나뉘어 있어 대조·누락 확인이 쉽다.
//  - 번역이 빠진 키는 ko → 키 이름 순으로 대신 보여 준다 (빈칸이 되지 않게).
//  - 언어팩 키·파일 대조 검사는 `npm run check:i18n` (tools/i18n/check-locales.mjs) 으로 실행한다.
//  - {name} 처럼 중괄호로 감싼 부분은 t(key, { name }) 로 넘긴 값으로 바뀐다.

type Pack = Record<string, string>;

const files = import.meta.glob<{ default: Pack }>('./locales/*/*.json', { eager: true });
const PACKS: Record<string, Pack> = {};
for (const [path, mod] of Object.entries(files)) {
  const code = path.match(/\/locales\/([\w-]+)\/[\w-]+\.json$/)?.[1];
  if (code) {
    PACKS[code] = Object.assign(PACKS[code] ?? {}, mod.default);
  }
}

export const BASE_LANG = 'ko';
const STORE_KEY = 'sf:lang';

/** 언어 선택 목록 (각 언어팩의 meta.name 은 그 언어로 쓴 자기 이름) */
export const LANGS = Object.keys(PACKS)
  .sort((a, b) => (a === BASE_LANG ? -1 : b === BASE_LANG ? 1 : a.localeCompare(b)))
  .map((code) => ({ code, name: PACKS[code]['meta.name'] ?? code }));

function detect(): string {
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (saved && PACKS[saved]) return saved;
  } catch { /* 저장소 막힘 */ }
  const q = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('lang') : null;
  if (q && PACKS[q]) return q;
  for (const l of (typeof navigator !== 'undefined' ? navigator.languages ?? [navigator.language] : [])) {
    const code = l.toLowerCase().split('-')[0];
    if (PACKS[code]) return code;
  }
  return BASE_LANG;
}

let current = detect();
const listeners = new Set<(lang: string) => void>();

export function getLang() { return current; }

/** 언어 바꾸기 — 저장하고 구독자(UI)에 알린다 */
export function setLang(code: string) {
  if (!PACKS[code] || code === current) return;
  current = code;
  try { localStorage.setItem(STORE_KEY, code); } catch { /* 무시 */ }
  if (typeof document !== 'undefined') document.documentElement.lang = code;
  for (const fn of listeners) fn(code);
}

export function onLangChange(fn: (lang: string) => void) { listeners.add(fn); return () => listeners.delete(fn); }

/** 번역: t('hud.foodTip') · t('collapse.feePaid', { fee: 120 }) */
export function t(key: string, vars?: Record<string, string | number>): string {
  const raw = PACKS[current]?.[key] ?? PACKS[BASE_LANG]?.[key] ?? key;
  if (!vars) return raw;
  return raw.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}

/** 해당 키가 지금 언어팩에 실제로 있는지 (기준 언어로 대체되지 않았는지) */
export function hasOwn(key: string) { return key in (PACKS[current] ?? {}); }

if (typeof document !== 'undefined') document.documentElement.lang = current;

/** 루미 타입 이름 (데이터의 '불' · '물' … → 지금 언어). 모르는 값은 그대로 */
const TYPE_KEY: Record<string, string> = {
  노말: 'normal', 풀: 'grass', 물: 'water', 불: 'fire', 땅: 'ground', 바람: 'wind', 빛: 'light', 요정: 'fairy',
  격투: 'fighting', 암흑: 'dark', 드래곤: 'dragon', 얼음: 'ice', 전기: 'electric', 강철: 'steel',
};
export function typeName(type: string): string { const k = TYPE_KEY[type]; return k ? t(`type.${k}`) : type; }
