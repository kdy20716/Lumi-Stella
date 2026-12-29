// 솔라리스 스토리 인게임 실맵 시네마틱 컷씬 & 엔딩 크레딧 + 집무실 쿠키 영상 디렉터
// - 별도 캔버스 화면이 아니라 실제 플레이어가 걸어 들어갈 수 있는 인게임 2.5D 맵 위에서
//   실제 캐릭터(Actor) 이동·대치·루미 강림·카메라 팬/줌·조명·비·3D 링/파티클 연출을 라이브로 실행!
import Phaser from 'phaser';
import type { Dir, MapId, Weather } from '@shared/types';
import { sfx } from '../audio/Sfx';
import { music } from '../audio/Music';
import { Actor, cellCenter } from '../story/Actor';
import type { StoryHost } from '../story/StoryDirector';
import { showCredits, type CreditScene } from './Credits';
import { ui } from './UI';

export type CutsceneId =
  | 'solaris_rally'
  | 'solaris_conspiracy'
  | 'solaris_lab_awakening'
  | 'solaris_neostella_birth'
  | 'solaris_victory_vote'
  | 'solaris_cookie_ending';

/** 각 컷씬이 실제로 연출되는 방문 가능 인게임 맵 */
export const CUTSCENE_MAP: Record<CutsceneId, MapId> = {
  solaris_rally: 'sol_crystal',
  solaris_conspiracy: 'sol_crystal_mine_1f',
  solaris_lab_awakening: 'in_sol_lab',
  solaris_neostella_birth: 'in_sol_citadel',
  solaris_victory_vote: 'sol_crystal',
  solaris_cookie_ending: 'in_sol_office',
};

