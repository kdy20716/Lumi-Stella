// 솔라리스 군도 (신대륙, Lv.60 ~ Lv.150) 전체 설계 명세
// 기존 루미나 본토(region-spec.mjs)를 전혀 건드리지 않고 독립 모듈로 관리합니다.
// 좌표 (x, y) 는 휴대폰 솔라리스 전용 지도(360×240) 위치.

export const SOLARIS_TOWNS = [
  { id: 'sol_port',    name: '산호항',         x: 56,  y: 204, tier: 10, biome: 'coral',    coastal: true,  region: 'solaris', trial: '물·요정',  special: 'in_sol_hq',       desc: '에메랄드 산호해의 관문 항구. 루미나 본토행 외해 범선이 정박한다.' },
  { id: 'sol_sakura',  name: '하나비 마을',    x: 118, y: 172, tier: 11, biome: 'sakura',   coastal: false, region: 'solaris', trial: '풀·바람',  special: 'in_sol_teahouse', desc: '사계절 영혼 벚꽃이 흩날리는 온천과 찻집의 마을.' },
  { id: 'sol_crystal', name: '자수정 시티',    x: 192, y: 146, tier: 12, biome: 'amethyst', city: true,     region: 'solaris', trial: '땅·강철',  special: 'in_sol_forge',    desc: '보랏빛 자수정과 오리할콘을 제련하는 에테르 광산 도시.' },
  { id: 'sol_abyss',   name: '아비스항',       x: 68,  y: 118, tier: 13, biome: 'coral',    coastal: true,  region: 'solaris',                    special: 'in_boutique',     desc: '깊은 바다 절벽 아래 자리 잡은 심해 보물 항구.' },
  { id: 'sol_oasis',   name: '태양신전 마을',  x: 282, y: 162, tier: 14, biome: 'golden',   coastal: false, region: 'solaris', trial: '불·격투',  special: 'in_sol_museum',   desc: '황금 사막 오아시스에 세워진 고대 태양 문명의 거점.' },
  { id: 'sol_aurora',  name: '오로라 마을',    x: 162, y: 78,  tier: 15, biome: 'aurora',   coastal: false, region: 'solaris', trial: '얼음·전기',                           desc: '밤하늘에 극광이 춤추는 설원과 빙하의 관측 마을.' },
  { id: 'sol_sky',     name: '하늘나루',       x: 256, y: 72,  tier: 16, biome: 'aurora',   coastal: false, region: 'solaris', trial: '드래곤·암흑',                         desc: '구름 위 부유 석판에 세워진 최정예 트레이너들의 나루터.' },
  { id: 'sol_citadel', name: '아스트랄 성채',  x: 318, y: 40,  tier: 18, biome: 'amethyst', city: true,     region: 'solaris', citadel: true,     special: 'in_sol_citadel',  desc: '여섯 성좌의 결계가 모이는 솔라리스 최정상 성채.' },
];

/** 신대륙 10개 핵심 도로 (각 2구간 = 20개 야외 도로 맵): [번호, A, B, 이름, biome, tierLo, tierHi] */
export const SOLARIS_ROUTES = [
  [1,  'sol_port',    'sol_sakura',  '산호 해안길',   'coral',    10, 11],
  [2,  'sol_sakura',  'sol_crystal', '벚꽃 안개길',   'sakura',   11, 12],
  [3,  'sol_crystal', 'sol_oasis',   '수정 협곡길',   'amethyst', 12, 14],
  [4,  'sol_port',    'sol_abyss',   '심해 절벽길',   'coral',    11, 13],
  [5,  'sol_abyss',   'sol_aurora',  '유빙 해협길',   'aurora',   13, 15],
  [6,  'sol_crystal', 'sol_aurora',  '자수정 고개길', 'amethyst', 13, 15],
  [7,  'sol_oasis',   'sol_aurora',  '황금 모래고개', 'golden',   14, 15],
  [8,  'sol_aurora',  'sol_sky',     '별빛 구름다리', 'aurora',   15, 16],
  [9,  'sol_oasis',   'sol_sky',     '태양의 순례길', 'golden',   15, 16],
  [10, 'sol_sky',     'sol_citadel', '성좌의 회랑',   'amethyst', 17, 18],
];

