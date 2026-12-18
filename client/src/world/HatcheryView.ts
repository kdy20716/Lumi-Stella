// 농장 집 오른편 「루미 부화장」
//  - 자리(farm.json 의 hatchery 오브젝트)는 처음부터 막혀 있어 씨앗 · 나무 · 설치물을 놓을 수 없음
//  - 설치 전: 말뚝 + 「부화장 예정지」 팻말 · 5장(불꽃 배지)을 깨면 이장님 전화 → 설치 (flag hatchery_built)
//  - 설치 뒤: 작은 부화장 건물 → 말을 걸면 챔피언스 허브 [부화장] 탭(교배 · 알 부화)
import Phaser from 'phaser';
import type { MapInfo } from '@shared/sim/MapInfo';
import type { ActionIntent, ActionResult, PlayerState } from '@shared/types';

const TILE = 16;
const CALL_KEY = 'sf:hatchery-call-shown';
/** 이번 실행에서 전화를 이미 보여 준 플레이어 (서버 응답이 실패해도 다시 울리지 않게) */
const shownThisRun = new Set<string>();
const callKey = (me: PlayerState) => `${CALL_KEY}:${me.name || me.id}`;
function callShown(me: PlayerState): boolean {
  if (shownThisRun.has(callKey(me))) return true;
  try { return localStorage.getItem(callKey(me)) === '1'; } catch { return false; }
}
function markCallShown(me: PlayerState) {
  shownThisRun.add(callKey(me));
  try { localStorage.setItem(callKey(me), '1'); } catch { /* 무시 */ }
}

export interface HatcheryCtx {
  scene: Phaser.Scene;
  mapId: string;
  info: MapInfo;
  me(): PlayerState;
  request(a: ActionIntent): Promise<ActionResult>;
  /** 이장님 전화 대사창 */
  call(pages: string[], done: () => void): void;
  /** 배틀 · 대사 · 연출 중이면 true → 전화는 끝난 뒤에 울림 (배틀 중엔 서버가 다른 행동을 막음) */
  busy?(): boolean;
  openHatch(): void;
  say(pages: string[]): void;
  /** 3D 무대에 부화장 모형 (없으면 2D 그림만) */
  draw3d?(x: number, y: number, w: number, h: number, built: boolean): unknown;
  undraw3d?(handle: unknown): void;
  /** 지금 3D 무대 (다시 만들어지면 모형도 다시 그림) */
  stage?(): unknown;
}

export class HatcheryView {
  private g?: Phaser.GameObjects.Container;
  private cell: { x: number; y: number; w: number; h: number } | null = null;
  private built = false;
  private timer?: Phaser.Time.TimerEvent;
  private calling = false;
  private lastRetry = 0;
  private h3d: unknown = null;
  private stageRef: unknown = null;

  constructor(private ctx: HatcheryCtx) {}

  build() {
    const o = this.ctx.mapId === 'farm' ? this.ctx.info.objects.find((ob) => ob.type === 'hatchery') : undefined;
    if (o) {
      const P = (n: string, d: number) => Number(o.properties?.find((p) => p.name === n)?.value ?? d);
      this.cell = { x: P('cellX', 30), y: P('cellY', 11), w: P('cellW', 3), h: P('cellH', 2) };
    }
    this.refresh();
    // 이장님 전화: 어느 맵에 있든 불꽃 배지를 받은 뒤 한 번
    this.timer = this.ctx.scene.time.addEvent({ delay: 1000, loop: true, callback: () => { this.checkCall(); this.refresh(); } });
    this.checkCall();
  }

  private isBuilt() { return !!this.ctx.me()?.flags?.includes('hatchery_built'); }

  private checkCall() {
    const me = this.ctx.me();
    if (!me || this.calling || me.flags?.includes('hatchery_built') || !me.badges?.includes('badge_flame')) return;
    if (this.ctx.busy?.()) return;
    // 전화는 한 번만: 이미 들었다면 대사 없이 설치 요청만 가끔 다시 보냄 (서버가 늦거나 실패해도 무한 전화 X)
    if (callShown(me)) {
      const now = Date.now();
      if (now - this.lastRetry < 15000) return;
      this.lastRetry = now;
      this.calling = true;
      void this.ctx.request({ kind: 'hatcheryCall' }).then(() => { this.calling = false; this.refresh(); }, () => { this.calling = false; });
      return;
    }
    this.calling = true;
    markCallShown(me);
    const who = me.name || '꼬마';
    this.ctx.call([
      '📞 따르릉… 따르릉… [별빛 마을 오 이장]님의 전화예요!',
      `여보세요, ${who}니? 나 오 이장이다. 허허.`,
      '여행은 재밌니? 너를 위해서 집에 부화장을 설치했단다.',
      '집 오른편에 가 보렴. 루미 두 마리를 맡기면 알을 만들 수 있을 게다. 몸 조심하고!',
    ], () => {
      this.lastRetry = Date.now();
      void this.ctx.request({ kind: 'hatcheryCall' }).then(() => { this.calling = false; this.refresh(); }, () => { this.calling = false; });
    });
  }

