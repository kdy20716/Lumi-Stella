// 솔라리스 2차 콘텐츠 추가 스크립트:
//  - 솔라리스 전용 작물 8종 + 씨앗 8종 + 요리 8종
//  - 솔라리스 성좌 특수 도구 3종(프리즘 성좌 낫 · 성좌 나침반 · 태양빛 랜턴) + 에테르 도구 5종 레시피
//  - 솔라리스 고유 생태 루미 6종 추가 (총 24종)
//  - 솔라리스 상점 3곳에 신대륙 씨앗/아이템 추가
import { readFileSync, writeFileSync } from 'node:fs';
import { SOLARIS_NEW_CREATURES } from './solaris-lumis-spec.mjs';

const readJ = (p) => JSON.parse(readFileSync(p, 'utf8'));
const writeJ = (p, v) => writeFileSync(p, JSON.stringify(v, null, 2) + '\n', 'utf8');

// 1. crops.json (+8 솔라리스 신대륙 전용 작물, spriteRow 30..37, 사계절 재배)
const crops = readJ('shared/data/crops.json');
const ALL_SEASONS = ['spring', 'summer', 'fall', 'winter'];
const SOL_CROPS = [
  { id: 'coral_kelp',    name: '산호초 미역',    seedPrice: 220, sellPrice: 460, days: [1, 1, 1, 1], regrow: 2, qty: [1, 2], row: 30, food: 26, heal: 35, desc: '에메랄드 산호해의 맑은 조수를 머금고 자라는 바닷빛 작물. 사계절 내내 자란다.' },
  { id: 'sakura_berry',  name: '벚꽃 방울열매',  seedPrice: 280, sellPrice: 580, days: [1, 1, 2, 1], regrow: 3, qty: [2, 3], row: 31, food: 30, heal: 45, desc: '하나비 마을의 벚꽃 바람이 맺어낸 분홍빛 방울열매. 은은한 꽃향이 퍼진다.' },
  { id: 'amethyst_root', name: '자수정 뿌리',    seedPrice: 360, sellPrice: 780, days: [1, 2, 2, 1], regrow: 0, qty: [1, 2], row: 32, food: 34, heal: 55, desc: '자수정 광맥의 별빛을 흡수해 보랏빛 결정을 품은 신비한 뿌리 작물.' },
  { id: 'sun_melon',     name: '태양 황금멜론',  seedPrice: 480, sellPrice: 1120, days: [1, 2, 2, 2], regrow: 0, qty: [1, 2], row: 33, food: 45, heal: 75, desc: '황금 사원 오아시스의 뜨거운 태양열을 듬뿍 머금은 달콤한 황금빛 멜론.' },
  { id: 'abyss_lotus',   name: '심해 야광연꽃',  seedPrice: 540, sellPrice: 1280, days: [2, 2, 2, 2], regrow: 0, qty: [1, 1], row: 34, food: 42, heal: 85, desc: '밤이 되면 푸른 별빛을 뿜어내는 아비스항의 전설적인 야광 연꽃. 아스트랄 사탕의 핵심 재료.' },
  { id: 'aurora_mint',   name: '극광 설하초',    seedPrice: 600, sellPrice: 1380, days: [1, 2, 2, 2], regrow: 3, qty: [2, 3], row: 35, food: 38, heal: 90, desc: '영하의 빙하에서도 오로라 빛을 받으며 싹트는 청량한 극광 허브.' },
  { id: 'sky_wheat',     name: '천공 별밀',      seedPrice: 680, sellPrice: 1550, days: [1, 2, 2, 2], regrow: 0, qty: [2, 3], row: 36, food: 48, heal: 95, desc: '천공 관측소의 구름 위 바람을 맞고 영근 황금빛 별밀. 최고급 제빵 재료.' },
  { id: 'star_peach',    name: '성좌 천도복숭아', seedPrice: 950, sellPrice: 2400, days: [2, 2, 3, 2], regrow: 4, qty: [1, 2], row: 37, food: 75, heal: 160, desc: '일곱 번째 별씨앗의 축복이 깃든 솔라리스 최고의 신화 과일! 먹으면 파티 전체가 크게 회복된다.' },
];

for (const c of SOL_CROPS) {
  crops[c.id] = {
    id: c.id,
    name: c.name,
    seedItem: `seeds_${c.id}`,
    harvestItem: c.id,
    seasons: ALL_SEASONS,
    growthDays: c.days,
    regrowDays: c.regrow,
    harvestQty: c.qty,
    spriteRow: c.row,
  };
}
writeJ('shared/data/crops.json', crops);

