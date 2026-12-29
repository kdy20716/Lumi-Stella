// 솔라리스 스토리 인게임 실맵 시네마틱 컷씬 18종 & 엔딩 크레딧 + 집무실 쿠키 영상 디렉터
// - 8개 마을 전체의 회유 · 갈등 · 분쟁 · 파업 · 잠입 조사 · 이반 · 화해 · 최종 결전 · 집무실 반전까지
//   모든 컷신이 실제 방문 가능한 2.5D 인게임 맵 위에서 배우 이동·대치·카메라 팬/줌·리얼 SFX·신규 BGM으로 라이브 연출!
import Phaser from 'phaser';
import type { Dir, MapId, Weather } from '@shared/types';
import { sfx } from '../audio/Sfx';
import { music } from '../audio/Music';
import { Actor, cellCenter } from '../story/Actor';
import type { StoryHost } from '../story/StoryDirector';
import { showCredits, type CreditScene } from './Credits';
import { ui } from './UI';

export type CutsceneId =
  | 'solaris_harbor_clash'
  | 'solaris_harbor_debate'
  | 'solaris_harbor_reconcile'
  | 'solaris_sakura_feud'
  | 'solaris_sakura_expose'
  | 'solaris_rally'
  | 'solaris_miner_strike'
  | 'solaris_office_infiltrate'
  | 'solaris_conspiracy'
  | 'solaris_ship_archive'
  | 'solaris_water_riot'
  | 'solaris_lab_awakening'
  | 'solaris_oasis_turn'
  | 'solaris_aurora_fear'
  | 'solaris_mecha_deploy'
  | 'solaris_vesper_defect'
  | 'solaris_sky_warning'
  | 'solaris_citadel_siege'
  | 'solaris_neostella_birth'
  | 'solaris_001_liberation'
  | 'solaris_seventh_seed'
  | 'solaris_election_eve'
  | 'solaris_victory_vote'
  | 'solaris_cookie_ending';

/** 각 컷씬이 실제로 연출되는 방문 가능 인게임 맵 (전부 플레이어가 직접 걸어 들어갈 수 있는 실맵!) */
export const CUTSCENE_MAP: Record<CutsceneId, MapId> = {
  solaris_harbor_clash: 'sol_port',
  solaris_harbor_debate: 'in_sol_hq',
  solaris_harbor_reconcile: 'sol_port',
  solaris_sakura_feud: 'sol_sakura',
  solaris_sakura_expose: 'sol_sakura_maze',
  solaris_rally: 'sol_crystal',
  solaris_miner_strike: 'in_sol_forge',
  solaris_office_infiltrate: 'in_sol_office',
  solaris_conspiracy: 'sol_crystal_mine_1f',
  solaris_ship_archive: 'sol_sunken_ship',
  solaris_water_riot: 'sol_oasis',
  solaris_lab_awakening: 'in_sol_lab',
  solaris_oasis_turn: 'sol_oasis',
  solaris_aurora_fear: 'sol_aurora',
  solaris_mecha_deploy: 'sol_aurora_shrine',
  solaris_vesper_defect: 'sol_r8',
  solaris_sky_warning: 'sol_sky_tower_2f',
  solaris_citadel_siege: 'sol_citadel',
  solaris_neostella_birth: 'in_sol_citadel',
  solaris_001_liberation: 'in_sol_citadel',
  solaris_seventh_seed: 'sol_astral_sanctum',
  solaris_election_eve: 'sol_crystal',
  solaris_victory_vote: 'sol_crystal',
  solaris_cookie_ending: 'in_sol_office',
};

