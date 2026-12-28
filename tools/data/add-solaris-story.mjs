#!/usr/bin/env node
// 제2부 · 솔라리스 군도 10시간 대서사 「일곱 개의 별씨앗과 잊힌 계절」
//  - 6개 챕터 (9장 ~ 14장) · 20개 밀도 높은 스토리 이벤트 · 16명 캐스트 · 고유 보상(신대륙 씨앗/성좌볼/아스트랄 사탕)
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const PATH = join(HERE, '../../shared/data/chapters.json');
const data = JSON.parse(readFileSync(PATH, 'utf8'));

// 1) 솔라리스 주요 인물 캐스트 16명 등록
Object.assign(data.cast, {
  sol_captain:  { name: '해오름',    title: '외해 범선 선장',          sprite: 'sol_captain', color: '#2468a4' },
  sol_serin:    { name: '세린',      title: '솔라리스 탐험대장',        sprite: 'sol_serin',   color: '#1c96a4' },
  sol_arka:     { name: '아르카',    title: '성좌 식물·고고학자',       sprite: 'sol_arka',    color: '#b88838' },
  sol_volcan:   { name: '볼칸',      title: '에테르 대장장이',          sprite: 'sol_volcan',  color: '#7c38b8' },
  sol_orion:    { name: '오리온',    title: '성좌 현자',                sprite: 'professor',   color: '#5a48b8' },
  sol_coral:    { name: '코랄',      title: '제1시련 · 산호 수호자',    sprite: 'sol_coral',   color: '#1c96b2' },
  sol_kaede:    { name: '카에데',    title: '제2시련 · 벚꽃 수호자',    sprite: 'sol_kaede',   color: '#d85890' },
  sol_chrome:   { name: '크롬',      title: '제3시련 · 자수정 수호자',  sprite: 'sol_chrome',  color: '#6c44b8' },
  sol_lamia:    { name: '라미아',    title: '제4시련 · 태양 수호자',    sprite: 'sol_lamia',   color: '#d87020' },
  sol_nord:     { name: '노르드',    title: '제5시련 · 극광 수호자',    sprite: 'sol_nord',    color: '#2c88b8' },
  sol_astraya:  { name: '아스트라야', title: '제6시련 · 성좌 수호자',   sprite: 'sol_astraya', color: '#4c3898' },
  sol_vesper:   { name: '베스퍼',    title: '이클립스 제1간부',         sprite: 'sol_vesper',  color: '#b82874' },
  sol_sirius:   { name: '시리우스',  title: '이클립스 제2간부 · 참모',  sprite: 'sol_sirius',  color: '#2478c8' },
  sol_frost:    { name: '프로스트',  title: '이클립스 제3간부',         sprite: 'sol_frost',   color: '#48a8d8' },
  sol_draco:    { name: '드라코',    title: '이클립스 제4간부 · 용기사', sprite: 'sol_draco',  color: '#c84228' },
  sol_noctis:   { name: '녹티스',    title: '이클립스 수장 · 옛 성좌 식물학자', sprite: 'sol_noctis', color: '#4c2888' },
  sol_master:   { name: '솔라리스',  title: '솔라리스 그랜드 마스터',   sprite: 'sol_master',  color: '#d89820' },
});

// 2) 제2부 챕터 (9~14장) 갱신
const NEW_CHAPTERS = [
  { n: 9,  title: '9장 · 에메랄드 해협과 시든 산호씨앗' },
  { n: 10, title: '10장 · 영원히 지지 않는 벚꽃의 거짓말' },
  { n: 11, title: '11장 · 별빛 시계탑과 녹티스의 일기' },
  { n: 12, title: '12장 · 정오에 멈춘 태양과 황금 오아시스' },
  { n: 13, title: '13장 · 얼어붙은 극광과 천공의 결전' },
  { n: 14, title: '14장 · 영원한 일식을 넘어, 일곱 번째 별씨앗' },
];
for (const ch of NEW_CHAPTERS) {
  const idx = data.chapters.findIndex((c) => c.n === ch.n);
  if (idx >= 0) data.chapters[idx] = ch;
  else data.chapters.push(ch);
}

// 기존 솔라리스 이벤트 교체 (멱등)
data.events = data.events.filter((e) => !e.id.startsWith('sol_ch'));

