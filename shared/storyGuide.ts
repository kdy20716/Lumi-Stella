// 모험 수첩 (스토리 · 퀘스트 진행 가이드 & 막힌 관문 안내)
import { CHAPTERS, dexComplete, EVENTS, QUESTS, REGION_LINKS, REGION_MAPS, SPECIES, STORY_GATES, TRAINERS } from './data';
import { rivalOf, STORY } from './story';
import { FARM_TUTORIAL } from './sim/adventure';
import { townStoryProgress } from './sim/townStory';
import type { MapId, PlayerState } from './types';

/** 지도 이름에서 구간 표시 "(1/3)" 와 부제 " · 산들길" 을 뗀 짧은 이름 */
export const shortMapName = (id: string) => (REGION_MAPS[id]?.name ?? id).replace(/\s*\(\d+\/\d+\)$/, '').split(' · ')[0];

/** 지금 있는 바깥 맵 (실내면 들어온 곳) */
export function outdoorHere(me: PlayerState): string {
  const m = REGION_MAPS[me.map];
  if (m && !m.interior && m.kind !== 'room' && REGION_LINKS[me.map]) return me.map;
  if (me.ret?.map && REGION_LINKS[me.ret.map]) return me.ret.map;
  return me.map === 'home' || me.map === 'home_2f' ? 'farm' : 'town';
}

/** 지금 위치 → 목적지까지 지나는 맵 (아직 못 들어가는 마을은 피함). 같은 도로의 여러 구간은 한 번만 */
export function routeTo(me: PlayerState, target: string): string[] {
  const from = outdoorHere(me);
  if (!REGION_LINKS[from] || !REGION_LINKS[target]) return [];
  const blocked = (id: string) => {
    const g = STORY_GATES[id];
    return !!g && id !== target && (me.mode ?? 'story') === 'story' && me.badges.length < g.badges && !me.visited?.includes(id);
  };
  const prev: Record<string, string | null> = { [from]: null };
  const q = [from];
  while (q.length) {
    const x = q.shift()!;
    if (x === target) break;
    for (const y of REGION_LINKS[x] ?? []) if (!(y in prev) && !blocked(y)) { prev[y] = x; q.push(y); }
  }
  if (!(target in prev)) return [];
  const path: string[] = [];
  for (let x: string | null = target; x; x = prev[x]) path.unshift(x);
  const names: string[] = [];
  for (const id of path) { const n = shortMapName(id); if (names[names.length - 1] !== n) names.push(n); }
  return names;
}

/** 이 장의 관장 (권장 레벨 계산용) */
const STEP_BOSS: Record<string, string> = {
  ch1: 'sena', ch2: 'leader_harbor', ch3: 'leader_maple', ch4: 'leader_forge', ch5: 'leader_ember',
  ch6: 'leader_lumina', ch7_frost: 'leader_frost', ch7_summit: 'leader_summit', ch8_league: 'champion',
};
const bossLevel = (id: string) => { const t = TRAINERS[STEP_BOSS[id] ?? '']; return t ? Math.max(...t.team.map(([, l]) => l)) : undefined; };

export interface GuideStep {
  id: string;
  chapter: string;
  title: string;
  detail: string;
  targetMap: MapId;
  done: boolean;
  current: boolean;
  side?: boolean;
}

export interface StoryGuide {
  chapter: string;
  title: string;
  detail: string;
  targetMap: MapId;
  mainDone: number;
  mainTotal: number;
  steps: GuideStep[];
  /** 지금 있는 곳 (짧은 이름) */
  here: string;
  /** 목적지까지 지나는 곳 (지금 위치 포함, 같은 곳이면 1개) */
  route: string[];
  /** 이 장 관장의 가장 높은 레벨 (권장 레벨) · 내 파티 최고 레벨 */
  recLevel?: number;
  partyLevel: number;
}