export const CUTSCENE_CATALOG: { id: CutsceneId; chapter: string; map: MapId; place: string; title: string; summary: string }[] = [
  { id: 'solaris_harbor_clash', chapter: '9장', map: 'sol_port', place: '에메랄드 산호항', title: '부두의 분열 — 생계인가 공존인가', summary: '제어 목걸이로 어부들을 회유하는 지배연맹과 이를 말리는 세레나·코랄의 충돌' },
  { id: 'solaris_harbor_debate', chapter: '9장', map: 'in_sol_hq', place: '산호항 탐험대 본부', title: '어부 조합 설득 & 단속대 난입', summary: '지원금 계약서를 들이미는 지배연맹 단속대와 덕수 조합장 사이의 팽팽한 갈등' },
  { id: 'solaris_harbor_reconcile', chapter: '9장', map: 'sol_port', place: '에메랄드 산호항', title: '산호항 화해와 제어 목걸이 폐기', summary: '음파 교란 공작이 폭로된 뒤 어부 조합이 눈물로 화해하며 공명회 지지를 선언' },
  { id: 'solaris_sakura_feud', chapter: '10장', map: 'sol_sakura', place: '벚빛 하나비 마을', title: '거짓 찌라시와 찢어진 이웃들', summary: '흉년 책임을 루미와 공명회에 돌리는 선전 속에 과수원 농부와 마을 이웃의 격한 언쟁' },
  { id: 'solaris_sakura_expose', chapter: '10장', map: 'sol_sakura_maze', place: '벚꽃 환상미궁', title: '개화 억제 장치와 성간단 문양', summary: '미궁 깊숙한 곳에서 베스퍼의 조작 장치를 적발하고 의문의 보라색 별 문양을 발견' },
  { id: 'solaris_rally', chapter: '11장', map: 'sol_crystal', place: '자수정 시티 · 솔라리스 중앙 대광장', title: '중앙 대광장 공개 토론 격돌', summary: '22명 이상의 군중이 모인 대광장에서 발렌의 파격 공약과 세레나의 공존 연설이 정면 충돌' },
  { id: 'solaris_miner_strike', chapter: '11장', map: 'in_sol_forge', place: '볼칸의 에테르 대장간', title: '자수정 광부 노조 집단 파업', summary: '파트너 루미를 강제 채굴에 빼앗기고 부상당한 광부들의 눈물 어린 증언' },
  { id: 'solaris_office_infiltrate', chapter: '11장', map: 'in_sol_office', place: '지배연맹 본부 · 대표 집무실', title: '대표 집무실 잠입 & 비밀 장부', summary: '유세로 비워진 발렌의 고급 집무실 책상에서 성간단 자금 거래 장부를 극비 확보' },
  { id: 'solaris_conspiracy', chapter: '11장', map: 'sol_crystal_mine_1f', place: '자수정 심층광산 1F', title: '심층광산 밀회 — 발렌과 제노', summary: '자수정 광산 깊은 곳에서 발렌·제노·닥터 크로노스의 비밀 거래와 제1 실험체 공개' },
  { id: 'solaris_ship_archive', chapter: '11장', map: 'sol_sunken_ship', place: '침몰한 고대 범선', title: '난파선 금고 — PROJECT 001 기록', summary: '아르카와 함께 본토에서 옮겨진 성간단 유전자 설계도와 지하 배양실 좌표를 해독' },
  { id: 'solaris_water_riot', chapter: '12장', map: 'sol_oasis', place: '황금 사원 오아시스', title: '식수 독점 폭동과 강제 서약서', summary: '유일한 우물을 점거해 지지 서약을 강요하는 지배연맹과 목마른 주민들의 일촉즉발 충돌' },
  { id: 'solaris_lab_awakening', chapter: '12장', map: 'in_sol_lab', place: '성간단 지하 비밀 연구실', title: '지하 비밀 연구실 실험체 3기 각성', summary: '비상 사이렌과 유리 파쇄음 속에 알파제로·바이오닉스·크로노메카가 연구실에서 각성' },
  { id: 'solaris_oasis_turn', chapter: '12장', map: 'sol_oasis', place: '황금 사원 오아시스', title: '서약서 파기 & 공명회 과반 역전', summary: '맑은 샘물이 돌아오자 주민들이 강제 서약서를 찢어 버리며 공명회 지지율 58% 돌파' },
  { id: 'solaris_aurora_fear', chapter: '13장', map: 'sol_aurora', place: '오로라 빙하 마을', title: '빙하 지진과 공포 선동 방송', summary: '지지율이 밀린 발렌이 괴물 루미 습격설로 설원 주민들을 공포로 몰아넣는 현장' },
  { id: 'solaris_mecha_deploy', chapter: '13장', map: 'sol_aurora_shrine', place: '오로라 빙하 신전', title: '제3 실험체 크로노메카 기동', summary: '빙하 신전의 극광 에너지를 흡수해 가동되는 강철 에스퍼 병기 크로노메카와의 대치' },
  { id: 'solaris_vesper_defect', chapter: '13장', map: 'sol_r8', place: '별빛 구름다리', title: '베스퍼의 눈물과 전향', summary: '지하 연구실의 참혹함을 목격하고 흔들린 베스퍼가 마지막 대결 후 출입 키를 넘겨주는 명장면' },
  { id: 'solaris_sky_warning', chapter: '13장', map: 'sol_sky_tower_2f', place: '천공의 탑 최상층', title: '구름을 찢는 001의 각성 파동', summary: '천공의 탑 정상에서 아스트라야와 함께 아스트랄 성채 상공의 거대 초능력 기둥을 목격' },
  { id: 'solaris_citadel_siege', chapter: '14장', map: 'sol_citadel', place: '아스트랄 성채 입구', title: '8개 마을 연합군의 성채 집결', summary: '산호항 어부·하나비 농부·자수정 광부·전향한 베스퍼가 모두 모여 공명회를 응원' },
  { id: 'solaris_neostella_birth', chapter: '14장', map: 'in_sol_citadel', place: '아스트랄 성채 대전당', title: '최종 실험체 001 폭주 각성', summary: '성채 대전당에서 구속을 부수고 깨어나는 실험체 001과 제노·발렌의 최후 결전' },
  { id: 'solaris_001_liberation', chapter: '14장', map: 'in_sol_citadel', place: '아스트랄 성채 대전당', title: '실험체 001의 해방과 교감', summary: '제노의 구속에서 풀려난 001이 주인공을 바라보며 포획 시 진명(ZENITH) 개방을 암시' },
  { id: 'solaris_seventh_seed', chapter: '14장', map: 'sol_astral_sanctum', place: '성좌의 성소', title: '일곱 번째 별씨앗 개화 & 솔라리온', summary: '성좌의 성소에 마지막 씨앗을 심자 황금빛 태양이 쏟아지며 솔라리온이 강림' },
  { id: 'solaris_election_eve', chapter: '15장', map: 'sol_crystal', place: '자수정 시티 · 솔라리스 중앙 대광장', title: '투표 전야 — 여덟 마을 대표단 감사제', summary: '갈등을 딛고 하나가 된 산호항·하나비·자수정·오아시스 주민 대표들이 대광장에 총집결' },
  { id: 'solaris_victory_vote', chapter: '15장', map: 'sol_crystal', place: '자수정 시티 · 솔라리스 중앙 대광장', title: '공명회 100% 승리 & 하모니아 강림', summary: '중앙 대광장 개표 100% 달성과 함께 하모니아·솔라리온이 축복하는 공존의 새벽' },
  { id: 'solaris_cookie_ending', chapter: '쿠키', map: 'in_sol_office', place: '지배연맹 본부 · 대표 집무실', title: '엔딩 후 쿠키 영상 (대표 집무실)', summary: '비 내리는 밤 발렌의 고급 집무실에 찾아온 제노 — "탕" 그리고 메인 화면 복귀' },
];

export interface InWorldCutsceneHost extends StoryHost {
  addCutActor(sprite: Phaser.GameObjects.Sprite): void;
  removeCutActor(sprite: Phaser.GameObjects.Sprite): void;
  addPlotActor(actor: Actor): void;
  removePlotActor(actor: Actor): void;
  setEnvOverride(env: { minutes?: number; weather?: Weather } | null): void;
  ringFx?(x: number, y: number, color: number, radius?: number, dur?: number): void;
  burstFx?(kind: 'dust' | 'spark' | 'leaf' | 'water' | 'heart', x: number, y: number): void;
  hidePlayer?(hide: boolean): void;
}

const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** 얇은 시네마 레터박스 + 장 제목 + (선택) 실시간 지지율 게이지를 투명하게 띄워 실제 인게임 2.5D 맵을 100% 살림 */
class CinemaOverlay {
  root: HTMLDivElement;
  topBar: HTMLDivElement;
  botBar: HTMLDivElement;
  titleEl: HTMLDivElement;
  subEl: HTMLDivElement;
  pollBox: HTMLDivElement;
  flashEl: HTMLDivElement;
  impactEl: HTMLDivElement;

  constructor(title: string, sub: string) {
    const root = document.createElement('div');
    root.style.cssText = 'position:fixed;inset:0;z-index:8800;pointer-events:none;font-family:Galmuri11,Galmuri9,Pretendard,sans-serif;';

    const topBar = document.createElement('div');
    topBar.style.cssText = 'position:absolute;top:0;left:0;right:0;height:46px;background:linear-gradient(180deg,rgba(6,6,12,.94),rgba(6,6,12,.82));border-bottom:1px solid rgba(255,215,106,.28);display:flex;align-items:center;justify-content:space-between;padding:0 22px;transform:translateY(-100%);transition:transform .45s ease;';
    const titleEl = document.createElement('div');
    titleEl.style.cssText = 'font-size:13px;font-weight:800;color:#ffe58a;letter-spacing:.08em;';
    titleEl.textContent = title;
    const subEl = document.createElement('div');
    subEl.style.cssText = 'font-size:11.5px;color:#cbd5e1;';
    subEl.textContent = sub;
    topBar.append(titleEl, subEl);

    const botBar = document.createElement('div');
    botBar.style.cssText = 'position:absolute;bottom:0;left:0;right:0;height:42px;background:linear-gradient(0deg,rgba(6,6,12,.94),rgba(6,6,12,.82));border-top:1px solid rgba(255,215,106,.28);transform:translateY(100%);transition:transform .45s ease;';

    const pollBox = document.createElement('div');
    pollBox.style.cssText = 'position:absolute;top:56px;left:50%;transform:translateX(-50%);width:min(430px,86vw);background:rgba(12,14,28,.86);border:1.5px solid rgba(255,215,106,.55);border-radius:12px;padding:7px 14px;display:none;box-shadow:0 8px 24px rgba(0,0,0,.45);';

    const flashEl = document.createElement('div');
    flashEl.style.cssText = 'position:absolute;inset:0;opacity:0;transition:opacity .12s ease;';

    const impactEl = document.createElement('div');
    impactEl.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:min(120px,18vw);font-weight:900;color:#ffffff;text-shadow:0 0 34px #ef4444,0 0 12px #000;opacity:0;transform:scale(.6);transition:opacity .12s ease,transform .18s cubic-bezier(.2,.9,.3,1);';

    root.append(topBar, botBar, pollBox, flashEl, impactEl);
    document.body.appendChild(root);
    this.root = root; this.topBar = topBar; this.botBar = botBar;
    this.titleEl = titleEl; this.subEl = subEl; this.pollBox = pollBox;
    this.flashEl = flashEl; this.impactEl = impactEl;

    if (ui.hud.node) ui.hud.node.style.display = 'none';
    if (ui.hotbar.node) ui.hotbar.node.style.display = 'none';

    requestAnimationFrame(() => {
      topBar.style.transform = 'translateY(0)';
      botBar.style.transform = 'translateY(0)';
    });
  }

