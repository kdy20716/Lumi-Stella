// 배틀 DOM 오버레이: 체력 상자, 메시지 창, 명령 메뉴 (싸우기/가방/루미/도망)
import { ITEMS, TYPE_COLORS } from '@shared/data';
import type { BattleView, CreatureView } from '@shared/types';
import { iconStyle } from './UI';
import { josa } from '@shared/josa';
import { matchupOf } from '@shared/sim/Battle';
import { sfx } from '../audio/Sfx';
import { t, typeName } from '../i18n';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = '') => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const typeChip = (t: string) => `<span class="px-1.5 text-[11px] text-white rounded-sm" style="background:${TYPE_COLORS[t as keyof typeof TYPE_COLORS] ?? '#888'}">${typeName(t)}</span>`;
const hpColor = (r: number) => (r > 0.5 ? '#5fc04a' : r > 0.2 ? '#f0c84a' : '#e0473b');

/** 명령 창: 칸이 화면 밖으로 넘치지 않게 (열 너비 0 ~ 1fr) */
const MENU_CLS = 'px-panel w-[min(440px,48cqw)] shrink-0 grid grid-cols-[repeat(2,minmax(0,1fr))] gap-1.5 content-center';
export interface BattleMenuHandlers { move: (i: number) => void; item: (id: string) => void; swap: (i: number) => void; run: () => void }

export class BattleUI {
  private root: HTMLDivElement;
  private foeBox: HTMLDivElement;
  private meBox: HTMLDivElement;
  private msg: HTMLDivElement;
  private menu: HTMLDivElement;
  private skip: (() => void) | null = null;
  view?: BattleView;

  constructor() {
    this.root = el('div', 'fixed inset-0 z-20 pointer-events-none');
    this.foeBox = el('div', 'absolute left-[4cqw] top-[6cqh] w-[min(360px,44cqw)] px-panel !p-0 transition-opacity');
    this.meBox = el('div', 'absolute right-[4cqw] bottom-[calc(150px+4cqh)] w-[min(380px,46cqw)] px-panel !p-0 transition-opacity');
    const bottom = el('div', 'absolute left-0 right-0 bottom-0 min-h-[150px] flex gap-2 p-2 pointer-events-auto');
    this.msg = el('div', 'px-panel flex-1 min-w-0 text-xl leading-relaxed whitespace-pre-wrap cursor-pointer');
    this.menu = el('div', MENU_CLS);
    bottom.append(this.msg, this.menu);
    this.root.append(this.foeBox, this.meBox, bottom);
    document.getElementById('ui')!.appendChild(this.root);
    this.msg.onclick = () => this.skip?.();
    this.menu.style.visibility = 'hidden';
  }

  private box(c: CreatureView, mine: boolean) {
    const r = c.hp / c.maxHp;
    const shinyTag = c.shiny ? '<span class="px-1 text-[10px] rounded-sm bg-[#d99a1e] text-white font-bold">✨이로치</span>' : '';
    const subInfo = [c.abilityName ? `특성:${c.abilityName}` : '', c.heldItem && ITEMS[c.heldItem] ? `🎒${ITEMS[c.heldItem].name}` : ''].filter(Boolean).join(' · ');
    return `<div class="flex items-center justify-between gap-1.5"><span class="text-xl">${c.shiny ? '✨' : ''}${c.name}</span>${typeChip(c.type)}${shinyTag}<span class="ml-auto text-lg">Lv.${c.level}</span></div>
      ${subInfo ? `<div class="text-[10px] text-[#7a5434] truncate">${subInfo}</div>` : ''}
      <div class="flex items-center gap-2 mt-1"><span class="text-xs font-bold text-[#e0a43a]">HP</span>
        <div class="flex-1 h-3 bg-[#3b2414] border-2 border-[#3b2414] rounded-sm overflow-hidden"><div data-hp class="h-full transition-all duration-500" style="width:${r * 100}%;background:${hpColor(r)}"></div></div></div>
      <div class="text-right text-sm tabular-nums font-bold" data-hptext>${c.hp} / ${c.maxHp}</div>
      ${mine ? `<div class="h-1.5 bg-[#3b2414]/40 mt-1"><div data-exp class="h-full bg-[#5aa8e0] transition-all duration-700" style="width:${(c.exp / c.expNext) * 100}%"></div></div>` : ''}`;
  }
  setView(v: BattleView) { this.view = v; this.setSide('foe', v.foe); this.setSide('me', v.me); }
  setSide(side: 'me' | 'foe', c: CreatureView) {
    const b = side === 'me' ? this.meBox : this.foeBox;
    b.innerHTML = this.box(c, side === 'me');
    b.style.opacity = '1';
    if (this.view) this.view[side] = c;
  }
  hp(side: 'me' | 'foe', hp: number, maxHp: number) {
    const b = side === 'me' ? this.meBox : this.foeBox, r = Math.max(0, hp / maxHp);
    const bar = b.querySelector('[data-hp]') as HTMLElement | null;
    if (bar) { bar.style.width = `${r * 100}%`; bar.style.background = hpColor(r); }
    const t = b.querySelector('[data-hptext]'); if (t) t.textContent = `${hp} / ${maxHp}`;
    if (this.view) this.view[side].hp = hp;
  }
  exp(exp: number, next: number, level: number) {
    const e = this.meBox.querySelector('[data-exp]') as HTMLElement | null; if (e) e.style.width = `${Math.min(100, (exp / next) * 100)}%`;
    if (this.view) { this.view.me.level = level; }
  }
  hideSide(side: 'me' | 'foe') { (side === 'me' ? this.meBox : this.foeBox).style.opacity = '0'; }