export function getStoryGuide(me: PlayerState): StoryGuide {
  const f = (id: string) => !!me.flags?.includes(id);
  const b = (id: string) => !!me.badges?.includes(id);
  const d = (id: string) => !!me.defeated?.includes(id);
  const c = (id: string) => !!me.caught?.includes(id) || me.party.some((x) => x.species === id) || me.box.some((x) => x.species === id);
  const rv = rivalOf(me.look || 'm1').name;
  const dexGoal = Object.values(SPECIES).filter((sp) => sp.legend !== 'myth').length;
  const dexHave = Object.values(SPECIES).filter((sp) => sp.legend !== 'myth' && me.caught.includes(sp.id)).length;
  const tsProg = townStoryProgress(me.flags ?? []);
  const litCount = Object.keys(QUESTS.spires).filter((k) => f(`lit_${k}`)).length;
  const nextUnlitSpire = (['n', 'e', 's', 'w'] as const).find((k) => !f(`lit_${k}`));

  const mainSteps: Omit<GuideStep, 'current'>[] = [
    {
      id: 'prologue',
      chapter: '프롤로그',
      title: me.story < STORY.PHONE
        ? '별빛 마을로 달려가 엄마 만나기'
        : me.story < STORY.MEET
          ? `호수 왼쪽 가로등 아래 ${rv} 만나기`
          : me.party.length === 0
            ? '마을회관에서 파트너 루미 받기'
            : `마을회관에서 ${rv}과(와) 첫 대결`,
      detail: me.story < STORY.PHONE
        ? '별빛 농장 동쪽 길로 나가 별빛 마을 입구로 가세요.'
        : me.story < STORY.MEET
          ? '별빛 마을 호수 서쪽 가로등 아래에서 기다리는 소꿉친구에게 말을 걸어 보세요.'
          : me.party.length === 0
            ? '별빛 마을 북쪽 광장의 큰 건물(마을회관)로 들어가 오 이장님께 첫 루미를 받으세요.'
            : '마을회관에서 소꿉친구와 첫 루미 배틀을 마치면 1번 도로가 열립니다!',
      targetMap: me.story < STORY.RACE ? 'farm' : 'town',
      done: me.story >= STORY.DONE && me.party.length > 0,
    },
    {
      id: 'ch1',
      chapter: '1장 · 바람이 부는 쪽으로',
      title: !f('ch1_call') ? '1번 도로로 출발하기' : !f('ch1_windvale') ? '바람골 마을 성간단 소란 해결' : '바람골 도장 관장 세나 도전',
      detail: !f('ch1_call')
        ? '별빛 마을 동쪽 1번 도로로 나가 한별 박사님의 연락을 받으세요.'
        : !f('ch1_windvale')
          ? '1번 도로를 지나 동쪽 바람골 마을에 들어가 성간단 단원을 물리치세요.'
          : '바람골 마을 남쪽 도장에서 바람 타입 관장 세나에게 승리해 바람 배지를 얻으세요. (비전 기술 풀베기 해금)',
      targetMap: !f('ch1_call') ? 'route1' : 'windvale',
      done: b('badge_wind'),
    },
    {
      id: 'ch1_home',
      chapter: '1장 · 바람이 부는 쪽으로',
      title: !f('fly_taught')
        ? '바람 타입 루미에게 하늘날기 가르치기'
        : !f('ch1_home')
          ? '하늘날기로 집(별빛 농장)에 가기'
          : !f('farm_tut_done')
            ? `엄마에게 농사 배우기 (${FARM_TUTORIAL.filter(([k]) => f(k)).length}/${FARM_TUTORIAL.length})`
            : '농장에서 엄마와 이야기하기',
      detail: !f('fly_taught')
        ? '세나에게 받은 비전머신을 가방에서 써서 바람 타입(새 · 구름 · 나비 · 박쥐 · 바람여우) 루미에게 「하늘날기」를 가르치세요. 바람 타입 루미는 1번 · 2번 도로 풀숲에 살아요.'
        : !f('ch1_home')
          ? '휴대폰 지도에서 하늘날기로 「별빛 농장」을 누르면 집으로 날아가요. 엄마가 기다리고 있어요!'
          : !f('farm_tut_done')
            ? `남은 것: ${FARM_TUTORIAL.filter(([k]) => !f(k)).map(([, l]) => l).join(' · ')} (농장에서 도구를 손에 들고 Space)`
            : '농사 배우기를 모두 마쳤어요! 농장에서 엄마를 기다리세요.',
      targetMap: !f('fly_taught') ? 'windvale' : 'farm',
      done: f('ch1_farmdone'),
    },
    {
      id: 'ch2',
      chapter: '2장 · 항구의 그림자',
      title: !f('ch2_rival') ? `2번 도로에서 ${rv}과(와) 대결` : !f('ch2_harbor') ? '물결항 성간단 사건 해결' : '물결항 도장 관장 파도 도전',
      detail: !f('ch2_rival')
        ? '바람골 마을 동남쪽 2번 도로(갯바람길)로 나가 라이벌과 실력을 겨루세요.'
        : !f('ch2_harbor')
          ? '물결항에 도착해 부두를 점거한 성간단 단원을 막아내면 도장이 열립니다.'
          : '물결항 도장에서 물 타입 관장 파도를 이기고 물결 배지를 획득하세요.',
      targetMap: !f('ch2_rival') ? 'route2' : 'harbor',
      done: b('badge_water'),
    },
    {
      id: 'ch3',
      chapter: '3장 · 붉은 숲의 경고',
      title: !f('ch3_maple') ? '단풍골 마을 방문' : !b('badge_leaf') ? (f('maple_secret') ? '단풍골 수수께끼 관장 단비 도전' : '수수께끼 마을: 정문 없는 도장 들어가기') : '4번 도로에서 성간단 간부 월영 저지',
      detail: !f('ch3_maple')
        ? '바람골 북쪽 3번 도로를 따라 단풍골로 이동하세요.'
        : !b('badge_leaf')
          ? (f('maple_secret') ? '관원들의 수수께끼를 풀고(틀리면 승부) 풀 타입 관장 단비를 이겨 새싹 배지를 얻으세요. (바위 부수기 해금)' : '도장 문은 그림이에요! 단풍골 사람 8명의 수수께끼(?)를 모두 풀고, 도장 옆 오래된 우물의 마지막 수수께끼를 풀어 숨은 입구를 찾으세요.')
          : '단풍골 북쪽 4번 도로(자갈비탈)로 나가 성간단 제2간부 월영과 대결하세요.',
      targetMap: !b('badge_leaf') ? 'maple' : 'route4',
      done: b('badge_leaf') && f('ch3_route4'),
    },
    {
      id: 'ch4',
      chapter: '4장 · 쇳불 아래의 어둠',
      title: !f('ch4_forge') ? '쇳불 도시 도착' : !f('ch4_underground') ? '땅속 통로에서 전광 박사 저지' : '쇳불 도시 도장 관장 무쇠 도전',
      detail: !f('ch4_forge')
        ? '4번 도로 북쪽의 공업 도시 쇳불 도시로 들어가 광부 반장의 이야기를 들으세요.'
        : !f('ch4_underground')
          ? '쇳불 도시 광산 입구(땅속 통로)로 내려가 성간단 수석 연구원 전광 박사를 물리치세요.'
          : '쇳불 도시 도장에서 땅 타입 관장 무쇠를 이기고 바위 배지를 얻으세요. (암석 오르기 해금)',
      targetMap: !f('ch4_forge') ? 'forge' : !f('ch4_underground') ? 'underground' : 'forge',
      done: b('badge_earth'),
    },
    {
      id: 'ch5',
      chapter: '5장 · 노을의 약속',
      title: !f('ch5_ember') ? `잿빛 마을에서 ${rv} 만나기` : '잿빛 마을 도장 관장 화련 도전',
      detail: !f('ch5_ember')
        ? '남동쪽 화산 지대의 잿빛 마을로 향해 라이벌과 대결하세요. 하늘날기로 물결항까지 날아간 뒤 5번 도로 → 꽃구름 마을 → 6번 도로로 가면 빨라요.'
        : '잿빛 마을 도장에서 불 타입 관장 화련을 이겨 불꽃 배지를 획득하세요.',
      targetMap: 'ember',
      done: b('badge_flame'),
    },
    {
      id: 'ch6',
      chapter: '6장 · 빛누리 점거 사건',
      title: !f('ch6_lumina') ? '대도시 빛누리 시티 도착' : !f('ch6_nebula') ? '북쪽 빛누리 방송국 성간단 격퇴' : '빛누리 시티 도장 관장 샛별 도전',
      detail: !f('ch6_lumina')
        ? '대도시 빛누리 시티로 진입해 시내 소식을 확인하세요.'
        : !f('ch6_nebula')
          ? '빛누리 시티 북서쪽의 [빛누리 방송국] 앞으로 이동해 성간단 특공대와 제4간부 성운을 물리치세요.'
          : '구출된 관장 샛별과 빛누리 도장에서 대결해 샛별 배지를 얻으세요.',
      targetMap: 'lumina',
      done: b('badge_light'),
    },
    {
      id: 'ch7_frost',
      chapter: '7장 · 설원과 별마루산',
      title: !f('ch7_frost') ? `서리 마을에서 ${rv}과(와) 대결` : '서리 마을 도장 관장 설아 도전',
      detail: !f('ch7_frost')
        ? '북쪽 설원 지대의 서리 마을로 이동해 라이벌을 만나세요.'
        : '서리 마을 도장에서 얼음 퍼즐을 풀고 관장 설아에게 승리해 눈송이 배지를 얻으세요.',
      targetMap: 'frost',
      done: b('badge_normal'),
    },
    {
      id: 'ch7_summit',
      chapter: '7장 · 별마루산의 밤',
      title: !f('ch7_summit')
        ? '별마루 마을로 집결'
        : !f('ch7_cave')
          ? '별마루산 1층 돌파'
          : !f('ch7_solaris')
            ? '별마루산 정상 동굴 — 제1간부 홍염 격퇴'
            : !f('ch7_altar')
              ? '별의 제단 — 성간단 총수 흑야 결전'
              : !tsProg.allDone
                ? `별의 제단 봉인 해제 — 5개 마을 사이드 스토리 완결 (${tsProg.done.length}/${tsProg.total})`
                : '별의 제단 — 깨어난 전설의 루미 별무리 포획 (엔딩)',
      detail: !f('ch7_summit')
        ? '별마루 마을로 향해 관장 천문을 만나세요. (빛누리 사건 완료 및 눈송이 배지 필요)'
        : !f('ch7_cave')
          ? '별마루산 1층 동굴로 올라가 성간단 특공대를 돌파하세요.'
          : !f('ch7_solaris')
            ? '별마루산 3층 정상 동굴에서 제1간부 홍염을 막아내세요.'
            : !f('ch7_altar')
              ? '정상 너머 별의 제단에서 총수 흑야를 저지해 별빛을 지켜내세요!'
              : !tsProg.allDone
                ? `전설의 봉인을 열려면 5개 마을 사이드 스토리(쇳불·잿빛·바람골·꽃구름·솔방울)를 모두 완결해야 해요! 남은 마을: ${tsProg.remaining.map((t) => t.title).join(', ')}`
                : '별의 제단에 손을 얹어 깨어난 별무리(Lv.50)를 잡으세요. 잡으면 본편 엔딩이에요! (쓰러뜨려도 다시 도전할 수 있어요)',
      targetMap: !f('ch7_summit') ? 'summit' : !f('ch7_cave') ? 'coronet_1f' : !f('ch7_solaris') ? 'coronet_3f' : !tsProg.allDone ? (tsProg.remaining[0]?.id ?? 'forge') : 'altar',
      done: f('ending'),
    },
  ];

  const sideSteps: Omit<GuideStep, 'current'>[] = [
    {
      id: 'ch8_league',
      chapter: '포스트게임 · 루미 리그',
      title: !b('badge_star')
        ? '별마루 도장 관장 천문 — 8번째 별자리 배지'
        : !f('ch8_rival')
        ? `20번 도로(도전자의 길)에서 ${rv}과(와) 최종전`
        : !d('champion')
          ? '왕관 시티 루미 리그 — 사천왕 & 챔피언 하람 도전'
          : '루미 리그 챔피언 달성',
      detail: !b('badge_star')
        ? '별마루 도장에서 마지막 관장 천문을 이기고 8번째 배지를 받으세요.'
        : !f('ch8_rival')
        ? '빛누리 시티 북쪽 20번 도로를 지나 승리의 길 → 등대곶 항구에서 배를 타고 왕관 시티로 향하세요.'
        : '8개의 배지를 갖추고 왕관 시티 북쪽 [루미 리그]에서 사천왕 4인과 챔피언 하람을 꺾으세요!',
      targetMap: !b('badge_star') ? 'summit' : !f('ch8_rival') ? 'route20' : 'crown',
      done: d('champion'),
      side: true,
    },
    {
      id: 'post_rematch',
      chapter: '포스트게임 · 관장 재대결',
      title: `강해진 관장 8명과 재대결 (${new Set((me.flags ?? []).filter((x) => x.startsWith('rematch:')).map((x) => x.split(':')[1])).size}/8)`,
      detail: '엔딩 뒤 각 도장의 관장에게 말을 걸면 최종 진화 6마리(Lv.60~74)로 다시 겨룰 수 있어요. 관장마다 하루 한 번.',
      targetMap: 'windvale',
      done: new Set((me.flags ?? []).filter((x) => x.startsWith('rematch:')).map((x) => x.split(':')[1])).size >= 8,
      side: true,
    },
    {
      id: 'side_towns',
      chapter: '사이드 스토리 · 5개 마을의 전설',
      title: `5개 마을 사이드 스토리 완결 (${tsProg.done.length}/${tsProg.total})`,
      detail: tsProg.allDone
        ? '모든 마을의 이상 현상을 잠재웠어요! 별의 미궁(star_maze)과 대성전 전설 루미 봉인이 모두 열렸습니다.'
        : `쇳불(반석)·잿빛(화륜)·바람골(휘람)·꽃구름(나린)·솔방울(청엽) 5개 마을 스토리를 모두 완결하면 별의 미궁과 대성전 전설 루미에 도전할 수 있어요. 남은 마을: ${tsProg.remaining.map((t) => t.title).join(', ')}`,
      targetMap: tsProg.remaining[0]?.id ?? 'star_maze',
      done: tsProg.allDone,
      side: true,
    },
    {
      id: 'side_labyrinths',
      chapter: '챌린지 던전 · 안개 & 어둠 미로',
      title: `준전설 미림 · 닉시온 포획 (${(c('mirim') ? 1 : 0) + (c('nyxion') ? 1 : 0)}/2)`,
      detail: '안개숲(풀베기) → [안개 숲의 미로] 끝방 준전설 미림, 헤매는 동굴 1층(바위 부수기) → [어둠의 동굴 탈출 미로] 끝방 준전설 닉시온! (하이퍼볼·골드 보물 & 이로치 확률 2배)',
      targetMap: !c('mirim') ? 'eterna_forest' : 'wayward_1f',
      done: c('mirim') && c('nyxion'),
      side: true,
    },
    {
      id: 'side_stella',
      chapter: '포스트게임 · 별의 요람',
      title: !f('side_master') ? '별마루산 미로 → 시험의 방 (루미 마스터 하람)' : !c('stella') ? '별의 요람 — 전설의 루미 스텔라 포획' : '전설의 루미 스텔라 포획 완료',
      detail: !f('side_master')
        ? '5개 마을 사이드 스토리를 모두 완결한 뒤 별마루산 3층(coronet_3f)에서 암석 오르기로 숨겨진 [별마루산 미로]를 통과해 시험의 방으로 가세요.'
        : '하람에게 받은 태초볼(또는 루미볼)로 별의 요람에 잠든 Lv.60 스텔라를 만나세요!',
      targetMap: !f('side_master') ? 'star_maze' : 'stella_nest',
      done: c('stella'),
      side: true,
    },
    {
      id: 'side_flute',
      chapter: '포스트게임 · 시련의 오카리나',
      title: !dexComplete(me) ? `루미 도감 완성 (${dexHave}/${dexGoal}종)` : '별의 요람에서 시련의 오카리나 수령',
      detail: !dexComplete(me)
        ? `환상종을 제외한 ${dexGoal}종 루미를 모두 포획·진화시켜 도감을 완성한 뒤 별의 요람으로 돌아가세요. (현재 ${dexHave}/${dexGoal})`
        : '도감을 완성했습니다! 별의 요람으로 돌아가 하람에게 시련의 오카리나를 받으세요.',
      targetMap: 'stella_nest',
      done: f('side_flute'),
      side: true,
    },
    {
      id: 'side_spires',
      chapter: '포스트게임 · 네 개의 탑',
      title: `동·서·남·북 네 개의 탑 빛 켜기 (${litCount}/4)`,
      detail: '18번 도로(북), 24번 도로(동), 5번 도로(남), 25번 도로(서)의 네 탑에서 성간단 간부들에게 악보를 되찾고 꼭대기에서 오카리나를 연주하세요.',
      targetMap: nextUnlitSpire ? `spire_${nextUnlitSpire}` : 'altar',
      done: litCount >= 4,
      side: true,
    },
    {
      id: 'side_genesis',
      chapter: '최종장 · 태초의 선율',
      title: !f('side_nox') ? '별의 제단 — 총수 흑야 최종 결전' : !f('genesis_awake') ? '별의 제단에서 마지막 선율 연주' : '태초의 창조신 제네시스(Lv.150) 포획',
      detail: !f('side_nox')
        ? '네 탑의 빛이 모인 별마루산 꼭대기 [별의 제단]으로 올라가 총수 흑야를 꺾으세요.'
        : !f('genesis_awake')
          ? '별의 제단 중앙 제단에서 오카리나로 마지막 선율을 연주해 태초의 루미를 깨우세요.'
          : '체력을 절반(50%) 이하로 깎아야 루미볼을 던질 수 있습니다! (20% 이하 시 포획률 대폭 상승)',
      targetMap: 'altar',
      done: f('side_genesis'),
      side: true,
    },
    // ── 제2부 · 솔라리스 군도 10시간 대서사 32편 「공명회 vs 지배연맹 · 8개 마을 분쟁과 화해」 (Lv.60 ~ Lv.150) ──
    {
      id: 'sol_ch9',
      chapter: '제2부 9장 · 갈라진 군도, 산호항 어부 조합 회유 분쟁',
      title: !f('sol_ch9_arrive')
        ? '5번 도로 남쪽 선착장(Lv.60+) → 산호항 출항'
        : !f('sol_ch9_persuade')
          ? '탐험대 본부(in_sol_hq) — 어부 조합 설득 & 단속대 격돌'
          : !f('sol_ch9_vesper')
            ? '산호 해안길(sol_r1) — 음파 교란기 급습 & 베스퍼 격돌'
            : !b('seal_coral')
              ? '산호항 제1시련 수호자 코랄(Lv.70)'
              : '산호항 부두 복귀 — 어부 조합 화해 & 지지 확보',
      detail: !f('sol_ch9_arrive')
        ? '파티에 Lv.60 이상 루미를 데리고 물결항 동쪽 [5번 도로] 남쪽 바다 선착장에서 배를 타세요!'
        : !f('sol_ch9_persuade')
          ? '지배연맹의 제어 목걸이 회유로 산호항이 갈라졌습니다. [탐험대 본부(in_sol_hq)]로 들어가 어부 조합장님을 설득하고 단속대를 막으세요!'
          : !f('sol_ch9_vesper')
            ? '지배연맹이 일부러 어획량을 막은 음파 교란기를 동쪽 [산호 해안길(sol_r1)]에 설치했습니다! 베스퍼를 꺾고 현장을 파괴하세요.'
            : !b('seal_coral')
              ? '산호항 시련장에서 제1시련 수호자 코랄(Lv.70)을 이겨 「산호의 인장」을 받으세요.'
              : '산호항 부두로 돌아와 어부 조합과 화해하고 공명회 첫 지지를 확보하세요!',
      targetMap: !f('sol_ch9_arrive')
        ? (me.visited?.includes('sol_port') ? 'sol_port' : 'route5')
        : !f('sol_ch9_persuade')
          ? 'in_sol_hq'
          : !f('sol_ch9_vesper')
            ? 'sol_r1'
            : 'sol_port',
      done: f('sol_ch9_bloom'),
      side: true,
    },
    {
      id: 'sol_ch10',
      chapter: '제2부 10장 · 가짜 전단지와 하나비 마을 이웃 분쟁',
      title: !f('sol_ch10_sakura')
        ? '벚빛 하나비 마을 진입 — 과수원 이웃 분쟁 목격'
        : !f('sol_ch10_teahouse')
          ? '벚꽃 온천 찻집(in_sol_teahouse) — 농장주 비밀 면담'
          : !f('sol_ch10_route')
            ? '벚꽃 안개길(sol_r2) — 언론 통제반 격파 & 증거 압수'
            : !f('sol_ch10_maze')
              ? '벚꽃 환상미궁 — 개화 억제 장치 파괴 & 베스퍼 2차전'
              : !b('seal_sakura')
                ? '하나비 마을 제2시련 카에데(Lv.82)'
                : '하나비 마을 복귀 — 이웃 화해 & 성간단 문양 추적',
      detail: !f('sol_ch10_sakura')
        ? '동쪽 벚빛 하나비 마을로 이동해 가짜 찌라시 때문에 벌어진 주민 분쟁을 확인하세요.'
        : !f('sol_ch10_teahouse')
          ? '마을의 [벚꽃 온천 찻집(in_sol_teahouse)]에 들어가 현태 농장주의 양심 고백을 들으세요.'
          : !f('sol_ch10_route')
            ? '동쪽 [벚꽃 안개길(sol_r2)]에서 지배연맹 언론 통제반을 꺾고 조작 방송 테이프를 되찾으세요!'
            : !f('sol_ch10_maze')
              ? '북쪽 [벚꽃 환상미궁(sol_sakura_maze)]에서 개화 억제 장치를 부수고 보라색 별 문양의 정체를 확인하세요!'
              : '하나비 마을 제2시련 카에데(Lv.82)를 이기고 마을 화해 이벤트를 확인하세요.',
      targetMap: !f('sol_ch10_sakura')
        ? 'sol_sakura'
        : !f('sol_ch10_teahouse')
          ? 'in_sol_teahouse'
          : !f('sol_ch10_route')
            ? 'sol_r2'
            : !f('sol_ch10_maze')
              ? 'sol_sakura_maze'
              : 'sol_sakura',
      done: f('sol_ch10_bloom'),
      side: true,
    },
    {
      id: 'sol_ch11',
      chapter: '제2부 11장 · 대광장 공개 토론, 광부 파업과 성간단 비밀 장부',
      title: !f('sol_ch11_crystal')
        ? '자수정 시티 대광장 — 세레나 vs 발렌 공개 토론'
        : !f('sol_ch11_forge')
          ? '에테르 대장간(in_sol_forge) — 부상 광부들의 파업 증언'
          : !f('sol_ch11_office_clue')
            ? '지배연맹 대표 집무실(in_sol_office) — 성간단 비밀 장부 확보'
            : !f('sol_ch11_sirius')
              ? '자수정 심층광산 1F — 밀회 폭로 & 제1 실험체 알파제로(Lv.95)'
              : !b('seal_crystal')
                ? '자수정 시티 제3시련 크롬(Lv.94)'
                : !f('sol_ch11_abyss_port')
                  ? '아비스 심해항 — 지배연맹 봉쇄 돌파'
                  : '아비스항 침몰선 — PROJECT 001 비밀 기록 회수',
      detail: !f('sol_ch11_crystal')
        ? '대륙 중앙 [자수정 시티 대광장]에서 군중 앞에 선 세레나와 발렌의 공개 토론을 지켜보세요.'
        : !f('sol_ch11_forge')
          ? '볼칸의 [에테르 대장간(in_sol_forge)]으로 들어가 강제 채굴에 항의하다 다친 광부들의 증언을 들으세요.'
          : !f('sol_ch11_office_clue')
            ? '자수정 시티 남동쪽 [지배연맹 대표 집무실(in_sol_office)]에 잠입해 성간단 자금 장부를 확보하세요!'
            : !f('sol_ch11_sirius')
              ? '북쪽 [자수정 심층광산 1F]에서 발렌·크로노스의 밀회를 덮치고 제1 실험체 알파제로(Lv.95)를 저지하세요!'
              : !b('seal_crystal')
                ? '자수정 시티 시련장에서 수호자 크롬(Lv.94)에게 「자수정의 인장」을 받으세요.'
                : !f('sol_ch11_abyss_port')
                  ? '서쪽 [아비스 심해항]의 지배연맹 봉쇄선을 뚫고 아르카와 합류하세요!'
                  : '아비스항 [침몰한 고대 범선(sol_sunken_ship)]에서 성간단 「PROJECT 001」 기록을 회수하세요!',
      targetMap: !f('sol_ch11_crystal')
        ? 'sol_crystal'
        : !f('sol_ch11_forge')
          ? 'in_sol_forge'
          : !f('sol_ch11_office_clue')
            ? 'in_sol_office'
            : !f('sol_ch11_sirius')
              ? 'sol_crystal_mine_1f'
              : !b('seal_crystal')
                ? 'sol_crystal'
                : !f('sol_ch11_abyss_port')
                  ? 'sol_abyss'
                  : 'sol_sunken_ship',
      done: f('sol_ch11_abyss') && b('seal_crystal'),
      side: true,
    },
    {
      id: 'sol_ch12',
      chapter: '제2부 12장 · 식수 독점 시위, 지하 배양실과 민심 역전',
      title: !f('sol_ch12_oasis')
        ? '황금 사원 오아시스 — 우물 식수 독점 시위 목격'
        : !f('sol_ch12_museum')
          ? '고대 성좌 박물관(in_sol_museum) — 오염 수로 발원지 추적'
          : !f('sol_ch12_draco')
            ? '성간단 지하 비밀 연구실(in_sol_lab) — 제2 실험체 바이오닉스(Lv.108)'
            : !f('sol_ch12_pyramid')
              ? '태양 피라미드 유적 — 001 캡슐 이송 추격전(시리우스)'
              : !b('seal_solar')
                ? '태양신전 제4시련 라미아(Lv.108)'
                : '오아시스 광장 복귀 — 서약서 파기 & 공명회 과반 돌파!',
      detail: !f('sol_ch12_oasis')
        ? '동쪽 [황금 사원 오아시스]에서 지배연맹의 식수 독점과 강제 지지 서약 시위를 확인하세요.'
        : !f('sol_ch12_museum')
          ? '[고대 성좌 박물관(in_sol_museum)]에서 아르카와 고대 수로 석판을 대조해 오염원 위치를 찾으세요.'
          : !f('sol_ch12_draco')
            ? '태양신전 마을 남동쪽 [성간단 지하 비밀 연구실(in_sol_lab)]로 돌입해 제2 실험체 바이오닉스의 폭주를 멈추세요!'
            : !f('sol_ch12_pyramid')
              ? '동쪽 [태양 피라미드 유적(sol_sun_pyramid)]으로 도주한 크로노스를 쫓아 이송 지휘관 시리우스를 돌파하세요!'
              : '태양신전 제4시련 라미아(Lv.108)를 이기고 오아시스 광장에서 지지율 과반 역전(58%)을 확인하세요!',
      targetMap: !f('sol_ch12_oasis')
        ? 'sol_oasis'
        : !f('sol_ch12_museum')
          ? 'in_sol_museum'
          : !f('sol_ch12_draco')
            ? 'in_sol_lab'
            : !f('sol_ch12_pyramid')
              ? 'sol_sun_pyramid'
              : 'sol_oasis',
      done: f('sol_ch12_sunset'),
      side: true,
    },
    {
      id: 'sol_ch13',
      chapter: '제2부 13장 · 공포 선동, 베스퍼의 전향과 전 군도 진실 생중계',
      title: !f('sol_ch13_aurora')
        ? '오로라 빙하 마을 — 발렌의 거짓 공포 방송 & 빙하 지진'
        : !f('sol_ch13_frost')
          ? '오로라 빙하 신전 — 제3 실험체 크로노메카(Lv.122) 정지'
          : !f('sol_ch13_vesper_turn')
            ? '별빛 구름다리(sol_r8) — 베스퍼의 고백과 결별 승부'
            : !f('sol_ch13_sky')
              ? '천공 관측소 하늘나루 — 전 8개 마을 진실 생중계!'
              : !f('sol_ch13_tower')
                ? '천공의 탑 1F — 닥터 크로노스 & 실험체 3기(Lv.134)'
                : !f('sol_ch13_tower_top')
                  ? '천공의 탑 2F — 아스트랄 성채 상공 001 각성 관측'
                  : '하늘나루 제6시련 아스트라야(Lv.136)',
      detail: !f('sol_ch13_aurora')
        ? '북쪽 [오로라 빙하 마을]에서 노르드를 만나 발렌의 공포 방송과 인공 지진의 원인을 파악하세요.'
        : !f('sol_ch13_frost')
          ? '북쪽 [오로라 빙하 신전]에서 제3 실험체 크로노메카(Lv.122)를 정지시키고 제5시련 노르드(Lv.122)도 돌파하세요!'
          : !f('sol_ch13_vesper_turn')
            ? '동쪽 [별빛 구름다리(sol_r8)]에서 기다리고 있는 베스퍼와 마주해 마지막 승부와 전향의 진심을 확인하세요!'
            : !f('sol_ch13_sky')
              ? '[하늘나루(sol_sky)] 중계탑에서 베스퍼가 넘긴 증거로 솔라리스 전 8개 마을에 진실을 생중계하세요! (지지율 76%)'
              : !f('sol_ch13_tower')
                ? '북쪽 [천공의 탑 1F]에서 닥터 크로노스의 실험체 3기 최종 방어선을 돌파하세요!'
                : '천공의 탑 2F에서 아스트랄 성채 상공의 시안빛 파동을 확인하고 아스트라야에게 여섯 번째 성좌의 인장을 받으세요!',
      targetMap: !f('sol_ch13_aurora')
        ? 'sol_aurora'
        : !f('sol_ch13_frost')
          ? 'sol_aurora_shrine'
          : !f('sol_ch13_vesper_turn')
            ? 'sol_r8'
            : !f('sol_ch13_sky')
              ? 'sol_sky'
              : !f('sol_ch13_tower')
                ? 'sol_sky_tower_1f'
                : !f('sol_ch13_tower_top')
                  ? 'sol_sky_tower_2f'
                  : 'sol_sky',
      done: f('sol_ch13_tower_top') && b('seal_aurora') && b('seal_sky'),
      side: true,
    },
    {
      id: 'sol_ch14',
      chapter: '제2부 14장 · 여덟 마을 연합, 폭주하는 실험체 001과 성간단 붕괴',
      title: !f('sol_ch14_gate')
        ? '아스트랄 성채 광장 — 8개 마을 연합 총집결'
        : !f('sol_ch14_noctis')
          ? '성좌의 대전당(in_sol_citadel) — 제노 & 실험체 001(Lv.145)'
          : !f('sol_ch14_seed')
            ? '성좌의 성소 — 일곱 번째 별씨앗 개화 & 솔라리온(Lv.148)'
            : '아스트랄 성채 — 그랜드 마스터 솔라리스(Lv.150) 기념 결전',
      detail: !f('sol_ch14_gate')
        ? '아스트랄 성채(sol_citadel)로 올라와 여덟 마을 대표단·베스퍼와 합류해 발렌에게 맞서세요!'
        : !f('sol_ch14_noctis')
          ? '중앙 [성좌의 대전당(in_sol_citadel)]에서 실험체 「001」을 손에 넣은 제노를 쓰러뜨리고 001을 해방하세요! (이후 대전당에서 폭주한 001 포획 시 진명 ZENITH 개방!)'
          : !f('sol_ch14_seed')
            ? '북쪽 [성좌의 성소(sol_astral_sanctum)]에 일곱 번째 별씨앗을 심어 솔라리온(Lv.148)과 하모니아(Lv.144)의 축복을 받으세요!'
            : '아스트랄 성채로 돌아와 그랜드 마스터 솔라리스(Lv.150)와 최정상의 기념 결전을 치르세요!',
      targetMap: !f('sol_ch14_gate')
        ? 'sol_citadel'
        : !f('sol_ch14_noctis')
          ? 'in_sol_citadel'
          : !f('sol_ch14_seed')
            ? 'sol_astral_sanctum'
            : 'sol_citadel',
      done: f('sol_ch14_master'),
      side: true,
    },
    {
      id: 'sol_ch15',
      chapter: '제2부 15장 · 여덟 마을의 선택, 공존의 새벽',
      title: !f('sol_ch15_eve')
        ? '자수정 시티 중앙 대광장 — 개표 전야 여덟 마을 대표단 집결'
        : '자수정 시티 중앙 대광장 — 지지율 100% 승리 축제 & 엔딩 + 집무실 쿠키 영상',
      detail: '대륙 중앙 [자수정 시티 대광장(sol_crystal)]으로 돌아가 여덟 마을 대표단과 함께 공명회 100% 승리 축제, 하모니아의 축복, 엔딩 크레딧 & 대표 집무실 쿠키 영상("탕")을 감상하세요!',
      targetMap: 'sol_crystal',
      done: f('sol_ch15_finale'),
      side: true,
    },
  ];

  const allRaw = [...mainSteps, ...sideSteps];
  const firstUndone = allRaw.findIndex((s) => !s.done);
  const steps: GuideStep[] = allRaw.map((s, idx) => ({ ...s, current: idx === firstUndone }));
  const cur = firstUndone >= 0 ? steps[firstUndone] : steps[steps.length - 1];
  const mainDone = mainSteps.filter((s) => s.done).length;

  return {
    chapter: firstUndone < 0 ? '★ 루미 마스터 완전 정복' : cur.chapter,
    title: firstUndone < 0 ? '루미나 지방의 모든 이야기를 마쳤어요!' : cur.title,
    detail: firstUndone < 0
      ? '별빛 농장과 17개 마을 텃밭을 가꾸며 친구들과 자유롭게 모험을 즐겨 보세요. (왕관 시티 루미 리그에서 하람과 Lv.100 재대결도 가능!)'
      : cur.detail,
    targetMap: cur.targetMap,
    mainDone,
    mainTotal: mainSteps.length,
    steps,
    here: shortMapName(outdoorHere(me)),
    route: firstUndone < 0 ? [] : routeTo(me, cur.targetMap),
    recLevel: firstUndone < 0 ? undefined : bossLevel(cur.id),
    partyLevel: Math.max(0, ...me.party.map((c) => c.level)),
  };
}

