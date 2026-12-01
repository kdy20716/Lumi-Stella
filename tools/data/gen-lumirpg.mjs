// 루미 RPG 육성(능력치작) 아이템 · 지닌 도구 · 상점 · 제작 레시피 생성기 (node tools/data/gen-lumirpg.mjs)
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/**
 * [id, name, type, price, sellPrice, color, shape, description, extra]
 */
export const RPG_ITEMS = [
  // ── 1. 노력치 영양제 6종 (+10 EV) ──
  ['vit_hp',    '맥스업',     'train', 900,  300, '#e85d75', 'flask', '루미의 체력(HP) 능력포인트(노력치)를 +10 올린다.', { trainEffect: { kind: 'ev', stat: 'hp', amount: 10 } }],
  ['vit_atk',   '타우린',     'train', 900,  300, '#f07c3a', 'flask', '루미의 공격 능력포인트(노력치)를 +10 올린다.', { trainEffect: { kind: 'ev', stat: 'atk', amount: 10 } }],
  ['vit_def',   '사포닌',     'train', 900,  300, '#e6b83a', 'flask', '루미의 방어 능력포인트(노력치)를 +10 올린다.', { trainEffect: { kind: 'ev', stat: 'def', amount: 10 } }],
  ['vit_spAtk', '리보플라빈', 'train', 900,  300, '#5a9be8', 'flask', '루미의 특수공격 능력포인트(노력치)를 +10 올린다.', { trainEffect: { kind: 'ev', stat: 'spAtk', amount: 10 } }],
  ['vit_spDef', '키토산',     'train', 900,  300, '#5ec47a', 'flask', '루미의 특수방어 능력포인트(노력치)를 +10 올린다.', { trainEffect: { kind: 'ev', stat: 'spDef', amount: 10 } }],
  ['vit_spd',   '알칼로이드', 'train', 900,  300, '#b574e8', 'flask', '루미의 스피드 능력포인트(노력치)를 +10 올린다.', { trainEffect: { kind: 'ev', stat: 'spd', amount: 10 } }],
  // ── 2. 노력치 초기화 열매 ──
  ['berry_reset', '초기화 열매', 'train', 400, 120, '#ff8aa8', 'berry', '지정한 능력치의 노력치를 -20 내린다 (전체 초기화 시에도 사용).', { trainEffect: { kind: 'ev_reset', amount: 20 } }],
  // ── 3. 성격 민트 6종 ──
  ['mint_adamant', '고집 민트',  'train', 1800, 500, '#e85a4a', 'leaf', '루미의 성격을 [고집] (공격↑ 특공↓)으로 바꾼다.', { trainEffect: { kind: 'mint', nature: 'adamant' } }],
  ['mint_modest',  '조심 민트',  'train', 1800, 500, '#4a8ae8', 'leaf', '루미의 성격을 [조심] (특공↑ 공격↓)으로 바꾼다.', { trainEffect: { kind: 'mint', nature: 'modest' } }],
  ['mint_jolly',   '명랑 민트',  'train', 1800, 500, '#b86ae8', 'leaf', '루미의 성격을 [명랑] (스피드↑ 특공↓)으로 바꾼다.', { trainEffect: { kind: 'mint', nature: 'jolly' } }],
  ['mint_timid',   '겁쟁이 민트','train', 1800, 500, '#62c4e8', 'leaf', '루미의 성격을 [겁쟁이] (스피드↑ 공격↓)으로 바꾼다.', { trainEffect: { kind: 'mint', nature: 'timid' } }],
  ['mint_bold',    '대담 민트',  'train', 1800, 500, '#e0b03a', 'leaf', '루미의 성격을 [대담] (방어↑ 공격↓)으로 바꾼다.', { trainEffect: { kind: 'mint', nature: 'bold' } }],
  ['mint_calm',    '차분 민트',  'train', 1800, 500, '#5ac47a', 'leaf', '루미의 성격을 [차분] (특방↑ 공격↓)으로 바꾼다.', { trainEffect: { kind: 'mint', nature: 'calm' } }],
  // ── 4. 대단한 특훈 왕관 2종 & 특성 캡슐 ──
  ['silver_cap',      '은빛 왕관',   'train', 3500, 1000, '#c8d4e4', 'crown', '대단한 특훈! 선택한 1개 능력치의 개체치(IV)를 최고치(31)로 끌어올린다.', { trainEffect: { kind: 'cap' } }],
  ['gold_cap',        '금빛 왕관',   'train', 12000, 3500, '#ffd24a', 'crown', '최고급 특훈! 루미의 6대 능력치 개체치(IV)를 전부 31(6V)로 끌어올린다.', { trainEffect: { kind: 'gold_cap' } }],
  ['ability_capsule', '특성 캡슐',   'train', 2500, 800, '#ff6e9c', 'capsule', '루미의 특성을 종족의 다른 특성(숨겨진 특성 포함)으로 바꾼다.', { trainEffect: { kind: 'ability' } }],

  // ── 5. 전투용 지닌 도구 9종 ──
  ['held_leftovers',    '먹다남은음식', 'held', 2000, 600, '#88c850', 'held_food',  '지니면 매 턴 종료 시 최대 HP의 1/16을 서서히 회복한다.', { heldEffect: 'leftovers' }],
  ['held_life_orb',     '생명의구슬',   'held', 2800, 900, '#e84878', 'held_orb',   '지니면 공격 위력이 1.3배 오르지만, 공격 후 최대 HP의 1/10 반동을 입는다.', { heldEffect: 'life_orb' }],
  ['held_choice_band',  '구애머리띠',   'held', 2600, 800, '#e85a3a', 'held_band',  '지니면 물리 공격력이 1.4배 올라간다.', { heldEffect: 'choice_band' }],
  ['held_choice_specs', '구애안경',     'held', 2600, 800, '#4a88e8', 'held_specs', '지니면 특수 공격력이 1.4배 올라간다.', { heldEffect: 'choice_specs' }],
  ['held_choice_scarf', '구애스카프',   'held', 2600, 800, '#a860e8', 'held_scarf', '지니면 배틀 중 스피드가 1.4배 올라간다.', { heldEffect: 'choice_scarf' }],
  ['held_focus_sash',   '기합의띠',     'held', 1600, 500, '#f0b840', 'held_band',  'HP가 가득할 때 일격 기절 공격을 HP 1로 1회 버틴다 (발동 시 소모).', { heldEffect: 'focus_sash' }],
  ['held_rocky_helmet', '울퉁불퉁멧',   'held', 2200, 700, '#9a8c7a', 'held_helm',  '지니면 상대의 물리 공격을 받을 때 상대에게 최대 HP 1/6 반사 데미지.', { heldEffect: 'rocky_helmet' }],
  ['held_scope_lens',   '초점렌즈',     'held', 1800, 550, '#58c8d8', 'held_specs', '지니면 공격이 급소에 맞을 확률이 2배로 올라간다.', { heldEffect: 'scope_lens' }],
  ['held_eviolite',     '진화의휘석',   'held', 2400, 750, '#d888f0', 'held_orb',   '진화 전 루미가 지니면 방어와 특수방어가 1.35배 올라간다.', { heldEffect: 'eviolite' }],

  // ── 6. 육성/능력치작 전용 지닌 도구 5종 ──
  ['held_exp_share',    '학습장치',     'held', 1500, 450, '#5aa8e8', 'held_gear',  '지니면 배틀에 나가지 않아도 파티에서 경험치 50%를 함께 얻는다.', { heldEffect: 'exp_share' }],
  ['held_power_weight', '파워웨이트',   'held', 1200, 350, '#e85d75', 'held_gear',  '지니고 배틀에서 승리하면 체력(HP) 노력치를 추가로 +4 얻는다.', { heldEffect: 'power_weight' }],
  ['held_power_bracer', '파워리스트',   'held', 1200, 350, '#f07c3a', 'held_gear',  '지니고 배틀에서 승리하면 공격 노력치를 추가로 +4 얻는다.', { heldEffect: 'power_bracer' }],
  ['held_power_lens',   '파워렌즈',     'held', 1200, 350, '#5a9be8', 'held_gear',  '지니고 배틀에서 승리하면 특수공격 노력치를 추가로 +4 얻는다.', { heldEffect: 'power_lens' }],
  ['held_power_anklet', '파워앵클릿',   'held', 1200, 350, '#b574e8', 'held_gear',  '지니고 배틀에서 승리하면 스피드 노력치를 추가로 +4 얻는다.', { heldEffect: 'power_anklet' }],
];