// 2. items.json (+8 씨앗, +8 수확 작물, +8 요리, +3 성좌 특수 도구)
const items = readJ('shared/data/items.json');
for (const c of SOL_CROPS) {
  items[`seeds_${c.id}`] = {
    id: `seeds_${c.id}`,
    name: `${c.name} 씨앗`,
    type: 'seed',
    icon: `seeds_${c.id}`,
    cropId: c.id,
    sellPrice: Math.round(c.seedPrice * 0.4),
    maxStack: 99,
    description: `솔라리스 군도 특산 씨앗. 사계절 언제든 밭에 심을 수 있다. (${c.days.reduce((a, b) => a + b, 0)}일 성장${c.regrow ? `, ${c.regrow}일마다 재수확` : ''})`,
  };
  items[c.id] = {
    id: c.id,
    name: c.name,
    type: 'crop',
    icon: c.id,
    sellPrice: c.sellPrice,
    energy: Math.round(c.food * 1.4),
    food: c.food,
    partyHeal: c.heal,
    maxStack: 99,
    description: c.desc,
  };
}

const SOL_DISHES = [
  { id: 'dish_coral_soup',    name: '산호 해물 별빛탕',     sellPrice: 950,  energy: 65,  food: 48, heal: 90,  in: { coral_kelp: 2, fish_coral_bream: 1 }, desc: '산호초 미역과 산호 도미를 푹 끓여낸 산호항 명물 보양탕.' },
  { id: 'dish_sakura_tea',    name: '하나비 벚꽃 향차',     sellPrice: 1150, energy: 70,  food: 42, heal: 110, in: { sakura_berry: 2, sakura_petal: 2 }, desc: '벚꽃 방울열매와 꽃잎을 우린 향긋한 차. 파티 체력을 넉넉히 회복한다.' },
  { id: 'dish_amethyst_stew', name: '자수정 광부 스튜',     sellPrice: 1450, energy: 85,  food: 62, heal: 130, in: { amethyst_root: 2, coral_kelp: 1 }, desc: '자수정 뿌리의 깊은 감칠맛이 우러난 자수정 시티 광부들의 특식.' },
  { id: 'dish_sun_sorbet',    name: '황금 태양 셔벗',       sellPrice: 1850, energy: 90,  food: 56, heal: 150, in: { sun_melon: 2, aurora_shard: 1 }, desc: '태양 황금멜론을 극광 얼음으로 갈아 만든 시원달콤한 사막의 보석.' },
  { id: 'dish_abyss_elixir',  name: '심해 야광 정식',       sellPrice: 2200, energy: 100, food: 72, heal: 190, in: { abyss_lotus: 1, fish_abyss_dragon: 1 }, desc: '야광연꽃과 심해 용어로 빚어낸 아비스항 선원들의 전설 요리.' },
  { id: 'dish_aurora_tea',    name: '극광 설하 허브티',     sellPrice: 2100, energy: 95,  food: 55, heal: 210, in: { aurora_mint: 2, fish_aurora_koi: 1 }, desc: '극광 설하초가 몸과 루미의 피로를 한 번에 씻어내는 오로라 마을 비법 차.' },
  { id: 'dish_sky_cake',      name: '천공 별밀 쉬폰케이크', sellPrice: 2600, energy: 100, food: 82, heal: 240, in: { sky_wheat: 2, sakura_berry: 2 }, desc: '천공 별밀로 구워낸 구름처럼 폭신한 케이크. 파티 전체에 큰 활력을 준다.' },
  { id: 'dish_star_banquet',  name: '성좌 천도 황금연회',   sellPrice: 4800, energy: 120, food: 100, heal: 400, in: { star_peach: 2, sky_wheat: 1, sun_melon: 1 }, desc: '일곱 별씨앗의 축복을 담은 솔라리스 최고급 만찬! 포만감 100% · 파티 전체 대회복!' },
];
for (const d of SOL_DISHES) {
  items[d.id] = {
    id: d.id,
    name: d.name,
    type: 'food',
    icon: d.id,
    sellPrice: d.sellPrice,
    energy: d.energy,
    food: d.food,
    partyHeal: d.heal,
    maxStack: 99,
    description: d.desc,
  };
}

