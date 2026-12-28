#!/usr/bin/env node
// 솔라리스 신대륙 확장팩 데이터 추가 스크립트 (멱등)
//   - shared/data/creatures.json: 신대륙 루미 18종 + 기존 최종 진화/전설 루미 고레벨 기술(Lv.75~135) 확장
//   - shared/data/dex.json: 신규 18종 도감 순서 등록
//   - shared/data/items.json: 4티어 에테르 도구 5종 + 성좌볼/에테르 포션/마스터 엘릭서/성좌 사탕 + 광석/채집물/어종
//   - shared/data/recipes.json: 4티어 에테르 제작법 9종
//   - shared/data/shops.json: 솔라리스 전용 상점 4곳
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const DATA = join(HERE, '../../shared/data');
const readJ = (f) => JSON.parse(readFileSync(join(DATA, f), 'utf8'));
const writeJ = (f, o) => writeFileSync(join(DATA, f), JSON.stringify(o, null, 2) + '\n', 'utf8');

// ── 1. 신규 루미 18종 + 고레벨 기술표 확장 ──
const creatures = readJ('creatures.json');
const HIGH_MOVES_BY_TYPE = {
  물: [[75, 'coral_crush'], [105, 'rain_dance'], [130, 'coral_crush']],
  풀: [[75, 'petal_slash'], [105, 'swords_dance'], [130, 'petal_slash']],
  땅: [[75, 'amethyst_hammer'], [105, 'swords_dance'], [130, 'amethyst_hammer']],
  불: [[75, 'solar_flare_burst'], [105, 'sunny_day'], [130, 'solar_flare_burst']],
  얼음: [[75, 'aurora_lance'], [105, 'glacier_crash'], [130, 'aurora_lance']],
  전기: [[75, 'thunder_spear'], [105, 'nasty_plot'], [130, 'thunder_spear']],
  격투: [[75, 'titan_fist'], [105, 'swords_dance'], [130, 'titan_fist']],
  암흑: [[75, 'eclipse_fang'], [105, 'nasty_plot'], [130, 'eclipse_fang']],
  요정: [[75, 'starlight_prism'], [105, 'nasty_plot'], [130, 'starlight_prism']],
  강철: [[75, 'astral_blade'], [105, 'swords_dance'], [130, 'astral_blade']],
  바람: [[75, 'sky_dive'], [105, 'tailwind'], [130, 'sky_dive']],
  드래곤: [[75, 'celestial_draco'], [105, 'dragon_dance'], [130, 'celestial_draco']],
  빛: [[75, 'ether_nova'], [105, 'nasty_plot'], [130, 'ether_nova']],
  노말: [[75, 'hyper_star_rush'], [105, 'swords_dance'], [130, 'hyper_star_rush']],
};

