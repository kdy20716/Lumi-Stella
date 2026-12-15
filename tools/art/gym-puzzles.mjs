// 루미나 지방 8대 체육관 초대형(10배 면적) · 고전 퍼즐 방식(수위·소코반·한붓그리기·레이저·워프) 맵 (우회 불가 · 고밀도 장식)
//   1. in_gym     (바람골 · 50x58): 통로 2칸 '바람 미로' 2구역 + 막다른 길 스위치 (첫 체육관 · 걷기만)  → gym-new.mjs
//   2. gym_harbor (물결항 · 58x68 · 10.0배): 3단계 수위 역추적(Backtracking) 부교 퍼즐
//   3. gym_maple  (단풍골 · 60x66 ·  9.9배): 울타리 미궁 + 덩굴 레버 투석기 + 4→6→8쌍 꽃봉오리 기억력
//   4. gym_forge  (쇳불   · 56x74 · 10.0배): 직접 만든 소코반 3단계(블록 2→2→3개) + 용암 횡단 레일 레버
//   5. gym_ember  (잿빛   · 62x70 ·  9.9배): 3방 한붓그리기 화산판(25/41/56칸) + 오답 추락 퀴즈
//   6. gym_lumina (빛누리 · 60x72 · 10.0배): 입구 즉각 가시 4단계 다중 광학 프리즘 레이저 회로 (교차 2빔 · 3중 코어 빔)
//   7. gym_frost  (서리   · 60x72): 큰 얼음판 하나 · 쭉 미끄러짐 + 화살표 6개 · 관장까지 길은 딱 하나 (9번) → gym-new.mjs
//   8. gym_summit (별마루 · 66x78 ·  9.9배): 3x3 9방 워프 미궁 + 5대 종합 시련(얼음동굴·한붓·회전·레이저·6음룬)

function rectGim(list, type, x0, y0, w, h, props = {}) {
  list.push([type, x0, y0 + h - 1, { w, h, ...props }]);
}
function cellGim(list, type, x, y, props = {}) {
  list.push([type, x, y, props]);
}
function spinArrow(list, x, y, dir) {
  list.push(['arrow_pad', x, y, { dir, steps: 60, spin: 1 }]);
}

/** 수조/용암 구역에서 지정된 섬/다리만 남기고 나머지 빈 칸을 투명 충돌체 pit으로 채움 */
function fillPoolPits(gimmicks, x0, y0, w, h, openRects) {
  const isOpen = (x, y) => openRects.some(([rx, ry, rw, rh]) => x >= rx && x < rx + rw && y >= ry && y < ry + rh);
  for (let y = y0; y < y0 + h; y++) {
    let runStart = -1;
    for (let x = x0; x <= x0 + w; x++) {
      const needPit = x < x0 + w && !isOpen(x, y);
      if (needPit && runStart < 0) runStart = x;
      else if (!needPit && runStart >= 0) {
        rectGim(gimmicks, 'pit', runStart, y, x - runStart, 1);
        runStart = -1;
      }
    }
  }
}

/** ASCII 회전 화살표 미로 스탬퍼: #=벽, ^=up, v=down, <=left, >=right, S=stop_tile, .=빈바닥 */
function stampSpinGrid(walls, gimmicks, x0, y0, rows) {
  const DIR = { '^': 'up', v: 'down', '<': 'left', '>': 'right' };
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const ch = row[rx];
      const x = x0 + rx, y = y0 + ry;
      if (ch === '#') walls.push([x, y, 1, 1]);
      else if (ch === 'S') cellGim(gimmicks, 'stop_tile', x, y);
      else if (DIR[ch]) spinArrow(gimmicks, x, y, DIR[ch]);
    }
  });
}

/** ASCII 소코반 스탬퍼: #=벽, $=push_block, .=block_slot, *=block+slot, @=플레이어 착지점, G=gate_bar, R=reset */
function stampSokoban(walls, gimmicks, x0, y0, rows, group, gateId, gateColor = '#f59e0b') {
  let start = [x0 + 1, y0 + 1];
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const ch = row[rx];
      const x = x0 + rx, y = y0 + ry;
      if (ch === '#') walls.push([x, y, 1, 1]);
      else if (ch === '$') cellGim(gimmicks, 'push_block', x, y, { group, gateId });
      else if (ch === '.') cellGim(gimmicks, 'block_slot', x, y, { group, gateId });
      else if (ch === '*') {
        cellGim(gimmicks, 'block_slot', x, y, { group, gateId });
        cellGim(gimmicks, 'push_block', x, y, { group, gateId });
      } else if (ch === '@') start = [x, y];
      else if (ch === 'G') rectGim(gimmicks, 'gate_bar', x, y, 1, 1, { gateId, color: gateColor });
      else if (ch === 'R') cellGim(gimmicks, 'puzzle_reset', x, y, { group });
    }
  });
  return start;
}

/** ASCII 빙판 리코셰(Ice Path / Snowpoint) 스탬퍼: #=벽, I=ice_tile, O=snowball+ice, P=pillar, .=안전눈밭 */
function stampIceGrid(walls, furn, gimmicks, x0, y0, rows) {
  rows.forEach((row, ry) => {
    for (let rx = 0; rx < row.length; rx++) {
      const ch = row[rx];
      const x = x0 + rx, y = y0 + ry;
      if (ch === '#') walls.push([x, y, 1, 1]);
      else if (ch === 'P') furn.push(['pillar', x, y]);
      else if (ch === 'I') cellGim(gimmicks, 'ice_tile', x, y);
      else if (ch === 'O') {
        cellGim(gimmicks, 'ice_tile', x, y);
        cellGim(gimmicks, 'snowball', x, y);
      }
    }
  });
}

/** 미로 ASCII('#'=벽)를 가로 벽 줄로 합쳐 찍기 */
function stampMaze(walls, x0, y0, rows) {
  rows.forEach((row, ry) => {
    let run = -1;
    for (let rx = 0; rx <= row.length; rx++) {
      const wall = row[rx] === '#';
      if (wall && run < 0) run = rx;
      else if (!wall && run >= 0) { walls.push([x0 + run, y0 + ry, rx - run, 1]); run = -1; }
    }
  });
}

/** 단풍골 1구역 덤불 미로 (x=1..58, y=45..63) — node tools/map/gym-gen.mjs maze 19 6 27 0.15, 위·아래 가운데 2칸 뚫음
 *  입구(아래 가운데) → 스위치(32,46): 72걸음 · 스위치 → 관문(29~30,45): 76걸음 (관문 바로 옆이지만 벽 너머) */
export const MAPLE_MAZE = [
  '############################..############################',
  '#........#....................#....................#.....#',
  '#........#....................#....................#.....#',
  '#######..#..####..#..#..####..#######..#######..####..#..#',
  '#.....#..#..#.....#..#..#..#........#..#.....#...........#',
  '#.....#..#..#.....#..#..#..#........#..#.....#...........#',
  '#..#..#..####..####..#..#..#######..####..#..##########..#',
  '#..#..#..#...........#..#........#........#..#...........#',
  '#..#..#..#...........#..#........#........#..#...........#',
  '####..#..#..####..####..#..####..#######..#..#..#..####..#',
  '#.....#.....#...........#..#..............#..#..#..#.....#',
  '#.....#.....#...........#..#..............#..#..#..#.....#',
  '#..#..#..####..##########..##########..#..#..#..#..#..####',
  '#..#.....#..............#.....#.....#...........#.....#..#',
  '#..#.....#..............#.....#.....#...........#.....#..#',
  '#..#######..#..#..#######..#..#..#..#############..####..#',
  '#...........#..............#.....#.......................#',
  '#...........#..............#.....#.......................#',
  '############################..############################',
];

// 1. 바람골 도장 (in_gym) · 7. 서리 도장 (gym_frost) → tools/art/gym-new.mjs
import { buildWindvaleGym, buildFrostGym } from './gym-new.mjs';
export { buildWindvaleGym };