  /** 메시지 타자기 출력 → 클릭/키 입력 또는 시간 경과로 다음 */
  say(raw: string, hold = 700): Promise<void> {
    const text = josa(raw);
    this.menu.style.visibility = 'hidden';
    return new Promise((res) => {
      let i = 0; let done = false;
      const finish = () => { if (done) return; done = true; clearInterval(iv); clearTimeout(to); this.skip = null; res(); };
      const iv = window.setInterval(() => { i += 2; this.msg.textContent = text.slice(0, i); if (i >= text.length) { clearInterval(iv); to = window.setTimeout(finish, hold); } }, 22);
      let to = 0;
      this.skip = () => { if (i < text.length) { i = text.length; this.msg.textContent = text; } else finish(); };
    });
  }
  advance() { this.skip?.(); }

  showMenu(h: BattleMenuHandlers) {
    const v = this.view!;
    this.msg.textContent = josa(`${v.me.name}은(는) 무엇을 할까?`);
    this.menu.style.visibility = 'visible';
    const main = () => {
      this.menu.className = MENU_CLS;
      this.menu.innerHTML = '';
      const btn = (label: string, cls: string, fn: () => void) => { const b = el('button', `px-btn ${cls} text-lg !py-2`, label); b.onclick = () => { sfx.play('blip'); fn(); }; this.menu.appendChild(b); };
      btn(t('battle.fight'), 'green', fight); btn(t('battle.bag'), '', bag); btn(t('battle.lumi'), '', party); btn(v.kind === 'trainer' ? t('battle.forfeit') : t('battle.run'), '', () => h.run());
    };
    const back = () => {
      const b = el('button', 'px-btn text-sm !py-1.5 col-span-2 w-full shrink-0', t('battle.back'));
      b.onclick = () => { sfx.play('blip'); main(); };
      this.menu.appendChild(b);
    };
    const subWrap = () => {
      this.menu.className = 'px-panel w-[min(440px,48cqw)] shrink-0 flex flex-col gap-1.5 max-h-[42cqh]';
      this.menu.innerHTML = '';
      const grid = el('div', 'grid grid-cols-[repeat(2,minmax(0,1fr))] gap-1.5 overflow-y-auto min-h-0 flex-1 pr-0.5');
      this.menu.appendChild(grid);
      return grid;
    };
    const fight = () => {
      const grid = subWrap();
      // PP 가 모두 떨어지면 아무 기술이나 눌러 '발버둥'
      const allOut = v.me.moves.every((m) => m.maxPp > 0 && m.pp <= 0);
      v.me.moves.forEach((m, i) => {
        const out = m.maxPp > 0 && m.pp <= 0, low = !out && m.maxPp > 0 && m.pp <= Math.ceil(m.maxPp / 4);
        const ppTxt = m.maxPp > 0 ? `<span class="ml-auto tabular-nums ${out ? 'text-[#c8453c]' : low ? 'text-[#d8862a]' : 'text-[#8a5a32]'}">PP ${m.pp}/${m.maxPp}</span>` : '';
        const clsTag = m.damageClass === 'physical' ? `<span class="text-[10px] text-[#c8453c] font-bold">${t('battle.physical')}</span>` : m.damageClass === 'special' ? `<span class="text-[10px] text-[#3572d4] font-bold">${t('battle.special')}</span>` : `<span class="text-[10px] text-[#6a7486]">${t('battle.status')}</span>`;
        // 상성 안내: 누르기 전에 상대에게 얼마나 잘 듣는지 (문구는 지금 언어로)
        const mu0 = matchupOf({ type: m.type, category: m.category }, v.foe.type);
        const muKey = mu0.tone !== 'status' ? mu0.tone : m.category === 'heal' ? 'heal' : m.category.startsWith('buff') ? 'buff' : 'debuff';
        const mu = { ...mu0, label: t(`mu.${muKey}`) };
        const muTag = `<span class="bt-mu bt-mu-${mu.tone}">${mu.tone === 'super' ? '▲ ' : mu.tone === 'weak' || mu.tone === 'none' ? '▼ ' : ''}${mu.label}${mu.tone === 'super' || mu.tone === 'weak' ? ` ×${mu.eff}` : ''}</span>`;
        const b = el('button', `min-w-0 text-left px-2 py-1 bg-[#fff8ec] border-2 ${mu.tone === 'super' ? 'border-[#d8462e]' : mu.tone === 'weak' || mu.tone === 'none' ? 'border-[#9a9a9a]' : 'border-[#a8683a]'} hover:-translate-y-0.5 transition-transform ${out && !allOut ? 'opacity-45 cursor-not-allowed' : ''}`,
          `<div class="flex items-center gap-1 min-w-0"><span class="text-base truncate">${m.name}</span>${muTag}</div><div class="flex gap-1 items-center text-[11px] whitespace-nowrap">${typeChip(m.type)}${clsTag}<span class="text-[#8a5a32]">${m.power ? `${m.power}` : ''}</span>${ppTxt}</div>`);
        b.title = mu.tone === 'status' ? t('battle.muTitleStatus', { move: m.name, label: mu.label }) : t('battle.muTitle', { type: m.type, foe: v.foe.type, label: mu.label, eff: mu.eff });
        b.onclick = () => { if (out && !allOut) { sfx.play('error'); this.msg.textContent = '기술의 남은 PP가 없어요! 다른 기술을 골라요.'; return; } h.move(i); };
        grid.appendChild(b);
      });
      if (allOut) this.msg.textContent = josa(`${v.me.name}은(는) 쓸 수 있는 기술이 없다! 기술을 누르면 발버둥을 친다.`);
      else this.msg.innerHTML = `${t('battle.foeType', { foe: v.foe.name, chip: typeChip(v.foe.type) })}<br><span class="text-base text-[#8a5a32]">${t('battle.muHint', { badge: `<span class="bt-mu bt-mu-super">▲ ${t('mu.super')}</span>` })}</span>`;
      back();
    };
    const bag = () => {
      const grid = subWrap();
      // 필드 전용 소모품(스프레이 · 로프 · 날개 · 이로치 볼) 및 미등록 아이템 안전 제외
      const items = Object.entries(v.bag).filter(([id, n]) => n > 0 && !!ITEMS[id] && !ITEMS[id].field);
      if (!items.length) grid.appendChild(el('div', 'col-span-2 text-center py-3 text-[#8a5a32]', '배틀에서 쓸 수 있는 아이템이 없어요'));
      for (const [id, n] of items) {
        const d = ITEMS[id];
        const b = el('button', 'flex items-center gap-2 px-2 py-1 bg-[#fff8ec] border-2 border-[#a8683a] text-left hover:-translate-y-0.5 transition-transform', `<span class="px-icon shrink-0" style="${iconStyle(d.icon, 28)}"></span><span class="text-sm flex-1 truncate">${d.name}</span><span class="text-sm shrink-0">×${n}</span>`);
        b.onclick = () => { sfx.play('blip'); h.item(id); };
        grid.appendChild(b);
      }
      back();
    };
    const party = () => {
      const grid = subWrap();
      v.party.forEach((c, i) => {
        const cur = c.uid === v.me.uid, dead = c.hp <= 0;
        const b = el('button', `flex items-center gap-2 px-2 py-1 bg-[#fff8ec] border-2 ${cur ? 'border-[#5fc04a]' : 'border-[#a8683a]'} text-left ${dead ? 'opacity-40' : 'hover:-translate-y-0.5 transition-transform'}`,
          `<span class="lumi-icon" style="background-image:url(assets/lumi/${c.species}.png)"></span><span class="text-sm flex-1 truncate">${c.name} Lv.${c.level}</span><span class="text-xs tabular-nums shrink-0">${c.hp}/${c.maxHp}</span>`);
        b.disabled = cur || dead;
        b.onclick = () => { sfx.play('blip'); h.swap(i); };
        grid.appendChild(b);
      });
      back();
    };
    main();
  }
  /** 내 루미가 쓰러졌을 때: 다음에 내보낼 루미를 직접 고름 (뒤로 · 도망 없음) */
  showSwitchPicker(pick: (i: number) => void) {
    const v = this.view!;
    this.msg.textContent = '다음에 누구를 내보낼까?';
    this.menu.style.visibility = 'visible';
    this.menu.className = MENU_CLS;
    this.menu.innerHTML = '';
    v.party.forEach((c, i) => {
      const dead = c.hp <= 0;
      const b = el('button', `flex items-center gap-2 px-2 py-1 bg-[#fff8ec] border-2 border-[#a8683a] text-left ${dead ? 'opacity-40' : 'hover:-translate-y-0.5 transition-transform'}`,
        `<span class="lumi-icon" style="background-image:url(assets/lumi/${c.species}.png)"></span><span class="text-sm flex-1">${c.name} Lv.${c.level}</span><span class="text-xs tabular-nums">${dead ? '기절' : `${c.hp}/${c.maxHp}`}</span>`);
      b.disabled = dead;
      b.onclick = () => { sfx.play('blip'); this.hideMenu(); pick(i); };
      this.menu.appendChild(b);
    });
  }
  hideMenu() { this.menu.style.visibility = 'hidden'; }
  destroy() { this.root.remove(); }
}