  private refresh() {
    if (!this.cell) return;
    const built = this.isBuilt();
    const stage = this.ctx.stage?.() ?? null;
    if (this.g && built === this.built && this.h3d && stage === this.stageRef) return;   // 3D 무대가 늦게 생기거나 다시 만들어지면 다시 그림
    this.stageRef = stage;
    this.built = built;
    this.g?.destroy();
    const { x, y, w, h } = this.cell;
    this.ctx.undraw3d?.(this.h3d);
    this.h3d = this.ctx.draw3d?.(x, y, w, h, built) ?? null;
    const px = x * TILE, py = y * TILE, W = w * TILE, H = h * TILE;
    const s = this.ctx.scene;
    const c = s.add.container(0, 0).setDepth(py + H);
    const key = built ? 'hatchery_house' : 'hatchery_lot';   // 'hatchery' 는 지도 자리 이름이라 그림 이름은 다르게
    if (s.textures.exists(key)) {
      // 픽셀 그림 (tools/art/objects.mjs → buildHatchery / buildHatcheryLot)
      if (!built) c.add(s.add.rectangle(px + 2, py + 2, W - 4, H - 4, 0x8a6a48, 0.55).setOrigin(0));   // 예정지 흙바닥
      c.add(s.add.image(px + W / 2, py + H + 2, key).setOrigin(0.5, 1));
    } else if (!built) {
      // 예정지: 흙바닥 + 말뚝 4개 + 줄 + 팻말
      c.add(s.add.rectangle(px + 2, py + 2, W - 4, H - 4, 0x8a6a48, 0.55).setOrigin(0));
      for (const [ax, ay] of [[px + 3, py + 3], [px + W - 3, py + 3], [px + 3, py + H - 3], [px + W - 3, py + H - 3]]) c.add(s.add.rectangle(ax, ay, 3, 8, 0x5a3a22).setOrigin(0.5, 1));
      c.add(s.add.rectangle(px + 3, py, W - 6, 1, 0xf2e2b0).setOrigin(0));
      c.add(s.add.rectangle(px + W / 2, py + H - 2, 2, 10, 0x5a3a22).setOrigin(0.5, 1));
      c.add(s.add.rectangle(px + W / 2, py + H - 12, 26, 10, 0xe8c890).setStrokeStyle(1, 0x5a3a22).setOrigin(0.5, 1));
      c.add(s.add.text(px + W / 2, py + H - 17, '부화장 예정지', { fontFamily: 'Galmuri11, sans-serif', fontSize: '5px', color: '#4a2f1a', resolution: 4 }).setOrigin(0.5));
    } else {
      // 부화장: 크림색 벽 + 빨간 지붕 + 둥근 창(알) + 문
      c.add(s.add.rectangle(px + 2, py + H, W - 4, H + 6, 0xfff1d6).setStrokeStyle(1, 0x7a5232).setOrigin(0, 1));
      c.add(s.add.triangle(px + W / 2, py - 6, 0, 14, W / 2 + 4, 0, W + 8, 14, 0xd8504a).setStrokeStyle(1, 0x7a2a22));
      c.add(s.add.ellipse(px + 10, py + H - 14, 8, 10, 0xfffbf0).setStrokeStyle(1, 0xc89a5a));
      c.add(s.add.ellipse(px + W - 10, py + H - 14, 8, 10, 0xfffbf0).setStrokeStyle(1, 0xc89a5a));
      c.add(s.add.rectangle(px + W / 2, py + H, 9, 13, 0x8a5a32).setOrigin(0.5, 1));
      c.add(s.add.text(px + W / 2, py - 3, '🥚 부화장', { fontFamily: 'Galmuri11, sans-serif', fontSize: '6px', color: '#ffffff', resolution: 4 }).setOrigin(0.5));
    }
    this.g = c;
  }

  /** 플레이어가 부화장 앞(1칸 이내)에서 E */
  interaction(cell: [number, number]): { label: string; run: () => void } | null {
    if (!this.cell) return null;
    const { x, y, w, h } = this.cell;
    const [cx, cy] = cell;
    if (cx < x - 1 || cx > x + w || cy < y - 1 || cy > y + h) return null;
    if (!this.isBuilt()) {
      return { label: '부화장 예정지 살펴보기', run: () => this.ctx.say(['🪧 「부화장 예정지」', '아직 아무것도 없다. 이 자리엔 씨앗도 나무도 심을 수 없다고 적혀 있다.', '(5장을 마치면 이장님이 연락을 주실 것 같다…)']) };
    }
    return { label: '🥚 부화장 (교배 · 알 부화)', run: () => this.ctx.openHatch() };
  }

  destroy() {
    this.timer?.remove();
    this.ctx.undraw3d?.(this.h3d);
    this.g?.destroy();
  }
}