// ══════════════════════════════════════════════════════════════════════
// 2. 물결항 도장 (gym_harbor) — 58 x 68 (3,944칸 · 기존 9.96배)
//    3단계 수위 역추적(Backtracking) 퍼즐!
//    (각 핵심 섬에는 단 하나의 스위치만 배치 → 수위를 바꾼 뒤 옛 섬들을 역주행해야 진행!)
// ══════════════════════════════════════════════════════════════════════
export function buildHarborGym() {
  const W = 58, H = 68, door = 29;
  const elevs = [[21, 3, 36, 8, 1.0]];
  const ramps = [[27, 9, 31, 10, 'N', 0, 1.0]];
  const walls = [
    [1, 3, 20, 7], [37, 3, 20, 7],
    [21, 9, 6, 1], [31, 9, 6, 1],
  ];
  const pools = [[1, 11, 56, 49, 'water']];

  const islands = [
    [23, 55, 12, 6], // I0: 남쪽 중앙 부두 (y=55..60, 로비 y=60..66과 직결)
    [3, 51, 11, 7],  // I1: 남서 섬 [초록 스위치(1) 단독!]
    [44, 51, 11, 7], // I2: 남동 섬 [파랑 스위치(2) 단독!]
    [44, 37, 11, 7], // I3: 중동남 섬 (트레이너 t2)
    [23, 39, 12, 7], // I4: 중앙남 허브 섬 (트레이너 t1)
    [3, 37, 11, 7],  // I5: 중서남 섬
    [3, 24, 11, 7],  // I6: 중서북 섬 [노랑 스위치(0) 단독!]
    [23, 25, 12, 7], // I7: 중앙 허브 섬 (트레이너 t3)
    [44, 24, 11, 7], // I8: 중동북 섬
    [44, 12, 11, 6], // I9: 북동 섬 [초록 스위치(1) 단독!]
    [3, 12, 11, 6],  // I10: 북서 섬 [파랑 스위치(2) 단독! 최종 해금]
    [23, 14, 12, 5], // I11: 상단 결전 테라스 (관장 파도 직전)
  ];

  // 역추적 그래프 (최소 5회 전역 수위 전환 0→1→2→0→1→2 필수!):
  //   1) I0(Lv0) --노랑0--> I1[초록1]
  //   2) I1(Lv1) --초록1--> I5 --초록1--> I4 --초록1--> I2[파랑2]
  //   3) I2(Lv2) --파랑2--> I3 --파랑2--> I4(역주행!) --파랑2--> I7 --파랑2--> I6[노랑0]
  //   4) I6(Lv0) --노랑0--> I7(역주행!) --노랑0--> I8 --노랑0--> I9[초록1]
  //   5) I9(Lv1) --초록1--> I11 --초록1--> I10[파랑2]
  //   6) I10(Lv2) --파랑2--> I11(역주행!) --파랑2--> 관장 파도!
  const bridges = [
    // Step 1 (Lv 0 노랑): I0 ↔ I1
    [14, 55, 9, 2, 0],
    // Step 2 (Lv 1 초록): I1 ↔ I5 ↔ I4 ↔ I2
    [7, 44, 3, 7, 1],
    [14, 41, 9, 2, 1],
    [35, 43, 9, 2, 1], // I4 ↔ I3? 아니 I2로 연결: 아래 남동 대각(I4 남쪽에서 I2로? 더 깔끔하게 I4↔I12↔I2 대신 I4→I3→I2 또는 I4에서 직접!)
    // 깔끔하게: I1(y=51..57) ↔ I5(y=37..43) [초록1], I5 ↔ I4(y=39..45) [초록1], I4 ↔ I3(y=37..43) [초록1], I3 ↔ I2(y=51..57) [초록1]!
    [48, 44, 3, 7, 1], // I3 ↔ I2 (초록1) → I2에서 파랑2 누르면 I2→I0 파랑2 또는 I2→I3(파랑2)로 돌아가야 함!
    // I2[파랑2] → 파랑2 다리로 I2(x=44..54, y=51..57) ↔ I0(x=23..34, y=55..60) [파랑2]! 그리고 I0 ↔ I4(y=39..45) [파랑2]!
    // 그러면 남쪽 입구 부두(I0)로 되돌아와 중앙 파랑 대교를 타고 북상!!
    [35, 55, 9, 2, 2], // I2 ↔ I0 (파랑2 — 남쪽 부두로 역주행!)
    [28, 46, 3, 9, 2], // I0 ↔ I4 (파랑2 — 중앙 남부 대교!)
    [28, 32, 3, 7, 2], // I4 ↔ I7 (파랑2 — 중앙 허브 대교!)
    [14, 27, 9, 2, 2], // I7 ↔ I6 (파랑2 → I6에서 노랑0!)
    // Step 4 (Lv 0 노랑): I6 ↔ I7 ↔ I8 ↔ I9
    [14, 29, 9, 2, 0], // I6 ↔ I7 (노랑0 — 중앙 허브로 역주행!)
    [35, 27, 9, 2, 0], // I7 ↔ I8 (노랑0)
    [48, 18, 3, 6, 0], // I8 ↔ I9 (노랑0 → I9에서 초록1!)
    // Step 5 (Lv 1 초록): I9 ↔ I11 ↔ I10
    [35, 15, 9, 2, 1], // I9 ↔ I11 (초록1)
    [14, 15, 9, 2, 1], // I11 ↔ I10 (초록1 → I10에서 파랑2!)
    // Step 6 (Lv 2 파랑): I10 ↔ I11 → 관장 파도!
    [14, 17, 9, 1, 2], // I10 ↔ I11 (파랑2 — 역주행!)
    [28, 11, 3, 3, 2], // I11 → 관장 파도 단상 (파랑2!)
  ];

  const rugs = [
    [22, 3, 14, 5, '#3f8fc8'],
    [22, 61, 14, 5, '#2b6b9a'],
    [4, 61, 14, 4, '#367aa8'], [40, 61, 14, 4, '#367aa8'],
    ...islands.map(([x, y, w, h]) => [x, y, w, h, '#a89270']),
  ];
  const emblems = [
    [28.5, 5.5, 2.6, '#2b78b8', '#c8f2ff'],
    [28.5, 63.5, 2.4, '#2b6b9a', '#ffd866'],
    [28.5, 28, 2.2, '#3a8ac8', '#e0f8ff'],
  ];
  const circuits = [
    [4, 63, 21, 63, '#5ce8ff'], [36, 63, 53, 63, '#5ce8ff'],
    [28, 60, 28, 65, '#facc15'], [29, 60, 29, 65, '#facc15'],
  ];

  const gimmicks = [];
  fillPoolPits(gimmicks, 1, 11, 56, 49, [
    ...islands,
    ...bridges.map(([x, y, w, h]) => [x, y, w, h]),
  ]);
  for (const [x, y, w, h, reqLevel] of bridges) {
    rectGim(gimmicks, 'water_bridge', x, y, w, h, { reqLevel });
  }

  // 각 핵심 섬에 단 1개의 스위치만 배치 → 역추적!
  cellGim(gimmicks, 'water_switch', 25, 62, { level: 0, color: '#facc15' }); // 입구 리셋(노랑 0)
  cellGim(gimmicks, 'water_switch', 7, 53, { level: 1, color: '#34d399' });  // I1: 초록(1)
  cellGim(gimmicks, 'water_switch', 50, 53, { level: 2, color: '#38bdf8' }); // I2: 파랑(2)
  cellGim(gimmicks, 'water_switch', 7, 26, { level: 0, color: '#facc15' });  // I6: 노랑(0)
  cellGim(gimmicks, 'water_switch', 50, 14, { level: 1, color: '#34d399' }); // I9: 초록(1)
  cellGim(gimmicks, 'water_switch', 7, 14, { level: 2, color: '#38bdf8' });  // I10: 파랑(2) → 파도 단상 해방!
  // 비상 복귀 워프패드 (입구 부두로 복귀해 언제든 재도전 가능)
  cellGim(gimmicks, 'warp_pad', 29, 16, { toX: 29, toY: 62, color: '#e2e8f0' });

  // 풍성한 항구 수궁 장식 (65+ 오브젝트!)
  const furn = [
    ['pillar', 22, 4], ['pillar', 35, 4], ['pillar', 22, 8], ['pillar', 35, 8],
    ['statue', 24, 4], ['statue', 33, 4], ['crystal', 23, 6], ['crystal', 34, 6],
    // 남쪽 대형 항구 로비 (y=60..66)
    ['pillar', 4, 61], ['pillar', 10, 61], ['pillar', 16, 61], ['pillar', 41, 61], ['pillar', 47, 61], ['pillar', 53, 61],
    ['statue', 20, 63], ['statue', 37, 63], ['statue', 7, 64], ['statue', 50, 64],
    ['plant', 2, 65], ['plant', 55, 65], ['plant_b', 13, 65], ['plant_b', 44, 65],
    ['lamp_floor', 2, 61], ['lamp_floor', 55, 61], ['lamp_floor', 21, 61], ['lamp_floor', 36, 61],
    ['bench', 6, 61], ['bench', 50, 61],
    // 각 섬 코너 장식 (기둥 · 수정 · 화분 · 램프)
    ['pillar', 4, 52], ['pillar', 12, 52], ['plant', 4, 56], ['crystal', 12, 56],
    ['pillar', 45, 52], ['pillar', 53, 52], ['plant', 53, 56], ['crystal', 45, 56],
    ['pillar', 4, 38], ['pillar', 12, 38], ['lamp_floor', 4, 42],
    ['pillar', 45, 38], ['pillar', 53, 38], ['lamp_floor', 53, 42],
    ['statue', 24, 40], ['statue', 33, 40], ['plant_b', 24, 44], ['plant_b', 33, 44],
    ['crystal', 24, 26], ['crystal', 33, 26], ['lamp_floor', 24, 30], ['lamp_floor', 33, 30],
    ['pillar', 4, 25], ['pillar', 12, 25], ['plant_b', 4, 29],
    ['pillar', 45, 25], ['pillar', 53, 25], ['plant_b', 53, 29],
    ['statue', 4, 13], ['crystal', 12, 13], ['statue', 53, 13], ['crystal', 45, 13],
    ['pillar', 24, 14], ['pillar', 33, 14], ['candle', 25, 17], ['candle', 32, 17],
    ['sign', 34, 62, { text: '물결항 도장 · 3단계 수위 퍼즐!\n노랑(낮음) · 초록(중간) · 파랑(높음) 밸브를 누르면 수위가 바뀌어 지나왔던 섬들을 역주행해야 새 다리가 열립니다!' }],
    ['sign', 29, 28, { text: '[중앙 수문 관제실]\n파랑 수위에서 서쪽 섬으로 건너가 노랑 밸브를 작동시킨 뒤, 다시 이곳을 거쳐 동쪽→북동→북서 순으로 수위를 완성하세요!' }],
  ];

  return {
    name: '물결항 도장', col: '#3f8fc8', W, H, door,
    floor: { kind: 'tile', color: '#9cc8e0', color2: '#c4e2f0' },
    wall: { color: '#c8e4f2', pattern: 'tile' },
    elevs, ramps, pools, walls, rugs, emblems, circuits, furn, gimmicks,
    spawns: [
      ['trainer:leader_harbor', 29, 5, { face: 'down' }],
      ['trainer:gym_harbor_t1', 31, 41, { face: 'left' }],
      ['trainer:gym_harbor_t2', 49, 40, { face: 'down' }],
      ['trainer:gym_harbor_t3', 26, 27, { face: 'right' }],
      ['trainer:gym_harbor_t4', 11, 14, { face: 'right' }],
    ],
    lights: [[29, 6], [9, 15], [49, 15], [29, 28], [9, 40], [49, 40], [29, 62]],
  };
}

