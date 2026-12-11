// 새 체육관 퍼즐 (바람골 1번 · 서리 7번) — gym-puzzles.mjs 에서 불러 씀
//   미로 · 화살표 판은 tools/map/gym-gen.mjs 로 만든 뒤 여기에 글자로 고정 (시드를 적어 둠 → 다시 만들 수 있음)
//   검사: node tools/map/solve-spin.mjs in_gym · node tools/map/solve-spin.mjs gym_frost --goal=30,7

/** 미로 스탬퍼: #=벽 (가로로 이어진 벽은 한 덩어리로 합쳐서 넣음) */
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

// ══════════════════════════════════════════════════════════════════════
// 1. 바람골 도장 (in_gym) — 50 x 58 · 첫 체육관이라 쉬운 '바람 미로'
//    통로 2칸짜리 미로 두 구역. 구역마다 막다른 길 끝의 바람 스위치를 밟으면 위쪽 관문이 열림
//    미끄럼 · 함정 없음 — 걷기만 하면 됨. 1구역: 스위치까지 26걸음 · 2구역: 25걸음 (막다른 길 적게)
//    미로: node tools/map/gym-gen.mjs maze 9 6 5 0.3 (1구역) · maze 9 6 12 0.12 (2구역), 입구 · 출구 2칸 뚫음
// ══════════════════════════════════════════════════════════════════════
const WIND_Z1 = [ // y=29..47 (아래 가운데 = 입구, 위 가운데 = 1구역 관문)
  '#############..#############',
  '#........#........#........#',
  '#........#........#........#',
  '#######..#..####..#######..#',
  '#.....#..#..............#..#',
  '#.....#..#..............#..#',
  '#..####..####..#..####..#..#',
  '#.....#........#........#..#',
  '#.....#........#........#..#',
  '#..#..####..#..#..#######..#',
  '#..#.....#........#........#',
  '#..#.....#........#........#',
  '#..####..#..#..#..####..#..#',
  '#........#...........#..#..#',
  '#........#...........#..#..#',
  '####..#..##########..####..#',
  '#..........................#',
  '#..........................#',
  '#############..#############',
];
const WIND_Z2 = [ // y=11..29 (맨 아래 줄 = 1구역 맨 위 줄과 같은 줄)
  '#############..#############',
  '#........#........#........#',
  '#........#........#........#',
  '#..####..#..####..#######..#',
  '#...........#.....#.....#..#',
  '#...........#.....#.....#..#',
  '#..#..#######..####..#..#..#',
  '#...........#.....#..#..#..#',
  '#...........#.....#..#..#..#',
  '#..####..#..####..#..#..#..#',
  '#........#.....#.....#..#..#',
  '#........#.....#.....#..#..#',
  '####..#..#..##########..#..#',
  '#.....#..#..#........#.....#',
  '#.....#..#..#........#.....#',
  '#..####..####..#..#######..#',
  '#.....#........#...........#',
  '#.....#........#...........#',
  '#############..#############',
];

