// 수수께끼 마을 단풍골: 주민 8명(수수께끼) · 오래된 우물(숨은 입구)을 맵에 세우고, E 로 문제를 풀게 함
//   정답 판정은 서버(FarmSimulation.answerRiddle) · 자리와 문제는 shared/sim/riddles.ts
import Phaser from 'phaser';
import type { MapInfo } from '@shared/sim/MapInfo';
import { RIDDLES, riddleSolved, riddleSpots, secretOpen, villagerSolvedCount, type Riddle, type RiddleSpot } from '@shared/sim/riddles';
import type { ActionResult, PlayerState } from '@shared/types';
import { DEPTH, TILE, type Manifest } from '../config';
import { sfx } from '../audio/Sfx';
import { ui, type DialogueChoice } from '../ui/UI';

export interface RiddleHost {
  scene: Phaser.Scene;
  mapId: string;
  info: MapInfo;
  manifest: Manifest;
  me(): PlayerState;
  request(a: { kind: 'riddle'; id: string; answer: number }): Promise<ActionResult>;
  setPlaying(v: boolean): void;
  pop(x: number, y: number, color: number): void;
}
type Act = { label: string; run: () => void };
interface Placed { spot: RiddleSpot; x: number; y: number; objs: Phaser.GameObjects.GameObject[] }

const label = (t: string) => `<b class="text-[#ffe58a]">E</b> ${t}`;

export function say(pages: string[], name = '', sprite?: string, choices?: DialogueChoice[]): Promise<void> {
  return new Promise((res) => ui.dialogue.show({ name, pages, sprite, choices }, () => res()));
}
/** 보기 고르기 → 고른 번호 (닫으면 -1) */
export function ask(q: string, choices: string[], name = '', sprite?: string): Promise<number> {
  return new Promise((res) => {
    let picked = -1;
    ui.dialogue.show({ name, sprite, pages: [q], choices: choices.map((c, i) => ({ label: `${'①②③④⑤'[i] ?? ''} ${c}`, run: () => { picked = i; } })) }, () => setTimeout(() => res(picked), 0));   // 닫힘 콜백이 선택 실행보다 먼저 불림
  });
}

export class RiddleView {
  private placed: Placed[] = [];
  constructor(private h: RiddleHost) {}

  destroy() { for (const p of this.placed) for (const o of p.objs) o.destroy(); this.placed = []; }

  build() {
    this.destroy();
    const me = this.h.me();
    for (const spot of riddleSpots(this.h.mapId, this.h.info)) {
      const x = spot.x * TILE + 8, y = spot.y * TILE + 12, objs: Phaser.GameObjects.GameObject[] = [];
      const sc = this.h.scene;
      const done = spot.door ? secretOpen(me) : riddleSolved(me, spot.r.id);
      if (spot.door) {
        const key = spot.r.look ?? 'well';
        if (sc.textures.exists(key)) objs.push(sc.add.image(x, y + 3, key).setOrigin(0.5, 1).setDepth(y));
        const ready = villagerSolvedCount(me) >= RIDDLES.villagers.length;
        if (ready || done) {
          const g = sc.add.image(x, y - 6, 'glow').setDepth(y + 1).setTint(done ? 0x8affc8 : 0xffd65a).setAlpha(0.6).setBlendMode(Phaser.BlendModes.ADD);
          sc.tweens.add({ targets: g, alpha: { from: 0.3, to: 0.8 }, duration: 800, yoyo: true, repeat: -1 });
          objs.push(g);
        }
      } else {
        const key = spot.r.sprite ?? 'villager', meta = this.h.manifest.characters[key];
        if (meta && sc.textures.exists(key)) {
          const spr = sc.add.sprite(x, y, key, 0).setOrigin(meta.originX, meta.originY).setDepth(y);
          if (sc.anims.exists(`${key}:idle-down`)) spr.play(`${key}:idle-down`);
          objs.push(spr);
        }
      }
      if (!done) {
        const mark = sc.add.text(x, y - 30, '?', { fontFamily: 'Galmuri9, Galmuri11, sans-serif', fontSize: '12px', color: '#ffe14a', stroke: '#3a2400', strokeThickness: 3, resolution: 6 }).setOrigin(0.5, 1).setDepth(DEPTH.glow);
        sc.tweens.add({ targets: mark, y: y - 33, duration: 560, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        objs.push(mark);
      }
      this.placed.push({ spot, x, y, objs });
    }
  }

  interaction(fx: number, fy: number): Act | null {
    let best: Placed | null = null, bd = 18;
    for (const p of this.placed) { const d = Math.hypot(p.x - fx, p.y - 6 - fy); if (d < bd) { bd = d; best = p; } }
    if (!best) return null;
    const { spot } = best, me = this.h.me();
    if (spot.door) return { label: label(`🧩 ${spot.r.name} 살펴보기`), run: () => void this.door(spot.r, best!) };
    const done = riddleSolved(me, spot.r.id);
    return { label: label(`${done ? '' : '🧩 '}${spot.r.name}와(과) 이야기하기`), run: () => void this.villager(spot.r, best!, done) };
  }

  private async villager(r: Riddle, at: Placed, done: boolean) {
    this.h.setPlaying(false);
    if (done) { await say([r.solved[r.solved.length - 1]], r.name, r.sprite); this.h.setPlaying(true); return; }
    if (r.intro?.length) await say(r.intro, r.name, r.sprite);
    await this.solve(r, at, r.sprite);
    this.h.setPlaying(true);
  }
  private async door(r: Riddle, at: Placed) {
    this.h.setPlaying(false);
    const me = this.h.me();
    if (secretOpen(me)) {
      await say(['우물 속 나선 계단이 도장 안으로 이어져 있다.']);
      const res = await this.h.request({ kind: 'riddle', id: r.id, answer: r.answer });
      if (!res.ok) this.h.setPlaying(true);
      return;
    }
    const n = villagerSolvedCount(me), total = RIDDLES.villagers.length;
    if (n < total) {
      await say([...(r.locked ?? []), `(빛나는 홈: ${n} / ${total} — 단풍골 사람들의 수수께끼를 모두 풀어 보자)`], r.name);
      this.h.setPlaying(true);
      return;
    }
    await this.solve(r, at);
    this.h.setPlaying(true);
  }
  /** 문제 → 보기 → 서버 판정 → 정답이면 풀이 대사 · 오답이면 힌트 */
  private async solve(r: Riddle, at: Placed, sprite?: string) {
    const pick = await ask(r.q, r.choices, r.name, sprite);
    if (pick < 0) return;
    const res = await this.h.request({ kind: 'riddle', id: r.id, answer: pick });
    if (res.ok) {
      sfx.play('puzzle_ok');
      this.h.pop(at.x, at.y - 10, 0xffe14a);
      await say(r.solved, r.name, sprite);
      if (r.id !== RIDDLES.door.id) this.h.scene.time.delayedCall(200, () => this.build());
      return;
    }
    sfx.play('puzzle_ng');
    if (res.reason === 'wrong') await say(['음… 아쉽지만 틀렸어.', `💡 힌트: ${r.hint}`, '(다시 말을 걸면 또 도전할 수 있어요)'], r.name, sprite);
  }
}