const NEW_CREATURES = {
  // 일반/진화 6계열 (12종)
  coralin: {
    id: 'coralin', name: '산호림', type: '물', kind: '산호 요정 루미', catchRate: 0.45,
    baseHp: 64, baseAtk: 62, baseDef: 68, baseSpd: 64, expYield: 78,
    evolves: { level: 74, to: 'coralking' },
    learnset: [[1, 'bubble'], [18, 'water_gun'], [40, 'bubble'], [62, 'wave_ride'], [72, 'coral_crush']],
    description: '솔라리스 산호초 사이에서 자라는 영롱한 산호 루미. 맑은 파도를 다룬다.',
  },
  coralking: {
    id: 'coralking', name: '산호대왕', type: '물', kind: '심해 산호 군주', catchRate: 0.22,
    baseHp: 96, baseAtk: 98, baseDef: 102, baseSpd: 88, expYield: 180,
    learnset: [[1, 'water_gun'], [35, 'wave_ride'], [62, 'coral_crush'], [88, 'starlight_prism'], [115, 'coral_crush']],
    description: '왕관처럼 빛나는 산호 뿔로 거친 외해의 해류를 잠재우는 바다의 수호자.',
  },
  sakurabi: {
    id: 'sakurabi', name: '벚비', type: '풀', kind: '벚꽃 여우 루미', catchRate: 0.45,
    baseHp: 62, baseAtk: 68, baseDef: 58, baseSpd: 74, expYield: 80,
    evolves: { level: 78, to: 'sakurfox' },
    learnset: [[1, 'leaf_toss'], [20, 'vine_whip'], [46, 'gust'], [66, 'petal_slash']],
    description: '하나비 숲의 봄바람을 타고 흩날리는 분홍빛 아기 여우 루미.',
  },
  sakurfox: {
    id: 'sakurfox', name: '벚꽃구미호', type: '요정', kind: '영혼 벚꽃 여우', catchRate: 0.22,
    baseHp: 92, baseAtk: 96, baseDef: 84, baseSpd: 112, expYield: 185,
    learnset: [[1, 'vine_whip'], [48, 'petal_slash'], [78, 'starlight_prism'], [102, 'nasty_plot'], [126, 'starlight_prism']],
    description: '꼬리를 흔들 때마다 영혼의 벚꽃잎이 흩날리며 전장을 환상으로 물들인다.',
  },
  amethy: {
    id: 'amethy', name: '자수링', type: '땅', kind: '자수정 광석 루미', catchRate: 0.42,
    baseHp: 70, baseAtk: 74, baseDef: 82, baseSpd: 44, expYield: 84,
    evolves: { level: 84, to: 'amethgolem' },
    learnset: [[1, 'rock_throw'], [24, 'quake'], [52, 'iron_bash'], [74, 'amethyst_hammer']],
    description: '자수정 협곡의 에테르 결정이 생명을 얻어 움직이기 시작한 광석 루미.',
  },
  amethgolem: {
    id: 'amethgolem', name: '자수정거신', type: '강철', kind: '에테르 수정 거인', catchRate: 0.2,
    baseHp: 108, baseAtk: 114, baseDef: 118, baseSpd: 58, expYield: 192,
    learnset: [[1, 'quake'], [56, 'amethyst_hammer'], [84, 'astral_blade'], [110, 'swords_dance'], [132, 'astral_blade']],
    description: '오리할콘과 자수정으로 빚어진 강철 갑옷은 어떤 충격도 튕겨낸다.',
  },
  solcub: {
    id: 'solcub', name: '태양묘', type: '불', kind: '사막 사자 루미', catchRate: 0.42,
    baseHp: 66, baseAtk: 76, baseDef: 60, baseSpd: 72, expYield: 86,
    evolves: { level: 92, to: 'solsphinx' },
    learnset: [[1, 'ember'], [26, 'flame_tail'], [54, 'heatwave'], [78, 'solar_flare_burst']],
    description: '태양신전 사막의 모래 위를 불꽃 발자국으로 수놓는 용맹한 사자 루미.',
  },
  solsphinx: {
    id: 'solsphinx', name: '태양스핑크스', type: '격투', kind: '황금 사원 수호자', catchRate: 0.2,
    baseHp: 98, baseAtk: 118, baseDef: 92, baseSpd: 102, expYield: 198,
    learnset: [[1, 'flame_tail'], [60, 'solar_flare_burst'], [92, 'titan_fist'], [114, 'swords_dance'], [134, 'titan_fist']],
    description: '고대 태양신전을 지켜 온 황금빛 수호수. 불꽃을 담은 권격은 바위도 가른다.',
  },
  aurabear: {
    id: 'aurabear', name: '극광곰', type: '얼음', kind: '오로라 설원 곰', catchRate: 0.4,
    baseHp: 74, baseAtk: 72, baseDef: 68, baseSpd: 56, expYield: 88,
    evolves: { level: 102, to: 'auratitan' },
    learnset: [[1, 'ice_beam_c'], [36, 'thunder_wave'], [68, 'aurora_lance'], [88, 'glacier_crash']],
    description: '오로라 빛을 털에 머금고 설원을 거니는 듬직한 빙하 루미.',
  },
  auratitan: {
    id: 'auratitan', name: '오로라백곰', type: '전기', kind: '극광 뇌전 거수', catchRate: 0.18,
    baseHp: 112, baseAtk: 112, baseDef: 98, baseSpd: 86, expYield: 205,
    learnset: [[1, 'ice_beam_c'], [72, 'aurora_lance'], [102, 'thunder_spear'], [120, 'glacier_crash'], [136, 'thunder_spear']],
    description: '오로라의 전기를 몸에 휘감고 빙하를 울리는 극지방의 지배자.',
  },
  skydrake: {
    id: 'skydrake', name: '천공룡', type: '바람', kind: '구름 어린 용', catchRate: 0.35,
    baseHp: 70, baseAtk: 78, baseDef: 66, baseSpd: 82, expYield: 95,
    evolves: { level: 112, to: 'celestdrake' },
    learnset: [[1, 'peck'], [40, 'whirlwind'], [74, 'sky_dive'], [96, 'dragon_dance']],
    description: '하늘나루의 구름 바다를 가르며 날아오르는 성좌의 어린 용.',
  },
  celestdrake: {
    id: 'celestdrake', name: '성좌룡', type: '드래곤', kind: '천공 은하 용', catchRate: 0.15,
    baseHp: 104, baseAtk: 116, baseDef: 96, baseSpd: 116, expYield: 225,
    learnset: [[1, 'whirlwind'], [76, 'sky_dive'], [104, 'dragon_dance'], [112, 'celestial_draco'], [138, 'celestial_draco']],
    description: '별빛의 날개로 대륙과 대륙을 단숨에 가로지르는 하늘나루의 전설적 용.',
  },
  // 준전설 3종
  coralia: {
    id: 'coralia', name: '코랄리아', type: '물', kind: '심해의 산호 여왕', catchRate: 0.08, legend: 'semi',
    baseHp: 112, baseAtk: 104, baseDef: 114, baseSpd: 100, expYield: 260,
    learnset: [[1, 'wave_ride'], [65, 'coral_crush'], [90, 'starlight_prism'], [115, 'coral_crush']],
    description: '솔라리스 심해 동굴 깊은 곳에서 잠든 준전설. 산호 바다의 모든 생명을 보살핀다.',
  },
  sakuraya: {
    id: 'sakuraya', name: '사쿠라야', type: '요정', kind: '영혼 벚꽃 정령왕', catchRate: 0.08, legend: 'semi',
    baseHp: 106, baseAtk: 102, baseDef: 104, baseSpd: 122, expYield: 265,
    learnset: [[1, 'petal_slash'], [70, 'starlight_prism'], [96, 'nasty_plot'], [120, 'starlight_prism']],
    description: '벚꽃 환상미궁의 중심을 지키는 준전설. 영원히 지지 않는 꽃잎을 흩뿌린다.',
  },
  amethion: {
    id: 'amethion', name: '아메티온', type: '강철', kind: '자수정 심층 거신', catchRate: 0.08, legend: 'semi',
    baseHp: 118, baseAtk: 124, baseDef: 126, baseSpd: 72, expYield: 270,
    learnset: [[1, 'amethyst_hammer'], [75, 'astral_blade'], [100, 'swords_dance'], [125, 'astral_blade']],
    description: '자수정 대광산 최심부의 별핵을 수호하는 강철과 수정의 준전설 거신.',
  },
  // 초전설 2종 + 최종 신화 1종
  eclipsa: {
    id: 'eclipsa', name: '이클립사', type: '암흑', kind: '월식의 흑룡', catchRate: 0.05, legend: 'legend',
    baseHp: 124, baseAtk: 132, baseDef: 112, baseSpd: 128, expYield: 320,
    learnset: [[1, 'eclipse_fang'], [85, 'celestial_draco'], [115, 'dragon_dance'], [135, 'eclipse_nova']],
    description: '달을 삼켜 밤을 부르는 월식의 초전설 흑룡. 이클립스 단이 깨우려 했던 금지된 힘.',
  },
  aurorion: {
    id: 'aurorion', name: '오로리온', type: '얼음', kind: '극광의 천마', catchRate: 0.05, legend: 'legend',
    baseHp: 122, baseAtk: 118, baseDef: 116, baseSpd: 134, expYield: 320,
    learnset: [[1, 'aurora_lance'], [85, 'ether_nova'], [115, 'glacier_crash'], [135, 'aurora_veil_beam']],
    description: '북극의 오로라를 갈기처럼 휘날리며 하늘을 달리는 극광의 초전설 천마.',
  },
  solarion: {
    id: 'solarion', name: '솔라리온', type: '빛', kind: '태양과 성좌의 화신', catchRate: 0.04, legend: 'myth',
    baseHp: 134, baseAtk: 136, baseDef: 126, baseSpd: 132, expYield: 380,
    learnset: [[1, 'solar_flare_burst'], [90, 'celestial_draco'], [120, 'ether_nova'], [140, 'solar_cataclysm']],
    description: '여섯 성좌의 결계를 빚어 솔라리스 대륙을 수호해 온 태초의 태양 신화 루미.',
  },
};

