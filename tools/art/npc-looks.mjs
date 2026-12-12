// 일러스트에 맞춘 NPC 도트 외형 (가게 주인 · 카페 · 공방 · 안내원 · 박사 · 도시 사람 · 트레이너 · 마을 사람)
//   예전에는 이 인물들이 villager · luna · lady 같은 공용 도트를 빌려 써서, 대화창 일러스트와 맵 위 모습이 달랐음
//   → 일러스트를 보고 머리 모양 · 모자 · 옷 종류를 여기 적고, 색은 일러스트에서 뽑은 값(illust-colors.json)을 씀
//   색 다시 뽑기: node tools/art/illust-colors.mjs  →  그림 만들기: npm run gen:art
//
// 칸: g 성별·나이 (m 남 · f 여 · k 여자아이 · b 남자아이 · o 할아버지 · O 할머니) · hair 머리 모양 · top 옷 · bot 아래옷 · hat 모자 · acc 액세서리
//   top: overalls(멜빵 · 색 있는 앞치마) · apron(흰 앞치마) · vest · dress · shirt  ← 기본 도트 옷
//        tee · hoodie · jacket · blouse · knit · suit · onepiece                    ← 스타일 공방 옷 (bot: pants · jeans · slacks · shorts · skirt)
//   c: 일러스트에서 뽑은 색 대신 직접 정한 색 (hair · shirt · pants · accent · inner · skin · beard)
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { SKINS, tone } from './lib/palette.mjs';