export function buildWindvaleGym() {
  const W = 50, H = 58, door = 25;
  const walls = [
    // 관장 세나 단상 (y=3..9)
    [1, 3, 17, 7], [32, 3, 17, 7],
    [18, 9, 5, 1], [27, 9, 5, 1],
    // 미로 양옆 바깥 (x=1..10, x=39..48 · y=10..48): 우회 차단
    [1, 10, 10, 39], [39, 10, 10, 39],
    // 단상 아래 관문 줄 (가운데 x=23..26 = 2구역 관문)
    [11, 10, 12, 1], [27, 10, 12, 1],
  ];
  // 2구역 위에서 1구역 아래 순서로 찍음 (y=29 줄은 두 미로가 함께 씀 → 1구역 것으로 덮어씀)
  stampMaze(walls, 11, 11, WIND_Z2.slice(0, -1));
  stampMaze(walls, 11, 29, WIND_Z1.map((r, i) => (i === 0 ? r.replace('..', '##') : r)));   // 1구역 맨 위 줄 가운데는 관문 자리
  const elevs = [[18, 3, 31, 8, 1.0]];
  const ramps = [[23, 9, 26, 10, 'N', 0, 1.0]];
  const rugs = [
    [19, 3, 12, 5, '#2a8a8a'],
    [21, 50, 8, 6, '#236e78'],
    [10, 51, 9, 4, '#2a5f6c'], [31, 51, 9, 4, '#2a5f6c'],
  ];
  const emblems = [
    [24.5, 5.5, 2.6, '#2a8a8a', '#b8fff4'],
    [24.5, 53.5, 2.4, '#236e78', '#ffd866'],
  ];
  const circuits = [
    [2, 53, 21, 53, '#48d0c0'], [28, 53, 47, 53, '#48d0c0'],
  ];
  const gimmicks = [];
  // 1구역 스위치: 오른쪽 가운데 막다른 길 · 2구역 스위치: 왼쪽 아래 막다른 길
  gimmicks.push(['switch_btn', 30, 39, { gateId: 'wg1', color: '#38d0a8' }]);
  gimmicks.push(['switch_btn', 15, 27, { gateId: 'wg2', color: '#ffd452' }]);
  gimmicks.push(['gate_bar', 24, 29, { w: 2, h: 1, gateId: 'wg1', color: '#38d0a8' }]);
  gimmicks.push(['gate_bar', 23, 10, { w: 4, h: 1, gateId: 'wg2', color: '#ffd452' }]);

  const furn = [
    ['pillar', 19, 4], ['pillar', 30, 4], ['pillar', 19, 8], ['pillar', 30, 8],
    ['statue', 21, 4], ['statue', 28, 4], ['candle', 20, 6], ['candle', 29, 6],
    ['plant', 18, 4], ['plant', 31, 4], ['plant_b', 18, 8], ['plant_b', 31, 8],
    // 입구 로비 열주 & 정원 (y=50..56)
    ['pillar', 4, 51], ['pillar', 8, 51], ['pillar', 12, 51], ['pillar', 16, 51], ['pillar', 20, 51],
    ['pillar', 29, 51], ['pillar', 33, 51], ['pillar', 37, 51], ['pillar', 41, 51], ['pillar', 45, 51],
    ['statue', 20, 55], ['statue', 29, 55], ['statue', 10, 55], ['statue', 39, 55],
    ['lamp_floor', 2, 51], ['lamp_floor', 47, 51], ['lamp_floor', 2, 55], ['lamp_floor', 47, 55],
    ['lamp_floor', 19, 53], ['lamp_floor', 30, 53],
    ['plant_b', 6, 55], ['plant_b', 14, 55], ['plant_b', 35, 55], ['plant_b', 43, 55],
    ['plant', 3, 53], ['plant', 46, 53], ['plant', 17, 55], ['plant', 32, 55],
    ['bench', 12, 55], ['bench', 36, 55],
    // 미로 막다른 길 구석 화분 (길 찾는 표시)
    ['plant', 12, 30], ['plant_b', 37, 30], ['plant', 12, 46], ['plant_b', 37, 46],
    ['sign', 22, 54, { text: '바람골 도장 · 바람 미로\n미로 어딘가의 막다른 길 끝에 바람 스위치가 있어요. 밟으면 위쪽 관문이 열립니다!\n1구역(초록 스위치) → 2구역(노란 스위치) → 관장 세나\n길을 잃으면 휴대폰 › 지도의 [도장 입구로] 버튼을 쓰세요.' }],
  ];

  return {
    name: '바람골 도장', W, H, door, trim: '#3e5f6b',
    wall: { color: '#c8d8e0', pattern: 'stone' },
    floor: { kind: 'stone', color: '#9aa8b4' },
    decor: [['banner', 4], ['banner', 14], ['banner', 24], ['banner', 34], ['banner', 44]],
    elevs, ramps, walls, rugs, emblems, circuits, furn, gimmicks,
    spawns: [
      ['trainer:sena', 25, 5, { face: 'down' }],
      ['trainer:gym_windvale_t1', 26, 50, { face: 'left' }],
      ['trainer:gym_windvale_t2', 28, 33, { face: 'left' }],
      ['trainer:gym_windvale_t3', 32, 39, { face: 'down' }],
      ['trainer:gym_windvale_t4', 21, 15, { face: 'right' }],
      ['wp_gate', door, H - 2], ['entry', door, H - 2],
    ],
    lights: [[25, 6], [16, 16], [34, 16], [16, 24], [34, 24], [16, 36], [34, 36], [16, 44], [34, 44], [25, 54]],
  };
}