// 솔라리스 성좌 특수 도구 3종
items.prism_harvester = {
  id: 'prism_harvester',
  name: '프리즘 성좌 낫',
  type: 'key',
  icon: 'prism_harvester',
  sellPrice: 0,
  maxStack: 1,
  description: '솔라리스 하나비 마을의 보물. 소지하고 작물을 수확하면 주변 3×3 칸을 한 번에 수확하고 솔라리스 작물은 추가 +1 수확 보너스를 얻는다!',
};
items.astral_compass = {
  id: 'astral_compass',
  name: '성좌 나침반',
  type: 'key',
  icon: 'astral_compass',
  sellPrice: 0,
  maxStack: 1,
  description: '오로라 빙하 마을의 별빛 나침반. 소지하고 모험하면 전 세계 야생 이로치 출현 확률이 +50% 상승한다!',
};
items.solar_lantern = {
  id: 'solar_lantern',
  name: '태양빛 랜턴',
  type: 'key',
  icon: 'solar_lantern',
  sellPrice: 0,
  maxStack: 1,
  description: '아비스항 등대지기의 태양 랜턴. 소지하면 어둠 동굴·안개 미로 시야를 완벽히 밝히고, 솔라리스 군도 배틀 경험치 +15% 보너스를 받는다!',
};
writeJ('shared/data/items.json', items);

// 3. recipes.json (+8 요리, +5 에테르 농기구, +아스트랄 사탕 조합법)
const recipes = readJ('shared/data/recipes.json');
for (const d of SOL_DISHES) {
  recipes[d.id] = {
    id: d.id,
    out: d.id,
    qty: 1,
    station: 'kitchen',
    starter: true,
    in: d.in,
  };
}
const ETHER_RECIPES = [
  { id: 'craft_hoe_ether',          out: 'hoe_ether',          in: { hoe_star: 1, amethyst_ore: 5, orichalcum_ore: 3, starcore_ore: 1 } },
  { id: 'craft_watering_can_ether', out: 'watering_can_ether', in: { watering_can_star: 1, coral_pearl: 5, orichalcum_ore: 3, starcore_ore: 1 } },
  { id: 'craft_axe_ether',          out: 'axe_ether',          in: { axe_star: 1, amethyst_ore: 5, orichalcum_ore: 3, starcore_ore: 1 } },
  { id: 'craft_pickaxe_ether',      out: 'pickaxe_ether',      in: { pickaxe_star: 1, amethyst_ore: 6, orichalcum_ore: 4, starcore_ore: 2 } },
  { id: 'craft_rod_ether',          out: 'rod_ether',          in: { rod_star: 1, coral_pearl: 5, aurora_shard: 4, starcore_ore: 1 } },
  { id: 'craft_astral_candy',       out: 'astral_candy',       in: { abyss_lotus: 2, star_peach: 1, starcore_ore: 2 } },
];
for (const er of ETHER_RECIPES) {
  recipes[er.id] = {
    id: er.id,
    out: er.out,
    qty: 1,
    station: 'workbench',
    starter: true,
    in: er.in,
  };
}
writeJ('shared/data/recipes.json', recipes);

// 4. shops.json (솔라리스 상점 3곳에 8종 신대륙 씨앗 배치)
const shops = readJ('shared/data/shops.json');
const ensureShopItems = (shopId, addList) => {
  const s = shops[shopId];
  if (!s) return;
  for (const [itemId, price] of addList) {
    if (!s.items.some((x) => x.itemId === itemId)) s.items.push({ itemId, price });
  }
};
ensureShopItems('sol_port_shop', [
  ['seeds_coral_kelp', 220],
  ['seeds_sakura_berry', 280],
  ['seeds_amethyst_root', 360],
]);
ensureShopItems('sol_crystal_shop', [
  ['seeds_amethyst_root', 360],
  ['seeds_sun_melon', 480],
  ['seeds_abyss_lotus', 540],
  ['seeds_aurora_mint', 600],
]);
ensureShopItems('sol_citadel_shop', [
  ['seeds_sky_wheat', 680],
  ['seeds_star_peach', 950],
  ['seeds_abyss_lotus', 540],
  ['seeds_aurora_mint', 600],
]);
writeJ('shared/data/shops.json', shops);