/** 막힌 체육관/관문에 부딪혔을 때 스토리 대사 + 실제 선행 조건을 함께 안내 */
export function explainGate(me: PlayerState, eventId: string): string {
  const ev = EVENTS[eventId];
  const base = ev?.gate?.msg ?? '지금은 들어갈 수 없다.';
  if (!ev) return base;
  const f = (id: string) => !!me.flags?.includes(id);
  const b = (id: string) => !!me.badges?.includes(id);

  if (eventId === 'ch2_harbor') {
    if (!b('badge_wind')) return `${base} (힌트: 먼저 바람골 도장에서 바람 배지를 얻으세요!)`;
    if (!f('ch2_rival')) return `${base} (힌트: 2번 도로(갯바람길)에서 라이벌과 먼저 대결한 뒤 물결항으로 오세요!)`;
  } else if (eventId === 'ch4_underground') {
    if (!b('badge_leaf')) return `${base} (힌트: 먼저 단풍골 도장에서 새싹 배지를 얻으세요!)`;
    if (!f('ch3_route4')) return `${base} (힌트: 4번 도로(자갈비탈)에서 성간단 간부 월영과 대결한 뒤 쇳불 도시로 오세요!)`;
    if (!f('ch4_forge')) return `${base} (힌트: 쇳불 도시 입구에서 광부 반장 사건을 먼저 진행하세요!)`;
    return `${base} (힌트: 쇳불 도시 광산 입구 [땅속 통로]로 내려가 성간단을 막아내세요!)`;
  } else if (eventId === 'ch6_nebula') {
    if (!b('badge_flame')) return `${base} (힌트: 먼저 잿빛 마을 도장에서 불꽃 배지를 얻으세요!)`;
    if (!f('ch6_lumina')) return `${base} (힌트: 빛누리 시티 입구에서 방송국 점거 소식을 먼저 들으세요!)`;
    return `${base} (힌트: 빛누리 시티 북서쪽 [빛누리 방송국] 앞으로 가면 성간단 사건이 시작돼요!)`;
  } else if (eventId === 'ch7_altar') {
    if (!f('ch6_nebula')) return `${base} (힌트: 먼저 빛누리 시티 방송국 사건(6장)을 해결해야 해요!)`;
    if (!b('badge_normal')) return `${base} (힌트: 먼저 서리 마을 도장에서 눈송이 배지를 얻으세요!)`;
    return `${base} (힌트: 별마루산 동굴을 올라 꼭대기 [별의 제단]에서 총수 흑야를 저지하세요!)`;
  }
  const chTitle = CHAPTERS.chapters.find((c) => c.n === ev.chapter)?.title;
  return chTitle ? `${base} (${chTitle} 진행 필요)` : base;
}