const RPG_RECIPES = [
  { id: 'vit_hp',    out: 'vit_hp',    qty: 1, in: { lumi_herb: 2, berry: 2 }, starter: true, description: '체력(HP) 노력치 +10 영양제를 직접 조제한다.' },
  { id: 'vit_atk',   out: 'vit_atk',   qty: 1, in: { fire_pepper: 2, copper_ore: 1 }, starter: true, description: '공격 노력치 +10 영양제를 직접 조제한다.' },
  { id: 'vit_def',   out: 'vit_def',   qty: 1, in: { iron_bean: 2, iron_ore: 1 }, starter: true, description: '방어 노력치 +10 영양제를 직접 조제한다.' },
  { id: 'vit_spAtk', out: 'vit_spAtk', qty: 1, in: { lumi_herb: 2, ore_aqua_quartz: 1 }, badges: 1, autoUnlockByBadge: true, description: '특수공격 노력치 +10 영양제를 직접 조제한다.' },
  { id: 'vit_spDef', out: 'vit_spDef', qty: 1, in: { iron_bean: 2, ore_maple_agate: 1 }, badges: 1, autoUnlockByBadge: true, description: '특수방어 노력치 +10 영양제를 직접 조제한다.' },
  { id: 'vit_spd',   out: 'vit_spd',   qty: 1, in: { wind_wheat: 2, ore_breeze: 1 }, starter: true, description: '스피드 노력치 +10 영양제를 직접 조제한다.' },
  { id: 'silver_cap', out: 'silver_cap', qty: 1, in: { star_shard: 2, ore_gold: 2 }, badges: 3, autoUnlockByBadge: true, description: '선택한 능력치의 개체치(IV)를 31로 끌어올리는 은빛 왕관.' },
  { id: 'gold_cap',   out: 'gold_cap',   qty: 1, in: { star_shard: 5, ore_crown_diamond: 1, ore_gold: 3 }, badges: 6, autoUnlockByBadge: true, description: '6대 능력치 개체치(IV)를 모두 31(6V)로 만드는 금빛 왕관.' },
  { id: 'held_leftovers', out: 'held_leftovers', qty: 1, in: { wind_wheat: 2, berry: 2, fiber: 2 }, starter: true, description: '매 턴 체력을 회복하는 지닌 도구 [먹다남은음식].' },
  { id: 'held_life_orb',  out: 'held_life_orb',  qty: 1, in: { ore_flame: 2, star_shard: 2 }, badges: 3, autoUnlockByBadge: true, description: '공격 위력을 1.3배로 올리는 지닌 도구 [생명의구슬].' },
];

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const items = JSON.parse(readFileSync('shared/data/items.json', 'utf8'));
  for (const [id, name, type, , sellPrice, , , description, extra] of RPG_ITEMS) {
    items[id] = {
      id,
      name,
      type,
      icon: id,
      sellPrice,
      maxStack: type === 'held' ? 20 : 99,
      description,
      ...(extra ?? {}),
    };
  }
  writeFileSync('shared/data/items.json', JSON.stringify(items, null, 2) + '\n', 'utf8');

  const recipes = JSON.parse(readFileSync('shared/data/recipes.json', 'utf8'));
  for (const r of RPG_RECIPES) recipes[r.id] = r;
  writeFileSync('shared/data/recipes.json', JSON.stringify(recipes, null, 2) + '\n', 'utf8');

  const shops = JSON.parse(readFileSync('shared/data/shops.json', 'utf8'));
  const addShopItems = (shopId, ids) => {
    const sh = shops[shopId];
    if (!sh) return;
    for (const id of ids) {
      if (sh.items.some((x) => x.itemId === id)) continue;
      const def = RPG_ITEMS.find((r) => r[0] === id);
      if (def) sh.items.push({ itemId: id, price: def[3] });
    }
  };
  addShopItems('general', ['held_exp_share', 'berry_reset', 'vit_hp', 'vit_atk', 'vit_spd']);
  addShopItems('windvale', ['held_exp_share', 'held_power_weight', 'held_power_bracer', 'held_power_lens', 'held_power_anklet', 'berry_reset', 'vit_hp', 'vit_atk', 'vit_def', 'vit_spAtk', 'vit_spDef', 'vit_spd']);
  addShopItems('mart2', ['vit_hp', 'vit_atk', 'vit_def', 'vit_spAtk', 'vit_spDef', 'vit_spd', 'berry_reset', 'held_leftovers', 'held_focus_sash', 'held_scope_lens', 'held_eviolite', 'mint_adamant', 'mint_modest']);
  addShopItems('mart3', ['vit_hp', 'vit_atk', 'vit_def', 'vit_spAtk', 'vit_spDef', 'vit_spd', 'berry_reset', 'mint_adamant', 'mint_modest', 'mint_jolly', 'mint_timid', 'mint_bold', 'mint_calm', 'ability_capsule', 'held_choice_band', 'held_choice_specs', 'held_choice_scarf', 'held_rocky_helmet']);
  addShopItems('mart4', ['vit_hp', 'vit_atk', 'vit_def', 'vit_spAtk', 'vit_spDef', 'vit_spd', 'berry_reset', 'mint_adamant', 'mint_modest', 'mint_jolly', 'mint_timid', 'mint_bold', 'mint_calm', 'silver_cap', 'gold_cap', 'ability_capsule', 'held_life_orb', 'held_leftovers', 'held_choice_band', 'held_choice_specs', 'held_choice_scarf', 'held_focus_sash']);
  writeFileSync('shared/data/shops.json', JSON.stringify(shops, null, 2) + '\n', 'utf8');

  console.log(`✓ RPG items (${RPG_ITEMS.length}), recipes (${RPG_RECIPES.length}), and shop entries updated.`);
}