for (const [id, def] of Object.entries(NEW_CREATURES)) {
  creatures[id] = def;
}
// 기존 최종 진화체 / 진화 없는 루미에게도 Lv.75/105/130 고레벨 기술 추가 (중복 방지)
for (const sp of Object.values(creatures)) {
  if (sp.evolves || NEW_CREATURES[sp.id]) continue;
  const extras = HIGH_MOVES_BY_TYPE[sp.type] ?? HIGH_MOVES_BY_TYPE['노말'];
  const existing = new Set((sp.learnset ?? []).map(([lv, mv]) => `${lv}:${mv}`));
  for (const [lv, mv] of extras) {
    if (!existing.has(`${lv}:${mv}`)) sp.learnset.push([lv, mv]);
  }
  sp.learnset.sort((a, b) => a[0] - b[0]);
}
writeJ('creatures.json', creatures);

// ── 2. dex.json (생활 도감: 신대륙 광석 3종 + 어종 3종 등록) ──
const dex = readJ('dex.json');
if (Array.isArray(dex.entries)) {
  const has = new Set(dex.entries.map((e) => e.id));
  const NEW_LIFE = [
    { id: 'amethyst_ore', item: 'amethyst_ore', name: '자수정 원석', region: 'sol_crystal', regionName: '자수정 시티', kind: 'local', hint: '솔라리스 자수정 시티 · 수정 광산에서 채굴', cat: 'mine' },
    { id: 'orichalcum_ore', item: 'orichalcum_ore', name: '오리할콘 광석', region: 'sol_oasis', regionName: '태양신전 마을', kind: 'rare', hint: '솔라리스 태양신전 · 자수정 심층광산에서 채굴', cat: 'mine' },
    { id: 'starcore_ore', item: 'starcore_ore', name: '별핵광', region: 'sol_sky', regionName: '하늘나루', kind: 'rare', hint: '솔라리스 하늘나루 · 천공의 탑에서 채굴', cat: 'mine' },
    { id: 'fish_coral_bream', item: 'fish_coral_bream', name: '산호돔', region: 'sol_port', regionName: '산호항', kind: 'local', hint: '솔라리스 산호항 · 산호 해안길에서 낚시', cat: 'fish' },
    { id: 'fish_aurora_koi', item: 'fish_aurora_koi', name: '오로라잉어', region: 'sol_aurora', regionName: '오로라 마을', kind: 'local', hint: '솔라리스 오로라 마을 · 빙하 해협에서 낚시', cat: 'fish' },
    { id: 'fish_abyss_dragon', item: 'fish_abyss_dragon', name: '심해용어', region: 'sol_abyss', regionName: '아비스항', kind: 'rare', hint: '솔라리스 아비스항 심해에서 희귀 낚시', cat: 'fish' },
  ];
  for (const e of NEW_LIFE) if (!has.has(e.id)) dex.entries.push(e);
  writeJ('dex.json', dex);
}