// 5. creatures.json (+6 솔라리스 고유 생태 루미 추가 → 총 24종 솔라리스 루미!)
const creatures = readJ('shared/data/creatures.json');
const NEW_SOL_LUMIS = [
  {
    id: 'blossomoth', name: '벚꽃나비', type: '요정', kind: '꽃가루 정령 루미',
    hp: 86, atk: 68, def: 74, spa: 112, spd: 108, spe: 106, catchRate: 0.36,
    learnset: [[1, 'fairy_wind'], [20, 'vine_whip'], [42, 'pixie_dust'], [68, 'petal_slash'], [92, 'fairy_dance'], [118, 'starlight_prism']],
    description: '하나비 마을의 시든 왕벚나무에 새 생명을 불어넣는 요정 나비. 날갯짓마다 달콤한 벚꽃 방울열매 꽃가루가 흩날린다.',
  },
  {
    id: 'prismcrab', name: '자수정게', type: '강철', kind: '수정 갑각 루미',
    hp: 96, atk: 114, def: 126, spa: 72, spd: 88, spe: 62, catchRate: 0.34,
    learnset: [[1, 'iron_bash'], [22, 'water_gun'], [45, 'steel_blade'], [70, 'amethyst_hammer'], [96, 'coral_crush'], [122, 'astral_blade']],
    description: '산호해와 자수정 광산 사이를 오가며 등껍질에 투명한 자수정을 키우는 단단한 수호 게.',
  },
  {
    id: 'sunfalcon', name: '태양매', type: '불', kind: '황금 맹금 루미',
    hp: 88, atk: 116, def: 78, spa: 104, spd: 80, spe: 122, catchRate: 0.32,
    learnset: [[1, 'ember'], [20, 'peck'], [46, 'flame_tail'], [72, 'sky_dive'], [98, 'solar_flare_burst'], [124, 'hyper_star_rush']],
    description: '황금 사원 오아시스 상공을 고속으로 누비는 태양빛 맹금. 날개에 맺힌 열기로 모래폭풍을 단숨에 가른다.',
  },
  {
    id: 'abyssray', name: '심해가오리', type: '물', kind: '야광 심해 루미',
    hp: 104, atk: 76, def: 86, spa: 116, spd: 112, spe: 88, catchRate: 0.32,
    learnset: [[1, 'bubble'], [22, 'night_pulse'], [48, 'wave_ride'], [74, 'coral_crush'], [100, 'eclipse_fang'], [126, 'eclipse_nova']],
    description: '아비스항의 깊은 바다에서 야광연꽃과 공명하며 헤엄치는 우아한 별빛 가오리.',
  },
  {
    id: 'aurorawolf', name: '극광늑대', type: '얼음', kind: '극광 수호 루미',
    hp: 94, atk: 112, def: 84, spa: 110, spd: 92, spe: 118, catchRate: 0.30,
    learnset: [[1, 'frost_shard'], [24, 'starlight'], [50, 'ice_beam'], [76, 'aurora_lance'], [104, 'glacier_crash'], [130, 'aurora_veil_beam']],
    description: '오로라가 뜨는 밤 빙하 위를 빛의 궤적으로 달리는 신성한 늑대. 길을 잃은 탐험가를 마을까지 안내한다.',
  },
  {
    id: 'starowl', name: '성좌부엉이', type: '빛', kind: '천체 관측 루미',
    hp: 98, atk: 74, def: 90, spa: 124, spd: 114, spe: 96, catchRate: 0.28,
    learnset: [[1, 'starlight'], [24, 'dragon_breath'], [52, 'meteor'], [78, 'celestial_draco'], [106, 'ether_nova'], [134, 'starlight_prism']],
    description: '천공 관측소에서 천 년째 별의 시계를 지켜본 지혜로운 부엉이. 두 눈동자 속에 여섯 성좌의 궤도가 비친다.',
  },
];
for (const sp of NEW_SOL_LUMIS) {
  creatures[sp.id] = sp;
}
Object.assign(creatures, SOLARIS_NEW_CREATURES);
writeJ('shared/data/creatures.json', creatures);

console.log(`✔ 솔라리스 2차 데이터 반영 완료! (작물 +${SOL_CROPS.length}, 요리 +${SOL_DISHES.length}, 특수 도구 +3, 에테르/사탕 레시피 +${ETHER_RECIPES.length}, 루미 +${NEW_SOL_LUMIS.length + Object.keys(SOLARIS_NEW_CREATURES).length} → 총 ${Object.keys(creatures).length}종)`);