// ══════════════════════════════════════════════════════════════════════
// 7. 서리 도장 (gym_frost) — 60 x 72 · 얼음 미끄럼 퍼즐 (길은 딱 하나)
//    큰 얼음판 하나: 얼음 위에서 방향을 누르면 얼음 바위나 벽에 부딪힐 때까지 쭉 미끄러짐.
//    화살표 발판(6개)을 지나면 그 방향으로 꺾여서 계속 미끄러짐. 얼음 밖 바닥에 닿으면 멈춤.
//    입구(아래 가운데)에서 관장 쪽 출구(위 가운데)까지 가는 길은 단 하나 — 최소 9번 미끄럼.
//    잘못 가도 갇히는 곳 없음 (어디서든 입구로 돌아올 수 있음) · 끝없이 도는 고리 없음
//    판: node -e "searchIce(22, 26, 3, 7, 11, 40000, { rocks: 32, arrows: 5 })" (tools/map/gym-gen.mjs)
//    해답: 위 → 왼쪽 → 위 → 오른쪽 → 위 → 왼쪽 → 위 → 왼쪽 → 위 (판 기준 10,24 → 0,24 → 0,17 → 16,17 → 16,15 → 17,15 → 17,7 → 11,7 → 출구)
// ══════════════════════════════════════════════════════════════════════
//   #=벽 · G=관장 쪽 출구(바닥) · .=입구(바닥) · I=얼음 · P=얼음 바위 · ^v<>=화살표 발판(얼음 위)
export const FROST_ICE = [ // 판 왼쪽 위 = (19, 30)
  '##########GG##########',
  'IIIIIIIIIIIIIIIIIIIIII',
  'IIIIIIIIIIIIIIIIIIIIII',
  'IIIIIIIIIIIIIIIIPIIIII',
  'IIIIIIIIIIPIIIIIIIIIII',
  'IIIIPPIIIIIIIIIIIIIIII',
  'IIIIIPPIIvIIIIIIIPIIII',
  'IIIIIIIIIIPIIIIIIIII^I',
  'IIIIIIIIIIIIIIIIIIIIII',
  'IIIIIIIIIIIIIPIIIIIIII',
  'IIIIIIIIIPIIIIIIIIPIII',
  'IIIIIIIIIIIIIIIIIIIIII',
  'PIPIIIIIIIIIIIIIIIIIII',
  'IIIIIIIIIIIIIIIPIIIIII',
  'IIIIIIIIPIIIIIIIPIIIII',
  'IIIIII>IIIIIIIIIIIPIII',
  'PIPIPIIIIIIIIIIIIPIIII',
  'IIIIIIIIIIIIIIIIIPIIII',
  'IIPIIIIIIPIIIIIIPIIIII',
  'IIIIIIIIIII>IIPIIIIIII',
  'IIIIIIIIIIIvIIIIIIIPII',
  'IIIPIIIIIIIIIIIIIIIIII',
  'IIIIIIIIIIIIIIIIPIIIII',
  'IIIIIIIIIIPIIPIIIIIIII',
  'IIIIIIIIIIII>IIIIIIIIP',
  '##########..##########',
];
const FROST_X0 = 19, FROST_Y0 = 30;