export const CUTSCENE_CATALOG: { id: CutsceneId; chapter: string; map: MapId; place: string; title: string; summary: string }[] = [
  { id: 'solaris_rally', chapter: '9장', map: 'sol_crystal', place: '자수정 시티 · 솔라리스 중앙 대광장', title: '솔라리스 중앙 대광장 유세 대립', summary: '대륙 중앙의 거대한 대광장에 군중이 가득 모인 가운데 공명회(세레나)와 지배연맹(발렌)의 첫 유세 충돌' },
  { id: 'solaris_conspiracy', chapter: '11장', map: 'sol_crystal_mine_1f', place: '자수정 심층광산 1F', title: '비밀 회동 — 발렌과 성간단', summary: '자수정 광산 깊은 곳에서 포착된 발렌과 제노·크로노스의 비밀 거래' },
  { id: 'solaris_lab_awakening', chapter: '12장', map: 'in_sol_lab', place: '성간단 지하 비밀 연구실', title: '지하 비밀 연구실 실험체 각성', summary: '실제 지하 연구실 내부 배양대 앞에서 알파제로·바이오닉스·크로노메카 각성' },
  { id: 'solaris_neostella_birth', chapter: '14장', map: 'in_sol_citadel', place: '아스트랄 성채 대전당', title: '실험체 001 폭주 각성', summary: '성채 대전당 한복판에서 구속을 부수고 깨어나는 최종 실험체 001' },
  { id: 'solaris_victory_vote', chapter: '15장', map: 'sol_crystal', place: '자수정 시티 · 솔라리스 중앙 대광장', title: '공명회 승리 & 하모니아 강림', summary: '중앙 대광장에 모인 수십 명의 시민 앞에 쏟아지는 황금빛 새벽, 지지율 100% 달성과 하모니아의 축복' },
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

/** 얇은 시네마 레터박스 + 장 제목 + (선택) 실시간 지지율 게이지만 투명하게 띄워 실제 인게임 맵을 100% 살림 */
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
    pollBox.style.cssText = 'position:absolute;top:56px;left:50%;transform:translateX(-50%);width:min(420px,84vw);background:rgba(12,14,28,.84);border:1.5px solid rgba(255,215,106,.55);border-radius:12px;padding:7px 14px;display:none;box-shadow:0 8px 24px rgba(0,0,0,.45);';

    const flashEl = document.createElement('div');
    flashEl.style.cssText = 'position:absolute;inset:0;opacity:0;transition:opacity .12s ease;';

    const impactEl = document.createElement('div');
    impactEl.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:min(120px,18vw);font-weight:900;color:#ffffff;text-shadow:0 0 34px #ef4444,0 0 12px #000;opacity:0;transform:scale(.6);transition:opacity .12s ease,transform .18s cubic-bezier(.2,.9,.3,1);';

    root.append(topBar, botBar, pollBox, flashEl, impactEl);
    document.body.appendChild(root);
    this.root = root; this.topBar = topBar; this.botBar = botBar;
    this.titleEl = titleEl; this.subEl = subEl; this.pollBox = pollBox;
    this.flashEl = flashEl; this.impactEl = impactEl;

    // 컷신 중 게임 HUD(시계·골드·도구바)를 깔끔히 숨겨 영화 같은 몰입감 확보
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

/** 실제 인게임 맵 위에서 배우·루미·카메라·조명을 직접 연출하는 시네마틱 실행기 */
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

  const say = (who: { name: string; title?: string; sprite: string; color?: string }, pages: string[]) => {
    if (opts?.autoAdvanceMs) {
      // 영상 자동 녹화 모드: 대사창 띄운 뒤 지정 시간 후 자동 다음으로 진행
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

  const SERENA = { name: '세레나', title: '공명회 대표', sprite: 'sol_serin', color: '#1cc4a8' };
  const VALEN  = { name: '발렌', title: '지배연맹 대표', sprite: 'sol_valen', color: '#d83c4c' };
  const ZENO   = { name: '제노', title: '성간단 총수', sprite: 'villain_boss', color: '#8b5cf6' };
  const KRONOS = { name: '닥터 크로노스', title: '성간단 수석 연구원', sprite: 'villain_sci1', color: '#38bdf8' };
  const SYS    = { name: '연구실 경보', title: 'EMERGENCY', sprite: 'villain_sci1', color: '#ef4444' };

  const meta = CUTSCENE_CATALOG.find((c) => c.id === id)!;
  const ov = new CinemaOverlay(`${meta.chapter} · ${meta.title}`, `📍 ${meta.place}`);

  try {
    // ── 1) 9장: 자수정 시티 솔라리스 중앙 대광장 유세 대립 (나무 없는 탁 트인 27x14 석재 광장 + 구름 인파!) ──
    if (id === 'solaris_rally') {
      music.play('sol_rally');
      host.hidePlayer?.(true);
      const isPlaza = host.mapId === 'sol_crystal';
      const [px, py] = host.player.cell();
      const baseCx = isPlaza ? 37 : Math.max(8, Math.min(mapW - 8, px));
      const baseCy = isPlaza ? 27 : Math.max(8, Math.min(mapH - 8, py - 2));
      const serena = spawnActor('cut_serena', 'sol_serin', '세레나', baseCx - 3, baseCy, 'right');
      const valen  = spawnActor('cut_valen', 'sol_valen', '발렌', baseCx + 3, baseCy, 'left');
      // 16명의 상주 광장 시민에 더해 앞열 열성 지지자/관중 6명 추가 배치 (시야 방해 0!)
      const crowd = [
        spawnActor('cut_c1', 'villager', '광장 시민', baseCx - 6, baseCy + 2, 'up'),
        spawnActor('cut_c2', 'fisher', '산호항 어부', baseCx - 4, baseCy + 2, 'up'),
        spawnActor('cut_c3', 'lass', '하나비 주민', baseCx - 1, baseCy + 3, 'up'),
        spawnActor('cut_c4', 'ace_m', '청년 트레이너', baseCx + 1, baseCy + 3, 'up'),
        spawnActor('cut_c5', 'ace_f', '여행객', baseCx + 4, baseCy + 2, 'up'),
        spawnActor('cut_c6', 'gentleman', '자수정 시민', baseCx + 6, baseCy + 2, 'up'),
      ];
      ov.setPoll(15, '솔라리스 중앙 대광장 실시간 여론');
      await focusOn(cellCenter(baseCx, baseCy + 2).x, cellCenter(baseCx, baseCy + 2).y, 1.05, 700);
      await focusOn(valen.x, valen.y + 8, 1.24, 600);
      await valen.hop(1);
      await say(VALEN, [
        '솔라리스 시민 여러분! 아직도 루미를 그저 친구로만 여기십니까? 야생의 힘을 완벽히 통제해 우리 손발로 부릴 때, 비로소 솔라리스는 최강이 됩니다!',
        '저 전광판의 지지율을 보시오! 공명회 15%, 지배연맹 85%! 순진한 공존 타령은 끝났어!',
      ]);
      await focusOn(serena.x, serena.y + 8, 1.24, 600);
      await serena.hop(2);
      ov.setPoll(18, '공명회 반론 · 광장 민심 동요');
      sfx.play('cheer');
      await say(SERENA, [
        '안 돼요, 발렌 대표님! 루미는 도구가 아니라 우리와 함께 숨 쉬는 동료이자 가족이에요! 강제로 굴레를 씌우면 섬의 별빛은 영영 사라지고 말아요!',
        `${heroName}님… 부디 여덟 마을 주민들을 돕고, 루미와 함께하는 세상이 얼마나 따뜻한지 증명해 주세요!`,
      ]);
      for (const c of crowd) void c.hop(1);
      await wait(450);
    }

    // ── 2) 11장: 자수정 심층광산 비밀 회동 (sol_crystal_mine_1f 실맵) ──
    else if (id === 'solaris_conspiracy') {
      music.play('villain');
      const [px, py] = host.player.cell();
      const cx = Math.max(5, Math.min(mapW - 6, px));
      const cy = Math.max(5, Math.min(mapH - 6, py - 2));
      const valen  = spawnActor('cut_valen', 'sol_valen', '발렌', cx - 2, cy, 'right');
      const zeno   = spawnActor('cut_zeno', 'villain_boss', '제노', cx + 2, cy, 'left');
      const kronos = spawnActor('cut_kronos', 'villain_sci1', '닥터 크로노스', cx + 4, cy + 1, 'left');
      await focusOn((valen.x + zeno.x) / 2, zeno.y - 6, 1.36, 700);
      await say(VALEN, ['약속한 선거 자금과 선전 장치는 잘 받았다. 하지만 정말로 그 전설급 실험체를 네 손으로 만들어 낼 수 있는 건가, 제노?']);
      sfx.play('heartbeat');
      await focusOn(zeno.x, zeno.y - 6, 1.42, 550);
      await say(ZENO, ['후후… 루미나 본토에서 성가신 꼬마 때문에 계획이 틀어졌을 때, 난 미완성 「실험체 001 설계도」만 챙겨 이 섬으로 건너왔다.']);
      await say(KRONOS, ['자수정 광맥의 에테르만 공급되면 제1·제2·제3 실험체는 물론, 모든 것을 뛰어넘는 최종 실험체 「001」이 완성됩니다!']);
      host.ringFx?.(zeno.x, zeno.y, 0x9333ea, 1.8, 0.7);
      await say(ZENO, ['군도를 둘로 갈라 사람들의 눈을 유세에 묶어 두어라, 발렌. 그동안 우리 성간단은 지하 연구소에서 최종 병기를 완성할 테니…!']);
      await kronos.walkTo(cx + 5, cy - 2);
    }

    // ── 3) 12장: 성간단 지하 비밀 연구실 실험체 3기 각성 (in_sol_lab 실맵!) ──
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

      // 실제 지하 연구실 배양대 옆에 3대 실험체 소환 + 유리 파쇄 효과음 + 3D 충격파!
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

    // ── 4) 14장: 아스트랄 성채 대전당 — 실험체 001 폭주 각성 (in_sol_citadel 실맵!) ──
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

      // 실제 대전당 한가운데에 리디자인된 실험체 001 강림!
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

    // ── 5) 15장: 자수정 시티 솔라리스 중앙 대광장 공명회 승리 (100%) & 하모니아 강림! ──
    else if (id === 'solaris_victory_vote') {
      music.play('sol_dawn');
      host.hidePlayer?.(true);
      host.setEnvOverride({ minutes: 6 * 60 + 40, weather: 'sunny' });
      const isPlaza = host.mapId === 'sol_crystal';
      const [px, py] = host.player.cell();
      const cx = isPlaza ? 37 : Math.max(8, Math.min(mapW - 8, px));
      const cy = isPlaza ? 27 : Math.max(8, Math.min(mapH - 8, py - 2));
      const serena = spawnActor('cut_serena', 'sol_serin', '세레나', cx, cy + 1, 'down');
      const crowd = [
        spawnActor('cut_v1', 'villager', '산호항 주민', cx - 5, cy + 3, 'up'),
        spawnActor('cut_v2', 'fisher', '어부', cx - 3, cy + 3, 'up'),
        spawnActor('cut_v3', 'lass', '하나비 주민', cx - 1, cy + 4, 'up'),
        spawnActor('cut_v4', 'ace_m', '자수정 시민', cx + 1, cy + 4, 'up'),
        spawnActor('cut_v5', 'ace_f', '오로라 주민', cx + 3, cy + 3, 'up'),
        spawnActor('cut_v6', 'explorer', '하늘나루 주민', cx + 5, cy + 3, 'up'),
      ];
      ov.setPoll(82, '중앙 대광장 최종 개표 진행 중…');
      await focusOn(serena.x, serena.y + 4, 1.1, 700);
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

    // ── 6) 엔딩 후 쿠키 영상: 비 내리는 밤, 발렌의 고급 대표 집무실 (in_sol_office 실맵!!) ──
    else if (id === 'solaris_cookie_ending') {
      music.play('sol_office');
      host.hidePlayer?.(true);
      // 밤 22:40 + 폭우! (집무실 뒤쪽 4개 파노라마 대형 창문으로 밤하늘과 비가 보임!)
      host.setEnvOverride({ minutes: 22 * 60 + 40, weather: 'rain' });
      sfx.play('thunder');

      // 발렌(남성 정장 대표)이 고급 마호가니 집무 책상 앞(10, 7)에서 초조하게 서 있음
      const valen = spawnActor('cut_valen', 'sol_valen', '발렌', 10, 7, 'down');
      const officeCenter = cellCenter(10, 6);
      // 4개 파노라마 야경 창문과 마호가니 책상·붉은 카펫이 한눈에 보이는 와이드 집무실 샷!
      await focusOn(officeCenter.x, officeCenter.y + 8, 1.0, 900);

      // 초조하게 집무실 책상 앞을 서성이는 발렌
      await valen.walkTo(8, 7);
      await valen.walkTo(11, 7);
      await valen.walkTo(10, 7);
      valen.face('down');

      // 집무실 문이 열리며 성간단 총수 제노가 붉은 카펫을 밟고 천천히 걸어 들어옴!
      sfx.play('heartbeat');
      const zeno = spawnActor('cut_zeno', 'villain_boss', '제노', 10, 12, 'up');
      await zeno.walkTo(10, 9);
      zeno.face('up');
      valen.face('down');

      // 발렌과 제노, 그리고 뒤쪽 마호가니 책상과 밤 창문까지 함께 담는 시네마 줌!
      await focusOn(cellCenter(10, 7).x, cellCenter(10, 7).y + 4, 1.15, 650);

      await valen.hop(1);
      await say(VALEN, ['이게 어떻게 된 건가?! 실험체들은? 계획이 다르지 않소?!']);
      await wait(450);

      sfx.play('heartbeat');
      await say(ZENO, ['아니?']);
      await say(ZENO, ['계획은 이제 막 시작했을 뿐이네.']);
      await wait(320);
      await say(ZENO, ['더 이상 자네는 필요가 없어.']);

      // 숨 막히는 침묵 → 집무실 한복판에서 총성 "탕!!" + 화광 섬광 + 발렌 쓰러짐!
      await wait(520);
      sfx.play('gunshot');
      cam.shake(460, 0.026);
      host.ringFx?.(zeno.x, zeno.y - 10, 0xffd76a, 1.3, 0.35);
      host.ringFx?.(valen.x, valen.y - 6, 0xef4444, 1.9, 0.6);
      void ov.flash('rgba(255,245,230,0.92)', 90, 380);

      // 발렌이 붉은 집무실 카펫 위로 쓰러짐! (2D + 3D 빌보드 동시 붕괴 연출)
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

      // 제노는 말없이 몸을 돌려 집무실 문 밖 어둠 속으로 걸어 나감
      zeno.face('down');
      await zeno.walkTo(10, 12);
      await zeno.vanish();
      await wait(900);

      // 암전 → "— To Be Continued —"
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