// ── 3. items.json (4티어 에테르 도구 + 신대륙 배틀/재료/어종 아이템) ──
const items = readJ('items.json');
const NEW_ITEMS = {
  astral_ball: {
    id: 'astral_ball', name: '성좌볼', type: 'battle', icon: 'astral_ball', sellPrice: 1200, maxStack: 99,
    catchBonus: 3.6, ballRule: 'level',
    description: '솔라리스의 별핵으로 빚은 최상위 포획볼. Lv.60 이상 강한 루미에게 압도적인 포획력을 발휘합니다.',
  },
  ether_potion: {
    id: 'ether_potion', name: '에테르 포션', type: 'battle', icon: 'ether_potion', sellPrice: 600, maxStack: 99,
    heal: 350,
    description: '솔라리스 에테르를 농축한 고급 회복약. 루미의 체력을 350 회복합니다.',
  },
  master_elixir: {
    id: 'master_elixir', name: '마스터 엘릭서', type: 'battle', icon: 'master_elixir', sellPrice: 1500, maxStack: 99,
    heal: 900,
    description: '성좌의 결정으로 정제한 비약. 루미의 체력을 900(거의 완전) 회복합니다.',
  },
  astral_candy: {
    id: 'astral_candy', name: '성좌 사탕', type: 'train', icon: 'astral_candy', sellPrice: 2500, maxStack: 99,
    description: '솔라리스 에테르가 응축된 특급 사탕. 가방/파티에서 사용하면 루미 레벨이 +3 오릅니다! (최대 Lv.150)',
  },
  amethyst_ore: {
    id: 'amethyst_ore', name: '자수정 원석', type: 'material', icon: 'amethyst_ore', sellPrice: 180, maxStack: 99,
    description: '자수정 시티 광산에서 채굴하는 보랏빛 결정 광석. 에테르 제작의 핵심 재료.',
  },
  orichalcum_ore: {
    id: 'orichalcum_ore', name: '오리할콘 광석', type: 'material', icon: 'orichalcum_ore', sellPrice: 320, maxStack: 99,
    description: '고대 태양 문명이 사용하던 황금빛 신비 금속. 4티어 에테르 도구 제작 재료.',
  },
  starcore_ore: {
    id: 'starcore_ore', name: '별핵광', type: 'material', icon: 'starcore_ore', sellPrice: 520, maxStack: 99,
    description: '하늘나루와 성좌 유적에서만 캐낼 수 있는 초고밀도 별빛 광물.',
  },
  coral_pearl: {
    id: 'coral_pearl', name: '산호 진주', type: 'material', icon: 'coral_pearl', sellPrice: 160, maxStack: 99,
    description: '산호항 백사장에서 주울 수 있는 분홍빛 진주.',
  },
  sakura_petal: {
    id: 'sakura_petal', name: '영혼 벚꽃잎', type: 'material', icon: 'sakura_petal', sellPrice: 140, maxStack: 99,
    description: '하나비 마을 벚꽃숲에 떨어지는 향기로운 영혼 꽃잎. 에테르 포션 재료.',
  },
  aurora_shard: {
    id: 'aurora_shard', name: '오로라 결정', type: 'material', icon: 'aurora_shard', sellPrice: 280, maxStack: 99,
    description: '오로라 설원에서 얼어붙은 극광의 조각. 마스터 엘릭서·성좌볼 재료.',
  },
  fish_coral_bream: {
    id: 'fish_coral_bream', name: '산호돔', type: 'food', icon: 'fish_coral_bream', sellPrice: 240, maxStack: 99,
    food: 35, energy: 35, partyHeal: 60,
    description: '산호항의 에메랄드 바다에서 잡히는 화려한 물고기.',
  },
  fish_aurora_koi: {
    id: 'fish_aurora_koi', name: '오로라잉어', type: 'food', icon: 'fish_aurora_koi', sellPrice: 380, maxStack: 99,
    food: 45, energy: 45, partyHeal: 120,
    description: '오로라 설원의 얼음 호수에서 잡히는 무지개빛 잉어.',
  },
  fish_abyss_dragon: {
    id: 'fish_abyss_dragon', name: '심해용어', type: 'food', icon: 'fish_abyss_dragon', sellPrice: 650, maxStack: 99,
    food: 60, energy: 60, partyHeal: 250,
    description: '아비스항 심해에서 희귀하게 잡히는 전설급 심해어.',
  },
  // 4티어 에테르 도구 5종
  hoe_ether: {
    id: 'hoe_ether', name: '에테르 괭이', type: 'tool', tool: 'hoe', icon: 'hoe_ether', sellPrice: 3500, maxStack: 1,
    energyCost: 1, durability: 600, tier: 4, power: 4,
    description: '오리할콘과 자수정으로 단조한 4티어 괭이. 에너지 소모 최소 · 내구도 600!',
  },
  watering_can_ether: {
    id: 'watering_can_ether', name: '에테르 물뿌리개', type: 'tool', tool: 'watering_can', icon: 'watering_can_ether', sellPrice: 4000, maxStack: 1,
    energyCost: 1, durability: 700, tier: 4, power: 4, waterArea: [7, 7],
    description: '한 번에 7×7(49칸) 광역 급수가 가능한 최상위 4티어 물뿌리개! (내구도 700)',
  },
  axe_ether: {
    id: 'axe_ether', name: '에테르 도끼', type: 'tool', tool: 'axe', icon: 'axe_ether', sellPrice: 3800, maxStack: 1,
    energyCost: 1, durability: 600, tier: 4, power: 4,
    description: '단 한 번의 일격으로 모든 나무와 통나무를 베어내는 4티어 도끼! (내구도 600)',
  },
  pickaxe_ether: {
    id: 'pickaxe_ether', name: '에테르 곡괭이', type: 'tool', tool: 'pickaxe', icon: 'pickaxe_ether', sellPrice: 3800, maxStack: 1,
    energyCost: 1, durability: 600, tier: 4, power: 4,
    description: '자수정·오리할콘·별핵광까지 단번에 채굴하는 4티어 곡괭이! (내구도 600)',
  },
  rod_ether: {
    id: 'rod_ether', name: '에테르 낚싯대', type: 'tool', tool: 'rod', icon: 'rod_ether', sellPrice: 3600, maxStack: 1,
    energyCost: 1, durability: 600, tier: 4, power: 4,
    description: '심해용어와 고레벨 희귀 물 루미 입질 확률을 크게 높여주는 4티어 낚싯대!',
  },
};
Object.assign(items, NEW_ITEMS);
writeJ('items.json', items);