// 3) 20개 밀도 높은 메인 스토리 이벤트 (약 10시간 분량의 서사·배틀·개화 연출·보상)
const NEW_EVENTS = [
  // ── 9장: 에메랄드 해협과 시든 산호씨앗 ──
  {
    id: 'sol_ch9_arrive',
    chapter: 9,
    map: 'sol_port',
    needs: [],
    walkIn: 'sol_serin',
    bgm: 'harbor',
    scene: [
      ['sol_captain', '허허, 무사히 도착했군! {me}, 눈앞에 펼쳐진 에메랄드빛 바다가 바로 미지의 신대륙 「솔라리스 군도」라네!'],
      ['sol_serin', '어서 오세요, {me}님! 본토 물결항에서 Lv.60 이상의 파트너와 함께 외해를 건너오셨다는 소식을 방금 들었어요. 저는 솔라리스 탐험대장 세린이에요.'],
      ['sol_serin', '아름다워 보이지만… 사실 지금 솔라리스 군도의 시간과 계절이 조금씩 멈추고 있어요. 바다의 밀물과 썰물이 멎고, 천 년 동안 자라던 별빛 작물들이 하나둘 시들고 있거든요.'],
      ['sol_serin', '이 군도는 고대에 심어진 「여섯 개의 성좌 별씨앗」이 바다와 계절의 궤도를 돌리며 살아 숨 쉬는 땅이에요. 그런데 「이클립스 단」이 그 별씨앗들을 차례로 뽑아 가고 있어요!'],
      ['sol_serin', '본토에서 「별빛의 씨앗」을 직접 길러 낸 농부이자 트레이너인 {me}님이라면, 시들어 가는 여섯 성좌의 씨앗을 되살릴 수 있을 거예요. 우선 환영 선물로 산호초 씨앗과 성좌볼을 드릴게요!'],
    ],
    give: { seeds_coral_kelp: 5, astral_ball: 3, ether_potion: 2 },
    toast: '⛵ 9장 시작! 산호초 씨앗 ×5 · 성좌볼 ×3 획득! 동쪽 산호 해안길과 제1시련(코랄)을 찾아가자!',
  },
  {
    id: 'sol_ch9_vesper',
    chapter: 9,
    map: 'sol_r1',
    needs: ['sol_ch9_arrive'],
    bgm: 'crisis',
    scene: [
      ['sol_vesper', '어머? 방금 본토에서 배를 타고 온 풋내기 농부가 벌써 여기까지 나왔네? 난 이클립스 제1간부 베스퍼야.'],
      ['sol_vesper', '산호 해저동굴의 산호 별씨앗은 이미 시들어 버렸어. 계절이 바뀌고 파도가 치면 언젠가 모든 게 부서지잖아? 우리 녹티스 수장님께선 이 아름다운 순간을 영원히 멈춰 주실 거라고!'],
      ['sol_vesper', '그 투박한 농부의 손으로 우리 계획을 망칠 생각이라면, 여기서 솔라리스의 벽을 똑똑히 맛보게 해 줄게!'],
    ],
    battle: {
      cast: 'sol_vesper',
      team: [['coralin', 64], ['prismcrab', 66], ['abyssray', 68]],
      reward: 3800,
    },
    after: [
      ['sol_vesper', '칫… 본토에서 Lv.60을 넘겼다고 우습게 봤더니 제법이네? 좋아, 산호항의 코랄 수호자한테 인장을 받든 말든 맘대로 해. 난 다음 목표인 하나비 마을로 먼저 간다!'],
    ],
    give: { astral_ball: 2 },
    toast: '🌊 베스퍼와의 첫 격돌 승리! 산호항 제1시련 수호자 코랄(Lv.70)에게 도전해 산호의 인장을 얻자!',
  },
  {
    id: 'sol_ch9_bloom',
    chapter: 9,
    map: 'sol_port',
    needs: ['sol_ch9_vesper', 'seal_coral'],
    walkIn: 'sol_coral',
    bgm: 'town',
    scene: [
      ['sol_coral', '훌륭해, {me}! 자네의 루미들이 뿜어낸 맑은 기운이 산호의 인장과 공명했어… 봐, 부두 밑의 바닷물이 다시 숨 쉬듯 일렁이고 있어!'],
      ['sol_serin', '정말이에요!! 멈춰 있던 산호항의 밀물이 돌아오고 있어요! 시들었던 산호 별씨앗이 {me}님의 손길로 첫 번째 싹을 틔웠어요!'],
      ['sol_coral', '이 기세라면 벚꽃숲의 카에데도 구할 수 있을 걸세. 동쪽 산호 해안길을 끝까지 건너 「하나비 마을」로 가 보게. 그곳 벚꽃은… 10년째 단 한 잎도 떨어지지 않고 얼어붙어 있다네.'],
    ],
    give: { astral_candy: 1, seeds_sakura_berry: 4 },
    toast: '✨ 첫 번째 성좌 별씨앗 개화! 아스트랄 사탕(+3Lv) ×1 · 벚꽃열매 씨앗 ×4 획득! 하나비 마을로 향하자!',
  },

  // ── 10장: 영원히 지지 않는 벚꽃의 거짓말 ──
  {
    id: 'sol_ch10_sakura',
    chapter: 10,
    map: 'sol_sakura',
    needs: ['sol_ch9_bloom'],
    walkIn: 'sol_kaede',
    bgm: 'mystic',
    scene: [
      ['sol_kaede', '어머… 먼 바다를 건너온 별빛의 여행자분이시군요. 하나비 마을의 수호자 카에데라고 해요.'],
      ['sol_kaede', '우리 마을은 참 예쁘지요? 사계절 내내 벚꽃이 만개해 있으니까요. 하지만… 꽃이 지지 않으니 단 하나의 열매도 열리지 않는답니다.'],
      ['sol_kaede', '벚꽃 방울열매가 사라지면서 숲의 벚꽃나비와 루미들이 굶주려 가고 있어요. 북쪽 「벚꽃 환상미궁」 안쪽에 이클립스 단이 시간 정지 장치를 숨겨 둔 것 같아요…'],
    ],
    toast: '🌸 10장 시작! 북쪽 벚꽃 환상미궁으로 들어가 이클립스 단의 장치를 조사하자!',
  },
  {
    id: 'sol_ch10_maze',
    chapter: 10,
    map: 'sol_sakura_maze',
    needs: ['sol_ch10_sakura'],
    bgm: 'crisis',
    scene: [
      ['sol_vesper', '또 너야?! 정말 질기네, 별빛 농부! 이 벚꽃 환상미궁의 영원한 봄이 뭐가 나쁘다는 거야?'],
      ['sol_vesper', '꽃이 지고, 잎이 마르고, 소중한 친구가 떠나가는 계절 따위… 녹티스 수장님께선 다시는 누구도 이별하지 않도록 모든 아름다움을 영원히 박제하려 하시는 거야!'],
      ['sol_vesper', '이번엔 봐주지 않아! 내 전력으로 너와 그 시끄러운 계절의 논리를 꺾어 주겠어!'],
    ],
    battle: {
      cast: 'sol_vesper',
      team: [['blossomoth', 76], ['sakurfox', 78], ['coralking', 79], ['a5c', 80]],
      reward: 5200,
    },
    after: [
      ['sol_vesper', '으윽…! 시간 교란 장치가 부서져 버렸어…! 어째서야? 꽃이 져야 열매가 열린다고? …훗, 낭만적인 농부 나으리네. 하지만 녹티스 수장님의 상처는 네 말 따위로 아물지 않아!'],
      ['sol_vesper', '동쪽 자수정 시티에서 시리우스가 기다리고 있어. 그 차가운 남자한테는 네 따뜻한 씨앗 이야기가 통할지 두고 보자고!'],
    ],
    give: { ether_potion: 3, astral_ball: 3 },
    toast: '🌸 환상 교란 장치 파괴! 하나비 마을로 돌아가 제2시련(카에데 Lv.82)에 도전하자!',
  },
  {
    id: 'sol_ch10_bloom',
    chapter: 10,
    map: 'sol_sakura',
    needs: ['sol_ch10_maze', 'seal_sakura'],
    walkIn: 'sol_kaede',
    bgm: 'town',
    scene: [
      ['sol_kaede', '보세요, {me}님! 10년 만에 하나비 마을에 벚꽃비가 흩날리고 있어요…! 그리고 가지 끝마다 보석 같은 벚꽃 방울열매가 맺히기 시작했어요!'],
      ['sol_kaede', '지는 것이 끝이 아니라 새로운 열매의 시작이라는 걸 {me}님과 루미들이 증명해 주셨네요. 정말 감사해요.'],
      ['sol_kaede', '동쪽 자수정 시티의 에테르 대장장이 볼칸님이 애타게 기다리고 계세요. 녹티스의 과거를 아는 유일한 증인이시랍니다…'],
    ],
    give: { astral_candy: 1, seeds_amethyst_root: 4 },
    toast: '🌸 두 번째 별씨앗 개화! 자수정 뿌리 씨앗 ×4 · 아스트랄 사탕 ×1 획득! 동쪽 자수정 시티로 향하자!',
  },

  // ── 11장: 별빛 시계탑과 녹티스의 일기 ──
  {
    id: 'sol_ch11_crystal',
    chapter: 11,
    map: 'sol_crystal',
    needs: ['sol_ch10_bloom'],
    walkIn: 'sol_volcan',
    bgm: 'mystic',
    scene: [
      ['sol_volcan', '으하하! 산호항과 하나비의 계절을 되돌린 젊은이가 바로 {me}로군! 에테르 명장 볼칸일세.'],
      ['sol_volcan', '자수정 시티 중앙의 별빛 시계탑이 멈춘 지도 꼭 10년이 됐지… 사실 이클립스 수장 녹티스는 옛날 나와 아르카의 가장 친한 벗이자, 솔라리스 최고의 「성좌 식물학자」였네.'],
      ['sol_volcan', '그 녀석은 누구보다 루미와 꽃을 사랑했어. 하지만 10년 전 일곱 번째 별씨앗이 갑자기 시들어 버리며, 자신의 파트너 루미와 고향 온실이 하룻밤 만에 무너졌지… 그 뒤로 시간에 저주를 퍼부으며 사라졌네.'],
      ['sol_volcan', '지금 북쪽 「자수정 심층광산」에 이클립스 참모 시리우스가 들이닥쳐 성좌 광맥을 파헤치고 있어. 내 대장간에서 에테르 장비도 챙기고 광산으로 급히 가 보게!'],
    ],
    give: { amethyst_ore: 3, orichalcum_ore: 2 },
    toast: '💎 11장 시작! 자수정 심층광산 1F에서 이클립스 참모 시리우스를 저지하자!',
  },
  {
    id: 'sol_ch11_sirius',
    chapter: 11,
    map: 'sol_crystal_mine_1f',
    needs: ['sol_ch11_crystal'],
    bgm: 'crisis',
    scene: [
      ['sol_sirius', '계산대로군. 산호와 벚꽃의 성좌를 회복시킨 변수가 자수정 광맥에 도달했다. 나는 이클립스 제2간부 시리우스.'],
      ['sol_sirius', '감정론은 집어치우지. 녹티스 수장님의 「영원한 개기일식」은 솔라리스의 모든 쇠퇴와 소멸을 0%로 수렴시키는 완벽한 방정식이다.'],
      ['sol_sirius', '네 농부의 직감 따위가 우리의 천체 방정식을 이길 수 있는지, 지금 이 자리에서 검증해 주마!'],
    ],
    battle: {
      cast: 'sol_sirius',
      team: [['prismcrab', 88], ['amethgolem', 90], ['starowl', 92], ['e5c', 93]],
      reward: 6500,
    },
    after: [
      ['sol_sirius', '…흥미롭군. 데이터에 없던 성장 곡선이다. 자수정 광맥의 출력은 포기하지. 대신 서쪽 아비스항 앞바다 「침몰한 고대 범선」에 남겨진 진실은 숨기지 않겠다.'],
      ['sol_sirius', '녹티스 수장님이 왜 시간을 멈추려는지 직접 확인해 보아라. 그러면 네가 틀렸다는 걸 깨닫게 될 테니.'],
    ],
    give: { astral_ball: 3, starcore_ore: 1 },
    toast: '💎 시리우스 격파! 자수정 시티 제3시련(크롬 Lv.94)을 클리어하고 아비스항의 침몰선으로 향하자!',
  },
  {
    id: 'sol_ch11_abyss',
    chapter: 11,
    map: 'sol_sunken_ship',
    needs: ['sol_ch11_sirius'],
    walkIn: 'sol_arka',
    bgm: 'mystic',
    scene: [
      ['sol_arka', '{me}님! 저도 방금 이 침몰한 고대 연구선까지 내려왔어요! 저는 성좌 고고학자 아르카입니다.'],
      ['sol_arka', '여기 유리병 속에 밀봉된 낡은 수첩을 보세요… 표지에 「녹티스의 식물 연구 일지 · 일곱 번째 별씨앗」이라고 적혀 있어요!'],
      ['sol_arka', '"…오늘도 내 작은 파트너가 시들어 가는 일곱 번째 씨앗 곁에서 끝까지 빛을 나눠 주고 잠들었다. 계절이 돌아오지 않는다면, 차라리 이 밤을 영원히 붙잡아 두고 싶다…"'],
      ['sol_arka', '아… 녹티스님은 악당이 되고 싶었던 게 아니라, 다시는 소중한 존재를 잃고 싶지 않았던 거군요. 하지만 시간을 멈추면 새로운 싹도 영영 피어나지 못해요. 동쪽 「태양신전 마을」에서 다시 합류해요!'],
    ],
    give: { seeds_abyss_lotus: 4, master_elixir: 2 },
    toast: '📜 녹티스의 연구 일지 발견! 야광연꽃 씨앗 ×4 · 마스터 엘릭서 ×2 획득! 태양신전 마을로 향하자!',
  },

  // ── 12장: 정오에 멈춘 태양과 황금 오아시스 ──
  {
    id: 'sol_ch12_oasis',
    chapter: 12,
    map: 'sol_oasis',
    needs: ['sol_ch11_abyss'],
    walkIn: 'sol_lamia',
    bgm: 'town',
    scene: [
      ['sol_lamia', '먼 길 오느라 수고했어, {me}! 태양신전 마을의 제4시련 수호자 라미아야.'],
      ['sol_lamia', '하늘을 올려다봐. 우리 사막은 몇 달째 해가 지지 않는 「영원한 정오」에 갇혀 버렸어. 오아시스 물이 바싹 마르고 황금멜론 밭도 타들어가고 있지.'],
      ['sol_arka', '동쪽 「태양 피라미드 유적」 깊숙한 곳에서 이클립스 용기사 드라코가 태양 성좌의 거울을 고정시켜 놓았어요! 그 거울을 되돌려야 사막에 시원한 밤과 이슬이 찾아옵니다!'],
    ],
    give: { seeds_sun_melon: 4 },
    toast: '☀️ 12장 시작! 태양 황금멜론 씨앗 ×4 획득! 동쪽 태양 피라미드 유적으로 출격하자!',
  },
  {
    id: 'sol_ch12_draco',
    chapter: 12,
    map: 'sol_sun_pyramid',
    needs: ['sol_ch12_oasis'],
    bgm: 'crisis',
    scene: [
      ['sol_draco', '크하하하! 드디어 왔구나, 본토의 챔피언! 나는 이클립스 제4간부 용기사 드라코다!'],
      ['sol_draco', '시리우스의 방정식? 베스퍼의 눈물? 난 그런 건 잘 모른다! 다만 녹티스 수장님께서 새 시대의 태양을 붙잡으신다면, 내가 그 앞길을 막는 모든 강자를 불태울 뿐!'],
      ['sol_draco', '사막의 뜨거운 정오 속에서 네 별빛이 타 버릴지, 아니면 내 용의 불꽃을 뚫을지 한판 겨뤄 보자!!'],
    ],
    battle: {
      cast: 'sol_draco',
      team: [['sunfalcon', 102], ['solsphinx', 104], ['celestdrake', 106], ['f4c', 108]],
      reward: 8200,
    },
    after: [
      ['sol_draco', '크으으… 대단한 화력이다! 좋다, 사내의 약속대로 태양 거울의 빗장을 풀어 주지!'],
      ['sol_arka', '벽화가 드러났어요! 보세요, {me}님! "달의 흑룡 이클립사가 밤을 닫을 때, 여섯 인장을 품은 농부가 일곱 번째 씨앗을 심으면 태양의 신화 솔라리온이 새벽을 연다"…!'],
    ],
    give: { astral_candy: 1, astral_ball: 3 },
    toast: '☀️ 드라코 격파 & 고대 태양벽화 해독! 태양신전 제4시련(라미아 Lv.108)에 도전하자!',
  },
  {
    id: 'sol_ch12_sunset',
    chapter: 12,
    map: 'sol_oasis',
    needs: ['sol_ch12_draco', 'seal_solar'],
    walkIn: 'sol_lamia',
    bgm: 'town',
    scene: [
      ['sol_lamia', '와아…! 저 서쪽 사구 너머로 10년 만에 붉은 노을이 지고 있어! 시원한 밤바람과 함께 오아시스 샘물이 다시 솟아난다!'],
      ['sol_arka', '이제 남은 성좌는 북쪽 설원의 「극광」과 구름 위 「성좌」 단 두 곳뿐이에요. 서둘러 북쪽 「오로라 마을」로 올라가 주세요!'],
    ],
    give: { seeds_aurora_mint: 4, master_elixir: 2 },
    toast: '🌅 네 번째 별씨앗 개화! 극광 설하초 씨앗 ×4 획득! 북쪽 오로라 마을로 향하자!',
  },

  // ── 13장: 얼어붙은 극광과 천공의 결전 ──
  {
    id: 'sol_ch13_aurora',
    chapter: 13,
    map: 'sol_aurora',
    needs: ['sol_ch12_sunset'],
    walkIn: 'sol_nord',
    bgm: 'snow',
    scene: [
      ['sol_nord', '추운 빙하까지 잘 올라왔다, {me}. 오로라 마을의 제5시련 수호자 노르드다.'],
      ['sol_nord', '밤하늘을 올려다보게. 원래 춤추듯 흐르던 오로라가 유리처럼 딱딱하게 얼어붙어 버렸어. 이클립스 제3간부 프로스트가 북쪽 「오로라 빙하 신전」을 점거하고 극광의 맥을 빨아들이고 있지.'],
      ['sol_nord', '신전 깊은 곳에는 극광의 초전설 천마 「오로리온」도 잠들어 있다. 저자들의 폭주를 막아 주게!'],
    ],
    toast: '🌌 13장 시작! 북쪽 오로라 빙하 신전에서 이클립스 간부 프로스트를 저지하자!',
  },
  {
    id: 'sol_ch13_frost',
    chapter: 13,
    map: 'sol_aurora_shrine',
    needs: ['sol_ch13_aurora'],
    bgm: 'crisis',
    scene: [
      ['sol_frost', '…결국 이곳까지 발을 들였군. 이클립스 제3간부 프로스트다.'],
      ['sol_frost', '얼음 속에 갇힌 꽃은 영원히 시들지 않는다. 녹티스 수장님께서는 이미 다섯 번째 성좌의 빛까지 흡수하고 「하늘나루」와 「아스트랄 성채」로 향하셨다.'],
      ['sol_frost', '여기서 너를 영원한 빙결 속에 잠재우겠다!'],
    ],
    battle: {
      cast: 'sol_frost',
      team: [['aurorawolf', 116], ['auratitan', 118], ['l2c', 120], ['celestdrake', 122]],
      reward: 9800,
    },
    after: [
      ['sol_frost', '…얼음이 녹아내리고 있어. 따뜻한 흙과 별빛의 온기인가… 하늘나루의 아스트라야와 천공의 탑은 지금까지와는 차원이 다르다. 각오해라.'],
    ],
    give: { astral_candy: 1, aurora_shard: 4 },
    toast: '🌌 프로스트 격파! 오로라 제5시련(노르드 Lv.122)을 돌파하고 동쪽 하늘나루로 올라가자!',
  },
  {
    id: 'sol_ch13_sky',
    chapter: 13,
    map: 'sol_sky',
    needs: ['sol_ch13_frost'],
    walkIn: 'sol_astraya',
    bgm: 'mystic',
    scene: [
      ['sol_astraya', '구름 위 천공 관측소 「하늘나루」에 온 것을 환영한다, {me}. 여섯 번째 성좌 수호자 아스트라야다.'],
      ['sol_astraya', '망원경을 보거라. 태양을 향해 검은 달의 그림자가 서서히 겹쳐지고 있다… 녹티스가 북쪽 「천공의 탑」에서 월식의 흑룡 「이클립사」를 깨워 영원한 개기일식을 열려 하고 있어!'],
      ['sol_astraya', '먼저 천공의 탑을 지키고 있는 이클립스 최후의 방어선을 뚫고, 내 여섯 번째 성좌 시련까지 넘어 아스트랄 성채로 날아올라라!'],
    ],
    give: { seeds_sky_wheat: 5, astral_ball: 5 },
    toast: '🌠 하늘나루 도착! 천공 별밀 씨앗 ×5 · 성좌볼 ×5 획득! 천공의 탑 1F로 돌격하자!',
  },
  {
    id: 'sol_ch13_tower',
    chapter: 13,
    map: 'sol_sky_tower_1f',
    needs: ['sol_ch13_sky'],
    bgm: 'crisis',
    scene: [
      ['sol_sirius', '여기까지 도달할 확률은 0.3% 미만이었다. 인정하지, {me}. 너는 진정한 별빛의 계승자다.'],
      ['sol_draco', '베스퍼도 프로스트도 이미 네 편을 들기 시작했더군! 그래도 마지막 관문인 내가 녹티스 수장님께 가는 길을 쉽게 열어 줄 순 없지!'],
      ['sol_sirius', '이클립스 단 최후의 저지선이다. 모든 전력을 쏟아부어라!'],
    ],
    battle: {
      cast: 'sol_sirius',
      team: [['starowl', 128], ['amethgolem', 130], ['sunfalcon', 132], ['celestdrake', 134]],
      reward: 12500,
    },
    after: [
      ['sol_sirius', '…완벽한 패배다. 방정식의 마지막 해답은 「정지」가 아니라 「순환」이었나.'],
      ['sol_draco', '가라, {me}! 수장님을… 아니, 우리 옛 친구 녹티스를 그 긴 슬픔에서 깨워 줘!'],
    ],
    give: { astral_candy: 2, master_elixir: 3 },
    toast: '⚔️ 이클립스 최후의 저지선 돌파! 아스트라야(Lv.136)에게 성좌의 인장을 얻고 아스트랄 성채로 향하자!',
  },

  // ── 14장: 영원한 일식을 넘어, 일곱 번째 별씨앗 ──
  {
    id: 'sol_ch14_gate',
    chapter: 14,
    map: 'sol_citadel',
    needs: ['sol_ch13_tower'],
    walkIn: 'sol_serin',
    bgm: 'crisis',
    scene: [
      ['sol_serin', '{me}님!! 드디어 아스트랄 성채까지 오셨군요! 산호항, 하나비, 자수정, 태양신전, 오로라, 하늘나루의 여섯 별씨앗이 지금 성채를 향해 빛을 모으고 있어요!'],
      ['sol_orion', '나는 성좌 현자 오리온일세. 보게, 본토의 「별빛의 씨앗」과 솔라리스의 「태양 성좌」가 마침내 하나로 이어졌네!'],
      ['sol_noctis', '…여섯 성좌의 빛을 짊어진 본토의 농부여. 마침내 내 정원 앞까지 왔구나.'],
      ['sol_noctis', '중앙 「성좌의 대전당」 안쪽에서 기다리겠다. 네가 믿는 「흐르는 계절」이 옳은지, 내가 지키려는 「영원한 밤」이 옳은지 끝장을 내자!'],
    ],
    toast: '👑 최종장 제14장 돌입! 아스트랄 성채 대전당으로 들어가 녹티스(Lv.145)와 결판을 내자!',
  },
  {
    id: 'sol_ch14_noctis',
    chapter: 14,
    map: 'in_sol_citadel',
    needs: ['sol_ch14_gate'],
    bgm: 'crisis',
    scene: [
      ['sol_noctis', '어째서 나를 막는 거지, {me}? 너도 농부라면 알 텐데. 정성껏 물을 주고 가꾼 씨앗이 어느 날 차갑게 시들어 버릴 때의 그 절망을!'],
      ['sol_noctis', '10년 전 일곱 번째 별씨앗이 꺼졌을 때, 내 파트너는 마지막 빛을 나누어 주고 내 품에서 잠들었어. 시간이 흐르지 않았다면… 계절이 바뀌지 않았다면 잃지 않았을 텐데!'],
      ['sol_serin', '아니에요, 녹티스님! {me}님이 되살린 산호항의 파도, 하나비의 열매, 사막의 노을을 보세요! 시든 자리에 다시 싹이 트는 게 살아 있는 세계예요!'],
      ['sol_noctis', '…말로 증명할 수 있다면 보여 봐라! 영원한 개기일식을 걸고, 솔라리스 최후의 승부를 시작한다!!'],
    ],
    battle: {
      cast: 'sol_noctis',
      team: [['abyssray', 138], ['aurorawolf', 140], ['starowl', 142], ['amethion', 143], ['eclipsa', 145]],
      reward: 25000,
    },
    after: [
      ['sol_noctis', '……졌구나. 네 루미들의 눈빛이… 10년 전 마지막까지 웃어 주던 내 파트너와 똑같아.'],
      ['sol_noctis', '고맙다, {me}. 시간을 붙잡고 있던 건 사실 내 미련이었어… 개기일식의 봉인을 풀겠다. 성채 북쪽 「성좌의 성소」로 함께 가 주겠나?'],
      ['sol_noctis', '거기서 네 농부의 손과 내 마지막 연구로… 꺼져 있던 「일곱 번째 별씨앗」을 다시 심고 싶어.'],
    ],
    give: { seeds_star_peach: 3, astral_candy: 3, astral_ball: 5 },
    toast: '☀️ 녹티스 격파 & 화해! 성좌 천도복숭아 씨앗 ×3 · 아스트랄 사탕 ×3 획득! 북쪽 성좌의 성소로 향하자!',
  },
  {
    id: 'sol_ch14_seed',
    chapter: 14,
    map: 'sol_astral_sanctum',
    needs: ['sol_ch14_noctis'],
    walkIn: 'sol_noctis',
    bgm: 'legend',
    scene: [
      ['sol_noctis', '이곳이 바로 일곱 번째 별씨앗이 잠든 「성좌의 성소」다. 자, {me}… 네 별빛의 손으로 흙을 덮어 주겠나?'],
      ['sol_serin', '와아!! 검은 일식이 걷히며 하늘에서 찬란한 황금빛 태양이 쏟아지고 있어요!! 시들었던 일곱 번째 씨앗에서 눈부신 새싹이 돋아났어요!!'],
      ['sol_orion', '보게!! 여섯 성좌와 일곱 번째 씨앗의 부름에 응해, 태양의 신화 루미 「솔라리온(Lv.148)」이 마침내 강림했네!!'],
      ['sol_noctis', '…아름답구나. 계절은 다시 흐르고, 잃었던 생명은 새싹이 되어 돌아오는구나. {me}, 성소 중앙의 솔라리온에게 말을 걸어 보아라. 그리고 모든 준비가 끝나면 성채의 그랜드 마스터께 도전해 보게!'],
    ],
    give: { astral_ball: 5, master_elixir: 3 },
    toast: '✨ 일곱 번째 별씨앗 개화! 성좌의 성소에서 신화 루미 솔라리온(Lv.148)과 조우하고 그랜드 마스터에 도전하자!',
  },
  {
    id: 'sol_ch14_master',
    chapter: 14,
    map: 'sol_citadel',
    needs: ['sol_ch14_seed'],
    walkIn: 'sol_master',
    bgm: 'league',
    scene: [
      ['sol_master', '후후… 루미나 본토에서 바다를 건너와 솔라리스의 잃어버린 계절을 되찾은 영웅, {me}이여. 내가 바로 솔라리스 그랜드 마스터다.'],
      ['sol_master', '여섯 성좌의 인장, 녹티스의 구원, 일곱 번째 별씨앗의 개화까지… 자네의 모험은 두 대륙의 역사에 영원히 기록될 것이야.'],
      ['sol_master', '마지막으로 솔라리스 최정상의 시험을 받아 주겠나? Lv.150의 정점에서, 두 대륙 최강의 별빛 트레이너를 가려 보세!!'],
    ],
    battle: {
      cast: 'sol_master',
      team: [['coralia', 144], ['sakuraya', 145], ['amethion', 146], ['aurorion', 148], ['solarion', 150]],
      reward: 50000,
    },
    after: [
      ['sol_master', '훌륭하다!! 진정한 두 대륙의 마스터, 별빛의 농부 {me}의 탄생이로구나!!'],
      ['sol_serin', '축하드려요, {me}님!! 솔라리스의 여덟 마을 주민 모두가 축제 준비를 하고 있어요! 앞으로도 솔라리스의 8개 마을 사이드 스토리, 신작물 재배, 6대 전설 포획까지 마음껏 즐겨 주세요!'],
    ],
    give: { shiny_lumi_ball: 1, astral_candy: 5 },
    toast: '🏆 제2부 솔라리스 군도 메인 스토리 완결! 랜덤 이로치 루미 볼 ×1 · 아스트랄 사탕 ×5 획득!',
  },
];

for (const ev of NEW_EVENTS) {
  data.events.push(ev);
}

writeFileSync(PATH, JSON.stringify(data, null, 2) + '\n', 'utf8');
console.log(`✔ 솔라리스 2부 10시간 대서사 반영 완료! chapters=${data.chapters.length}, events=${data.events.length} (솔라리스 20편)`);