/** @type {Record<string, { g: string; hair: string; top: string; bot?: string; hat?: string; acc?: string; beard?: boolean; sl?: string; c?: Record<string, string> }>} */
export const NPC_SPEC = {
  // ── 원래 도트가 있었지만 일러스트와 많이 달랐던 인물 (주인공 프리셋 · 라이벌 · 사천왕 · 챔피언 · 동네 사람) ──
  player: { g: 'm', hair: 'short', top: 'jacket', bot: 'jeans', c: { shirt: '#e0d0b0', inner: '#232a40', hair: '#1e1e24' } },
  m1: { g: 'm', hair: 'short', top: 'jacket', bot: 'jeans', c: { hair: '#b88856', shirt: '#3a8a4a', inner: '#f4f4f2' } },
  m2: { g: 'm', hair: 'short', top: 'knit', c: { shirt: '#ece2cc', hair: '#1e1e24' } },
  m3: { g: 'm', hair: 'short', top: 'tee', c: { shirt: '#7a8a3a', hair: '#1e1e24' } },
  m4: { g: 'm', hair: 'short', top: 'tee', c: { shirt: '#2a3a6a', hair: '#1a1a1e' } },
  f1: { g: 'f', hair: 'wavy', top: 'jacket', bot: 'skirt', c: { shirt: '#f0d060', inner: '#f4f4f2', pants: '#4a5a8a' } },
  f2: { g: 'f', hair: 'long', top: 'knit', bot: 'skirt', c: { shirt: '#f0b090', hair: '#1e1e24', pants: '#5a4a6a' } },
  f3: { g: 'f', hair: 'wavy', top: 'jacket', c: { shirt: '#e8b830', inner: '#f4f4f2', hair: '#2a1e1a' } },
  f4: { g: 'f', hair: 'bob', top: 'knit', c: { shirt: '#8a4a2a', hair: '#1a1416' } },
  rival_f: { g: 'f', hair: 'ponytail', top: 'tee', bot: 'shorts', hat: 'cap', c: { accent: '#2f6ac0', shirt: '#2fa04a', pants: '#2a3a6a' } },
  juni: { g: 'b', hair: 'spiky', top: 'tee', bot: 'shorts', hat: 'cap', c: { accent: '#e8862a', shirt: '#e84a2a', pants: '#3a64a0' } },
  teo: { g: 'm', hair: 'short', top: 'vest', hat: 'beanie', c: { accent: '#b8682a', shirt: '#e8dcc4' } },
  villager: { g: 'm', hair: 'short', top: 'overalls', hat: 'beanie', c: { accent: '#5a8a4a', shirt: '#f0b830', pants: '#8a6a44' } },
  skier: { g: 'f', hair: 'long', top: 'jacket', hat: 'beanie', c: { accent: '#c8303a', shirt: '#c8303a', inner: '#26262c', hair: '#f0c860' } },
  elite1: { g: 'm', hair: 'spiky', top: 'vest', c: { shirt: '#26262c', accent: '#b02a2a', hair: '#1e1e24', pants: '#26262c' } },
  elite2: { g: 'f', hair: 'long', top: 'dress', c: { hair: '#2e2854', shirt: '#2c225a', accent: '#6c58b8', pants: '#1e1640' } },
  elite3: { g: 'm', hair: 'swept', top: 'suit', bot: 'slacks', c: { shirt: '#232a4a', accent: '#d8a82a', hair: '#e0c060' } },
  elite4: { g: 'f', hair: 'ponytail', top: 'jacket', bot: 'skirt', acc: 'glasses', c: { hair: '#d8dce0', shirt: '#1f5a5a', inner: '#1f4a4a', pants: '#1f3a3a' } },
  champion: { g: 'm', hair: 'wolf', top: 'vest', c: { hair: '#d8dce4', shirt: '#232a4a', accent: '#a8202a', pants: '#1e2238' } },
  // ── 주요 마을 인물 · 관장 · 트레이너 일러스트 맞춤 보정 ──
  minsu: { g: 'o', hair: 'bald', top: 'overalls', beard: true, sl: 'short', c: { skin: '#d69870', hair: '#4a3022', beard: '#4a3022', shirt: '#9a4834', pants: '#6a4834', accent: '#4a3022' } },
  luna: { g: 'f', hair: 'long', top: 'overalls', c: { hair: '#7c4e32', shirt: '#f2ead8', pants: '#3e7a5c', accent: '#3e7a5c' } },
  leader_maple: { g: 'f', hair: 'long', top: 'overalls', hat: 'straw', c: { hair: '#78aa4e', shirt: '#d8883a', pants: '#2e7a48', accent: '#8a5a3a' } },
  leader_forge: { g: 'o', hair: 'bald', top: 'overalls', beard: true, sl: 'short', c: { skin: '#a8704c', hair: '#424044', beard: '#424044', shirt: '#5a5e64', pants: '#5a4234', accent: '#3a383c' } },
  leader_frost: { g: 'f', hair: 'long', top: 'jacket', bot: 'skirt', hat: 'beanie', c: { hair: '#b8e0f8', shirt: '#223456', inner: '#d8eefc', accent: '#f2f4f8', pants: '#223456' } },
  leader_summit: { g: 'o', hair: 'long', top: 'overalls', acc: 'glasses', beard: true, c: { hair: '#c8ccd4', beard: '#c8ccd4', shirt: '#36284c', pants: '#6c4e38', accent: '#d8a848' } },
  villain_c2: { g: 'm', hair: 'swept', top: 'jacket', acc: 'glasses', c: { hair: '#d0c4e0', shirt: '#5a2e8a', inner: '#1e1c28', accent: '#38d878', pants: '#261e34' } },
  villain_c3: { g: 'm', hair: 'short', top: 'jacket', c: { skin: '#d8a07c', hair: '#6a4834', shirt: '#282a32', inner: '#1c1e24', accent: '#484c58', pants: '#22242c' } },
  grunt_f: { g: 'f', hair: 'twin', top: 'tee', c: { hair: '#1e2028', shirt: '#34363e', pants: '#22242c', accent: '#565a66' } },
  miner: { g: 'm', hair: 'short', top: 'overalls', hat: 'cap', c: { hair: '#2c221c', shirt: '#c48836', pants: '#4a5058', accent: '#42464e' } },
  hiker: { g: 'm', hair: 'short', top: 'jacket', hat: 'beanie', beard: true, c: { skin: '#d29870', hair: '#2e221c', beard: '#2e221c', shirt: '#9c4e28', inner: '#ebe2ce', accent: '#3a523c', pants: '#3e3c36' } },
  // ── 성간단 연구원 ──
  villain_sci2: { g: 'm', hair: 'swept', top: 'jacket', acc: 'glasses', c: { shirt: '#eceef2', inner: '#26262c', hair: '#1e2024' } },
  villain_sci3: { g: 'm', hair: 'spiky', top: 'jacket', hat: 'headband', c: { shirt: '#eceef2', inner: '#e8b828', accent: '#e8862a' } },
  villain_sci4: { g: 'f', hair: 'bob', top: 'jacket', acc: 'glasses', bot: 'skirt', c: { shirt: '#eceef2', inner: '#5a3a8a', pants: '#3a2a4a' } },
  villain_sci5: { g: 'm', hair: 'wolf', top: 'jacket', c: { inner: '#1e1e22' } },
  villain_sci6: { g: 'm', hair: 'short', top: 'overalls', acc: 'glasses' },
  villain_sci7: { g: 'f', hair: 'long', top: 'jacket', acc: 'glasses', bot: 'skirt', c: { shirt: '#eceef2', inner: '#1f3a44', pants: '#2a3440' } },
  villain_sci8: { g: 'o', hair: 'swept', top: 'suit', beard: true, c: { shirt: '#232848', accent: '#c9a24a' } },
  // ── 별빛 마을 · 바람골 · 물결항 · 단풍골 ──
  shop_town: { g: 'm', hair: 'short', top: 'overalls', acc: 'glasses' },
  craft_town: { g: 'm', hair: 'short', top: 'overalls', c: { shirt: '#6a6a6e' } },
  cafe_town: { g: 'm', hair: 'short', top: 'overalls', c: { shirt: '#f2f0ec', pants: '#3a3a3e' } },
  guide_town: { g: 'f', hair: 'bob', top: 'vest', hat: 'cap', c: { shirt: '#f4f4f0', accent: '#2a3a6a' } },
  shop_windvale: { g: 'f', hair: 'bun', top: 'overalls', c: { pants: '#ecd27a' } },
  craft_windvale: { g: 'm', hair: 'short', top: 'vest' },
  cafe_windvale: { g: 'f', hair: 'long', top: 'overalls', c: { shirt: '#f2e8d8', pants: '#c0603a' } },
  guide_windvale: { g: 'm', hair: 'short', top: 'jacket' },
  shop_harbor: { g: 'o', hair: 'short', top: 'vest', hat: 'cap', beard: true, c: { shirt: '#eef0f2', accent: '#26386a' } },
  craft_harbor: { g: 'm', hair: 'short', top: 'overalls', hat: 'headband', c: { accent: '#3a6ab0' } },
  cafe_harbor: { g: 'f', hair: 'long', top: 'vest', hat: 'headband', c: { shirt: '#f4f2ee', accent: '#b8303a' } },
  guide_harbor: { g: 'f', hair: 'bob', top: 'suit', hat: 'beret', bot: 'skirt', c: { shirt: '#f4f6fa', accent: '#26386a', pants: '#26386a' } },
  shop_maple: { g: 'o', hair: 'short', top: 'vest', acc: 'glasses', beard: true, c: { shirt: '#c0602a', accent: '#5a3a24' } },
  craft_maple: { g: 'f', hair: 'ponytail', top: 'overalls' },
  cafe_maple: { g: 'f', hair: 'long', top: 'overalls', hat: 'ribbon', c: { accent: '#e06a2a' } },
  guide_maple: { g: 'f', hair: 'ponytail', top: 'jacket', hat: 'cap', c: { accent: '#5a8a3a', shirt: '#e8b030' } },
  shop_bloom: { g: 'f', hair: 'bob', top: 'overalls' },
  craft_bloom: { g: 'm', hair: 'wolf', top: 'shirt', c: { shirt: '#ece2cc' } },
  cafe_bloom: { g: 'f', hair: 'wavy', top: 'blouse', bot: 'skirt', hat: 'ribbon', c: { accent: '#e05a7a' } },
  guide_bloom: { g: 'f', hair: 'wavy', top: 'vest', c: { shirt: '#f4ead8', accent: '#3a8a8a' } },
  // ── 쇳불 · 잿빛 · 안개 · 솔방울 ──
  shop_forge: { g: 'm', hair: 'short', top: 'overalls', c: { shirt: '#e8dcc4' } },
  craft_forge: { g: 'm', hair: 'short', top: 'vest', sl: 'short' },
  cafe_forge: { g: 'm', hair: 'short', top: 'vest', c: { shirt: '#c8dcf0' } },
  guide_forge: { g: 'f', hair: 'bob', top: 'jacket', hat: 'cap', c: { accent: '#7a5034' } },
  shop_ember: { g: 'm', hair: 'short', top: 'vest', c: { shirt: '#e0803a', accent: '#6a4a2e' } },
  craft_ember: { g: 'm', hair: 'spiky', top: 'overalls' },
  cafe_ember: { g: 'm', hair: 'spiky', top: 'apron' },
  guide_ember: { g: 'f', hair: 'twin', top: 'jacket', acc: 'scarf' },
  shop_mist: { g: 'm', hair: 'short', top: 'vest', c: { shirt: '#f0ead8' } },
  craft_mist: { g: 'm', hair: 'bun', top: 'overalls', beard: true },
  cafe_mist: { g: 'f', hair: 'hime', top: 'blouse', bot: 'skirt', c: { pants: '#f0b8c8' } },
  guide_mist: { g: 'm', hair: 'wolf', top: 'vest' },
  shop_pinecone: { g: 'm', hair: 'short', top: 'vest', hat: 'beanie', beard: true, c: { accent: '#8a5a34', shirt: '#b8302a' } },
  craft_pinecone: { g: 'm', hair: 'spiky', top: 'overalls', c: { shirt: '#7a7a7e' } },
  cafe_pinecone: { g: 'f', hair: 'ponytail', top: 'overalls', c: { shirt: '#f2ead8' } },
  guide_pinecone: { g: 'm', hair: 'short', top: 'jacket', hat: 'cap', c: { accent: '#c8b48a' } },
  // ── 빛누리 · 서리봉 · 조개 · 모래 ──
  shop_lumina: { g: 'm', hair: 'short', top: 'suit', bot: 'slacks', acc: 'glasses', c: { accent: '#2ab8c8' } },
  craft_lumina: { g: 'm', hair: 'spiky', top: 'jacket', acc: 'glasses', c: { shirt: '#e8f2f6', inner: '#1f3a4a' } },
  cafe_lumina: { g: 'm', hair: 'short', top: 'shirt', c: { shirt: '#1e1e22', pants: '#1e1e22' } },
  guide_lumina: { g: 'f', hair: 'bob', top: 'suit', bot: 'skirt', c: { accent: '#3a64b0' } },
  shop_summit: { g: 'o', hair: 'short', top: 'jacket', c: { inner: '#d8702a', shirt: '#2a64c0' } },
  craft_summit: { g: 'm', hair: 'swept', top: 'jacket', c: { inner: '#f0ece4' } },
  cafe_summit: { g: 'm', hair: 'swept', top: 'overalls', c: { shirt: '#f4f4f2' } },
  guide_summit: { g: 'f', hair: 'twin', top: 'jacket', hat: 'ribbon', c: { accent: '#3a8ad8', inner: '#f4f4f2' } },
  shop_shell: { g: 'f', hair: 'long', top: 'dress' },
  craft_shell: { g: 'm', hair: 'bun', top: 'overalls', c: { shirt: '#2a9a90', pants: '#d8c8a0' } },
  cafe_shell: { g: 'm', hair: 'short', top: 'overalls', c: { shirt: '#30a090' } },
  guide_shell: { g: 'f', hair: 'bob', top: 'tee', bot: 'shorts' },
  shop_sand: { g: 'm', hair: 'short', top: 'vest', hat: 'beanie', beard: true, c: { accent: '#a8282a' } },
  craft_sand: { g: 'm', hair: 'short', top: 'tee', hat: 'beanie', c: { accent: '#26305a' } },
  cafe_sand: { g: 'o', hair: 'short', top: 'vest', beard: true, c: { accent: '#3a5a9a', shirt: '#d8c8a0' } },
  guide_sand: { g: 'm', hair: 'short', top: 'jacket', hat: 'headband', c: { accent: '#e8e4dc' } },
  // ── 바위협곡 · 달그림자 · 서리 설원 · 등대곶 · 왕관 시티 ──
  shop_canyon: { g: 'm', hair: 'short', top: 'jacket', hat: 'beanie', beard: true, c: { accent: '#6a4a34', inner: '#a83a2a' } },
  craft_canyon: { g: 'm', hair: 'short', top: 'vest', hat: 'headband', sl: 'short', c: { accent: '#7a5034' } },
  cafe_canyon: { g: 'm', hair: 'short', top: 'overalls' },
  guide_canyon: { g: 'f', hair: 'ponytail', top: 'tee', hat: 'cap', c: { accent: '#e8702a' } },
  shop_moon: { g: 'f', hair: 'long', top: 'dress', c: { accent: '#5ac8e8' } },
  craft_moon: { g: 'm', hair: 'short', top: 'overalls' },
  cafe_moon: { g: 'm', hair: 'wolf', top: 'vest', acc: 'glasses', c: { shirt: '#f4f4f6' } },
  guide_moon: { g: 'f', hair: 'bun', top: 'blouse', bot: 'skirt', c: { accent: '#f4f4f6' } },
  shop_frost: { g: 'o', hair: 'short', top: 'jacket', beard: true, c: { hair: '#e0c070', beard: '#e0c070' } },
  craft_frost: { g: 'm', hair: 'swept', top: 'jacket', acc: 'glasses', c: { inner: '#1e1e24' } },
  cafe_frost: { g: 'f', hair: 'wavy', top: 'knit', hat: 'ribbon', c: { accent: '#c8303a' } },
  guide_frost: { g: 'f', hair: 'bob', top: 'hoodie', acc: 'headphones', c: { accent: '#f4f4f8' } },
  shop_cape: { g: 'm', hair: 'short', top: 'jacket', hat: 'beanie', beard: true, c: { accent: '#26305a', inner: '#ece4d0' } },
  craft_cape: { g: 'm', hair: 'short', top: 'overalls', c: { shirt: '#5a7a9a' } },
  cafe_cape: { g: 'f', hair: 'long', top: 'overalls', c: { shirt: '#f0e8d4' } },
  guide_cape: { g: 'f', hair: 'bob', top: 'jacket', c: { inner: '#f0c030' } },
  shop_crown: { g: 'o', hair: 'swept', top: 'suit', bot: 'slacks', acc: 'glasses', c: { accent: '#d8a82a' } },
  craft_crown: { g: 'm', hair: 'swept', top: 'vest', c: { shirt: '#f4f4f2', accent: '#26262a' } },
  cafe_crown: { g: 'm', hair: 'short', top: 'suit', bot: 'slacks', c: { accent: '#1e1e22' } },
  guide_crown: { g: 'f', hair: 'wavy', top: 'jacket', bot: 'skirt', c: { shirt: '#f4f4f8', inner: '#26386a' } },
  // ── 지역 박사 ──
  prof_astro: { g: 'O', hair: 'bun', top: 'suit', bot: 'skirt', acc: 'glasses', c: { accent: '#9ab8e0' } },
  prof_ocean: { g: 'f', hair: 'bob', top: 'jacket', c: { shirt: '#f2f4f6', inner: '#2ab0b0' } },
  prof_geol: { g: 'm', hair: 'short', top: 'jacket' },
  prof_botany: { g: 'f', hair: 'long', top: 'jacket', c: { shirt: '#f2ecdc' } },
  prof_archae: { g: 'f', hair: 'ponytail', top: 'jacket', acc: 'glasses' },
  prof_tech: { g: 'm', hair: 'spiky', top: 'jacket', acc: 'glasses', c: { shirt: '#eef4f8', inner: '#2ab8d8' } },
  // ── 도시 사람 ──
  city_officer: { g: 'f', hair: 'bob', top: 'shirt', hat: 'cap', c: { accent: '#1e2a4a' } },
  city_salary_m: { g: 'm', hair: 'short', top: 'suit', bot: 'slacks', c: { accent: '#3a4a6a' } },
  city_salary_f: { g: 'f', hair: 'long', top: 'jacket', bot: 'skirt', acc: 'glasses', c: { inner: '#2a7a4a' } },
  city_ceo: { g: 'm', hair: 'swept', top: 'suit', bot: 'slacks', c: { accent: '#1e2238' } },
  city_security: { g: 'm', hair: 'short', top: 'tee', c: { shirt: '#26262a', pants: '#26262a' } },
  city_concierge: { g: 'o', hair: 'swept', top: 'suit', bot: 'slacks', c: { accent: '#8a2028' } },
  city_chef: { g: 'm', hair: 'short', top: 'jacket', hat: 'beanie', c: { accent: '#f6f6f4', shirt: '#f2f2f0', inner: '#f6f6f4' } },
  city_stylist: { g: 'f', hair: 'bob', top: 'knit', bot: 'skirt', c: { shirt: '#232326' } },
  city_clerk: { g: 'f', hair: 'bob', top: 'suit', bot: 'skirt', hat: 'beret', c: { accent: '#26305a' } },
  city_gamer: { g: 'm', hair: 'spiky', top: 'hoodie', acc: 'headphones', c: { shirt: '#7a3ac0', accent: '#2a2a32', hair: '#f07030' } },
  city_busker: { g: 'm', hair: 'wolf', top: 'jacket' },
  city_courier: { g: 'm', hair: 'spiky', top: 'hoodie', c: { shirt: '#c8e830', accent: '#20a8a0' } },
  // ── 길 위 트레이너 ──
  tr_birdkeeper: { g: 'm', hair: 'wolf', top: 'vest' },
  tr_sailor: { g: 'm', hair: 'short', top: 'shirt', hat: 'beanie', c: { shirt: '#eef0f4', accent: '#22305a' } },
  tr_camper_m: { g: 'm', hair: 'short', top: 'shirt', hat: 'straw', sl: 'short' },
  tr_camper_f: { g: 'f', hair: 'twin', top: 'overalls', hat: 'straw', c: { shirt: '#f6f4ee', pants: '#f0c838', hair: '#a87048' } },
  tr_collector: { g: 'm', hair: 'short', top: 'vest', acc: 'glasses' },
  tr_blackbelt: { g: 'm', hair: 'spiky', top: 'vest', c: { shirt: '#f4f2ee', accent: '#c8303a', pants: '#f0eee8' } },
  tr_psychic: { g: 'f', hair: 'long', top: 'hoodie', bot: 'skirt', c: { pants: '#3a2a5a' } },
  tr_dragon_tamer: { g: 'm', hair: 'short', top: 'vest', c: { shirt: '#26222a', accent: '#a8282a' } },
  tr_ranger_m: { g: 'm', hair: 'short', top: 'shirt', hat: 'beret', c: { accent: '#5a6a3a' } },
  tr_ranger_f: { g: 'f', hair: 'ponytail', top: 'jacket', acc: 'scarf', c: { accent: '#8a7a6a', hair: '#9a4a24' } },
  tr_biker: { g: 'm', hair: 'spiky', top: 'jacket', bot: 'jeans', c: { shirt: '#26232a', inner: '#2a3044' } },
  tr_veteran_m: { g: 'o', hair: 'swept', top: 'jacket', c: { shirt: '#26305a', inner: '#1e1e24' } },
  tr_veteran_f: { g: 'f', hair: 'bob', top: 'jacket', bot: 'skirt', c: { shirt: '#b02a34', inner: '#f4f0e8' } },
  tr_ruin_maniac: { g: 'm', hair: 'short', top: 'jacket', hat: 'cap', c: { accent: '#e8b828' } },
  tr_artist: { g: 'f', hair: 'wavy', top: 'overalls', hat: 'beret', c: { accent: '#b02a3a', shirt: '#f2f0ea' } },
  tr_ninja: { g: 'm', hair: 'short', top: 'shirt', hat: 'headband', c: { shirt: '#22243a', pants: '#22243a', accent: '#1a1a24', hair: '#1a1a22' } },
  // ── 마을 사람 ──
  extra_grandma: { g: 'O', hair: 'bun', top: 'dress', c: { accent: '#b89ac8' } },
  extra_toddler: { g: 'k', hair: 'twin', top: 'overalls', hat: 'cap', c: { accent: '#2a6ac0', shirt: '#f6f4ee', pants: '#f0c838' } },
  extra_farmer_m: { g: 'm', hair: 'short', top: 'overalls', hat: 'straw', c: { shirt: '#b8302a', pants: '#3a5a8a' } },
  extra_farmer_f: { g: 'f', hair: 'ponytail', top: 'overalls', hat: 'headband', c: { accent: '#3a6ab0', shirt: '#b8302a' } },
  extra_miner_chief: { g: 'o', hair: 'short', top: 'vest', hat: 'cap', beard: true, c: { accent: '#e8b828' } },
  extra_diver: { g: 'f', hair: 'wolf', top: 'shirt', c: { shirt: '#22a8b0', pants: '#1f4a5a' } },
  extra_astronomer: { g: 'm', hair: 'short', top: 'knit', acc: 'glasses', c: { shirt: '#26305a' } },
  extra_librarian: { g: 'f', hair: 'long', top: 'dress', acc: 'glasses', c: { accent: '#f4f2ea' } },
  extra_innkeeper: { g: 'f', hair: 'bun', top: 'dress', c: { shirt: '#26305a', accent: '#e8a0b8' } },
  extra_mechanic: { g: 'f', hair: 'ponytail', top: 'overalls' },
  extra_student_m: { g: 'm', hair: 'short', top: 'suit', bot: 'slacks', acc: 'glasses', c: { accent: '#3a64b0' } },
  extra_student_f: { g: 'f', hair: 'twin', top: 'suit', bot: 'skirt', c: { accent: '#c8303a' } },
  extra_musician: { g: 'f', hair: 'long', top: 'dress', hat: 'beret', c: { accent: '#3a7a3a', hair: '#e8c060', shirt: '#3a8a4a' } },
  extra_monk: { g: 'm', hair: 'bald', top: 'vest', c: { shirt: '#5a5a5e', accent: '#e0a030', hair: '#8a8a8e' } },
  extra_reporter: { g: 'f', hair: 'bob', top: 'jacket', bot: 'skirt' },
  extra_cameraman: { g: 'm', hair: 'short', top: 'vest', hat: 'cap', c: { accent: '#3a3a40' } },
  // ── 전설 수호자 3명 (화산·하늘·꽃) ──
  bm_ember: { g: 'f', hair: 'ponytail', top: 'jacket', acc: 'glasses', c: { hair: '#c83428', shirt: '#3a2430', inner: '#241a20', accent: '#f8542e', pants: '#2a1c24' } },
  bm_wind: { g: 'm', hair: 'spiky', top: 'jacket', hat: 'headband', c: { hair: '#2f827c', shirt: '#f0f6f5', inner: '#e4f2f0', accent: '#44c8b4', pants: '#2f827c' } },
  bm_idol: { g: 'f', hair: 'bob', top: 'dress', hat: 'headband', sl: 'short', c: { hair: '#8848c4', shirt: '#ff70b4', accent: '#ffe848', pants: '#d85094' } },
  // ── 각 마을 주민 34명 (일러스트 기준 외형 · 색 일치) ──
  res_harbor_1: { g: 'm', hair: 'spiky', top: 'jacket', hat: 'cap', sl: 'short', c: { hair: '#b8b8be', shirt: '#c84e3c', inner: '#eee2cc', accent: '#8a7e64', pants: '#2d374e' } },
  res_harbor_2: { g: 'f', hair: 'bob', top: 'dress', hat: 'straw', sl: 'short', c: { hair: '#c0c2c8', shirt: '#3a8c88', accent: '#c44a3a' } },
  res_maple_1: { g: 'm', hair: 'short', top: 'overalls', hat: 'beanie', c: { hair: '#2e2018', shirt: '#406644', pants: '#8a6a4a', accent: '#6a4a32' } },
  res_maple_2: { g: 'f', hair: 'long', top: 'overalls', hat: 'beanie', acc: 'glasses', c: { hair: '#2c1e16', shirt: '#3a6242', pants: '#a8845a', accent: '#d8c2a0' } },
  res_bloom_1: { g: 'o', hair: 'bald', top: 'shirt', acc: 'glasses', beard: true, sl: 'short', c: { skin: '#a8704a', hair: '#b8b8be', beard: '#b8b8be', shirt: '#7ab0d8', accent: '#f0c84a', pants: '#44465a' } },
  res_bloom_2: { g: 'f', hair: 'long', top: 'dress', hat: 'straw', acc: 'glasses', sl: 'short', c: { skin: '#e4b28a', hair: '#2c1e18', shirt: '#e6a6b8', accent: '#8a4a6a' } },
  res_forge_1: { g: 'm', hair: 'bald', top: 'overalls', sl: 'short', c: { skin: '#dfa880', hair: '#8a664c', shirt: '#984030', pants: '#424a58', accent: '#3a64b0' } },
  res_forge_2: { g: 'f', hair: 'bun', top: 'overalls', hat: 'beanie', sl: 'short', c: { skin: '#aa704c', hair: '#38261e', shirt: '#8c3c2c', pants: '#a67e56', accent: '#7a4630' } },
  res_mist_1: { g: 'm', hair: 'bald', top: 'vest', hat: 'straw', c: { skin: '#f6d2b6', hair: '#d8b498', shirt: '#eee6d4', accent: '#607240', pants: '#424838' } },
  res_mist_2: { g: 'f', hair: 'long', top: 'shirt', hat: 'straw', acc: 'glasses', c: { skin: '#b47c54', hair: '#c0c2c8', shirt: '#787658', accent: '#e8c85a', pants: '#4a4a3a' } },
  res_ember_1: { g: 'm', hair: 'bald', top: 'jacket', hat: 'cap', sl: 'short', c: { skin: '#f0be9a', hair: '#b48a6c', shirt: '#483e44', inner: '#eee6da', accent: '#867a7e', pants: '#2e282c' } },
  res_ember_2: { g: 'f', hair: 'long', top: 'dress', sl: 'short', c: { skin: '#f4c6a4', hair: '#242038', shirt: '#644040', accent: '#e8c454' } },
  res_pinecone_1: { g: 'm', hair: 'short', top: 'jacket', hat: 'beanie', c: { skin: '#b27850', hair: '#2e2018', shirt: '#a08256', inner: '#eee4ce', accent: '#3e3632', pants: '#4a3d2e' } },
  res_pinecone_2: { g: 'f', hair: 'bun', top: 'overalls', hat: 'beanie', c: { skin: '#ae764e', hair: '#3c2a20', shirt: '#8a6842', pants: '#8a8466', accent: '#3a64b0' } },
  res_lumina_1: { g: 'm', hair: 'short', top: 'jacket', acc: 'scarf', beard: true, c: { skin: '#ad724c', hair: '#56301c', beard: '#56301c', shirt: '#ede6da', inner: '#f4efe6', accent: '#c44a3a', pants: '#3a3430' } },
  res_lumina_2: { g: 'f', hair: 'bun', top: 'shirt', acc: 'glasses', c: { skin: '#b67c56', hair: '#a86434', shirt: '#6c7684', accent: '#c44a3a', pants: '#3e4450' } },
  res_summit_1: { g: 'm', hair: 'short', top: 'shirt', hat: 'cap', c: { skin: '#f6d2b6', hair: '#242238', shirt: '#8e5e3c', accent: '#eae6dc', pants: '#46382c' } },
  res_summit_2: { g: 'f', hair: 'long', top: 'dress', hat: 'cap', c: { skin: '#f4c6a4', hair: '#2c1e18', shirt: '#8e5e3c', accent: '#9c7a56' } },
  res_shell_1: { g: 'm', hair: 'short', top: 'jacket', hat: 'straw', sl: 'short', c: { skin: '#c4865e', hair: '#9e5630', shirt: '#f2efe8', inner: '#faf8f2', accent: '#8a4a6a', pants: '#3a4660' } },
  res_shell_2: { g: 'f', hair: 'bun', top: 'dress', hat: 'cap', sl: 'short', c: { skin: '#f6d0b4', hair: '#86482c', shirt: '#449290', accent: '#b89c78' } },
  res_sand_1: { g: 'm', hair: 'spiky', top: 'jacket', acc: 'scarf', sl: 'short', c: { skin: '#dfa880', hair: '#2c1e18', shirt: '#cfa652', inner: '#eee2c8', accent: '#985c7a', pants: '#5a4630' } },
  res_sand_2: { g: 'f', hair: 'bun', top: 'dress', hat: 'straw', sl: 'short', c: { skin: '#e4b28a', hair: '#dab062', shirt: '#ead8b0', accent: '#3f8a5f' } },
  res_canyon_1: { g: 'm', hair: 'spiky', top: 'jacket', acc: 'scarf', beard: true, c: { skin: '#f0be9a', hair: '#a86234', beard: '#a86234', shirt: '#8c6240', inner: '#eee2cc', accent: '#e8892e', pants: '#4c3a2c' } },
  res_moon_1: { g: 'm', hair: 'spiky', top: 'shirt', acc: 'glasses', sl: 'short', c: { skin: '#b47850', hair: '#5a321e', shirt: '#f0d67c', accent: '#8a4a6a', pants: '#443e52' } },
  res_frost_1: { g: 'm', hair: 'short', top: 'jacket', hat: 'beanie', acc: 'scarf', c: { skin: '#f2c4a2', hair: '#2c1e18', shirt: '#7c5434', inner: '#3a64b0', accent: '#3a64b0', pants: '#363238' } },
  res_canyon_2: { g: 'f', hair: 'bun', top: 'vest', c: { skin: '#dfa880', hair: '#d8aa64', shirt: '#f0ebe0', accent: '#6c4c3c', pants: '#463830' } },
  res_moon_2: { g: 'f', hair: 'bun', top: 'shirt', hat: 'straw', sl: 'short', c: { skin: '#c28e64', hair: '#d8b26a', shirt: '#e89cb4', accent: '#c8a060', pants: '#464258' } },
  res_frost_2: { g: 'f', hair: 'bob', top: 'jacket', hat: 'beanie', acc: 'scarf', c: { skin: '#f6d4bc', hair: '#2c2842', shirt: '#6e9472', inner: '#4c6c52', accent: '#e2b844', pants: '#3a4240' } },
  res_cape_1: { g: 'm', hair: 'short', top: 'shirt', hat: 'straw', acc: 'glasses', sl: 'short', c: { skin: '#f4c8a6', hair: '#dfb466', shirt: '#3e9c8c', accent: '#3e845c', pants: '#324260' } },
  res_cape_2: { g: 'f', hair: 'bob', top: 'dress', hat: 'straw', sl: 'short', c: { skin: '#f0c29e', hair: '#7a462c', shirt: '#325086', accent: '#c44a3a' } },
  res_crown_1: { g: 'm', hair: 'spiky', top: 'suit', acc: 'glasses', c: { skin: '#f4c8a6', hair: '#623a24', shirt: '#2e4468', accent: '#e08230', pants: '#283650' } },
  res_crown_2: { g: 'f', hair: 'bun', top: 'shirt', acc: 'glasses', c: { skin: '#d8a27a', hair: '#583622', shirt: '#6c3846', accent: '#3a7c52', pants: '#383644' } },
  res_windvale_1: { g: 'm', hair: 'spiky', top: 'shirt', hat: 'straw', sl: 'short', c: { skin: '#f6d4bc', hair: '#26242c', shirt: '#6ba4dc', accent: '#3c68b0', pants: '#463c38' } },
  res_windvale_2: { g: 'f', hair: 'ponytail', top: 'dress', hat: 'straw', sl: 'short', c: { skin: '#c68e62', hair: '#e0b868', shirt: '#6ca2d8', accent: '#c84840' } },
};