// ══════════════════════════════════════════════════════════════════════
// 3. 단풍골 도장 (gym_maple) — 60 x 66 (3,960칸 · 기존 9.90배)
//    숲 미궁 + 덩굴 레버 투석기 + 3단계(4→6→8쌍) 꽃봉오리 정원 + 90+ 식물 장식
// ══════════════════════════════════════════════════════════════════════
export function buildMapleGym() {
  const W = 60, H = 66, door = 30;
  const elevs = [[23, 3, 37, 8, 1.0]];
  const ramps = [[28, 9, 32, 10, 'N', 0, 1.0]];
  const walls = [
    // 최상단 단비 단상
    [1, 3, 22, 7], [38, 3, 21, 7],
    [23, 9, 5, 1], [33, 9, 5, 1],
    // Zone 3 (y=11..23, 8쌍 황금 정원) ↔ Zone 2 구분 벽 (y=24, 중앙 문 x=28..31)
    [1, 24, 27, 1], [32, 24, 27, 1],
    // Zone 3 대칭 미로 울타리
    [14, 12, 1, 9], [45, 12, 1, 9],
    [20, 16, 6, 1], [34, 16, 6, 1],
    [7, 17, 7, 1], [46, 17, 7, 1],
    // Zone 2 (y=25..44): 서쪽 숲 미궁(1..19) · 중앙 6쌍 정원(21..38) · 동쪽 이끼 미궁(40..58)
    [1, 45, 27, 1], [32, 45, 27, 1],
    [20, 25, 1, 16], [39, 25, 1, 16],
    [21, 38, 7, 1], [32, 38, 7, 1],
    // 서쪽 숲 미궁 (x=1..19, y=25..44): 덩굴 레버 투석기(rail_switch mp_rw)로 봉인된 북서 스위치실(y=25..28)!
    [1, 39, 14, 1], [6, 34, 14, 1], [1, 29, 19, 1], // y=29 완전 차단 → x=16,y=30의 투석 화살표(altDir up)로만 넘을 수 있음!
    [10, 35, 1, 3], [14, 30, 1, 2],
    // 동쪽 이끼 미궁 (x=40..58, y=25..44): 덩굴 레버 투석기(rail_switch mp_re)로 봉인된 북동 스위치실(y=25..28)!
    [45, 39, 14, 1], [40, 34, 14, 1], [40, 29, 19, 1], // y=29 완전 차단 → x=43,y=30의 투석 화살표로만!
    [49, 35, 1, 3], [45, 30, 1, 2],
    // Zone 1 (y=45..64): 덤불 미로 → 아래 MAPLE_MAZE 로 찍음
    [1, 64, 28, 1], [31, 64, 28, 1], // 입구(30,65) 앞 2칸 통로만
  ];
  const rugs = [
    [24, 3, 12, 5, '#5fae4a'],
    [22, 12, 16, 11, '#3e8438'],
    [3, 12, 10, 11, '#4f7a38'], [47, 12, 10, 11, '#4f7a38'],
    [22, 26, 16, 11, '#4c8e3e'],
  ];
  const emblems = [
    [29.5, 5.5, 2.6, '#4a9a3a', '#ffe880'],
    [29.5, 31, 2.2, '#3e8438', '#ffb0c8'],
  ];
  const circuits = [
    [29, 25, 29, 37, '#ffd866'], [30, 25, 30, 37, '#ffd866'],
  ];

  const gimmicks = [];
  // Zone 1: 덤불 미로 (x=1..58, y=45..63) — 관문 바로 옆에 보이는 스위치(32,46)는 벽 너머라 미로를 한 바퀴 돌아야 닿음
  stampMaze(walls, 1, 45, MAPLE_MAZE.map((r, i) => (i === 0 ? r.replace('..', '##') : r)));   // 맨 위 줄 가운데는 관문 자리
  cellGim(gimmicks, 'switch_btn', 32, 46, { gateId: 'mp1', color: '#6ee060' });
  rectGim(gimmicks, 'gate_bar', 29, 45, 2, 1, { gateId: 'mp1', color: '#6ee060' });

  // Zone 2 서쪽 덩굴 레버(mp_rw) → y=29 덩굴 장벽 해제 + 투석 발판 → 북서 스위치(mp_w)
  cellGim(gimmicks, 'rail_switch', 3, 31, { railGroup: 'mp_rw', gateId: 'mp_rw', color: '#ffaa33' });
  // y=29에 게이트 구멍 뚫기 (x=16..17)
  walls.splice(walls.findIndex((w) => w[0] === 1 && w[1] === 29 && w[2] === 19), 1, [1, 29, 15, 1], [18, 29, 2, 1]);
  rectGim(gimmicks, 'gate_bar', 16, 29, 2, 1, { gateId: 'mp_rw', color: '#ffaa33' });
  cellGim(gimmicks, 'arrow_pad', 16, 30, { dir: 'down', altDir: 'up', steps: 3, railGroup: 'mp_rw' });
  cellGim(gimmicks, 'switch_btn', 3, 26, { gateId: 'mp_w', color: '#ff88b8' });
  cellGim(gimmicks, 'warp_pad', 5, 26, { toX: 25, toY: 42, color: '#ff88b8' });

  // Zone 2 동쪽 덩굴 레버(mp_re) → y=29 덩굴 장벽 해제 + 투석 발판 → 북동 스위치(mp_e)
  cellGim(gimmicks, 'rail_switch', 56, 31, { railGroup: 'mp_re', gateId: 'mp_re', color: '#48d0ff' });
  walls.splice(walls.findIndex((w) => w[0] === 40 && w[1] === 29 && w[2] === 19), 1, [40, 29, 2, 1], [44, 29, 15, 1]);
  rectGim(gimmicks, 'gate_bar', 42, 29, 2, 1, { gateId: 'mp_re', color: '#48d0ff' });
  cellGim(gimmicks, 'arrow_pad', 43, 30, { dir: 'down', altDir: 'up', steps: 3, railGroup: 'mp_re' });
  cellGim(gimmicks, 'switch_btn', 56, 26, { gateId: 'mp_e', color: '#48b8ff' });
  cellGim(gimmicks, 'warp_pad', 54, 26, { toX: 34, toY: 42, color: '#48b8ff' });

  // 중앙 6쌍 정원 입구 2중 관문
  rectGim(gimmicks, 'gate_bar', 28, 39, 4, 1, { gateId: 'mp_w', color: '#ff88b8' });
  rectGim(gimmicks, 'gate_bar', 28, 38, 4, 1, { gateId: 'mp_e', color: '#48b8ff' });

  // Zone 2 중앙 6쌍 (12장) 카드
  const z2Cards = [
    [23, 35, 'leaf_red'], [27, 35, 'sun_gold'], [32, 35, 'sakura'], [36, 35, 'violet'],
    [23, 31, 'bellflower'], [27, 31, 'emerald'], [32, 31, 'leaf_red'], [36, 31, 'sun_gold'],
    [23, 27, 'violet'], [27, 27, 'bellflower'], [32, 27, 'emerald'], [36, 27, 'sakura'],
  ];
  for (const [x, y, pairKey] of z2Cards) cellGim(gimmicks, 'pair_card', x, y, { gateId: 'mp2', pairKey });
  rectGim(gimmicks, 'gate_bar', 28, 24, 4, 1, { gateId: 'mp2', color: '#ffd452' });

  // Zone 3 북쪽 성소: 6쌍 (12장) 꽃 정원
  const z3Cards = [
    [4, 21, 'leaf_red'], [10, 21, 'sun_gold'], [4, 13, 'sakura'], [10, 13, 'violet'],
    [22, 21, 'bellflower'], [26, 21, 'emerald'],
    [26, 13, 'leaf_red'], [33, 13, 'sun_gold'],
    [49, 21, 'violet'], [55, 21, 'bellflower'], [49, 13, 'emerald'], [55, 13, 'sakura'],
  ];
  for (const [x, y, pairKey] of z3Cards) cellGim(gimmicks, 'pair_card', x, y, { gateId: 'mp3', pairKey });
  rectGim(gimmicks, 'gate_bar', 28, 11, 5, 1, { gateId: 'mp3', color: '#4ade80' });
  walls.push([1, 11, 27, 1], [33, 11, 26, 1]); // 관장 앞 복도 양옆 막기 (문 우회 금지)

  // 풍성한 식물원·단풍 숲 장식 (85+ 오브젝트!)
  const furn = [
    ['pillar', 24, 4], ['pillar', 35, 4], ['pillar', 24, 8], ['pillar', 35, 8],
    ['plant_b', 25, 4], ['plant_b', 34, 4], ['plant', 25, 8], ['plant', 34, 8],
    ['statue', 26, 4], ['statue', 33, 4],
    // Zone 2 좌/우 미궁 & 중앙 정원 장식
    ['plant', 2, 43], ['plant_b', 6, 43], ['plant', 15, 43], ['plant_b', 2, 36], ['plant', 18, 36],
    ['plant_b', 18, 31], ['lamp_floor', 8, 26], ['plant_b', 12, 26],
    ['plant', 57, 43], ['plant_b', 53, 43], ['plant', 44, 43], ['plant_b', 57, 36], ['plant', 41, 36],
    ['plant_b', 41, 31], ['lamp_floor', 51, 26], ['plant_b', 47, 26],
    ['pillar', 21, 36], ['pillar', 38, 36], ['pillar', 21, 26], ['pillar', 38, 26],
    ['lamp_floor', 25, 42], ['lamp_floor', 34, 42], ['plant_b', 22, 41], ['plant_b', 37, 41],
    // Zone 3 황금 단풍 성소 장식
    ['plant_b', 2, 22], ['plant', 2, 16], ['plant_b', 2, 12], ['plant', 12, 12],
    ['plant_b', 57, 22], ['plant', 57, 16], ['plant_b', 57, 12], ['plant', 47, 12],
    ['pillar', 16, 22], ['pillar', 43, 22], ['pillar', 16, 12], ['pillar', 43, 12],
    ['statue', 20, 22], ['statue', 39, 22], ['lamp_floor', 20, 12], ['lamp_floor', 39, 12],
    ['plant_b', 29, 21], ['plant_b', 30, 21], ['candle', 26, 11], ['candle', 33, 11],
    ['sign', 28, 64, { text: '단풍골 도장 · 덤불 미로 & 꽃봉오리 짝 맞추기!\n1구역: 덤불 미로 속 초록 스위치를 찾으면 위쪽 관문이 열려요.\n2구역: 좌·우 숲의 덩굴 레버와 스위치 → 꽃봉오리 6쌍 · 3구역: 꽃봉오리 6쌍을 맞추면 관장 단비에게 도전!' }],
    ['sign', 34, 43, { text: '[2구역 안내]\n서쪽·동쪽 미궁 깊숙한 곳의 덩굴 레버를 당겨 투석 발판을 위로 전환한 뒤, 북쪽 끝 스위치를 모두 누르세요!' }],
    ['sign', 34, 22, { text: '[3구역 · 황금 단풍 성소]\n6종류(12장) 꽃봉오리의 짝을 모두 맞추면 관장 단비의 단상이 열립니다!' }],
  ];

  return {
    name: '단풍골 도장', col: '#5fae4a', W, H, door,
    floor: { kind: 'wood', color: '#a07848' },
    wall: { color: '#d8e8c0', pattern: 'plank' },
    elevs, ramps, walls, rugs, emblems, circuits, furn, gimmicks,
    spawns: [
      ['trainer:leader_maple', 30, 5, { face: 'down' }],
      ['trainer:gym_maple_t1', 11, 53, { face: 'right' }],
      ['trainer:gym_maple_t2', 8, 31, { face: 'right' }],
      ['trainer:gym_maple_t3', 51, 31, { face: 'left' }],
      ['trainer:gym_maple_t4', 30, 18, { face: 'down' }],
    ],
    lights: [[30, 6], [10, 17], [50, 17], [30, 31], [10, 35], [50, 35], [30, 55]],
  };
}

// ══════════════════════════════════════════════════════════════════════
// 4. 쇳불 도장 (gym_forge) — 56 x 74 (4,144칸 · 기존 9.96배)
//    소코반 3단계(tools/map/gym-gen.mjs 로 만들고 풀이 검사 · 최소 10 → 12 → 14번 밀기) + 용암 횡단 레일 레버
// ══════════════════════════════════════════════════════════════════════
/** 쇳불 도장 소코반 3단계 (직접 만듦 · gym-gen.mjs solveSoko 로 풀이 검사 · 최소 10 / 12 / 14번 밀기)
 *  #=벽 · $=블록 · .=목표 · @=워프 착지점 · G=관문 · R=초기화 패드 */
export const FORGE_SOKO = {
  s1: [
    '##GGG##',
    '#     #',
    '# @$$ #',
    '#.#   #',
    '#.#   #',
    '### ###',
    '##R  ##',
    '#######',
  ], // 1구역 주조장 (블록 2)
  s_w: [
    '#########',
    '#   # # #',
    '##$   ..#',
    '# $ @## #',
    '#     # #',
    '#R##### #',
    '#########',
  ], // 3구역 서쪽 금고 (블록 2)
  s2: [
    '##GGG##',
    '# . . #',
    '#  $  #',
    '# $ $ #',
    '#  .@ #',
    '### ###',
    '##R  ##',
    '#######',
  ], // 3구역 대용광로 (블록 3 · BFS 검증 완료 6회 밀기)
};