// ── 4. recipes.json (4티어 에테르 제작법) ──
const recipes = readJ('recipes.json');
const NEW_RECIPES = {
  astral_ball: { id: 'astral_ball', out: 'astral_ball', qty: 2, in: { amethyst_ore: 2, starcore_ore: 1, coral_pearl: 1 }, description: '솔라리스의 별핵과 자수정으로 만드는 최상위 성좌볼.', starter: true },
  ether_potion: { id: 'ether_potion', out: 'ether_potion', qty: 2, in: { sakura_petal: 2, lumi_herb: 2 }, description: '영혼 벚꽃잎과 루미풀을 달인 에테르 포션(HP 350).', starter: true },
  master_elixir: { id: 'master_elixir', out: 'master_elixir', qty: 1, in: { aurora_shard: 2, sakura_petal: 2, starcore_ore: 1 }, description: '오로라 결정과 별핵으로 정제한 마스터 엘릭서(HP 900).', starter: true },
  astral_candy: { id: 'astral_candy', out: 'astral_candy', qty: 1, in: { starcore_ore: 2, aurora_shard: 1, coral_pearl: 2 }, description: '루미 레벨을 +3 올리는 특급 성좌 사탕.', starter: true },
  hoe_ether: { id: 'hoe_ether', out: 'hoe_ether', qty: 1, in: { orichalcum_ore: 4, amethyst_ore: 3, wood_plank: 2 }, description: '4티어 에테르 괭이 (내구도 600).', starter: true },
  watering_can_ether: { id: 'watering_can_ether', out: 'watering_can_ether', qty: 1, in: { orichalcum_ore: 4, coral_pearl: 3, aurora_shard: 2 }, description: '7×7 광역 급수 4티어 에테르 물뿌리개!', starter: true },
  axe_ether: { id: 'axe_ether', out: 'axe_ether', qty: 1, in: { orichalcum_ore: 4, amethyst_ore: 3, wood_plank: 2 }, description: '4티어 에테르 도끼 (내구도 600).', starter: true },
  pickaxe_ether: { id: 'pickaxe_ether', out: 'pickaxe_ether', qty: 1, in: { orichalcum_ore: 4, starcore_ore: 2, wood_plank: 2 }, description: '4티어 에테르 곡괭이 (내구도 600).', starter: true },
  rod_ether: { id: 'rod_ether', out: 'rod_ether', qty: 1, in: { orichalcum_ore: 3, coral_pearl: 3, fiber: 5 }, description: '4티어 에테르 낚싯대 (내구도 600).', starter: true },
};
Object.assign(recipes, NEW_RECIPES);
writeJ('recipes.json', recipes);