const AVATAR_TOPS = new Set(['tee', 'hoodie', 'jacket', 'blouse', 'knit', 'suit', 'onepiece']);
const TOP_SLEEVES = { tee: 'short', hoodie: 'long', jacket: 'long', blouse: 'short', knit: 'long', suit: 'long', onepiece: 'short' };

const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const hex = (c) => `#${c.map((v) => clamp(v).toString(16).padStart(2, '0')).join('')}`;
const dist = (a, b) => { const x = rgb(a), y = rgb(b); return Math.abs(x[0] - y[0]) + Math.abs(x[1] - y[1]) + Math.abs(x[2] - y[2]); };
const scale = (h, f) => hex(rgb(h).map((v) => (f < 1 ? v * f : v + (255 - v) * (f - 1))));
/** 기본색 하나 → 어두움 · 기본 · 밝음 3톤 */
const T = (b) => tone(scale(b, 0.7), b, scale(b, 1.3));
/** 도트에서는 일러스트보다 조금 진하고 맑게 (작은 그림에서 색이 묻히지 않게) */
const pop = (h) => { const [r, g, b] = rgb(h), m = (r + g + b) / 3; return hex([r, g, b].map((v) => m + (v - m) * 1.15)); };
/** 피부: 일러스트 피부색에 가장 가까운 게임 피부 톤 (도트 음영이 자연스럽게), 너무 멀면 그 색으로 */
function skinTone(h) {
  const c = rgb(h);
  let best = null, bd = 1e9;
  for (const s of Object.values(SKINS)) { const d = rgb(s.b).reduce((a, v, i) => a + Math.abs(v - c[i]), 0); if (d < bd) { bd = d; best = s; } }
  return bd < 70 ? best : tone(scale(h, 0.84), h, scale(h, 1.25));
}

