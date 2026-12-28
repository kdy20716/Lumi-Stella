#!/usr/bin/env node
// 제2부 · 솔라리스 군도 스토리(9장~14장) + 신규 캐스트 9명 + 스토리 이벤트 6종 추가 (멱등)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PATH = join(HERE, '../../shared/data/chapters.json');
const data = JSON.parse(readFileSync(PATH, 'utf8'));

// 1) 솔라리스 캐스트 추가
Object.assign(data.cast, {
  sol_captain: { name: '해오름', title: '외해 범선 선장', sprite: 'sol_captain', color: '#2468a4' },
  sol_serin:   { name: '세린', title: '솔라리스 탐험대장', sprite: 'sol_serin', color: '#1c96a4' },
  sol_arka:    { name: '아르카', title: '성좌 고고학자', sprite: 'sol_arka', color: '#b88838' },
  sol_volcan:  { name: '볼칸', title: '에테르 대장장이', sprite: 'sol_volcan', color: '#7c38b8' },
  sol_vesper:  { name: '베스퍼', title: '이클립스 제1간부', sprite: 'sol_vesper', color: '#b82874' },
  sol_sirius:  { name: '시리우스', title: '이클립스 제2간부', sprite: 'sol_sirius', color: '#2478c8' },
  sol_frost:   { name: '프로스트', title: '이클립스 제3간부', sprite: 'sol_frost', color: '#48a8d8' },
  sol_noctis:  { name: '녹티스', title: '이클립스 단 수장', sprite: 'sol_noctis', color: '#4c2888' },
  sol_master:  { name: '솔라리스', title: '그랜드 마스터', sprite: 'sol_master', color: '#d89820' },
});

// 2) 제2부 챕터(9~14장) 추가
const NEW_CHAPTERS = [
  { n: 9,  title: '9장 · 외해 너머의 부름 (솔라리스 군도)' },
  { n: 10, title: '10장 · 벚꽃과 자수정의 울림' },
  { n: 11, title: '11장 · 가라앉은 별의 배' },
  { n: 12, title: '12장 · 얼어붙은 오로라의 밤' },
  { n: 13, title: '13장 · 구름 위 천공의 문' },
  { n: 14, title: '14장 · 솔라리스의 새벽' },
];
for (const ch of NEW_CHAPTERS) {
  if (!data.chapters.some((c) => c.n === ch.n)) data.chapters.push(ch);
}