// ── 5. shops.json (솔라리스 전용 상점 4곳) ──
const shops = readJ('shops.json');
shops.sol_port_shop = {
  id: 'sol_port_shop', name: '산호항 에테르 보급소', owner: 'sol_serin', open: 600, close: 2300,
  greeting: '솔라리스 군도에 오신 걸 환영합니다! 고레벨 탐험에 꼭 필요한 에테르 포션과 성좌볼을 준비했어요.',
  items: [
    { itemId: 'astral_ball', price: 2400 },
    { itemId: 'star_ball', price: 1500 },
    { itemId: 'ether_potion', price: 1200 },
    { itemId: 'master_elixir', price: 3000 },
    { itemId: 'revive', price: 1500 },
    { itemId: 'super_repel', price: 500 },
    { itemId: 'astral_candy', price: 6000 },
  ],
};
shops.sol_crystal_shop = {
  id: 'sol_crystal_shop', name: '볼칸의 에테르 대장간', owner: 'sol_volcan', open: 600, close: 2300,
  greeting: '으하하! 오리할콘과 자수정으로 단조한 4티어 에테르 도구와 특훈 도구가 필요하면 잘 찾아왔네!',
  items: [
    { itemId: 'hoe_ether', price: 12000 },
    { itemId: 'watering_can_ether', price: 15000 },
    { itemId: 'axe_ether', price: 12000 },
    { itemId: 'pickaxe_ether', price: 12000 },
    { itemId: 'rod_ether', price: 12000 },
    { itemId: 'astral_ball', price: 2400 },
    { itemId: 'master_elixir', price: 3000 },
    { itemId: 'silver_cap', price: 8000 },
    { itemId: 'ability_capsule', price: 6000 },
  ],
};
shops.sol_sky_shop = {
  id: 'sol_sky_shop', name: '하늘나루 마스터 보급관', owner: 'sol_astraya', open: 600, close: 2359,
  greeting: '성좌의 시련을 넘은 강자여. Lv.150을 향한 최종 특훈 물자를 이곳에서 갖추세요.',
  items: [
    { itemId: 'astral_ball', price: 2200 },
    { itemId: 'master_elixir', price: 2800 },
    { itemId: 'astral_candy', price: 5500 },
    { itemId: 'gold_cap', price: 25000 },
    { itemId: 'silver_cap', price: 7500 },
    { itemId: 'vit_hp', price: 900 },
    { itemId: 'vit_atk', price: 900 },
    { itemId: 'vit_def', price: 900 },
    { itemId: 'vit_spAtk', price: 900 },
    { itemId: 'vit_spDef', price: 900 },
    { itemId: 'vit_spd', price: 900 },
  ],
};
writeJ('shops.json', shops);

console.log('✔ Solaris data patched: +18 creatures (total', Object.keys(creatures).length, '), +18 items, +9 recipes, +3 shops');