export function buildForgeGym() {
  const W = 56, H = 74, door = 28;
  const elevs = [[21, 3, 35, 8, 1.0]];
  const ramps = [[26, 9, 30, 10, 'N', 0, 1.0]];
  const pools = [
    [2, 54, 15, 14, 'lava'], [39, 54, 15, 14, 'lava'], // Zone 1 양옆 대용암 호수
    [2, 41, 52, 4, 'lava'],                            // Zone 2 1차 용암 해자 (컨베이어로만 횡단!)
    [2, 33, 52, 4, 'lava'],                            // Zone 2 2차 용암 해자 (컨베이어로만 횡단!)
    [16, 13, 4, 14, 'lava'], [36, 13, 4, 14, 'lava'],  // Zone 3 좌/우 리프트 분리 용암
  ];
  const walls = [
    [1, 3, 20, 7], [36, 3, 19, 7],
    [21, 9, 5, 1], [31, 9, 5, 1],
    // Zone 3 ↔ Zone 2 구분 벽 (y=28, 문 x=26..29)
    [1, 28, 25, 1], [30, 28, 25, 1],
    // Zone 2 ↔ Zone 1 구분 벽 (y=51, 문 x=26..29)
    [1, 51, 25, 1], [30, 51, 25, 1],
  ];
  const rugs = [
    [22, 3, 12, 5, '#c86e34'],
    [22, 68, 12, 5, '#8c4a24'],
    [21, 53, 14, 13, '#4e423a'], // 소코반 1단계 주조장 바닥
    [22, 13, 12, 13, '#4e423a'], // 소코반 3단계 대용광로 바닥
    [3, 14, 12, 11, '#4e423a'],  // 소코반 2단계 서쪽 금고 바닥
  ];
  const emblems = [
    [27.5, 5.5, 2.6, '#b85c24', '#ffd866'],
    [27.5, 70.5, 2.3, '#8c4a24', '#ffaa33'],
  ];
  const circuits = [
    [18, 69, 37, 69, '#ff8833'],
    [41, 38, 41, 49, '#ffaa33'], [14, 30, 14, 40, '#48d0ff'],
  ];

  const gimmicks = [];
  // Zone 1 & Zone 3 용암 pit
  rectGim(gimmicks, 'pit', 2, 54, 15, 14);
  rectGim(gimmicks, 'pit', 39, 54, 15, 14);
  rectGim(gimmicks, 'pit', 16, 13, 4, 14);
  rectGim(gimmicks, 'pit', 36, 13, 4, 14);
  // Zone 2 용암 해자: 오직 2칸 폭 철교 레일(1차: x=41..42, 2차: x=13..14)만 뚫어두고 나머지 용암 pit!
  fillPoolPits(gimmicks, 2, 41, 52, 4, [[41, 41, 2, 4]]);
  fillPoolPits(gimmicks, 2, 33, 52, 4, [[13, 33, 2, 4]]);

  // ── Zone 1: 소코반 1단계 (블록 2개 · 최소 10번 밀기) + 하단 리셋/퇴장 포켓 ──
  const m4At = stampSokoban(walls, gimmicks, 24, 56, FORGE_SOKO.s1, 's1', 'sk1', '#f59e0b');
  // 1단계 입장 워프패드(외부 y=66 → 내부 @) & 비상 퇴장 워프(하단 포켓 우측 (28,62))
  cellGim(gimmicks, 'warp_pad', 28, 66, { toX: m4At[0], toY: m4At[1], color: '#f59e0b' });
  cellGim(gimmicks, 'warp_pad', 28, 62, { toX: 28, toY: 67, color: '#e2e8f0' });
  // 1단계 클리어 시 북쪽 GGG(y=56) 열림 → Zone 1 출구(y=51)도 sk1로 함께 열림!
  rectGim(gimmicks, 'gate_bar', 26, 51, 4, 1, { gateId: 'sk1', color: '#f59e0b' });
  // Zone 1 외곽에서 y=56 북쪽 방으로 걸어 우회하지 못하도록 소코반 좌우 벽을 용암 호수까지 연장!
  walls.push([17, 56, 7, 1], [31, 56, 8, 1]);

  // ── Zone 2 (y=29..50): 용암 해자 횡단 3단 컨베이어 레일 레버 (fg1 → fg2 → fg3, 우회 0%!) ──
  // 1층(y=45..50): 서쪽 끝 레버(fg1) at (10,48) → 1차 용암 해자 철교(41..42, 45) 방향 down(차단) → up(6칸 횡단!)
  cellGim(gimmicks, 'rail_switch', 10, 48, { railGroup: 'fg1', gateId: 'fg1', color: '#ffaa33' });
  cellGim(gimmicks, 'arrow_pad', 41, 45, { dir: 'down', altDir: 'up', steps: 6, railGroup: 'fg1' });
  cellGim(gimmicks, 'arrow_pad', 42, 45, { dir: 'down', altDir: 'up', steps: 6, railGroup: 'fg1' });
  rectGim(gimmicks, 'gate_bar', 41, 44, 2, 1, { gateId: 'fg1', color: '#ffaa33' });
  // 2층(y=37..40): 동쪽 끝 레버(fg2) at (49,38) → 2차 용암 해자 철교(13..14, 37) 방향 down(차단) → up(6칸 횡단!)
  cellGim(gimmicks, 'rail_switch', 49, 38, { railGroup: 'fg2', gateId: 'fg2', color: '#48d0ff' });
  cellGim(gimmicks, 'arrow_pad', 13, 37, { dir: 'down', altDir: 'up', steps: 6, railGroup: 'fg2' });
  cellGim(gimmicks, 'arrow_pad', 14, 37, { dir: 'down', altDir: 'up', steps: 6, railGroup: 'fg2' });
  rectGim(gimmicks, 'gate_bar', 13, 36, 2, 1, { gateId: 'fg2', color: '#48d0ff' });
  // 3층(y=29..32): 동쪽 끝 레버(fg3) at (49,30) → 중앙 출구 게이트 fg3(26..29, 28) 개방!
  cellGim(gimmicks, 'rail_switch', 49, 30, { railGroup: 'fg3', gateId: 'fg3', color: '#f472b6' });
  rectGim(gimmicks, 'gate_bar', 26, 28, 4, 1, { gateId: 'fg3', color: '#f472b6' });

  // ── Zone 3 (y=11..27): 서쪽 금고 소코반 2단계(블록 2개) + 중앙 대용광로 소코반 3단계(블록 3개) ──
  // 서쪽 리프트(21,25 ↔ 11,25) → 소코반 2단계 (9x7, x=4..12, y=15..21 · 최소 12번 밀기)
  cellGim(gimmicks, 'warp_pad', 21, 25, { toX: 11, toY: 25, color: '#38bdf8' });
  cellGim(gimmicks, 'warp_pad', 11, 26, { toX: 22, toY: 25, color: '#38bdf8' });
  const m3At = stampSokoban(walls, gimmicks, 4, 15, FORGE_SOKO.s_w, 's_w', 'fg_w', '#38bdf8');
  cellGim(gimmicks, 'warp_pad', 8, 24, { toX: m3At[0], toY: m3At[1], color: '#38bdf8' }); // 2단계 입장
  cellGim(gimmicks, 'warp_pad', 11, 20, { toX: 11, toY: 24, color: '#e2e8f0' });         // 2단계 퇴장 포켓
  // 동쪽 리프트(34,25 ↔ 44,25): 수석 관원(t4) 격파 후 동쪽 스위치(fg_e)
  cellGim(gimmicks, 'warp_pad', 34, 25, { toX: 44, toY: 25, color: '#facc15' });
  cellGim(gimmicks, 'warp_pad', 44, 26, { toX: 33, toY: 25, color: '#facc15' });
  cellGim(gimmicks, 'switch_btn', 47, 15, { gateId: 'fg_e', color: '#facc15' });

  // 중앙 대용광로: 소코반 3단계 (블록 3개 · 최소 14번 밀기)
  const m5At = stampSokoban(walls, gimmicks, 24, 15, FORGE_SOKO.s2, 's2', 'sk2', '#f59e0b');
  cellGim(gimmicks, 'warp_pad', 28, 25, { toX: m5At[0], toY: m5At[1], color: '#f59e0b' }); // 3단계 입장
  cellGim(gimmicks, 'warp_pad', 28, 21, { toX: 28, toY: 26, color: '#e2e8f0' });           // 3단계 비상 퇴장 포켓
  walls.push([20, 15, 4, 1], [31, 15, 5, 1]); // 우회 차단!

  // 최종 3중 관문 (fg_w, fg_e, sk2)
  rectGim(gimmicks, 'gate_bar', 26, 12, 4, 1, { gateId: 'fg_w', color: '#38bdf8' });
  rectGim(gimmicks, 'gate_bar', 26, 11, 4, 1, { gateId: 'fg_e', color: '#facc15' });
  rectGim(gimmicks, 'gate_bar', 26, 10, 4, 1, { gateId: 'sk2', color: '#f59e0b' });
  walls.push([1, 10, 25, 3], [30, 10, 25, 3]); // 관장 앞 복도 양옆 막기 (문 우회 금지)
  walls.push([1, 33, 1, 4], [54, 33, 1, 4], [1, 41, 1, 4], [54, 41, 1, 4]); // 용암 해자 양끝 벽 옆 1칸 길 막기

  // 풍성한 대장간·용광로 장식 (80+ 오브젝트!)
  const furn = [
    ['pillar', 22, 4], ['pillar', 33, 4], ['pillar', 22, 8], ['pillar', 33, 8],
    ['forge', 24, 4], ['forge', 30, 4], ['anvil', 23, 6], ['anvil', 32, 6], ['candle', 26, 4], ['candle', 29, 4],
    // 입구 로비 (y=68..72)
    ['forge', 3, 71], ['anvil', 6, 71], ['crate', 8, 71], ['barrel', 9, 71],
    ['forge', 51, 71], ['anvil', 48, 71], ['crate', 46, 71], ['barrel', 45, 71],
    ['pillar', 12, 69], ['pillar', 18, 69], ['pillar', 37, 69], ['pillar', 43, 69],
    ['statue', 22, 71], ['statue', 33, 71], ['candle', 21, 68], ['candle', 34, 68],
    ['barrel', 19, 66], ['crate', 20, 66], ['barrel', 36, 66], ['crate', 35, 66],
    ['anvil', 18, 61], ['anvil', 37, 61], ['candle', 18, 58], ['candle', 37, 58],
    ['forge', 18, 53], ['forge', 36, 53],
    // Zone 2 용광로 레일 층 장식
    ['pillar', 4, 48], ['pillar', 16, 48], ['pillar', 32, 48], ['pillar', 50, 48],
    ['candle', 8, 46], ['candle', 46, 46], ['anvil', 20, 49], ['barrel', 35, 49],
    ['pillar', 4, 39], ['pillar', 22, 39], ['pillar', 34, 39], ['pillar', 52, 39],
    ['candle', 11, 38], ['candle', 45, 38], ['crate', 30, 39], ['barrel', 31, 39],
    ['pillar', 4, 31], ['pillar', 20, 31], ['pillar', 36, 31], ['pillar', 52, 31],
    ['forge', 3, 30], ['anvil', 6, 30], ['candle', 24, 29], ['candle', 31, 29],
    // Zone 3 대용광로 장식
    ['forge', 41, 23], ['anvil', 44, 23], ['forge', 49, 23], ['barrel', 52, 23],
    ['pillar', 42, 16], ['pillar', 51, 16], ['candle', 45, 14], ['candle', 49, 14],
    ['statue', 22, 13], ['statue', 33, 13], ['candle', 20, 24], ['candle', 35, 24],
    ['pillar', 21, 13], ['pillar', 34, 13], ['barrel', 3, 25], ['crate', 4, 25],
    ['sign', 33, 70, { text: '쇳불 도장 · 강철 블록 밀기 & 용암 레일 퍼즐!\n주황 워프패드로 주조장에 들어가 모든 강철 블록을 주황 슬롯에 밀어 넣으세요(이동 키 또는 E).\n실수하면 아래 파란 초기화 패드(R)로 언제든 되돌릴 수 있습니다!' }],
    ['sign', 31, 49, { text: '[2구역 · 용암 횡단 컨베이어]\n양쪽 끝 레일 레버를 당겨야 용암 위 철교 화살표가 위쪽으로 바뀝니다!' }],
    ['sign', 31, 26, { text: '[3구역 · 대용광로 & 서쪽 금고]\n중앙 워프패드 안은 블록 3개 퍼즐! 서쪽 금고(블록 2개)·동쪽 리프트 시련과 함께 모두 풀어야 관장님께 갈 수 있어요!' }],
  ];

  return {
    name: '쇳불 도장', col: '#b8864a', W, H, door,
    floor: { kind: 'stone', color: '#8a7a6a' },
    wall: { color: '#8a7a70', pattern: 'stone' },
    elevs, ramps, pools, walls, rugs, emblems, circuits, furn, gimmicks,
    spawns: [
      ['trainer:leader_forge', 28, 5, { face: 'down' }],
      ['trainer:gym_forge_t1', 21, 63, { face: 'right' }],
      ['trainer:gym_forge_t2', 26, 47, { face: 'down' }],
      ['trainer:gym_forge_t3', 26, 38, { face: 'right' }],
      ['trainer:gym_forge_t4', 46, 19, { face: 'left' }],
    ],
    lights: [[28, 6], [8, 18], [47, 18], [28, 18], [28, 39], [28, 59], [28, 70]],
  };
}