// 3) 제2부 스토리 이벤트 6종 추가 (맵 진입 시 자동 연출 + 이클립스 간부전)
const NEW_EVENTS = [
  {
    id: 'sol_ch9_arrive',
    chapter: 9,
    map: 'sol_port',
    needs: [],
    bgm: 'town',
    scene: [
      ['sol_serin', '{me}님! 본토 물결항에서 거친 외해를 건너오시다니 정말 대단해요! 저는 솔라리스 탐험대장 세린입니다.'],
      ['sol_serin', '지금 솔라리스 군도는 고대 별빛 문명이 남긴 「여섯 성좌의 결계」가 흔들리는 큰 위기에 놓여 있어요.'],
      ['sol_serin', '「이클립스 단」이라는 의문의 조직이 결계를 깨고 고대 신화 루미 솔라리온의 힘을 빼앗으려 하고 있거든요.'],
      ['sol_serin', '우선 이 산호항의 탐험대 본부에서 에테르 포션과 성좌볼을 보급받고, 제1시련 수호자 코랄님께 도전해 첫 번째 인장을 모아 주세요!'],
    ],
    toast: '⛵ 제2부 9장 시작! 산호항에서 「여섯 성좌의 인장」을 모으는 모험이 열렸다!',
  },
  {
    id: 'sol_ch10_sakura',
    chapter: 10,
    map: 'sol_sakura',
    needs: ['sol_ch9_arrive'],
    bgm: 'crisis',
    scene: [
      ['sol_vesper', '어머, 본토에서 건너온 꼬마 영웅이 벌써 하나비 마을까지 왔네? 나는 이클립스 제1간부 베스퍼야.'],
      ['sol_vesper', '벚꽃숲의 영혼 에테르는 이미 우리가 흡수하는 중이야. 방해할 거라면 여기서 따끔한 맛을 보여 주지!'],
    ],
    battle: {
      cast: 'sol_vesper',
      team: [['sakurabi', 74], ['coralking', 76], ['a5c', 78]],
      reward: 4800,
    },
    after: [
      ['sol_vesper', '흥… 제법이잖아? 하지만 자수정 시티 광산의 에테르 채굴은 막지 못할 거야. 어서 따라와 보시지!'],
    ],
    toast: '🌸 베스퍼를 물리쳤다! 하나비 마을 제2시련(카에데)과 동쪽 자수정 시티로 향하자!',
  },
  {
    id: 'sol_ch10_crystal',
    chapter: 10,
    map: 'sol_crystal',
    needs: ['sol_ch10_sakura'],
    bgm: 'town',
    scene: [
      ['sol_volcan', '으하하! 하나비 마을에서 이클립스 녀석들을 혼내 줬다는 젊은이가 바로 {me}인가? 나는 에테르 명장 볼칸일세!'],
      ['sol_volcan', '이클립스 놈들이 자수정 광맥을 마구 캐 가고 있어. 내 대장간에서 4티어 에테르 도구와 특훈 장비로 단단히 무장하고 제3시련 수호자 크롬에게 도전해 보게!'],
    ],
    toast: '💎 자수정 시티 도착! 볼칸의 에테르 대장간과 제3시련이 기다린다.',
  },
  {
    id: 'sol_ch11_oasis',
    chapter: 11,
    map: 'sol_oasis',
    needs: ['sol_ch10_crystal'],
    bgm: 'town',
    scene: [
      ['sol_arka', '드디어 만나 뵙네요, {me}님! 고대 성좌 문명을 연구하는 아르카입니다.'],
      ['sol_arka', '태양신전 박물관의 고대 석판을 해독한 결과, 이클립스 수장 녹티스는 오로라 설원과 하늘나루를 넘어 아스트랄 성채의 「솔라리온」을 노리고 있어요!'],
      ['sol_arka', '태양신전의 제4시련을 통과하고 북쪽 오로라 마을로 서둘러 주세요!'],
    ],
    toast: '☀️ 고고학자 아르카와 합류! 제4시련(라미아)과 태양 피라미드를 돌파하자!',
  },
  {
    id: 'sol_ch12_aurora',
    chapter: 12,
    map: 'sol_aurora',
    needs: ['sol_ch11_oasis'],
    bgm: 'crisis',
    scene: [
      ['sol_frost', '여기까지 올라올 줄이야. 나는 이클립스 제3간부 프로스트다.'],
      ['sol_frost', '오로라 빙하의 극광 에너지가 녹티스 수장님께 전달될 때까지, 단 한 발짝도 하늘나루로 보내지 않겠다!'],
    ],
    battle: {
      cast: 'sol_frost',
      team: [['aurabear', 110], ['auratitan', 114], ['l2c', 116], ['celestdrake', 118]],
      reward: 8500,
    },
    after: [
      ['sol_frost', '크윽… 오로라의 빛이 되살아나고 있어… 하늘나루의 아스트라야는 나보다 훨씬 강하다. 각오해라.'],
    ],
    toast: '🌌 프로스트 격파! 오로라 마을 제5시련(노르드)과 빙하 신전을 정복하자!',
  },
  {
    id: 'sol_ch14_citadel',
    chapter: 14,
    map: 'sol_citadel',
    needs: ['sol_ch12_aurora'],
    bgm: 'crisis',
    scene: [
      ['sol_noctis', '여섯 성좌의 빛을 짊어진 본토의 트레이너여… 마침내 아스트랄 성채까지 왔구나.'],
      ['sol_noctis', '나는 이클립스 단의 수장 녹티스. 성좌의 대전당 안쪽에서 기다리겠다. 그리고 내 뒤에 서 계신 그랜드 마스터 솔라리스님까지 넘을 수 있을지 시험해 보아라!'],
      ['sol_serin', '{me}님! 여기까지 정말 고생 많으셨어요! 대전당 안에는 무료 회복 패드와 마스터 보급관도 있으니 Lv.140~150까지 준비를 마치고 도전하세요!'],
    ],
    toast: '👑 최종장 제14장 돌입! 아스트랄 성채 대전당에서 녹티스(Lv.145)와 그랜드 마스터 솔라리스(Lv.150)에게 도전하자!',
  },
];

for (const ev of NEW_EVENTS) {
  const idx = data.events.findIndex((e) => e.id === ev.id);
  if (idx >= 0) data.events[idx] = ev;
  else data.events.push(ev);
}

writeFileSync(PATH, JSON.stringify(data, null, 2) + '\n', 'utf8');
console.log('✔ Part 2 Solaris story patched: chapters =', data.chapters.length, 'events =', data.events.length);