export function buildFrostGym() {
  const W = 60, H = 72, door = 30;
  const X0 = FROST_X0, Y0 = FROST_Y0, BW = FROST_ICE[0].length, BH = FROST_ICE.length;
  const elevs = [[23, 3, 37, 8, 1.4]];
  const ramps = [[28, 9, 32, 10, 'N', 0, 1.4]];
  const walls = [
    // 관장 설아 단상
    [1, 3, 22, 7], [38, 3, 21, 7],
    [23, 9, 5, 1], [33, 9, 5, 1],
    // 단상 앞 광장(y=11..29) 양옆
    [1, 11, 7, 19], [52, 11, 7, 19],
    // 얼음판 양옆 (y=30..55)
    [1, Y0, X0 - 1, BH], [X0 + BW, Y0, W - 1 - X0 - BW, BH],
  ];
  const furn = [];
  const gimmicks = [];
  FROST_ICE.forEach((row, ry) => {
    const y = Y0 + ry;
    let run = -1;
    for (let rx = 0; rx <= row.length; rx++) {
      const ch = row[rx];
      const ice = ch === 'I' || ch === '^' || ch === 'v' || ch === '<' || ch === '>';
      if (ice && run < 0) run = rx;
      else if (!ice && run >= 0) { gimmicks.push(['ice_tile', X0 + run, y, { w: rx - run, h: 1 }]); run = -1; }
      const x = X0 + rx;
      if (ch === '#') walls.push([x, y, 1, 1]);
      else if (ch === 'P') furn.push(['crystal', x, y]);
      else if (ch && '^v<>'.includes(ch)) gimmicks.push(['arrow_pad', x, y, { dir: { '^': 'up', v: 'down', '<': 'left', '>': 'right' }[ch], steps: 60, spin: 1 }]);
    }
  });
  const rugs = [
    [24, 3, 12, 5, '#58b4e8'],
    [22, 63, 16, 5, '#88c8ea'],
    [16, 16, 28, 9, '#e6f4fc'],
  ];
  const emblems = [
    [29.5, 5.5, 2.6, '#3a9ad8', '#e6f8ff'],
    [29.5, 65.5, 2.2, '#58b4e8', '#ffffff'],
    [29.5, 20, 2.0, '#58b4e8', '#ffffff'],
  ];
  const circuits = [
    [8, 65, 21, 65, '#98e4ff'], [38, 65, 51, 65, '#98e4ff'],
    [29, 56, 29, 61, '#98e4ff'], [30, 56, 30, 61, '#98e4ff'],
  ];
  furn.push(
    ['statue', 24, 4], ['statue', 35, 4], ['statue', 24, 8], ['statue', 35, 8],
    ['crystal', 26, 4], ['crystal', 33, 4],
    // 입구 로비 (y=56..70)
    ['pillar', 10, 69], ['pillar', 16, 69], ['pillar', 22, 69], ['pillar', 37, 69], ['pillar', 43, 69], ['pillar', 49, 69],
    ['crystal', 13, 69], ['crystal', 19, 69], ['crystal', 40, 69], ['crystal', 46, 69],
    ['statue', 8, 62], ['statue', 51, 62], ['lamp_floor', 26, 58], ['lamp_floor', 33, 58],
    ['crystal', 3, 58], ['crystal', 56, 58], ['plant_b', 5, 66], ['plant_b', 54, 66],
    // 단상 앞 광장
    ['statue', 9, 12], ['statue', 50, 12], ['crystal', 9, 27], ['crystal', 50, 27],
    ['lamp_floor', 14, 12], ['lamp_floor', 45, 12],
    ['sign', 33, 63, { text: '서리 도장 · 얼음 미끄럼\n얼음 위에서 방향을 누르면 얼음 바위나 벽에 부딪힐 때까지 쭉 미끄러져요.\n화살표 발판을 지나면 그쪽으로 꺾여요. 관장님께 가는 길은 단 하나!\n잘못 가도 괜찮아요. 어디서든 입구 쪽으로 미끄러져 돌아올 수 있어요.' }],
  );
  return {
    name: '서리 도장', col: '#58b4e8', W, H, door,
    floor: { kind: 'tile', color: '#cde8f6', color2: '#ecf8ff' },
    wall: { color: '#d8eefc', pattern: 'tile' },
    elevs, ramps, walls, rugs, emblems, circuits, furn, gimmicks,
    spawns: [
      ['trainer:leader_frost', 30, 5, { face: 'down' }],
      ['trainer:gym_frost_t1', 22, 60, { face: 'right' }],
      ['trainer:gym_frost_t2', 38, 60, { face: 'left' }],
      ['trainer:gym_frost_t3', 18, 22, { face: 'right' }],
      ['trainer:gym_frost_t4', 42, 22, { face: 'left' }],
    ],
    lights: [[30, 6], [20, 18], [40, 18], [24, 36], [36, 36], [24, 48], [36, 48], [30, 62]],
  };
}