// ══════════════════════════════════════════════════════════════════════
// 5. 잿빛 도장 (gym_ember) — 62 x 70 (4,340칸 · 기존 9.86배)
//    3방 한붓그리기 화산판(25/41/56칸) + 오답 추락 퀴즈 + 90+ 촛대/신전 장식!
// ══════════════════════════════════════════════════════════════════════
export function buildEmberGym() {
  const W = 62, H = 70, door = 31;
  const elevs = [[24, 3, 38, 8, 1.0]];
  const ramps = [[29, 9, 33, 10, 'N', 0, 1.0]];
  const walls = [
    [1, 3, 23, 7], [39, 3, 22, 7],
    [24, 9, 5, 1], [34, 9, 5, 1],
    // 서쪽 지하 용암 추락 회랑(x=2..14) 완전 격리벽
    [15, 10, 2, 59],
    // 본당 5단 구분 벽
    [17, 52, 18, 1], [41, 52, 20, 1],
    [17, 46, 18, 1], [41, 46, 20, 1],
    [17, 40, 18, 1], [41, 40, 20, 1],
    [17, 27, 18, 1], [41, 27, 20, 1],
    [17, 11, 12, 1], [34, 11, 27, 1],
    // 지하 회랑 3개 층 구분
    [1, 48, 14, 1], [1, 28, 14, 1],
  ];
  const pools = [
    [18, 54, 42, 10, 'lava'],
    [18, 29, 42, 10, 'lava'],
    [18, 13, 42, 12, 'lava'],
  ];

  const gimmicks = [];
  const openLava = [];

  // Room 1 (제1방: 5x5 = 25칸 한붓그리기)
  openLava.push([35, 61, 7, 3], [35, 53, 7, 3], [36, 56, 5, 5]);
  for (let y = 56; y <= 60; y++) for (let x = 36; x <= 40; x++) {
    cellGim(gimmicks, 'cracked_tile', x, y, { zoneId: 'r1', gateId: 'em_r1', fallX: 8, fallY: 61 });
  }
  cellGim(gimmicks, 'puzzle_reset', 35, 62, { group: 'r1' });
  rectGim(gimmicks, 'gate_bar', 35, 52, 6, 1, { gateId: 'em_r1', color: '#ff7040' });

  // 2단계 불꽃 퀴즈 (오답 밟으면 즉시 서쪽 지하 용암 우리로 추락!)
  const q1 = '물 타입에 약하고 풀 타입에 강한 속성은?\n① 얼음   ② 불꽃   ③ 바위';
  cellGim(gimmicks, 'quiz_pad', 32, 49, { gateId: 'eq1', num: 1, correct: false, q: q1, failX: 8, failY: 42, color: '#ff8a48' });
  cellGim(gimmicks, 'quiz_pad', 38, 49, { gateId: 'eq1', num: 2, correct: true, q: q1, color: '#ff8a48' });
  cellGim(gimmicks, 'quiz_pad', 44, 49, { gateId: 'eq1', num: 3, correct: false, q: q1, failX: 8, failY: 42, color: '#ff8a48' });
  rectGim(gimmicks, 'gate_bar', 35, 46, 6, 1, { gateId: 'eq1', color: '#ffaa40' });

  const q2 = '이 도장의 화산판 퍼즐에서 관문을 여는 조건은?\n① 절반만 밟기   ② 모든 칸을 정확히 한 번씩 밟기   ③ 뛰어넘기';
  cellGim(gimmicks, 'quiz_pad', 32, 43, { gateId: 'eq2', num: 1, correct: false, q: q2, failX: 8, failY: 42, color: '#ff8a48' });
  cellGim(gimmicks, 'quiz_pad', 38, 43, { gateId: 'eq2', num: 2, correct: true, q: q2, color: '#ff8a48' });
  cellGim(gimmicks, 'quiz_pad', 44, 43, { gateId: 'eq2', num: 3, correct: false, q: q2, failX: 8, failY: 42, color: '#ff8a48' });
  rectGim(gimmicks, 'gate_bar', 35, 40, 6, 1, { gateId: 'eq2', color: '#ffd448' });

  // Room 2 (제2방: 9x5 - 4기둥 = 41칸 한붓그리기)
  const r2Pillars = new Set(['35,32', '36,32', '40,32', '41,32']);
  openLava.push([35, 36, 7, 3], [35, 28, 7, 3], [34, 31, 9, 5]);
  for (let y = 31; y <= 35; y++) for (let x = 34; x <= 42; x++) {
    if (r2Pillars.has(`${x},${y}`)) walls.push([x, y, 1, 1]);
    else cellGim(gimmicks, 'cracked_tile', x, y, { zoneId: 'r2', gateId: 'em_r2', fallX: 8, fallY: 42 });
  }
  cellGim(gimmicks, 'puzzle_reset', 35, 37, { group: 'r2' });
  rectGim(gimmicks, 'gate_bar', 35, 27, 6, 1, { gateId: 'em_r2', color: '#ff7040' });

  // Room 3 (제3방: 10x6 - 4기둥 = 56칸 한붓그리기)
  const r3Pillars = new Set(['28,18', '29,18', '34,18', '35,18']);
  openLava.push([27, 22, 12, 3], [28, 12, 7, 4], [27, 16, 10, 6]);
  for (let y = 16; y <= 21; y++) for (let x = 27; x <= 36; x++) {
    if (r3Pillars.has(`${x},${y}`)) walls.push([x, y, 1, 1]);
    else cellGim(gimmicks, 'cracked_tile', x, y, { zoneId: 'r3', gateId: 'em_r3', fallX: 8, fallY: 22 });
  }
  cellGim(gimmicks, 'puzzle_reset', 28, 23, { group: 'r3' });
  rectGim(gimmicks, 'gate_bar', 29, 11, 5, 1, { gateId: 'em_r3', color: '#ffd448' });

  fillPoolPits(gimmicks, 18, 54, 42, 10, openLava);
  fillPoolPits(gimmicks, 18, 29, 42, 10, openLava);
  fillPoolPits(gimmicks, 18, 13, 42, 12, openLava);

  // 서쪽 지하 용암 회랑 복귀 워프패드 + 도전 진입 워프
  cellGim(gimmicks, 'warp_pad', 8, 52, { toX: 38, toY: 62, color: '#ff8a48' });
  cellGim(gimmicks, 'warp_pad', 8, 32, { toX: 38, toY: 37, color: '#ff8a48' });
  cellGim(gimmicks, 'warp_pad', 8, 14, { toX: 31, toY: 23, color: '#ffd448' });
  cellGim(gimmicks, 'warp_pad', 22, 66, { toX: 8, toY: 63, color: '#f97316' });
  cellGim(gimmicks, 'warp_pad', 22, 39, { toX: 8, toY: 43, color: '#f97316' });
  cellGim(gimmicks, 'warp_pad', 22, 25, { toX: 8, toY: 23, color: '#f97316' });

  const rugs = [
    [25, 3, 12, 5, '#e8642e'],
    [26, 65, 10, 4, '#9c3e24'],
    [18, 47, 42, 4, '#6e3222'], [18, 41, 42, 4, '#6e3222'],
    [35, 61, 7, 3, '#6b3a2e'], [35, 53, 7, 3, '#6b3a2e'],
    [35, 36, 7, 3, '#6b3a2e'], [35, 28, 7, 3, '#6b3a2e'],
    [27, 22, 12, 3, '#6b3a2e'], [28, 12, 7, 4, '#6b3a2e'],
    [3, 51, 10, 15, '#54261e'], [3, 31, 10, 15, '#54261e'], [3, 13, 10, 13, '#54261e'],
  ];
  const emblems = [
    [30.5, 5.5, 2.6, '#d84e24', '#ffe066'],
    [30.5, 66.5, 2.2, '#b83c1e', '#ffaa40'],
  ];
  const circuits = [
    [18, 66, 25, 66, '#ff6a33'], [36, 66, 59, 66, '#ff6a33'],
    [18, 49, 30, 49, '#ff8844'], [46, 49, 59, 49, '#ff8844'],
    [18, 43, 30, 43, '#ffaa44'], [46, 43, 59, 43, '#ffaa44'],
  ];

  // 웅장한 화산 신전 장식 (80+ 오브젝트!)
  const furn = [
    ['pillar', 25, 4], ['pillar', 36, 4], ['pillar', 25, 8], ['pillar', 36, 8],
    ['candle', 26, 4], ['candle', 35, 4], ['candle', 26, 8], ['candle', 35, 8],
    ['crystal_red', 27, 4], ['crystal_red', 34, 4], ['statue', 24, 6], ['statue', 37, 6],
    // 로비 열주 · 촛대 · 석상
    ['pillar', 19, 65], ['pillar', 24, 65], ['pillar', 37, 65], ['pillar', 43, 65], ['pillar', 49, 65], ['pillar', 55, 65],
    ['candle', 20, 68], ['candle', 25, 68], ['candle', 36, 68], ['candle', 42, 68], ['candle', 50, 68], ['candle', 58, 68],
    ['statue', 27, 65], ['statue', 34, 65], ['crystal_red', 18, 68], ['crystal_red', 59, 68],
    // 퀴즈 회랑 장식
    ['pillar', 20, 48], ['pillar', 28, 48], ['pillar', 48, 48], ['pillar', 56, 48],
    ['candle', 22, 50], ['candle', 30, 50], ['candle', 46, 50], ['candle', 54, 50],
    ['pillar', 20, 42], ['pillar', 28, 42], ['pillar', 48, 42], ['pillar', 56, 42],
    ['candle', 22, 44], ['candle', 30, 44], ['candle', 46, 44], ['candle', 54, 44],
    ['statue', 19, 50], ['statue', 58, 50], ['statue', 19, 44], ['statue', 58, 44],
    // 각 화산방 안전 발판 촛대 · 수정
    ['candle', 36, 53], ['candle', 40, 53], ['candle', 36, 36], ['candle', 40, 36],
    ['candle', 36, 28], ['candle', 40, 28], ['candle', 29, 13], ['candle', 33, 13],
    ['crystal_red', 27, 23], ['crystal_red', 38, 23],
    // 서쪽 지하 용암 회랑 장식
    ['candle', 3, 52], ['candle', 12, 52], ['candle', 3, 64], ['candle', 12, 64],
    ['pillar', 4, 55], ['pillar', 11, 55], ['pillar', 4, 61], ['pillar', 11, 61],
    ['candle', 3, 32], ['candle', 12, 32], ['candle', 3, 44], ['candle', 12, 44],
    ['pillar', 4, 35], ['pillar', 11, 35], ['pillar', 4, 41], ['pillar', 11, 41],
    ['candle', 3, 14], ['candle', 12, 14], ['candle', 3, 24], ['candle', 12, 24],
    ['statue', 4, 16], ['statue', 11, 16], ['crystal_red', 3, 20], ['crystal_red', 12, 20],
    ['sign', 34, 66, { text: '잿빛 도장 · 화산판 한붓그리기 & 불꽃 퀴즈!\n모든 화산판을 중복 없이 정확히 한 번씩만 밟아야 관문이 열립니다.\n금 간 칸을 두 번 밟거나 퀴즈 오답을 밟으면 서쪽 지하 용암 우리로 떨어집니다!' }],
    ['sign', 41, 62, { text: '[제1 화산방 · 25칸 (5×5)]\n중앙 아래(38,60)에서 시작해 모든 칸을 한 번씩 밟고 중앙 위(38,56)로 나오세요!' }],
    ['sign', 51, 49, { text: `[불꽃 1관문 · 오답 시 추락!]\n${q1}` }],
    ['sign', 51, 43, { text: `[불꽃 2관문 · 오답 시 추락!]\n${q2}` }],
    ['sign', 41, 37, { text: '[제2 화산방 · 41칸]\n좌우 화산석 기둥을 피해 모든 칸을 한 번씩 밟으세요!' }],
    ['sign', 37, 23, { text: '[제3 화산방 · 최종 56칸!]\n중앙 왼쪽 아래(31,21)에서 시작해 왼쪽→오른쪽→중앙 위(31,16)로 완성하세요!' }],
  ];

  return {
    name: '잿빛 도장', col: '#e8642e', W, H, door,
    floor: { kind: 'stone', color: '#7a5a50' },
    wall: { color: '#a87060', pattern: 'stone' },
    elevs, ramps, pools, walls, rugs, emblems, circuits, furn, gimmicks,
    spawns: [
      ['trainer:leader_ember', 31, 5, { face: 'down' }],
      ['trainer:gym_ember_t1', 5, 57, { face: 'right' }],
      ['trainer:gym_ember_t2', 11, 37, { face: 'left' }],
      ['trainer:gym_ember_t3', 26, 49, { face: 'right' }],
      ['trainer:gym_ember_t4', 5, 18, { face: 'right' }],
    ],
    lights: [[31, 6], [31, 19], [38, 33], [38, 46], [38, 58], [8, 56], [8, 37], [8, 18]],
  };
}