/** 신대륙 10개 던전 · 유적 · 전설 성소 */
export const SOLARIS_DUNGEONS = [
  { id: 'sol_coral_cave',      name: '산호 해저동굴',       parent: 'sol_r1',              theme: 'sea',     tier: 11, x: 86,  y: 214, legend: 'coralia',  legendLv: 115, desc: '에메랄드 바닷물이 스며드는 산호 동굴. 준전설 코랄리아가 잠든 곳.' },
  { id: 'sol_sakura_maze',     name: '벚꽃 환상미궁',       parent: 'sol_sakura',          theme: 'fog',     tier: 12, x: 136, y: 194, maze: true, legend: 'sakuraya', legendLv: 120, desc: '분홍빛 안개가 감도는 환상 미궁. 끝방에 준전설 사쿠라야가 머문다.' },
  { id: 'sol_crystal_mine_1f', name: '자수정 심층광산 1층', parent: 'sol_crystal',         theme: 'crystal', tier: 13, x: 204, y: 126, desc: '자수정과 오리할콘이 빛나는 거대한 에테르 광산.' },
  { id: 'sol_crystal_mine_2f', name: '자수정 심층광산 최심부', parent: 'sol_crystal_mine_1f', theme: 'crystal', tier: 14, x: 214, y: 114, legend: 'amethion', legendLv: 125, desc: '별핵의 기운이 응축된 최심부. 준전설 아메티온이 수호한다.' },
  { id: 'sol_sunken_ship',     name: '침몰한 고대 범선',    parent: 'sol_abyss',           theme: 'dark',    tier: 13, x: 36,  y: 114, desc: '수백 년 전 가라앉은 별빛 문명의 난파선. 희귀 보물과 고대 석판이 잠들어 있다.' },
  { id: 'sol_sun_pyramid',     name: '태양 피라미드 유적',  parent: 'sol_oasis',           theme: 'ruin',    tier: 14, x: 314, y: 174, desc: '황금 사막 한가운데 우뚝 선 고대 태양 피라미드.' },
  { id: 'sol_aurora_shrine',   name: '오로라 빙하 신전',    parent: 'sol_aurora',          theme: 'ice',     tier: 16, x: 144, y: 46,  legend: 'aurorion', legendLv: 142, desc: '극광이 쏟아지는 얼음 신전. 초전설 오로리온이 강림하는 성지.' },
  { id: 'sol_sky_tower_1f',    name: '천공의 탑 1층',       parent: 'sol_sky',             theme: 'crystal', tier: 16, x: 244, y: 46,  desc: '하늘나루 북쪽의 고대 석탑. 강한 트레이너와 이클립스 간부가 진을 치고 있다.' },
  { id: 'sol_sky_tower_2f',    name: '천공의 탑 최상층',    parent: 'sol_sky_tower_1f',    theme: 'dark',    tier: 17, x: 256, y: 32,  legend: 'eclipsa',  legendLv: 140, desc: '검은 달빛이 머무는 탑 꼭대기. 초전설 이클립사가 잠에서 깨어난 곳.' },
  { id: 'sol_astral_sanctum',  name: '성좌의 성소',         parent: 'sol_citadel',         theme: 'crystal', tier: 18, x: 334, y: 20,  chamber: true, safe: true, legend: 'solarion', legendLv: 148, desc: '여섯 성좌의 빛이 하나로 모이는 최상위 성소. 신화 루미 솔라리온의 자리.' },
];

/** 솔라리스 6대 성좌 시련 수호자 & 최종 성채 보스 정의 */
export const SOLARIS_TRIALS = {
  sol_port:    { id: 'sol_coral',   name: '코랄',     title: '제1시련 · 산호 수호자',   type: '물·요정',   seal: 'seal_coral',   sealName: '산호의 인장',   lv: 70,  team: ['coralin', 'coralking', 'y1c', 'w2c'] },
  sol_sakura:  { id: 'sol_kaede',   name: '카에데',   title: '제2시련 · 벚꽃 수호자',   type: '풀·바람',   seal: 'seal_sakura',  sealName: '벚꽃의 인장',   lv: 82,  team: ['sakurabi', 'sakurfox', 'saerok3', 'a1c'] },
  sol_crystal: { id: 'sol_chrome',  name: '크롬',     title: '제3시련 · 자수정 수호자', type: '땅·강철',   seal: 'seal_crystal', sealName: '자수정의 인장', lv: 94,  team: ['amethy', 'amethgolem', 'e3c', 'e5c'] },
  sol_oasis:   { id: 'sol_lamia',   name: '라미아',   title: '제4시련 · 태양 수호자',   type: '불·격투',   seal: 'seal_solar',   sealName: '태양의 인장',   lv: 108, team: ['solcub', 'solsphinx', 'morak3', 'f4c'] },
  sol_aurora:  { id: 'sol_nord',    name: '노르드',   title: '제5시련 · 극광 수호자',   type: '얼음·전기', seal: 'seal_aurora',  sealName: '극광의 인장',   lv: 122, team: ['aurabear', 'auratitan', 'l2c', 'l3c'] },
  sol_sky:     { id: 'sol_astraya', name: '아스트라야', title: '제6시련 · 성좌 수호자', type: '드래곤·암흑', seal: 'seal_sky',   sealName: '성좌의 인장',   lv: 136, team: ['skydrake', 'celestdrake', 'a5c', 'l1c'] },
};

export const SOLARIS_SEALS = Object.values(SOLARIS_TRIALS).map((t) => t.seal);