  setPoll(pct: number, caption = '솔라리스 군도 여론 지지율') {
    const res = Math.round(pct), dom = Math.max(0, 100 - res);
    this.pollBox.style.display = 'block';
    this.pollBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;font-size:11.5px;font-weight:800;margin-bottom:4px">
        <span style="color:#58e8c8">🗳️ 공명회 ${res}%</span>
        <span style="color:#cbd5e1;font-size:10.5px;font-weight:600">${caption}</span>
        <span style="color:#ff7b8a">지배연맹 ${dom}%</span>
      </div>
      <div style="height:10px;border-radius:99px;background:#e11d48;overflow:hidden;border:1px solid rgba(255,255,255,.22)">
        <div style="height:100%;width:${res}%;background:linear-gradient(90deg,#14b8a6,#58e8c8);transition:width .7s ease"></div>
      </div>`;
  }

  async flash(color: string, holdMs = 140, fadeMs = 360) {
    this.flashEl.style.transition = 'opacity .06s ease';
    this.flashEl.style.background = color;
    this.flashEl.style.opacity = '1';
    await wait(holdMs);
    this.flashEl.style.transition = `opacity ${fadeMs}ms ease`;
    this.flashEl.style.opacity = '0';
  }

  async impactText(text: string, durationMs = 950) {
    this.impactEl.textContent = text;
    this.impactEl.style.opacity = '1';
    this.impactEl.style.transform = 'scale(1.06)';
    await wait(durationMs * 0.55);
    this.impactEl.style.transition = 'opacity .45s ease, transform .45s ease';
    this.impactEl.style.opacity = '0';
    this.impactEl.style.transform = 'scale(1.24)';
    await wait(durationMs * 0.45);
  }

  async close() {
    this.topBar.style.transform = 'translateY(-100%)';
    this.botBar.style.transform = 'translateY(100%)';
    this.pollBox.style.opacity = '0';
    await wait(420);
    this.root.remove();
    if (ui.hud.node) ui.hud.node.style.display = '';
    if (ui.hotbar.node) ui.hotbar.node.style.display = '';
  }
}

/** 실제 인게임 맵 위에서 배우·루미·카메라·조명을 직접 연출하는 시네마틱 실행기 (총 24편 실맵 컷씬!) */
export async function playInWorldCutscene(
  host: InWorldCutsceneHost,
  id: CutsceneId,
  heroName: string,
  opts?: { autoAdvanceMs?: number },
): Promise<void> {
  const sc = host.scene;
  const cam = sc.cameras.main;
  const grid = host.world.grid;
  const mapW = Math.floor(host.world.widthPx / 16);
  const mapH = Math.floor(host.world.heightPx / 16);
  const baseZoom = host.zoom;
  const spawnedActors: Actor[] = [];
  const spawnedSprites: Phaser.GameObjects.Sprite[] = [];

  const spawnActor = (aid: string, sheet: string, name: string, cx: number, cy: number, face: Dir = 'down') => {
    const meta = host.manifest.characters[sheet] ?? host.manifest.characters.villager;
    const [ox, oy] = grid.blocked(cx, cy) ? (grid.nearestOpen(cx, cy) ?? [cx, cy]) : [cx, cy];
    const p = cellCenter(ox, oy);
    const a = new Actor(sc, aid, sheet, p.x, p.y, meta, grid, name, baseZoom);
    a.face(face);
    host.addPlotActor(a);
    spawnedActors.push(a);
    return a;
  };

  const spawnLumi = (speciesId: string, cx: number, cy: number, scale = 1.65) => {
    const key = `lumi_${speciesId}`;
    const p = cellCenter(cx, cy);
    const sp = sc.add.sprite(p.x, p.y, sc.textures.exists(key) ? key : 'lumi_byeolmuri', 0)
      .setOrigin(0.5, 0.85)
      .setScale(scale)
      .setDepth(p.y + 40);
    if (sc.anims.exists(`${key}:down`)) sp.play(`${key}:down`);
    sp.setData('lift', 4);
    sc.tweens.add({ targets: sp, y: p.y - 6, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    host.addCutActor(sp);
    spawnedSprites.push(sp);
    return sp;
  };

  const focusOn = async (x: number, y: number, zoomMul = 1.25, dur = 650) => {
    cam.stopFollow();
    cam.pan(x, y, dur, 'Sine.easeInOut', true);
    cam.zoomTo(baseZoom * zoomMul, dur, 'Sine.easeInOut', true);
    await wait(dur + 60);
  };

  const say = (who: { name: string; title?: string; sprite: string; color?: string }, rawPages: string[]) => {
    const pages = rawPages.map((t) => t.replaceAll('{me}', heroName));
    if (opts?.autoAdvanceMs) {
      const p = ui.dialogue.say({ ...who, pages });
      const advance = async () => {
        for (let k = 0; k < pages.length; k++) {
          await wait(opts.autoAdvanceMs!);
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter' }));
          await wait(160);
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter' }));
        }
      };
      void advance();
      return p;
    }
    return ui.dialogue.say({ ...who, pages });
  };

  // 인물 프로필 (모두 고퀄리티 나노바나나 일러스트 자동 연동!)
  const SERENA  = { name: '세레나', title: '공명회 대표', sprite: 'sol_serin', color: '#1cc4a8' };
  const VALEN   = { name: '발렌', title: '지배연맹 대표', sprite: 'sol_valen', color: '#d83c4c' };
  const ZENO    = { name: '제노', title: '성간단 총수', sprite: 'villain_boss', color: '#8b5cf6' };
  const KRONOS  = { name: '닥터 크로노스', title: '성간단 수석 연구원', sprite: 'villain_sci1', color: '#38bdf8' };
  const VESPER  = { name: '베스퍼', title: '지배연맹 선전대장', sprite: 'sol_vesper', color: '#d946ef' };
  const CORAL   = { name: '코랄', title: '제1시련 수호자', sprite: 'sol_coral', color: '#06b6d4' };
  const KAEDE   = { name: '카에데', title: '제2시련 수호자', sprite: 'sol_kaede', color: '#f472b6' };
  const VOLCAN  = { name: '볼칸', title: '에테르 대장장이', sprite: 'sol_volcan', color: '#9333ea' };
  const ARKA    = { name: '아르카', title: '성좌 고고학자', sprite: 'sol_arka', color: '#d97706' };
  const LAMIA   = { name: '라미아', title: '제4시련 수호자', sprite: 'sol_lamia', color: '#ea580c' };
  const NORD    = { name: '노르드', title: '제5시련 수호자', sprite: 'sol_nord', color: '#0284c7' };
  const ASTRAYA = { name: '아스트라야', title: '제6시련 수호자', sprite: 'sol_astraya', color: '#6366f1' };
  const FISHER  = { name: '덕수 조합장', title: '산호항 어부 조합장', sprite: 'fisher', color: '#2b78a4' };
  const FARMER  = { name: '현태 농장주', title: '하나비 과수원 대표', sprite: 'villager', color: '#b8683c' };
  const MINER   = { name: '철수 반장', title: '자수정 광부 노조 대표', sprite: 'miner', color: '#7c52a8' };
  const ENF     = { name: '지배연맹 단속대', title: '지배연맹 치안반', sprite: 'sol_grunt', color: '#b82848' };
  const SYS     = { name: '연구실 경보', title: 'EMERGENCY', sprite: 'villain_sci1', color: '#ef4444' };

  const meta = CUTSCENE_CATALOG.find((c) => c.id === id) ?? CUTSCENE_CATALOG[0];
  const ov = new CinemaOverlay(`${meta.chapter} · ${meta.title}`, `📍 ${meta.place}`);
  const [px0, py0] = host.player.cell();
  const PLAZA_CENTER: Partial<Record<MapId, [number, number]>> = {
    sol_port:    [32, 30], // 산호항 중앙 석조 광장 (나무·건물 없음)
    sol_sakura:  [33, 29], // 하나비 마을 중앙 석조 광장
    sol_crystal: [37, 27], // 자수정 시티 솔라리스 중앙 대광장
    sol_oasis:   [32, 30], // 황금 사원 오아시스 중앙 석조 광장
    sol_aurora:  [32, 30], // 오로라 빙하 마을 중앙 광장
    sol_r8:      [24, 15], // 별빛 구름다리 눈길 중앙 (풀숲 밖)
  };
  const plaza = PLAZA_CENTER[host.mapId];
  const safeCx = plaza ? plaza[0] : Math.max(7, Math.min(mapW - 7, px0));
  const safeCy = plaza ? plaza[1] : Math.max(7, Math.min(mapH - 7, py0 - 1));
  if (plaza) host.hidePlayer?.(true);

  try {
    // ── 9장: 산호항 부두 분열 ──
    if (id === 'solaris_harbor_clash') {
      music.play('sol_rally');
      const serena = spawnActor('c_ser', 'sol_serin', '세레나', safeCx - 2, safeCy, 'right');
      const coral  = spawnActor('c_cor', 'sol_coral', '코랄', safeCx - 4, safeCy + 1, 'right');
      const fisher = spawnActor('c_fsh', 'fisher', '덕수 조합장', safeCx + 2, safeCy, 'left');
      const enf    = spawnActor('c_enf', 'sol_grunt', '지배연맹 단속대', safeCx + 4, safeCy + 1, 'left');
      ov.setPoll(15, '산호항 부두 분쟁 · 지배연맹 우세');
      await focusOn(cellCenter(safeCx, safeCy).x, cellCenter(safeCx, safeCy).y, 1.24, 650);
      await fisher.hop(1);
      await say(FISHER, ['당장 배에 기름 넣을 돈도 떨어졌는데 공존 타령만 하라고?! 지배연맹이 제어 목걸이만 쓰면 만선을 보장한다지 않소!']);
      await serena.walkTo(safeCx - 1, safeCy);
      await say(SERENA, ['덕수 조합장님, 제발요! 강제로 묶인 루미의 눈물을 딛고 얻은 풍어는 오래가지 못해요!']);
      await enf.hop(1);
      await say(ENF, ['어부 양반들, 고민할 거 없소! 탐험대 본부 앞에서 바로 지원금 계약서 써 드리겠소!']);
      coral.face('right');
    }

    // ── 9장: 탐험대 본부 어부 설득 & 단속대 난입 ──
    else if (id === 'solaris_harbor_debate') {
      music.play('crisis');
      const fisher = spawnActor('c_fsh', 'fisher', '덕수 조합장', 8, 6, 'down');
      const serena = spawnActor('c_ser', 'sol_serin', '세레나', 6, 7, 'right');
      const enf    = spawnActor('c_enf', 'sol_grunt', '지배연맹 단속대', 11, 8, 'left');
      await focusOn(cellCenter(9, 7).x, cellCenter(9, 7).y, 1.22, 600);
      await fisher.hop(1);
      await say(FISHER, ['세레나 대표… 나도 루미를 괴롭히고 싶진 않아. 하지만 며칠째 바다에 물고기 한 마리 안 비치는데 어쩌란 말인가!']);
      await enf.walkTo(9, 8);
      await say(ENF, ['시간 끌지 마! 방해하는 본토 애송이부터 처리하고 도장 찍게 만들어 주지!']);
      serena.face('right');
    }

    // ── 9장: 산호항 화해 & 제어 목걸이 폐기 ──
    else if (id === 'solaris_harbor_reconcile') {
      music.play('sol_plaza');
      const fisher = spawnActor('c_fsh', 'fisher', '덕수 조합장', safeCx, safeCy, 'left');
      const serena = spawnActor('c_ser', 'sol_serin', '세레나', safeCx - 2, safeCy, 'right');
      const coral  = spawnActor('c_cor', 'sol_coral', '코랄', safeCx + 2, safeCy, 'left');
      const f1 = spawnActor('c_f1', 'fisher', '어부', safeCx - 2, safeCy + 2, 'up');
      const f2 = spawnActor('c_f2', 'swimmer', '선원', safeCx + 2, safeCy + 2, 'up');
      ov.setPoll(18, '음파 교란 공작 폭로!');
      await focusOn(fisher.x, fisher.y, 1.24, 600);
      await say(FISHER, ['지배연맹 놈들이 일부러 음파 교란기로 우리 고기 떼를 쫓아 놓고 돈으로 회유하려 했다니… 내가 완전히 속았어!']);
      ov.setPoll(26, '산호항 어부 조합 공명회 지지 선언!');
      sfx.play('cheer');
      host.burstFx?.('heart', serena.x, serena.y);
      for (const a of [fisher, serena, coral, f1, f2]) void a.hop(2);
      await say(CORAL, ['보세요! 어부 조합 분들이 제어 목걸이를 모두 바다 밖에 내다 버리자 산호 루미들이 환호하며 돌아왔어요!']);
    }

    // ── 10장: 하나비 마을 거짓 선전과 이웃 갈등 ──
    else if (id === 'solaris_sakura_feud') {
      music.play('sol_rally');
      const farmer = spawnActor('c_frm', 'villager', '현태 농장주', safeCx + 2, safeCy, 'left');
      const kaede  = spawnActor('c_kae', 'sol_kaede', '카에데', safeCx - 2, safeCy, 'right');
      const n1 = spawnActor('c_n1', 'lass', '찻집 이웃', safeCx - 3, safeCy + 2, 'up');
      const n2 = spawnActor('c_n2', 'woodcutter', '과수원 일꾼', safeCx + 3, safeCy + 2, 'up');
      ov.setPoll(26, '하나비 마을 이웃 분쟁 발생');
      await focusOn(cellCenter(safeCx, safeCy).x, cellCenter(safeCx, safeCy).y, 1.25, 650);
      await farmer.hop(1);
      await say(FARMER, ['전단지에 다 적혀 있잖소! 공명회가 야생 루미를 방치해서 벚꽃 열매가 씨가 말랐다고! 당장 책임지시오!']);
      await kaede.hop(1);
      await say(KAEDE, ['현태님, 20년 넘게 함께 지낸 이웃들을 의심하게 만드는 저 거짓 전단지에 속으시면 안 돼요!']);
      n1.face('right'); n2.face('left');
    }

    // ── 10장: 벚꽃 환상미궁 조작 장치 & 성간단 문양 발각 ──
    else if (id === 'solaris_sakura_expose') {
      music.play('crisis');
      const vesper = spawnActor('c_vsp', 'sol_vesper', '베스퍼', safeCx, safeCy - 1, 'down');
      await focusOn(vesper.x, vesper.y, 1.32, 600);
      sfx.play('shatter');
      host.ringFx?.(vesper.x, vesper.y - 8, 0xf472b6, 2.0, 0.7);
      await say(VESPER, ['어머, 개화 억제 장치까지 찾아냈네? 이 마을 사람들 서로 싸우게 만들려고 얼마나 공들였는데… 네가 방해하게 둘 순 없지!']);
    }

    // ── 11장: 자수정 시티 솔라리스 중앙 대광장 공개 토론 (22명+ 군중!) ──
    else if (id === 'solaris_rally') {
      music.play('sol_rally');
      host.hidePlayer?.(true);
      const isPlaza = host.mapId === 'sol_crystal';
      const baseCx = isPlaza ? 37 : safeCx;
      const baseCy = isPlaza ? 27 : safeCy;
      const serena = spawnActor('cut_serena', 'sol_serin', '세레나', baseCx - 3, baseCy, 'right');
      const valen  = spawnActor('cut_valen', 'sol_valen', '발렌', baseCx + 3, baseCy, 'left');
      const crowd = [
        spawnActor('cut_c1', 'villager', '광장 시민', baseCx - 6, baseCy + 2, 'up'),
        spawnActor('cut_c2', 'fisher', '산호항 어부', baseCx - 4, baseCy + 2, 'up'),
        spawnActor('cut_c3', 'lass', '하나비 주민', baseCx - 1, baseCy + 3, 'up'),
        spawnActor('cut_c4', 'ace_m', '청년 트레이너', baseCx + 1, baseCy + 3, 'up'),
        spawnActor('cut_c5', 'ace_f', '여행객', baseCx + 4, baseCy + 2, 'up'),
        spawnActor('cut_c6', 'gentleman', '자수정 시민', baseCx + 6, baseCy + 2, 'up'),
      ];
      ov.setPoll(38, '솔라리스 중앙 대광장 공개 정책 토론');
      await focusOn(cellCenter(baseCx, baseCy + 2).x, cellCenter(baseCx, baseCy + 2).y, 1.04, 700);
      await focusOn(valen.x, valen.y + 8, 1.24, 600);
      await valen.hop(1);
      await say(VALEN, [
        '솔라리스 시민 여러분! 루미를 야생에 풀어놓자는 순진한 말로는 가난을 못 이깁니다! 지배연맹에 표를 주시면 에테르 산업 혁명과 전 시민 배당금을 약속합니다!',
        '저 전광판을 보시오! 중도 시민들이 다시 우리 지배연맹으로 돌아서고 있다!',
      ]);
      ov.setPoll(32, '발렌의 배당금 공약 · 중도층 동요');
      await focusOn(serena.x, serena.y + 8, 1.24, 600);
      await serena.hop(2);
      sfx.play('cheer');
      await say(SERENA, [
        '속지 마세요, 여러분! 루미를 강제로 착취해서 만든 번영은 결국 우리 모두의 터전을 망가뜨릴 뿐이에요!',
        `${heroName}님… 자수정 광산 광부들이 파업에 들어갔다는 소식이 들려요. 볼칸님의 대장간에서 진실을 확인해 주세요!`,
      ]);
      for (const c of crowd) void c.hop(1);
      await wait(400);
    }

    // ── 11장: 볼칸의 에테르 대장간 광부 노조 파업 ──
    else if (id === 'solaris_miner_strike') {
      music.play('crisis');
      const volcan = spawnActor('c_vlc', 'sol_volcan', '볼칸', 6, 6, 'right');
      const miner  = spawnActor('c_mnr', 'miner', '철수 반장', 9, 6, 'left');
      const m2     = spawnActor('c_m2', 'miner', '부상 광부', 10, 7, 'left');
      await focusOn(cellCenter(8, 6).x, cellCenter(8, 6).y, 1.22, 600);
      await miner.hop(1);
      await say(MINER, ['발렌 놈이 대광장에서는 시민 배당금을 떠들면서, 뒤로는 광산에 무장 경비를 세워 우리 파트너 루미들을 강제로 24시간 채굴에 부리고 있단 말이오!']);
      await volcan.hop(1);
      await say(VOLCAN, ['이건 단순한 선거가 아니네! 대체 그 막대한 에테르를 누구에게 넘기는지, 자수정 시티 남동쪽 발렌의 집무실을 조사해 봐야겠어!']);
      m2.face('left');
    }

    // ── 11장: 지배연맹 대표 집무실 잠입 & 비밀 자금 장부 확보 ──
    else if (id === 'solaris_office_infiltrate') {
      music.play('sol_office');
      host.setEnvOverride({ minutes: 19 * 60 + 20, weather: 'sunny' });
      const serena = spawnActor('c_ser', 'sol_serin', '세레나', 10, 11, 'up');
      await focusOn(cellCenter(10, 7).x, cellCenter(10, 7).y, 1.12, 650);
      await serena.walkTo(10, 7);
      sfx.play('heartbeat');
      await say(SERENA, ['…조용히 해요, 발렌 대표가 유세로 자리를 비운 지금뿐이에요. 책상 서랍에 잠겨 있던 암호 장부를 열었어요!']);
      await say(SERENA, ['이럴 수가…!! 「지배연맹 선거 자금 전액 지원: 성간단 총수 제노 — 조건: 심층광산 에테르 및 실험체 001 프로젝트 엄호」!!']);
    }

    // ── 11장: 자수정 심층광산 비밀 회동 (발렌 · 제노 · 크로노스) ──
    else if (id === 'solaris_conspiracy') {
      music.play('sol_lab');
      const valen  = spawnActor('cut_valen', 'sol_valen', '발렌', safeCx - 2, safeCy, 'right');
      const zeno   = spawnActor('cut_zeno', 'villain_boss', '제노', safeCx + 2, safeCy, 'left');
      const kronos = spawnActor('cut_kronos', 'villain_sci1', '닥터 크로노스', safeCx + 4, safeCy + 1, 'left');
      await focusOn((valen.x + zeno.x) / 2, zeno.y - 6, 1.32, 700);
      await say(VALEN, ['약속한 선거 자금과 선전 장치는 잘 받았다. 하지만 정말로 그 전설급 실험체를 네 손으로 만들어 낼 수 있는 건가, 제노?']);
      sfx.play('heartbeat');
      await focusOn(zeno.x, zeno.y - 6, 1.38, 550);
      await say(ZENO, ['후후… 루미나 본토에서 성가신 꼬마 때문에 계획이 틀어졌을 때, 난 미완성 「실험체 001 설계도」만 챙겨 이 섬으로 건너왔다.']);
      await say(KRONOS, ['자수정 광맥의 에테르만 공급되면 제1·제2·제3 실험체는 물론, 모든 것을 뛰어넘는 최종 실험체 「001」이 완성됩니다!']);
      host.ringFx?.(zeno.x, zeno.y, 0x9333ea, 1.8, 0.7);
      await say(ZENO, ['군도를 둘로 갈라 사람들의 눈을 유세에 묶어 두어라, 발렌. 그동안 우리 성간단은 지하 연구소에서 최종 병기를 완성할 테니…!']);
      await kronos.walkTo(safeCx + 5, safeCy - 2);
    }

    // ── 11장: 침몰한 고대 범선 성간단 기록 해독 ──
    else if (id === 'solaris_ship_archive') {
      music.play('sol_lab');
      const arka = spawnActor('c_ark', 'sol_arka', '아르카', safeCx, safeCy, 'down');
      await focusOn(arka.x, arka.y, 1.28, 650);
      await say(ARKA, ['방수 금고 암호를 풀었어요! 성간단 총수 제노는 태양신전 오아시스 지하에 비밀 배양실을 짓고, 독성 폐수를 그대로 오아시스 수맥으로 흘려보내고 있어요!']);
    }

    // ── 12장: 태양신전 오아시스 식수 독점 폭동 ──
    else if (id === 'solaris_water_riot') {
      music.play('sol_rally');
      const lamia = spawnActor('c_lam', 'sol_lamia', '라미아', safeCx - 2, safeCy, 'right');
      const enf   = spawnActor('c_enf', 'sol_grunt', '우물 통제반', safeCx + 2, safeCy, 'left');
      const v1 = spawnActor('c_v1', 'villager', '목마른 주민', safeCx - 3, safeCy + 2, 'up');
      const v2 = spawnActor('c_v2', 'lady', '오아시스 시민', safeCx + 1, safeCy + 2, 'up');
      ov.setPoll(44, '오아시스 식수 독점 갈등 · 일촉즉발');
      await focusOn(cellCenter(safeCx, safeCy).x, cellCenter(safeCx, safeCy).y, 1.25, 650);
      await enf.hop(1);
      await say(ENF, ['맑은 물 한 통 받고 싶으면 지배연맹 지지 서약서에 지장부터 찍어! 공명회 지지자한텐 물 한 방울도 못 준다!']);
      await lamia.walkTo(safeCx - 1, safeCy);
      await say(LAMIA, ['당장 비켜!! 생존이 걸린 식수를 인질로 표를 협박하다니, 네놈들은 인간도 아니야!!']);
      v1.face('right'); v2.face('left');
    }

    // ── 12장: 성간단 지하 비밀 연구실 실험체 3기 각성 ──
    else if (id === 'solaris_lab_awakening') {
      music.play('sol_lab');
      host.hidePlayer?.(true);
      const kronos = spawnActor('cut_kronos', 'villain_sci1', '닥터 크로노스', 10, 8, 'up');
      void kronos.hop(1);
      const serena = spawnActor('cut_serena', 'sol_serin', '세레나', 10, 12, 'up');
      const mid = cellCenter(10, 7);
      await focusOn(mid.x, mid.y, 1.22, 650);

      sfx.play('alarm');
      void ov.flash('rgba(239,68,68,0.42)', 160, 400);
      cam.shake(380, 0.015);
      await say(SYS, ['⚠ 경고! 지하 비밀 연구실 제1~3 배양 캡슐 임계치 돌파! 인공 실험체 3기의 제어 굴레가 파손되었습니다!']);

      sfx.play('shatter');
      setTimeout(() => sfx.play('sk_psy'), 220);
      void ov.flash('rgba(224,242,254,0.75)', 120, 420);
      cam.shake(450, 0.02);
      const p1 = spawnLumi('proto_alpha', 6, 7, 1.55);
      const p2 = spawnLumi('proto_venom', 10, 5, 1.55);
      const p3 = spawnLumi('proto_mecha', 14, 7, 1.55);
      host.ringFx?.(p1.x, p1.y, 0xe879f9, 2.0, 0.8);
      host.ringFx?.(p2.x, p2.y, 0x4ade80, 2.0, 0.8);
      host.ringFx?.(p3.x, p3.y, 0x38bdf8, 2.0, 0.8);
      await wait(650);

      await say(KRONOS, ['눈을 떠라, 성간단의 피조물들이여! 초능력 결정체 「알파제로」, 맹독 갑주 「바이오닉스」, 성좌 병기 「크로노메카」!']);
      await serena.walkTo(10, 10);
      await say(SERENA, ['너무해요…! 고통 속에 억지로 만들어진 루미들을 무기로 쓰다니! 저 아이들의 폭주를 멈추고 해방시켜야 해요!']);
    }

    // ── 12장: 오아시스 서약서 파기 & 공명회 지지율 과반(58%) 돌파 ──
    else if (id === 'solaris_oasis_turn') {
      music.play('sol_plaza');
      const lamia  = spawnActor('c_lam', 'sol_lamia', '라미아', safeCx - 1, safeCy, 'down');
      const serena = spawnActor('c_ser', 'sol_serin', '세레나', safeCx + 1, safeCy, 'down');
      const c1 = spawnActor('c_v1', 'villager', '오아시스 주민', safeCx - 2, safeCy + 2, 'up');
      const c2 = spawnActor('c_v2', 'lady', '상인', safeCx + 2, safeCy + 2, 'up');
      ov.setPoll(46, '오염수 차단 · 맑은 샘물 복구');
      await focusOn(cellCenter(safeCx, safeCy).x, cellCenter(safeCx, safeCy).y, 1.24, 600);
      ov.setPoll(58, '🎉 공명회 지지율 58% — 과반 역전!');
      sfx.play('cheer');
      host.burstFx?.('heart', serena.x, serena.y);
      for (const a of [lamia, serena, c1, c2]) void a.hop(3);
      await say(LAMIA, ['해냈어!! 주민들이 강제 서약서를 전부 찢어 버리고 공명회 편에 섰다고! 드디어 민심이 뒤집혔어!']);
    }

    // ── 13장: 오로라 빙하 마을 공포 선동과 지진 ──
    else if (id === 'solaris_aurora_fear') {
      music.play('sol_rally');
      const nord = spawnActor('c_nrd', 'sol_nord', '노르드', safeCx, safeCy, 'down');
      const v1 = spawnActor('c_s1', 'skier', '겁먹은 주민', safeCx - 2, safeCy + 2, 'up');
      const v2 = spawnActor('c_s2', 'hiker', '설원 등산가', safeCx + 2, safeCy + 2, 'up');
      await focusOn(nord.x, nord.y, 1.24, 650);
      sfx.play('thunder');
      cam.shake(450, 0.018);
      await say(NORD, ['또 빙하 신전 쪽에서 진동이 울렸군… 발렌이 지지율이 밀리자 강철 병기로 마을을 흔들며 「무력 통제만이 살길」이라고 공포를 조장하고 있어!']);
      v1.face('up'); v2.face('up');
    }

    // ── 13장: 오로라 빙하 신전 제3 실험체 크로노메카 기동 ──
    else if (id === 'solaris_mecha_deploy') {
      music.play('sol_lab');
      const mecha = spawnLumi('proto_mecha', safeCx, safeCy - 2, 1.85);
      await focusOn(mecha.x, mecha.y, 1.3, 650);
      sfx.play('alarm');
      host.ringFx?.(mecha.x, mecha.y, 0x38bdf8, 2.4, 0.85);
      cam.shake(400, 0.02);
      await wait(500);
    }

    // ── 13장: 별빛 구름다리 — 베스퍼의 눈물과 전향 ──
    else if (id === 'solaris_vesper_defect') {
      music.play('rival');
      const vesper = spawnActor('c_vsp', 'sol_vesper', '베스퍼', safeCx, safeCy - 1, 'down');
      await focusOn(vesper.x, vesper.y + 8, 1.32, 700);
      await vesper.walkTo(safeCx, safeCy);
      await say(VESPER, ['…나도 처음엔 지배연맹이 옳다고 믿었어. 하지만 지하 연구실에서 쇠사슬에 묶여 울부짖는 루미들을 본 순간 알았지… 우리가 괴물이 되어 가고 있다는 걸.']);
      await say(VESPER, ['마지막 승부를 받아 줘. 그리고 날 꺾고 아스트랄 성채로 올라가 제노와 발렌을 멈춰 줘!']);
    }

    // ── 13장: 천공의 탑 최상층 — 성채 상공 001 각성 파동 ──
    else if (id === 'solaris_sky_warning') {
      music.play('omen');
      const astraya = spawnActor('c_ast', 'sol_astraya', '아스트라야', safeCx, safeCy - 1, 'up');
      await focusOn(astraya.x, astraya.y - 12, 1.25, 700);
      sfx.play('thunder');
      void ov.flash('rgba(34,211,238,0.55)', 140, 480);
      cam.shake(500, 0.02);
      host.ringFx?.(astraya.x, astraya.y - 24, 0x22d3ee, 3.0, 1.1);
      await say(ASTRAYA, ['하늘이 갈라지고 있어…! 아스트랄 성채 최심부에서 최종 실험체 「001」이 구속을 깨고 깨어난 것이다!!']);
    }

    // ── 14장: 아스트랄 성채 입구 — 8개 마을 연합군 집결 ──
    else if (id === 'solaris_citadel_siege') {
      music.play('sol_rally');
      const serena = spawnActor('c_ser', 'sol_serin', '세레나', safeCx - 2, safeCy, 'up');
      const vesper = spawnActor('c_vsp', 'sol_vesper', '베스퍼', safeCx + 2, safeCy, 'up');
      const fisher = spawnActor('c_fsh', 'fisher', '덕수 조합장', safeCx - 4, safeCy + 1, 'up');
      const farmer = spawnActor('c_frm', 'villager', '현태 농장주', safeCx + 4, safeCy + 1, 'up');
      ov.setPoll(84, '여덟 마을 연합 · 성채 앞 총집결!');
      await focusOn(cellCenter(safeCx, safeCy).x, cellCenter(safeCx, safeCy).y, 1.18, 650);
      sfx.play('cheer');
      for (const a of [serena, vesper, fisher, farmer]) void a.hop(2);
      await say(SERENA, ['산호항, 하나비, 자수정, 오아시스, 오로라, 하늘나루… 우리가 마음을 모은 모든 이웃들이 함께해 주고 있어요! 자, 대전당으로 들어가요!']);
    }

    // ── 14장: 아스트랄 성채 대전당 — 최종 실험체 001 폭주 각성 ──
    else if (id === 'solaris_neostella_birth') {
      music.play('sol_boss_001');
      const zeno  = spawnActor('cut_zeno', 'villain_boss', '제노', 8, 10, 'down');
      const valen = spawnActor('cut_valen', 'sol_valen', '발렌', 6, 11, 'down');
      zeno.face('down');
      const altar = cellCenter(8, 8);
      await focusOn(altar.x, altar.y, 1.32, 700);

      sfx.play('alarm');
      void ov.flash('rgba(34,211,238,0.5)', 140, 380);
      cam.shake(520, 0.022);
      await say(SYS, ['⚡ 프로젝트 「001」 구속 장치 완전 파손! 미확인 초능력 반응 임계치 초과!!']);

      sfx.play('shatter');
      setTimeout(() => sfx.play('sk_psy'), 180);
      void ov.flash('rgba(240,253,255,0.88)', 160, 520);
      cam.shake(600, 0.028);
      const sub001 = spawnLumi('nyx_aether', 8, 7, 2.05);
      host.ringFx?.(sub001.x, sub001.y, 0x22d3ee, 2.8, 1.0);
      host.ringFx?.(sub001.x, sub001.y, 0xe879f9, 2.2, 0.85);
      await wait(700);

      await say(ZENO, ['보아라! 본토의 실패를 딛고 기어코 완성해 낸 최종 인공 실험체— 코드명 「001」이다!']);
      await valen.hop(1);
      await say(VALEN, ['크하하! 저 압도적인 힘을 보아라! 이제 솔라리스의 모든 루미는 내 지배연맹 앞에 무릎 꿇게 될 것이다!']);
    }

    // ── 14장: 실험체 001 해방과 교감 (포획 시 진명 ZENITH 개방 예고!) ──
    else if (id === 'solaris_001_liberation') {
      music.play('sol_dawn');
      const sub001 = spawnLumi('nyx_aether', 8, 7, 1.95);
      const serena = spawnActor('c_ser', 'sol_serin', '세레나', 8, 10, 'up');
      await focusOn(sub001.x, sub001.y + 10, 1.3, 650);
      host.ringFx?.(sub001.x, sub001.y, 0x58e8c8, 2.4, 0.9);
      ov.setPoll(92, '지배연맹 뒷배 붕괴 · 지지율 92%!');
      await say(SERENA, [
        '보세요… 제노의 제어 굴레가 부서진 실험체 「001」이 더 이상 폭주하지 않고 조용히 {me}님을 바라보고 있어요!',
        '만약 {me}님이 대전당에서 「001」과 정면으로 마주해 포획해 주신다면… 이 아이의 진짜 이름도 마침내 깨어날 거예요!',
      ]);
      serena.face('up');
    }

    // ── 14장: 성좌의 성소 — 일곱 번째 별씨앗 개화 & 솔라리온 강림 ──
    else if (id === 'solaris_seventh_seed') {
      music.play('sol_dawn');
      const solarion = spawnLumi('solarion', safeCx, safeCy - 2, 2.0);
      await focusOn(solarion.x, solarion.y, 1.28, 700);
      sfx.play('cheer');
      void ov.flash('rgba(255,244,180,0.7)', 150, 500);
      host.ringFx?.(solarion.x, solarion.y, 0xfb923c, 3.0, 1.1);
      await wait(700);
    }

    // ── 15장: 자수정 시티 중앙 대광장 투표 전야 감사제 ──
    else if (id === 'solaris_election_eve') {
      music.play('sol_plaza');
      host.hidePlayer?.(true);
      const baseCx = host.mapId === 'sol_crystal' ? 37 : safeCx;
      const baseCy = host.mapId === 'sol_crystal' ? 27 : safeCy;
      const serena = spawnActor('c_ser', 'sol_serin', '세레나', baseCx, baseCy, 'down');
      const fisher = spawnActor('c_fsh', 'fisher', '덕수 조합장', baseCx - 3, baseCy + 1, 'down');
      const farmer = spawnActor('c_frm', 'villager', '현태 농장주', baseCx + 3, baseCy + 1, 'down');
      const miner  = spawnActor('c_mnr', 'miner', '철수 반장', baseCx - 5, baseCy + 2, 'down');
      const vesper = spawnActor('c_vsp', 'sol_vesper', '베스퍼', baseCx + 5, baseCy + 2, 'down');
      ov.setPoll(94, '투표 전야 · 8개 마을 대표단 총집결');
      await focusOn(serena.x, serena.y + 12, 1.06, 700);
      sfx.play('cheer');
      for (const a of [serena, fisher, farmer, miner, vesper]) void a.hop(2);
      await say(FISHER, ['산호항 어부들, 하나비 농부들, 자수정 광부들 모두 한자리에 모였네! 갈등을 딛고 하나 된 이 광경, 평생 못 잊을 걸세!']);
      await say(VESPER, ['…나도 이번엔 공명회에 한 표 던졌어. {me}, 네가 이 섬의 마음을 정말로 바꿔 놨구나.']);
    }

    // ── 15장: 자수정 시티 솔라리스 중앙 대광장 공명회 100% 승리 & 하모니아 강림 ──
    else if (id === 'solaris_victory_vote') {
      music.play('sol_dawn');
      host.hidePlayer?.(true);
      host.setEnvOverride({ minutes: 6 * 60 + 40, weather: 'sunny' });
      const isPlaza = host.mapId === 'sol_crystal';
      const cx = isPlaza ? 37 : safeCx;
      const cy = isPlaza ? 27 : safeCy;
      const serena = spawnActor('cut_serena', 'sol_serin', '세레나', cx, cy + 1, 'down');
      const crowd = [
        spawnActor('cut_v1', 'villager', '산호항 주민', cx - 5, cy + 3, 'up'),
        spawnActor('cut_v2', 'fisher', '어부', cx - 3, cy + 3, 'up'),
        spawnActor('cut_v3', 'lass', '하나비 주민', cx - 1, cy + 4, 'up'),
        spawnActor('cut_v4', 'ace_m', '자수정 시민', cx + 1, cy + 4, 'up'),
        spawnActor('cut_v5', 'ace_f', '오로라 주민', cx + 3, cy + 3, 'up'),
        spawnActor('cut_v6', 'explorer', '하늘나루 주민', cx + 5, cy + 3, 'up'),
      ];
      ov.setPoll(88, '중앙 대광장 최종 개표 진행 중…');
      await focusOn(serena.x, serena.y + 4, 1.08, 700);
      await wait(550);
      ov.setPoll(100, '🏆 공명회 압도적 승리 · 공존의 새벽!');
      sfx.play('cheer');
      void ov.flash('rgba(255,248,200,0.65)', 140, 500);

      const harmonia = spawnLumi('harmony_celest', cx - 2, cy - 1, 1.85);
      const solarion = spawnLumi('solarion', cx + 2, cy - 1, 1.85);
      host.ringFx?.(harmonia.x, harmonia.y, 0xffd76a, 2.5, 1.0);
      host.ringFx?.(solarion.x, solarion.y, 0xfb923c, 2.5, 1.0);
      host.burstFx?.('heart', serena.x, serena.y);
      for (const c of crowd) void c.hop(3);
      await wait(650);

      await say(SERENA, [
        `${heroName}님!! 지지율 100%… 대광장에 모인 여덟 마을의 모든 주민이 루미와 함께 살아가는 「공명회」의 미래를 선택해 주었어요!`,
        '공존의 전설 「하모니아」와 태양의 신화 「솔라리온」도 이 새벽을 축복하고 있어요. 정말 고마워요!',
      ]);
    }

    // ── 엔딩 후 쿠키 영상: 비 내리는 밤, 발렌의 고급 대표 집무실 (in_sol_office 실맵!!) ──
    else if (id === 'solaris_cookie_ending') {
      music.play('sol_office');
      host.hidePlayer?.(true);
      host.setEnvOverride({ minutes: 22 * 60 + 40, weather: 'rain' });
      sfx.play('thunder');

      const valen = spawnActor('cut_valen', 'sol_valen', '발렌', 10, 7, 'down');
      const officeCenter = cellCenter(10, 6);
      await focusOn(officeCenter.x, officeCenter.y + 8, 1.0, 900);

      await valen.walkTo(8, 7);
      await valen.walkTo(11, 7);
      await valen.walkTo(10, 7);
      valen.face('down');

      sfx.play('heartbeat');
      const zeno = spawnActor('cut_zeno', 'villain_boss', '제노', 10, 12, 'up');
      await zeno.walkTo(10, 9);
      zeno.face('up');
      valen.face('down');

      await focusOn(cellCenter(10, 7).x, cellCenter(10, 7).y + 4, 1.15, 650);

      await valen.hop(1);
      await say(VALEN, ['이게 어떻게 된 건가?! 실험체들은? 계획이 다르지 않소?!']);
      await wait(450);

      sfx.play('heartbeat');
      await say(ZENO, ['아니?']);
      await say(ZENO, ['계획은 이제 막 시작했을 뿐이네.']);
      await wait(320);
      await say(ZENO, ['더 이상 자네는 필요가 없어.']);

      await wait(520);
      sfx.play('gunshot');
      cam.shake(460, 0.026);
      host.ringFx?.(zeno.x, zeno.y - 10, 0xffd76a, 1.3, 0.35);
      host.ringFx?.(valen.x, valen.y - 6, 0xef4444, 1.9, 0.6);
      void ov.flash('rgba(255,245,230,0.92)', 90, 380);

      valen.label?.setVisible(false);
      sc.tweens.add({
        targets: valen.sprite,
        scaleY: 0.28,
        scaleX: 1.25,
        alpha: 0.5,
        angle: -90,
        y: valen.sprite.y + 8,
        duration: 380,
        ease: 'Quad.easeIn',
      });
      await ov.impactText('탕!!', 950);
      await wait(900);

      zeno.face('down');
      await zeno.walkTo(10, 12);
      await zeno.vanish();
      await wait(900);

      await showToBeContinued();
    }
  } finally {
    host.setEnvOverride(null);
    host.hidePlayer?.(false);
    for (const a of spawnedActors) { host.removePlotActor(a); if (a.sprite.active) a.destroy(); }
    for (const s of spawnedSprites) { host.removeCutActor(s); if (s.active) s.destroy(); }
    if (id !== 'solaris_cookie_ending') {
      cam.zoomTo(baseZoom, 450, 'Sine.easeOut', true);
      cam.startFollow(host.player.sprite, true, 0.14, 0.14);
    }
    await ov.close();
  }
}

function showToBeContinued(): Promise<void> {
  return new Promise((done) => {
    const el = document.createElement('div');
    el.style.cssText = 'position:fixed;inset:0;z-index:9995;background:#000;display:flex;align-items:center;justify-content:center;flex-direction:column;color:#f8fafc;font-family:Galmuri11,Galmuri9,sans-serif;opacity:0;transition:opacity 1.1s ease;';
    el.innerHTML = '<div style="font-size:26px;letter-spacing:.35em;color:#f8fafc">— To Be Continued —</div><div style="margin-top:16px;font-size:13px;color:#94a3b8;letter-spacing:.12em">메인 화면으로 돌아갑니다…</div>';
    document.body.appendChild(el);
    requestAnimationFrame(() => { el.style.opacity = '1'; });
    setTimeout(() => { el.remove(); done(); }, 3400);
  });
}

/** 솔라리스 2부 엔딩 크레딧 재생 후, 실제 집무실(in_sol_office)로 이동해 쿠키 영상을 실행하고 타이틀 화면으로 복귀 */
export async function playSolarisCreditsThenCookie(
  heroName: string,
  solarisChapters: string[],
  scenes: CreditScene[],
  onEnterOfficeCookie: () => void,
): Promise<void> {
  music.play('ending');
  await showCredits(heroName, solarisChapters, scenes);
  await wait(800);
  onEnterOfficeCookie();
}