// ══════════════════════════════════════════════════════════════════════
// 6. 빛누리 도장 (gym_lumina) — 60 x 72 (4,320칸 · 기존 10.00배)
//    입구 즉각 가시 레이저 빔 + 4단계 다중 광학 프리즘 회로(교차 2빔 · 7연쇄 · 3중 코어) + 90+ 수정 장식
// ══════════════════════════════════════════════════════════════════════
export function buildLuminaGym() {
  const W = 60, H = 72, door = 30;
  const elevs = [[23, 3, 37, 8, 1.1]];
  const ramps = [[28, 9, 32, 10, 'N', 0, 1.1]];
  const walls = [
    [1, 3, 22, 7], [38, 3, 21, 7],
    [23, 9, 5, 1], [33, 9, 5, 1],
    [1, 54, 27, 1], [33, 54, 26, 1],
    [1, 38, 27, 1], [33, 38, 26, 1],
    [1, 22, 27, 1], [33, 22, 26, 1],
    // Hall 1 차폐벽
    [22, 60, 1, 5], [38, 56, 1, 6],
    // Hall 2 교차 광학실 차폐 기둥 (중앙 교차로만 비움!)
    [29, 41, 2, 4], [29, 49, 2, 4],
    // Hall 3 광학 격자 차폐벽
    [18, 24, 1, 10], [30, 28, 1, 9], [42, 24, 1, 10],
    // Hall 4 트리플 코어 차폐벽
    [19, 13, 1, 6], [40, 13, 1, 6],
  ];
  const rugs = [
    [24, 3, 12, 5, '#e0b830'],
    [24, 67, 12, 4, '#1d324c'],
    [4, 56, 52, 10, '#162136'],
    [4, 40, 52, 12, '#162136'],
    [4, 24, 52, 12, '#162136'],
    [4, 12, 52, 9, '#162136'],
  ];
  const emblems = [
    [29.5, 5.5, 2.6, '#d8a824', '#fff8b0'],
    [29.5, 68.5, 2.0, '#1d4c78', '#62e8ff'],
    [29.5, 46.5, 2.2, '#2a3868', '#ffd84d'],
  ];
  const circuits = [
    [5, 66, 54, 66, '#38bdf8'], [5, 57, 54, 57, '#38bdf8'],
    [5, 51, 54, 51, '#ffd84d'], [5, 42, 54, 42, '#ffd84d'],
    [5, 35, 54, 35, '#a870ff'], [5, 25, 54, 25, '#a870ff'],
    [5, 20, 54, 20, '#ff5ea8'], [5, 13, 54, 13, '#48f0ff'],
  ];

  const gimmicks = [];
  // ── Hall 1 (y=55..70, lm1): 입구 바로 위(26,66)에서 발사 → 들어오자마자 찬란한 레이저 빔이 보임! ──
  // (26,66) left → (14,66)[1:up] → (14,58)[1:right] → (30,58)[0:down] → (30,64)[0:right] → (46,64)[1:up] → (46,58)[1? no, (46,58) dst!]
  // 반사 검증:
  //   left(-1,0)+rot 0 -> (0,-1)=up! (rot=0이 정답, 초기=1)
  //   up(0,-1)+rot 1 -> (1,0)=right! (rot=1이 정답, 초기=0)
  //   right(1,0)+rot 0 -> (0,1)=down! (rot=0이 정답, 초기=1)
  //   down(0,1)+rot 0 -> (1,0)=right! (rot=0이 정답, 초기=1)
  //   right(1,0)+rot 1 -> (0,-1)=up! (rot=1이 정답, 초기=0) → (46,58) dst!
  //   (30,66) 입구 앞을 가로질러 (26,66)→(14,66) 레이저가 입장 즉시 눈앞에 보임!
  cellGim(gimmicks, 'laser_src', 26, 66, { gateId: 'lm1', dir: 'left', color: '#48f0ff' });
  cellGim(gimmicks, 'prism', 14, 66, { gateId: 'lm1', rot: 1, color: '#48f0ff' }); // 정답 0
  cellGim(gimmicks, 'prism', 14, 58, { gateId: 'lm1', rot: 0, color: '#48f0ff' }); // 정답 1
  cellGim(gimmicks, 'prism', 30, 58, { gateId: 'lm1', rot: 1, color: '#48f0ff' }); // 정답 0
  cellGim(gimmicks, 'prism', 30, 64, { gateId: 'lm1', rot: 1, color: '#48f0ff' }); // 정답 0
  cellGim(gimmicks, 'prism', 46, 64, { gateId: 'lm1', rot: 0, color: '#48f0ff' }); // 정답 1
  cellGim(gimmicks, 'laser_dst', 46, 58, { gateId: 'lm1', color: '#48f0ff' });
  rectGim(gimmicks, 'gate_bar', 28, 54, 5, 1, { gateId: 'lm1', color: '#48f0ff' });

  // ── Hall 2 (y=39..53, lm2): 중앙 X-교차 듀얼 빔 회로 (서→동 청록 빔 + 동→서 황금 빔 교차!) ──
  // 서쪽 청록 빔: (5,51) right → (14,51)[1:up] → (14,46)[1:right] → 중앙(29..30,46) 관통! → (44,46)[1:up] → (44,42)[0? up->left=0] → (36,42) dst!
  // 체크: right+1=up, up+1=right, right+1=up, up+0=left → (36,42) dst!
  cellGim(gimmicks, 'laser_src', 5, 51, { gateId: 'lm2', dir: 'right', color: '#48f0ff' });
  cellGim(gimmicks, 'prism', 14, 51, { gateId: 'lm2', rot: 0, color: '#48f0ff' }); // 정답 1
  cellGim(gimmicks, 'prism', 14, 46, { gateId: 'lm2', rot: 0, color: '#48f0ff' }); // 정답 1
  cellGim(gimmicks, 'prism', 44, 46, { gateId: 'lm2', rot: 0, color: '#48f0ff' }); // 정답 1
  cellGim(gimmicks, 'prism', 44, 42, { gateId: 'lm2', rot: 1, color: '#48f0ff' }); // 정답 0
  cellGim(gimmicks, 'laser_dst', 36, 42, { gateId: 'lm2', color: '#48f0ff' });
  // 동쪽 황금 빔: (54,51) left → (48,51)[0:up] → (48,47)[0:left] → 중앙(29..30,47) 관통! → (10,47)[0:up] → (10,42)[1:right] → (22,42) dst!
  // 체크: left+0=up, up+0=left, left+0=up, up+1=right → (22,42) dst!
  cellGim(gimmicks, 'laser_src', 54, 51, { gateId: 'lm2', dir: 'left', color: '#ffd84d' });
  cellGim(gimmicks, 'prism', 48, 51, { gateId: 'lm2', rot: 1, color: '#ffd84d' }); // 정답 0
  cellGim(gimmicks, 'prism', 48, 47, { gateId: 'lm2', rot: 1, color: '#ffd84d' }); // 정답 0
  cellGim(gimmicks, 'prism', 10, 47, { gateId: 'lm2', rot: 1, color: '#ffd84d' }); // 정답 0
  cellGim(gimmicks, 'prism', 10, 42, { gateId: 'lm2', rot: 0, color: '#ffd84d' }); // 정답 1
  cellGim(gimmicks, 'laser_dst', 22, 42, { gateId: 'lm2', color: '#ffd84d' });
  rectGim(gimmicks, 'gate_bar', 28, 38, 5, 1, { gateId: 'lm2', color: '#ffd84d' });

  // ── Hall 3 (y=23..37, lm3): 7연쇄 광학 지그재그 미로 ──
  cellGim(gimmicks, 'laser_src', 5, 26, { gateId: 'lm3', dir: 'right', color: '#a870ff' });
  cellGim(gimmicks, 'prism', 12, 26, { gateId: 'lm3', rot: 1, color: '#a870ff' }); // 0
  cellGim(gimmicks, 'prism', 12, 35, { gateId: 'lm3', rot: 1, color: '#a870ff' }); // 0
  cellGim(gimmicks, 'prism', 24, 35, { gateId: 'lm3', rot: 0, color: '#a870ff' }); // 1
  cellGim(gimmicks, 'prism', 24, 25, { gateId: 'lm3', rot: 0, color: '#a870ff' }); // 1
  cellGim(gimmicks, 'prism', 36, 25, { gateId: 'lm3', rot: 1, color: '#a870ff' }); // 0
  cellGim(gimmicks, 'prism', 36, 35, { gateId: 'lm3', rot: 1, color: '#a870ff' }); // 0
  cellGim(gimmicks, 'prism', 52, 35, { gateId: 'lm3', rot: 0, color: '#a870ff' }); // 1
  cellGim(gimmicks, 'laser_dst', 52, 25, { gateId: 'lm3', color: '#a870ff' });
  rectGim(gimmicks, 'gate_bar', 28, 22, 5, 1, { gateId: 'lm3', color: '#a870ff' });

  // ── Hall 4 (y=11..21, lm4): 최종 트리플 코어 3빔 동시 연결! ──
  cellGim(gimmicks, 'laser_src', 4, 20, { gateId: 'lm4', dir: 'right', color: '#48f0ff' });
  cellGim(gimmicks, 'prism', 12, 20, { gateId: 'lm4', rot: 0, color: '#48f0ff' }); // 1
  cellGim(gimmicks, 'prism', 12, 13, { gateId: 'lm4', rot: 0, color: '#48f0ff' }); // 1
  cellGim(gimmicks, 'laser_dst', 17, 13, { gateId: 'lm4', color: '#48f0ff' });
  cellGim(gimmicks, 'laser_src', 22, 20, { gateId: 'lm4', dir: 'up', color: '#ffd84d' });
  cellGim(gimmicks, 'prism', 22, 14, { gateId: 'lm4', rot: 0, color: '#ffd84d' }); // 1
  cellGim(gimmicks, 'prism', 37, 14, { gateId: 'lm4', rot: 1, color: '#ffd84d' }); // 0
  cellGim(gimmicks, 'laser_dst', 37, 20, { gateId: 'lm4', color: '#ffd84d' });
  cellGim(gimmicks, 'laser_src', 55, 20, { gateId: 'lm4', dir: 'left', color: '#ff5ea8' });
  cellGim(gimmicks, 'prism', 47, 20, { gateId: 'lm4', rot: 1, color: '#ff5ea8' }); // 0
  cellGim(gimmicks, 'prism', 47, 13, { gateId: 'lm4', rot: 1, color: '#ff5ea8' }); // 0
  cellGim(gimmicks, 'laser_dst', 42, 13, { gateId: 'lm4', color: '#ff5ea8' });
  rectGim(gimmicks, 'gate_bar', 28, 11, 5, 1, { gateId: 'lm4', color: '#48f0ff' });
  walls.push([1, 11, 27, 1], [33, 11, 26, 1]); // 관장 앞 복도 양옆 막기 (문 우회 금지)

  // 화려한 사이버·네온 수정 신전 장식 (90+ 오브젝트 — 광선 경로를 절대 가리지 않는 벽가/구석 배치!)
  const furn = [
    ['crystal', 24, 4], ['crystal_red', 35, 4], ['crystal', 26, 4], ['crystal_red', 33, 4],
    ['pillar', 24, 8], ['pillar', 35, 8], ['candle', 25, 6], ['candle', 34, 6],
    // 입구 로비 네온 장식 (y=68..70)
    ['crystal', 2, 70], ['crystal_red', 5, 70], ['pillar', 9, 69], ['crystal', 13, 70], ['pillar', 18, 69], ['candle', 23, 69],
    ['candle', 36, 69], ['pillar', 41, 69], ['crystal_red', 46, 70], ['pillar', 50, 69], ['crystal', 54, 70], ['crystal_red', 57, 70],
    ['statue', 22, 68], ['statue', 37, 68],
    // Hall 1 테두리 수정·기둥 (y=55, 67 — 광선 y=58,64,66 피함!)
    ['crystal', 2, 62], ['crystal_red', 2, 56], ['crystal', 57, 62], ['crystal_red', 57, 56],
    ['pillar', 8, 56], ['pillar', 52, 56], ['candle', 20, 56], ['candle', 40, 56],
    ['crystal', 26, 56], ['crystal_red', 33, 56],
    // Hall 2 테두리 수정·기둥 (광선 y=42,46,47,51 피함!)
    ['crystal', 2, 52], ['crystal_red', 2, 44], ['crystal', 2, 40],
    ['crystal', 57, 52], ['crystal_red', 57, 44], ['crystal', 57, 40],
    ['pillar', 18, 40], ['pillar', 41, 40], ['candle', 26, 40], ['candle', 33, 40],
    ['crystal', 20, 52], ['crystal_red', 39, 52], ['statue', 26, 52], ['statue', 33, 52],
    // Hall 3 테두리 수정·기둥 (광선 y=25,26,35 피함!)
    ['crystal', 2, 36], ['crystal_red', 2, 30], ['crystal', 2, 24],
    ['crystal', 57, 36], ['crystal_red', 57, 30], ['crystal', 57, 24],
    ['pillar', 8, 36], ['pillar', 16, 36], ['pillar', 44, 36], ['pillar', 55, 36],
    ['candle', 22, 23], ['candle', 37, 23], ['crystal', 26, 23], ['crystal_red', 33, 23],
    // Hall 4 테두리 수정·기둥 (광선 y=13,14,20 피함!)
    ['crystal', 2, 21], ['crystal_red', 2, 16], ['crystal', 2, 12],
    ['crystal', 57, 21], ['crystal_red', 57, 16], ['crystal', 57, 12],
    ['pillar', 7, 12], ['pillar', 15, 12], ['pillar', 44, 12], ['pillar', 52, 12],
    ['candle', 25, 12], ['candle', 34, 12], ['statue', 24, 18], ['statue', 35, 18],
    ['sign', 34, 68, { text: '빛누리 도장 · 4단계 네온 광학 프리즘 회로!\n눈앞에서 발사되는 레이저를 바닥 프리즘(밟기 또는 E)으로 반사시켜 모든 초록 수신 크리스탈에 연결하세요!' }],
    ['sign', 34, 52, { text: '[제2 발전실 · 크로스 듀얼 빔]\n청록 빔과 황금 빔이 중앙을 교차해 반대편 수신기에 동시에 꽂히도록 프리즘을 맞추세요!' }],
    ['sign', 34, 36, { text: '[제3 격자실 · 7연쇄 광학 미로]\n차폐벽 틈을 따라 레이저를 7번 연속 꺾어 북동쪽 수신기까지 유도하세요!' }],
    ['sign', 34, 21, { text: '[제4 코어실 · 트리플 빔]\n좌·중·우 3개의 레이저를 동시에 연결해 관장 샛별의 무대를 개방하세요!' }],
  ];

  return {
    name: '빛누리 도장', col: '#e0b830', W, H, door,
    floor: { kind: 'tile', color: '#242b3d', color2: '#2e3850' },
    wall: { color: '#394662', pattern: 'diamond', accent: '#62d0ff' },
    elevs, ramps, walls, rugs, emblems, circuits, furn, gimmicks,
    spawns: [
      ['trainer:leader_lumina', 30, 5, { face: 'down' }],
      ['trainer:gym_lumina_t1', 26, 61, { face: 'down' }],
      ['trainer:gym_lumina_t2', 41, 49, { face: 'left' }],
      ['trainer:gym_lumina_t3', 48, 30, { face: 'left' }],
      ['trainer:gym_lumina_t4', 29, 17, { face: 'down' }],
    ],
    lights: [[30, 6], [12, 16], [47, 16], [30, 30], [15, 46], [45, 46], [30, 62]],
  };
}