const SHOES = { brown: tone('#3a2214', '#5c3820', '#80522f'), dark: tone('#22202a', '#3a3644', '#5a5668') };

let COLORS = {};
const colorsPath = join(dirname(fileURLToPath(import.meta.url)), 'illust-colors.json');
if (existsSync(colorsPath)) COLORS = JSON.parse(readFileSync(colorsPath, 'utf8'));

/** spec + 일러스트 색 → char.mjs 의 look */
export function npcLook(id, s, col = COLORS[id] ?? {}) {
  const c = s.c ?? {};
  const pick = (...v) => v.find((x) => typeof x === 'string' && x.startsWith('#'));
  const hatOn = !!s.hat && s.hat !== 'straw' && s.hat !== 'ribbon';
  const hair = pick(c.hair, hatOn || s.hair === 'bald' ? col.hairSide : col.hairTop, col.hairSide, '#3d2b22');
  /** ref 와 확실히 다른 첫 후보 (앞치마 · 조끼 · 겉옷과 그 안 옷을 구분) */
  const other = (ref, ...cands) => cands.find((x) => x && (!ref || dist(x, ref) > 80)) ?? cands.find(Boolean);
  let shirt, pants, accent, inner;
  switch (s.top) {
    case 'overalls': pants = pick(c.pants, col.center, col.cloth1); shirt = pick(c.shirt, other(pants, col.side, col.cloth1, col.cloth2)); accent = pick(c.accent, s.hat ? col.hairTop : other(pants, col.cloth2, col.cloth1)); break;
    case 'vest': shirt = pick(c.shirt, col.center, col.cloth2); accent = pick(c.accent, s.hat ? col.hairTop : other(shirt, col.side, col.cloth1, col.cloth2)); break;
    case 'jacket': shirt = pick(c.shirt, col.side, col.cloth1); inner = pick(c.inner, other(shirt, col.center, col.cloth2, col.cloth1)); accent = pick(c.accent, s.hat ? col.hairTop : col.cloth2); break;
    case 'suit': shirt = pick(c.shirt, col.side, col.cloth1); accent = pick(c.accent, col.cloth2); break;
    default: shirt = pick(c.shirt, col.cloth1, col.side); accent = pick(c.accent, s.hat ? col.hairTop : col.cloth2, col.center);
  }
  shirt ??= '#7a8a9a'; accent ??= scale(shirt, 0.6);
  // 허리 아래는 일러스트에 안 나옴 → 옷에 어울리는 어두운 색
  pants = pick(c.pants, pants, s.top === 'suit' || s.top === 'dress' ? scale(shirt, 0.75) : s.g === 'f' && s.bot === 'skirt' ? scale(accent, 0.8) : '#3d3d4e');
  const old = s.g === 'o' || s.g === 'O';
  const fem = s.g === 'f' || s.g === 'O';
  const look = {
    skin: c.skin ? skinTone(c.skin) : skinTone(col.skin ?? '#f6c7a3'),
    hair: T(pop(hair)),
    hairStyle: s.hair,
    shirt: T(pop(shirt)),
    pants: T(pop(pants)),
    shoes: fem || /dress|suit/.test(s.top) ? SHOES.dark : SHOES.brown,
    accent: T(pop(accent)),
    outfit: AVATAR_TOPS.has(s.top) ? (s.top === 'onepiece' ? 'dress' : 'shirt') : s.top,
    sleeves: s.sl ?? TOP_SLEEVES[s.top] ?? 'long',
  };
  if (s.hat) look.hat = s.hat;
  if (s.beard) { look.beard = true; if (c.beard) look.beardColor = T(c.beard); }
  if (s.acc === 'glasses') look.glasses = true;
  else if (s.acc) look.acc = s.acc;
  // 얼굴: 젊은 인물은 스타일 공방 얼굴(큰 눈), 어르신은 기본 얼굴
  if (!old) look.face = s.g === 'k' ? 'cute' : fem ? 'pretty' : 'handsome';
  if (AVATAR_TOPS.has(s.top)) {
    look.avatar = true; look.top = s.top; look.bottom = s.bot ?? 'pants';
    if (inner) look.inner = T(pop(inner));
    look.shoeStyle = s.top === 'suit' ? 'loafer' : 'basic';
  }
  return look;
}

export const NPC_LOOKS = Object.fromEntries(Object.entries(NPC_SPEC).map(([id, s]) => [id, npcLook(id, s)]));
