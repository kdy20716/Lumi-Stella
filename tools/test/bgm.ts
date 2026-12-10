// 배경음악 점검: 악보 박자 · 화음 · 드럼 표기 + 배정표(bgm.json)가 가리키는 곡이 모두 있는지 + 상대별 곡 배정
//   npx tsx tools/test/bgm.ts
import { TRACKS } from '../../client/src/audio/tracks';
import { BGM_TABLE, battleMusic, pickMapTrack } from '../../client/src/audio/bgmRules';
import { CHAPTERS, REGION_MAPS, TRAINERS } from '../../shared/data';
import legendQuests from '../../shared/data/legend_quests.json';

let fail = 0;
const bad = (m: string) => { fail++; console.error('✗', m); };
const ok = (c: unknown, m: string) => { if (!c) bad(m); };

const NOTE = /^([A-G])(#|b)?(\d)$/;
const CHORD = /^([A-G])(#|b)?(maj7|m7|sus4|dim|aug|add9|m|7)?$/;
const DRUM = /^[kshotTcxS.]{16}$/;

for (const t of Object.values(TRACKS)) {
  const total = t.bars * 16;
  t.parts.forEach((p, pi) => {
    const where = `${t.id} 파트${pi}(${p.inst})`;
    if (p.gen) {
      const prog = (t.chords ?? '').split(/\s+/).filter(Boolean);
      let sum = 0;
      for (const c of prog) { const [n, d] = c.split(':'); ok(CHORD.test(n), `${where}: 화음 표기 ${c}`); sum += Number(d ?? 16); }
      ok(sum === total, `${where}: 화음 길이 ${sum} ≠ ${total}`);
      return;
    }
    const seq = p.like !== undefined ? t.parts[p.like]?.seq : p.seq;
    if (p.like !== undefined) ok(t.parts[p.like]?.seq, `${where}: like ${p.like} 가 악보 파트가 아님`);
    const bars = (seq ?? '').split('|');
    let sum = 0;
    bars.forEach((bar, bi) => {
      let bs = 0;
      for (const tok of bar.trim().split(/\s+/).filter(Boolean)) {
        const [n, d] = tok.split(':');
        const dd = Number(d ?? 1);
        ok(Number.isFinite(dd) && dd > 0, `${where}: 길이 오류 ${tok}`);
        if (n !== '-' && n !== 'r') for (const one of n.split('+')) ok(NOTE.test(one), `${where}: 음표 ${tok}`);
        bs += dd;
      }
      if (bars.length === t.bars) ok(bs === 16, `${where}: ${bi + 1}마디가 ${bs}칸 (16 이어야 함)`);
      sum += bs;
    });
    ok(sum === total, `${where}: 전체 ${sum} ≠ ${total}`);
  });
  for (const d of t.drums ?? []) ok(DRUM.test(d), `${t.id}: 드럼 패턴 ${d}`);
}

// 배정표가 가리키는 곡이 모두 있어야 함
const need = (id: string | undefined, why: string) => ok(id && TRACKS[id], `${why}: 곡 '${id}' 없음`);
for (const [m, id] of Object.entries(BGM_TABLE.maps)) { need(id, `maps.${m}`); ok(REGION_MAPS[m], `maps.${m}: 그런 맵 없음`); }
for (const [z, w] of Object.entries(BGM_TABLE.wild)) need(w.track, `wild.${z}`);
for (const r of [...BGM_TABLE.trainers, BGM_TABLE.trainerDefault, BGM_TABLE.legend, BGM_TABLE.myth]) { need(r.track, r.label); need(r.sting, r.label); ok(TRACKS[r.sting]?.once, `${r.label}: 스팅 '${r.sting}' 은 한 번만 연주(once)여야 함`); }
need(BGM_TABLE.wildSting, 'wildSting');
for (const [id, m] of Object.entries(REGION_MAPS)) need(pickMapTrack({ id, kind: m.kind, biome: m.biome, tier: m.tier, interior: m.interior }).track, `맵 ${id}`);

// 모든 마을은 서로 다른 곡
const towns = Object.entries(REGION_MAPS).filter(([, m]) => m.kind === 'town');
const townTracks = towns.map(([id, m]) => pickMapTrack({ id, kind: m.kind, biome: m.biome, tier: m.tier }).track);
ok(new Set(townTracks).size === towns.length, `마을 곡이 겹침: ${townTracks.join(', ')}`);

// 상대별 곡
const expect: [string, string][] = [
  ['물결항 관장', 'battle_leader'], ['물결항 관장 · 재대결', 'battle_leader'], ['바람골 관장', 'battle_leader'],
  ['물의 사천왕', 'battle_elite'], ['챔피언', 'battle_champion'], ['루미 마스터', 'battle_master'],
  ['성간단 총수', 'battle_boss'], ['성간단 제1간부', 'battle_admin'], ['성간단 병기 개발 수석', 'battle_admin'],
  ['성간단 단원', 'battle_villain'], ['성간단 특공대', 'battle_villain'], ['소꿉친구', 'battle_rival'],
  ['도장 관원', 'battle_gymtrainer'], ['바람골 도장 관원', 'battle_gymtrainer'], ['수석 관원', 'battle_gymtrainer'],
  ['화산 수호자', 'battle_guardian'], ['물결항 주민', 'battle_riddle'], ['별빛 카지노 지배인', 'battle_casino'],
  ['레인저', 'battle_trainer'], ['피크닉걸', 'battle_trainer'],
];
for (const [title, track] of expect) { const r = battleMusic({ kind: 'trainer', title }); ok(r.track === track, `'${title}' → ${r.track} (기대 ${track})`); }
ok(battleMusic({ kind: 'wild', zone: 'cave' }).track === 'battle_wild_cave', '동굴 야생');
ok(battleMusic({ kind: 'wild', zone: 'cave' }).sting === 'enc_wild', '야생 스팅');
ok(battleMusic({ kind: 'wild', legend: 'legend' }).track === 'battle_legend', '전설');
ok(battleMusic({ kind: 'wild', legend: 'myth' }).track === 'battle_genesis', '환상');

// 실제 데이터의 모든 상대가 곡을 받는지 (요약 출력)
const titles = new Set<string>();
for (const t of Object.values(TRAINERS)) if (t.title) titles.add(t.title);
for (const c of Object.values(CHAPTERS.cast)) if (c.title) titles.add(c.title);
JSON.stringify(legendQuests, (_k, v) => { if (v && typeof v === 'object' && v.title && v.team) titles.add(v.title); return v; });
const byTrack: Record<string, string[]> = {};
for (const t of titles) (byTrack[battleMusic({ kind: 'trainer', title: t }).track] ??= []).push(t);
for (const [k, v] of Object.entries(byTrack)) console.log(`  ${k.padEnd(18)} ← ${v.join(', ')}`);

console.log(`곡 ${Object.keys(TRACKS).length}개 · 마을 ${towns.length}곳 모두 다른 곡`);
if (fail) { console.error(`✗ ${fail}건 실패`); process.exit(1); }
console.log('✓ BGM 점검 통과');