// ══════════════════════════════════════════════════════════════════════
// 8. 별마루 도장 (gym_summit) — 66 x 78 (5,148칸 · 기존 9.90배)
//    3x3 9개 독립 방 워프 미궁 (A..O)
//    + 5대 종합 시련 (NW: 얼음 동굴 / SW: 21칸 한붓그리기 / NE: 회전 화살표 / SE: 6프리즘 레이저 / N: 6음 천공 룬)
// ══════════════════════════════════════════════════════════════════════
export function buildSummitGym() {
  const W = 66, H = 78, door = 33;
  // 3x3 완전 격리 방:
  //   Col 0: x=1..20   | Col 1: x=23..42  | Col 2: x=45..64
  //   Row 0: y=3..24   | Row 1: y=27..50  | Row 2: y=53..76
  const walls = [
    [21, 3, 2, 74], [43, 3, 2, 74],
    [1, 25, 64, 2], [1, 51, 64, 2],
    // 중앙 천문 성소 (Room C: x=23..42, y=27..50) 4중 봉인 복도
    [23, 27, 5, 11], [38, 27, 5, 11],
    [23, 38, 8, 1], [35, 38, 8, 1],
    [23, 40, 8, 1], [35, 40, 8, 1],
    [23, 42, 8, 1], [35, 42, 8, 1],
    [23, 44, 8, 1], [35, 44, 8, 1],
    // 남동 광학실 차폐벽
    [54, 59, 1, 9],
  ];
  const elevs = [[28, 28, 37, 34, 1.1]];
  const ramps = [[31, 35, 34, 36, 'N', 0, 1.1]];
  const rugs = [
    [29, 29, 8, 5, '#7d5aa8'],
    [27, 45, 12, 5, '#4c3872'],
    [27, 68, 12, 7, '#4c3872'],
    [3, 5, 16, 17, '#243c64'],   // NW 얼음동굴
    [25, 5, 16, 17, '#4c2c72'],  // N 천공 룬
    [47, 5, 16, 17, '#2d3a58'],  // NE 회전 화살표
    [3, 29, 16, 19, '#3e2d60'],  // W 노랑 워프 허브
    [47, 29, 16, 19, '#3e2d60'], // E 노랑 워프 허브
    [3, 55, 16, 19, '#5e2c34'],  // SW 한붓그리기
    [47, 55, 16, 19, '#1b2744'], // SE 광학 레이저
  ];
  const emblems = [
    [32.5, 31, 2.5, '#6a48a0', '#ffe478'],
    [32.5, 71.5, 2.4, '#4c3872', '#ffe478'],
    [10.5, 38.5, 2.2, '#483470', '#62d8ff'],
    [54.5, 38.5, 2.2, '#483470', '#ff80c8'],
    [32.5, 14, 2.3, '#5c3890', '#ffe478'],
  ];
  const circuits = [
    [24, 71, 41, 71, '#e0c870'], [32, 60, 32, 75, '#e0c870'],
    [3, 38, 18, 38, '#48c8ff'], [47, 38, 62, 38, '#ff80c8'],
    [47, 64, 62, 64, '#ffd84d'],
  ];

  const gimmicks = [];

  // 9개 방 전체에 웅장한 천문 성소 장식 (110+ 오브젝트!)
  const furn = [
    // 중앙 천문 성소(C)
    ['crystal', 29, 29], ['crystal', 36, 29], ['crystal_red', 29, 34], ['crystal_red', 36, 34],
    ['candle', 30, 29], ['candle', 35, 29], ['statue', 29, 32], ['statue', 36, 32],
    ['pillar', 25, 46], ['pillar', 40, 46], ['candle', 25, 49], ['candle', 40, 49],
    ['crystal', 28, 49], ['crystal_red', 37, 49],
    // 남중 입구 로비(S)
    ['pillar', 25, 74], ['pillar', 40, 74], ['pillar', 25, 68], ['pillar', 40, 68], ['pillar', 25, 60], ['pillar', 40, 60],
    ['candle', 28, 74], ['candle', 37, 74], ['candle', 28, 64], ['candle', 37, 64],
    ['crystal', 24, 72], ['crystal_red', 41, 72], ['crystal', 24, 56], ['crystal_red', 41, 56],
    ['statue', 28, 56], ['statue', 37, 56], ['lamp_floor', 24, 65], ['lamp_floor', 41, 65],
    // 서쪽 허브(W)
    ['pillar', 7, 32], ['pillar', 14, 32], ['pillar', 7, 44], ['pillar', 14, 44],
    ['crystal', 2, 38], ['crystal_red', 19, 38], ['candle', 10, 30], ['candle', 10, 47],
    ['statue', 7, 38], ['statue', 14, 38],
    // 동쪽 허브(E)
    ['pillar', 51, 32], ['pillar', 58, 32], ['pillar', 51, 44], ['pillar', 58, 44],
    ['crystal_red', 46, 38], ['crystal', 63, 38], ['candle', 55, 30], ['candle', 55, 47],
    ['statue', 51, 38], ['statue', 58, 38],
    // 북서 얼음동굴(NW)
    ['crystal', 2, 5], ['crystal', 19, 5], ['crystal', 2, 22], ['crystal', 19, 22],
    ['statue', 7, 5], ['statue', 15, 5], ['candle', 9, 21], ['candle', 15, 21],
    // 북쪽 천공 룬 방(N)
    ['pillar', 25, 6], ['pillar', 40, 6], ['pillar', 25, 19], ['pillar', 40, 19],
    ['crystal', 24, 10], ['crystal_red', 41, 10], ['crystal', 24, 16], ['crystal_red', 41, 16],
    ['candle', 29, 6], ['candle', 36, 6], ['statue', 29, 20], ['statue', 36, 20],
    // 북동 회전 화살표 방(NE)
    ['pillar', 46, 5], ['pillar', 63, 5], ['pillar', 46, 20], ['pillar', 63, 20],
    ['candle', 51, 5], ['candle', 59, 5], ['crystal', 46, 23], ['crystal_red', 63, 23],
    // 남서 한붓그리기 방(SW)
    ['candle', 3, 54], ['candle', 19, 54], ['candle', 3, 73], ['candle', 19, 73],
    ['pillar', 3, 68], ['pillar', 19, 68], ['statue', 11, 55], ['crystal_red', 10, 73],
    // 남동 광학 성좌 방(SE)
    ['crystal', 46, 55], ['crystal_red', 63, 55], ['crystal', 46, 74], ['crystal_red', 63, 74],
    ['pillar', 46, 62], ['pillar', 63, 62], ['candle', 55, 55], ['candle', 55, 74],
    ['sign', 36, 72, { text: '별마루 도장 · 3×3 9방 워프 미궁 & 5대 종합 시련!\n9개의 독립된 방을 워프패드로 탐험하며 남서(한붓)·북서(얼음동굴)·북쪽(6음 룬)·북동(회전 화살표)·남동(광학 레이저) 시련을 모두 정복하세요!' }],
    ['sign', 27, 46, { text: '[중앙 성소 · 관장 천문의 방]\n청록(NW)·보라(N)·분홍(NE)·황금(SE) 4개 별빛 봉인을 모두 해제해야 관장 천문에게 다가갈 수 있습니다!' }],
    ['sign', 14, 68, { text: '[남서 시련 · 21칸 한붓그리기]\n7×3 화산판을 왼쪽 아래(9,64)에서 시작해 중복 없이 모두 밟고 오른쪽 위(11,62)로 나와 북서 얼음동굴 워프를 여세요!' }],
    ['sign', 12, 22, { text: '[북서 시련 · 얼음 동굴]\n얼음 위에서는 기둥이나 벽에 부딪힐 때까지 쭉 미끄러져요. 출구까지 길은 하나! 북쪽 청록 봉인(sm_nw)을 여세요.' }],
    ['sign', 38, 20, { text: '[북쪽 시련 · 천공 6음 룬]\n노란 시범 제단(E)으로 6음 선율을 듣고 4색 룬을 순서대로 밟아 보라 봉인(sm_n)을 여세요!' }],
    ['sign', 58, 21, { text: '[북동 시련 · 회전 화살표]\n중앙 화살표 입구로 들어가 연쇄 회전 끝에 북쪽 분홍 봉인(sm_ne)을 여세요!' }],
    ['sign', 58, 73, { text: '[남동 시련 · 광학 성좌]\n4개 프리즘을 돌려 초록 수신 크리스탈에 빛을 연결해 황금 봉인(sm_se)을 여세요!' }],
  ];

  // ── 9방 텔레포터 네트워크 (비자명 장거리 루프!) ──
  // 방별 4코너 패드: 각 워프는 먼 방으로 날아가며, 4개의 별빛 봉인(NW, N, NE, SE)을 모두 찾아 해제해야 중앙 성소(C) 4중 관문이 열림!
  const warp = (x1, y1, tx, ty, color) => cellGim(gimmicks, 'warp_pad', x1, y1, { toX: tx, toY: ty, color });
  // S (입구 로비): 패드 A(33,61) → W 방(4,47) [첫 워프]
  warp(33, 61, 4, 47, '#48c8ff');
  warp(4, 48, 33, 63, '#e2e8f0'); // W → S 복귀
  // W 방 (4코너):
  warp(4, 30, 48, 72, '#ffd848');  // W(NW) → SE 광학방 (장거리 대각선!)
  warp(17, 30, 26, 21, '#b874ff'); // W(NE) → N 룬 방
  warp(17, 47, 17, 72, '#ff6ba8'); // W(SE) → SW 한붓그리기 방
  // SW 방 (한붓그리기 21칸 7x3 클리어해야 북서쪽 워프패드(5,56)가 해방되어 NW 얼음동굴로 진입!):
  warp(17, 73, 16, 47, '#ff6ba8'); // SW → W 복귀
  warp(5, 56, 4, 21, '#48c8ff');   // SW(한붓그리기 출구!) → NW 얼음동굴!
  warp(17, 56, 48, 47, '#4ade80'); // SW → E 허브
  // NW 방 (얼음 동굴! 완료 후 스위치 sm_nw + 출구 워프):
  warp(4, 22, 6, 58, '#48c8ff');   // NW → SW 복귀
  warp(17, 6, 39, 21, '#4ade80');  // NW(얼음동굴 출구!) → N 룬 방!
  // N 방 (6음 천공 룬):
  warp(26, 22, 16, 30, '#b874ff'); // N → W 복귀
  warp(39, 22, 48, 21, '#ff6ba8'); // N → NE 회전 화살표 방
  warp(39, 6, 48, 30, '#48c8ff');  // N → E 허브
  // NE 방 (회전 화살표 방 → 스위치 sm_ne):
  warp(48, 22, 38, 21, '#ff6ba8'); // NE → N 복귀
  warp(61, 22, 61, 30, '#48c8ff'); // NE → E 허브
  // SE 방 (6프리즘 광학 방 → 스위치 sm_se):
  warp(48, 73, 5, 30, '#ffd848');  // SE → W 복귀
  warp(61, 56, 61, 47, '#4ade80'); // SE → E 허브
  // E 방 (동쪽 최종 허브 — 보라 워프패드 M으로 중앙 성소 C 진입!):
  warp(61, 31, 60, 22, '#48c8ff'); // E → NE
  warp(61, 48, 60, 56, '#4ade80'); // E → SE
  warp(48, 31, 38, 6, '#ffd848');  // E → N
  warp(55, 38, 33, 47, '#b874ff'); // ★ 패드 M: E → 중앙 천문 성소(C)!
  warp(33, 49, 33, 64, '#e2e8f0'); // C → S 로비 복귀

  // ── 시련 1 (Room SW): 21칸 (7x3) 한붓그리기 화산판 (게이트 sm_sw → NW 워프 해방!) ──
  // x=7..13, y=62..64 (7x3 = 21칸, (10,64) 시작 → (10,62) 종료: 짝수(10+64=74)→짝수(10+62=72) 완벽 해밀턴 경로!)
  walls.push([1, 60, 8, 1], [12, 60, 9, 1]); // 북쪽 NW 워프 구역(y=53..59) 격리!
  walls.push([1, 62, 6, 3], [14, 62, 7, 3]); // 7x3 화산판 좌우 벽으로 완전 밀봉 (우회 0%!)
  for (let y = 62; y <= 64; y++) for (let x = 7; x <= 13; x++) {
    cellGim(gimmicks, 'cracked_tile', x, y, { zoneId: 'sm_sw', gateId: 'sm_sw', fallX: 10, fallY: 68 });
  }
  cellGim(gimmicks, 'puzzle_reset', 6, 67, { group: 'sm_sw' });
  rectGim(gimmicks, 'gate_bar', 9, 60, 3, 1, { gateId: 'sm_sw', color: '#ff6ba8' });

  // ── 시련 2 (Room NW): 얼음 동굴 (x=4..15, y=9..18) — 입구(5,18) → 출구(12,9) → 스위치 sm_nw ──
  //   얼음 위에서는 얼음 기둥이나 벽에 부딪힐 때까지 쭉 미끄러짐 · 출구까지 길은 딱 하나 (최소 9번) · 갇힘 0 · 고리 0
  //   판: tools/map/gym-gen.mjs solveIce 로 검사 (SUMMIT_ICE)
  walls.push([1, 9, 3, 10], [16, 9, 5, 10]); // 좌우 우회 완전 차단!
  stampIceGrid(walls, furn, gimmicks, 4, 9, [
    '########.###', // y=9: 출구 (x=12)
    '#IIIPIIIIII#',
    '#IIIIIIIIII#',
    '#IPIIIIPIII#',
    '#IIIIIIIPPP#',
    '#IIIIIPIIPI#',
    '#PIIPIIIIIP#',
    '#IIIIIIIIII#',
    '#IIIPIIIIII#',
    '#.##########', // y=18: 입구 (x=5)
  ]);
  cellGim(gimmicks, 'switch_btn', 12, 6, { gateId: 'sm_nw', color: '#48c8ff' });

  // ── 시련 3 (Room N): 6음 천공 별빛 룬 Simon Says (1,3,0,2,3,1) → 보라 봉인(sm_n) ──
  cellGim(gimmicks, 'rune_demo', 33, 18, { gateId: 'sm_n', seq: '1,3,0,2,3,1', color: '#ffe478' });
  cellGim(gimmicks, 'rune_pad', 27, 13, { gateId: 'sm_n', runeIdx: 0, seq: '1,3,0,2,3,1', color: '#ff5e78' });
  cellGim(gimmicks, 'rune_pad', 31, 11, { gateId: 'sm_n', runeIdx: 1, seq: '1,3,0,2,3,1', color: '#48c8ff' });
  cellGim(gimmicks, 'rune_pad', 35, 11, { gateId: 'sm_n', runeIdx: 2, seq: '1,3,0,2,3,1', color: '#ffd848' });
  cellGim(gimmicks, 'rune_pad', 39, 13, { gateId: 'sm_n', runeIdx: 3, seq: '1,3,0,2,3,1', color: '#b874ff' });

  // ── 시련 4 (Room NE): 벽으로 막힌 회전 화살표 방 → 분홍 봉인(sm_ne) ──
  walls.push([45, 9, 4, 9], [61, 9, 4, 9]);
  stampSpinGrid(walls, gimmicks, 49, 9, [
    '#####..#####', // row 0 (y=9): 출구 (x=54..55) → 북쪽 스위치 sm_ne!
    '#S>>>S>>>>S#', // row 1 (y=10): (1,1)S → RIGHT → (5,1)S → 북쪽(54,8) 스위치 sm_ne!
    '#^<<<<<<<<v#', // row 2 (y=11)
    '#^<<<<<<<<v#', // row 3 (y=12)
    '#S<<<<<S<<v#', // row 4 (y=13): (7,4)S → (1,4)S → UP (1,1)S!
    '#v<<<<<^<<v#', // row 5 (y=14)
    '#v<<<<<^<<v#', // row 6 (y=15)
    '#v>>>>>S<<<#', // row 7 (y=16): 입구(col 5) → (7,7)S → UP (7,4)S!
    '#####^######', // row 8 (y=17): 오직 col 5(x=54) 입구!
  ]);
  cellGim(gimmicks, 'switch_btn', 54, 6, { gateId: 'sm_ne', color: '#ff6ba8' });
  cellGim(gimmicks, 'warp_pad', 56, 6, { toX: 54, toY: 20, color: '#ff6ba8' }); // NE 입구로 깔끔 복귀!

  // ── 시련 5 (Room SE): 5프리즘 광학 성좌 방 → 황금 봉인(sm_se) ──
  // (47,69) right → (51,69)[1:up] → (51,57)[1:right] → (61,57)[0:down] → (61,69)[1:left] → (56,69) dst!
  cellGim(gimmicks, 'laser_src', 47, 69, { gateId: 'sm_se', dir: 'right', color: '#ffd84d' });
  cellGim(gimmicks, 'prism', 51, 69, { gateId: 'sm_se', rot: 0, color: '#ffd84d' }); // 정답 1
  cellGim(gimmicks, 'prism', 51, 57, { gateId: 'sm_se', rot: 0, color: '#ffd84d' }); // 정답 1
  cellGim(gimmicks, 'prism', 61, 57, { gateId: 'sm_se', rot: 1, color: '#ffd84d' }); // 정답 0
  cellGim(gimmicks, 'prism', 61, 69, { gateId: 'sm_se', rot: 0, color: '#ffd84d' }); // 정답 1
  cellGim(gimmicks, 'laser_dst', 56, 69, { gateId: 'sm_se', color: '#ffd84d' });

  // ── 중앙 천문 성소 4중 봉인 관문 (sm_nw, sm_n, sm_ne, sm_se) ──
  rectGim(gimmicks, 'gate_bar', 31, 44, 4, 1, { gateId: 'sm_nw', color: '#48c8ff' });
  rectGim(gimmicks, 'gate_bar', 31, 42, 4, 1, { gateId: 'sm_n', color: '#b874ff' });
  rectGim(gimmicks, 'gate_bar', 31, 40, 4, 1, { gateId: 'sm_ne', color: '#ff6ba8' });
  rectGim(gimmicks, 'gate_bar', 31, 38, 4, 1, { gateId: 'sm_se', color: '#ffd84d' });

  return {
    name: '별마루 도장', col: '#7d5aa8', W, H, door,
    floor: { kind: 'carpet', color: '#3a3058' },
    wall: { color: '#4a4070', pattern: 'dots', accent: '#e0c870' },
    elevs, ramps, walls, rugs, emblems, circuits, furn, gimmicks,
    spawns: [
      ['trainer:leader_summit', 33, 30, { face: 'down' }],
      ['trainer:gym_summit_t1', 10, 38, { face: 'down' }],
      ['trainer:gym_summit_t2', 14, 70, { face: 'left' }],
      ['trainer:gym_summit_t3', 8, 21, { face: 'right' }],
      ['trainer:gym_summit_t4', 33, 7, { face: 'down' }],
      ['trainer:gym_summit_t5', 52, 21, { face: 'right' }],
      ['trainer:gym_summit_t6', 55, 34, { face: 'down' }],
    ],
    lights: [[33, 31], [10, 14], [33, 14], [55, 14], [10, 38], [55, 38], [10, 64], [33, 66], [55, 64]],
  };
}

/** 별마루 얼음 동굴 판 (solveIce 형식: 맨 위 G = 출구 · 맨 아래 . = 입구) — 테스트에서 검사 */
export const SUMMIT_ICE = ['#######G##', 'IIIPIIIIII', 'IIIIIIIIII', 'IPIIIIPIII', 'IIIIIIIPPP', 'IIIIIPIIPI', 'PIIPIIIIIP', 'IIIIIIIIII', 'IIIPIIIIII', '.#########'];

export const BIG_GYM_LAYOUTS = {
  harbor: buildHarborGym(),
  maple: buildMapleGym(),
  forge: buildForgeGym(),
  ember: buildEmberGym(),
  lumina: buildLuminaGym(),
  frost: buildFrostGym(),
  summit: buildSummitGym(),
};
