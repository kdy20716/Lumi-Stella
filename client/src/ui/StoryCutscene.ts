// 솔라리스 스토리 몰입형 시네마틱 컷씬 & 엔딩 크레딧 + 쿠키 영상 엔진
// - 2.39:1 영화 레터박스 + 실시간 캔버스 배경(빗줄기·번개·배양캡슐·초능력파동·꽃가루·지지율 게이지)
// - 실제 루미 HD 스프라이트 / 인물 대사 타이핑 / 효과음(gunshot, alarm, heartbeat, sk_psy) 연동
// - 관리자 공략집에서도 언제든 원하는 컷씬을 1클릭으로 다시 감상 가능!
import { sfx } from '../audio/Sfx';
import { music } from '../audio/Music';
import { showCredits, type CreditScene } from './Credits';

export type CutsceneId =
  | 'solaris_rally'
  | 'solaris_conspiracy'
  | 'solaris_lab_awakening'
  | 'solaris_neostella_birth'
  | 'solaris_victory_vote'
  | 'solaris_cookie_ending';

export const CUTSCENE_CATALOG: { id: CutsceneId; chapter: string; title: string; summary: string }[] = [
  { id: 'solaris_rally', chapter: '9장', title: '솔라리스 대광장 유세 대립', summary: '공명회(세레나) vs 지배연맹(발렌)의 첫 충돌과 초기 지지율 공개' },
  { id: 'solaris_conspiracy', chapter: '11장', title: '그림자 밀회 — 흑막 성간단', summary: '지배연맹 발렌과 성간단 총수 제노의 비밀 거래 폭로' },
  { id: 'solaris_lab_awakening', chapter: '12장', title: '지하 연구소 실험체 폭주', summary: '배양 캡슐 균열과 함께 알파제로·바이오닉스·크로노메카 각성' },
  { id: 'solaris_neostella_birth', chapter: '14장', title: '인공 전설 「네오스텔라」 탄생', summary: '거대 배양관이 산산조각 나며 뮤츠급 인공 전설 네오스텔라 각성' },
  { id: 'solaris_victory_vote', chapter: '15장', title: '공명회 승리 & 하모니아 강림', summary: '주민 지지율 100% 달성! 공존의 시대 개막과 하모니아의 축복' },
  { id: 'solaris_cookie_ending', chapter: '쿠키', title: '엔딩 후 쿠키 영상 (충격 반전)', summary: '빗속 부두의 발렌과 성간단 총수 제노 — "탕" 그리고 메인 화면 복귀' },
];

interface Beat {
  speaker: string;
  role?: string;
  color: string;
  text: string;
  side?: 'left' | 'right' | 'center';
  sfx?: string;
  flash?: string;
  shake?: boolean;
  supportPct?: number;
  lumi?: string[]; // 중앙에 띄울 루미 HD 스프라이트 id
  gunshot?: boolean;
  fallen?: boolean;
}

interface CutsceneDef {
  title: string;
  sub: string;
  theme: 'rally' | 'shadow' | 'lab' | 'neostella' | 'victory' | 'rain_cookie';
  bgm?: string;
  beats: (hero: string) => Beat[];
}

const SCENES: Record<CutsceneId, CutsceneDef> = {
  solaris_rally: {
    title: 'CHAPTER 9 · 흔들리는 군도',
    sub: '솔라리스 대광장 — 공명회 vs 지배연맹 유세 현장',
    theme: 'rally',
    bgm: 'crisis',
    beats: (hero) => [
      {
        speaker: '발렌', role: '지배연맹 대표', color: '#ff6b6b', side: 'right', supportPct: 15,
        text: '솔라리스 시민 여러분! 아직도 루미를 그저 친구로만 여기십니까? 야생의 힘을 완벽히 통제하고 우리 손발로 부릴 때, 비로소 솔라리스는 최강이 됩니다!',
      },
      {
        speaker: '세레나', role: '공명회 대표', color: '#58e8c8', side: 'left', supportPct: 15,
        text: '안 돼요, 발렌 대표님! 루미는 도구가 아니라 우리와 함께 숨 쉬는 동료이자 가족이에요! 강제로 굴레를 씌우면 섬의 별빛은 영영 사라지고 말아요!',
      },
      {
        speaker: '발렌', role: '지배연맹 대표', color: '#ff6b6b', side: 'right', supportPct: 15,
        text: '하하하! 저 전광판의 지지율을 보시오! 공명회 15%, 지배연맹 85%! 순진한 공존 타령은 끝났어. 루미는 인간에게 복종해야 마땅하다!',
      },
      {
        speaker: '세레나', role: '공명회 대표', color: '#58e8c8', side: 'left', supportPct: 18,
        text: `${hero}님… 본토에서 루미와 함께 기적을 일으키셨다죠? 부디 여덟 마을 주민들을 돕고, 루미와 함께하는 세상이 얼마나 따뜻한지 증명해 주세요!`,
      },
    ],
  },

  solaris_conspiracy: {
    title: 'CHAPTER 11 · 그림자의 배후',
    sub: '자수정 심층광산 비밀 회랑 — 도청된 밀회',
    theme: 'shadow',
    bgm: 'villain',
    beats: () => [
      {
        speaker: '발렌', role: '지배연맹 대표', color: '#ff6b6b', side: 'left',
        text: '약속한 자금과 선전 장치는 잘 받았다. 하지만 정말로 그 전설급 루미들을 네 손으로 만들어 낼 수 있는 건가, 제노?',
      },
      {
        speaker: '제노', role: '성간단 총수', color: '#c078ff', side: 'right', sfx: 'heartbeat',
        text: '후후… 루미나 본토에서 어느 성가신 꼬마 때문에 계획이 틀어졌을 때, 난 미완성 「인공 전설 유전자 설계도」만 챙겨 이 섬으로 건너왔다.',
      },
      {
        speaker: '닥터 크로노스', role: '성간단 수석 연구원', color: '#78d8ff', side: 'right',
        text: '자수정 광맥의 에테르만 공급되면 제1·제2·제3 실험체는 물론, 신화조차 뛰어넘는 궁극의 인공 전설 「네오스텔라」가 완성됩니다!',
      },
      {
        speaker: '제노', role: '성간단 총수', color: '#c078ff', side: 'right', flash: 'rgba(180,90,255,0.4)', shake: true,
        text: '군도를 둘로 갈라 놓고 사람들의 눈을 유세에 묶어 두어라, 발렌. 그동안 우리 성간단은 지하 연구소에서 신을 빚어낼 테니…!',
      },
    ],
  },

  solaris_lab_awakening: {
    title: 'CHAPTER 12 · 금기의 배양실',
    sub: '솔라리스 지하 비밀 연구소 — 비상 경보 발령',
    theme: 'lab',
    bgm: 'crisis',
    beats: () => [
      {
        speaker: '시스템 경보', role: 'EMERGENCY', color: '#ff4d6d', side: 'center', sfx: 'alarm', flash: 'rgba(255,40,70,0.45)', shake: true,
        text: '⚠ 경고! 제1~3 배양 캡슐 압력 임계치 돌파! 인공 실험체 3기의 제어 굴레가 파손되었습니다!',
      },
      {
        speaker: '닥터 크로노스', role: '성간단 수석 연구원', color: '#78d8ff', side: 'right',
        lumi: ['proto_alpha', 'proto_venom', 'proto_mecha'],
        text: '눈을 떠라, 성간단의 위대한 피조물들이여! 초능력 결정체 「알파제로」, 맹독 갑주 「바이오닉스」, 성좌 병기 「크로노메카」!',
      },
      {
        speaker: '세레나', role: '공명회 대표', color: '#58e8c8', side: 'left',
        lumi: ['proto_alpha', 'proto_venom', 'proto_mecha'],
        text: '너무해요…! 고통 속에 억지로 만들어진 루미들을 무기로 쓰다니! 저 아이들의 폭주를 멈추고 해방시켜야 해요!',
      },
    ],
  },

  solaris_neostella_birth: {
    title: 'CHAPTER 14 · 인공의 신',
    sub: '아스트랄 성채 최심부 — 프로젝트 「네오스텔라」 각성',
    theme: 'neostella',
    bgm: 'legend',
    beats: (hero) => [
      {
        speaker: '제노', role: '성간단 총수', color: '#c078ff', side: 'right', sfx: 'heartbeat',
        lumi: ['nyx_aether'],
        text: `여기까지 실험체 셋을 모두 쓰러뜨리며 올라오다니… 역시 본토의 그 아이, ${hero}로군. 하지만 이미 늦었다.`,
      },
      {
        speaker: '네오스텔라', role: '궁극의 인공 전설 루미', color: '#ff88ff', side: 'center', sfx: 'sk_psy', flash: 'rgba(230,110,255,0.65)', shake: true,
        lumi: ['nyx_aether'],
        text: '……나는 누구인가. 인간이 지배하기 위해 빚어낸 그릇인가… 아니면 이 모든 굴레를 부술 유일한 의지인가.',
      },
      {
        speaker: '제노', role: '성간단 총수', color: '#c078ff', side: 'right',
        lumi: ['nyx_aether'],
        text: '크하하하! 마침내 완성된 궁극의 인공 전설 「네오스텔라」가 내 손에 들어왔다! 발렌의 지배연맹도, 네 공존 따위도 이 힘 앞에선 먼지일 뿐!!',
      },
    ],
  },

  solaris_victory_vote: {
    title: 'CHAPTER 15 · 공존의 새벽',
    sub: '솔라리스 대의회 광장 — 최종 지지율 집계 완료',
    theme: 'victory',
    bgm: 'ending',
    beats: (hero) => [
      {
        speaker: '대의회 의장', role: '솔라리스 총회', color: '#ffe468', side: 'center', supportPct: 100, sfx: 'confirm', flash: 'rgba(255,235,140,0.45)',
        text: '개표 결과 발표! 지배연맹의 불법 성간단 유착이 만천하에 드러났으며, 공명회 지지율 100%로 솔라리스 공존 헌장이 만장일치 통과되었습니다!!',
      },
      {
        speaker: '세레나', role: '공명회 대표', color: '#58e8c8', side: 'left', supportPct: 100,
        lumi: ['harmony_celest'],
        text: `${hero}님, 해냈어요!! 여덟 마을의 모든 주민과 루미들이 진심으로 하나가 되었어요! 하늘을 보세요— 공존의 전설 「하모니아」가 우리를 축복하고 있어요!`,
      },
      {
        speaker: '하모니아', role: '공존의 전설 루미', color: '#ffb8e0', side: 'center', supportPct: 100, sfx: 'sk_mooncharm',
        lumi: ['harmony_celest'],
        text: '✦ 서로의 손을 맞잡은 별빛의 노래가 두 대륙에 영원히 울려 퍼지리라… ✦',
      },
    ],
  },

  solaris_cookie_ending: {
    title: 'POST-CREDITS SCENE',
    sub: '비 내리는 밤 · 솔라리스 외곽 폐쇄 부두',
    theme: 'rain_cookie',
    beats: () => [
      {
        speaker: '발렌', role: '전 지배연맹 대표', color: '#ff7878', side: 'left', sfx: 'heartbeat',
        text: '이게 어떻게 된 건가? 실험체들은? 계획이 다르지 않소?!',
      },
      {
        speaker: '제노', role: '성간단 총수', color: '#c878ff', side: 'right',
        text: '아니?',
      },
      {
        speaker: '제노', role: '성간단 총수', color: '#c878ff', side: 'right', sfx: 'heartbeat',
        text: '계획은 이제 막 시작했을 뿐이네.',
      },
      {
        speaker: '제노', role: '성간단 총수', color: '#c878ff', side: 'right',
        text: '더 이상 자네는 필요가 없어.',
      },
      {
        speaker: '', role: '', color: '#ff3b3b', side: 'center',
        gunshot: true, fallen: true, flash: 'rgba(255,245,245,0.96)', shake: true,
        text: '— 탕!!',
      },
    ],
  },
};

/** 컷씬 1편 전체 재생 (Promise 완료 시 다음 진행) */
export function playStoryCutscene(id: CutsceneId, heroName = '트레이너'): Promise<void> {
  const def = SCENES[id];
  if (!def) return Promise.resolve();
  const beats = def.beats(heroName);

  return new Promise((done) => {
    if (def.bgm) music.play(def.bgm);
    else if (def.theme === 'rain_cookie') music.stop?.();

    const root = document.createElement('div');
    root.style.cssText = [
      'position:fixed;inset:0;z-index:10050;background:#05060c;color:#f6f0e4;',
      'font-family:"DungGeunMo","Galmuri11","Galmuri9",monospace;overflow:hidden;',
      'opacity:0;transition:opacity .65s ease;user-select:none;',
    ].join('');

    root.innerHTML = `
      <canvas data-bg style="position:absolute;inset:0;width:100%;height:100%;display:block"></canvas>
      <!-- 영화 레터박스 상/하 -->
      <div style="position:absolute;top:0;left:0;right:0;height:min(11vh,72px);background:#000;z-index:5;display:flex;align-items:center;justify-content:space-between;padding:0 24px;border-bottom:1px solid rgba(255,255,255,.08)">
        <div>
          <div style="font-size:11px;letter-spacing:.26em;color:#ffd868;opacity:.9">${def.title}</div>
          <div style="font-size:12px;color:#cbd5e1;margin-top:2px">${def.sub}</div>
        </div>
        <button data-skip style="background:rgba(255,255,255,.08);color:#e2e8f0;border:1px solid rgba(255,255,255,.2);border-radius:6px;padding:5px 12px;font-size:12px;cursor:pointer;font-family:inherit">건너뛰기 ⏭</button>
      </div>
      <div style="position:absolute;bottom:0;left:0;right:0;height:min(11vh,72px);background:#000;z-index:5;border-top:1px solid rgba(255,255,255,.08)"></div>

      <!-- 지지율 바 (유세 / 승리 컷씬 전용) -->
      <div data-poll style="display:none;position:absolute;top:min(13vh,88px);left:50%;transform:translateX(-50%);z-index:6;width:min(460px,86vw);background:rgba(10,14,28,.88);border:1.5px solid rgba(255,216,104,.45);border-radius:10px;padding:8px 14px;box-shadow:0 8px 24px rgba(0,0,0,.55)">
        <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:5px">
          <span style="color:#58f0c8;font-weight:bold">🌿 공명회 <b data-pct-a>15%</b></span>
          <span style="color:#ffe478;font-size:11px">솔라리스 대의회 지지율</span>
          <span style="color:#ff7878;font-weight:bold"><b data-pct-b>85%</b> 지배연맹 ⛓️</span>
        </div>
        <div style="height:10px;background:#5c1c28;border-radius:999px;overflow:hidden;border:1px solid rgba(255,255,255,.2)">
          <div data-bar style="height:100%;width:15%;background:linear-gradient(90deg,#34d399,#58f0c8);transition:width .9s cubic-bezier(.22,1,.36,1)"></div>
        </div>
      </div>

      <!-- 중앙 스테이지 (루미 스프라이트 & 쿠키 2인 실루엣) -->
      <div data-stage style="position:absolute;inset:min(11vh,72px) 0 min(24vh,175px) 0;z-index:4;display:flex;align-items:center;justify-content:center;gap:28px;pointer-events:none"></div>

      <!-- 영화 자막 / 대사 박스 -->
      <div data-dlg style="position:absolute;left:50%;bottom:min(12.5vh,84px);transform:translateX(-50%);z-index:6;width:min(760px,92vw);background:rgba(8,10,20,.88);border:1.5px solid rgba(255,255,255,.22);border-radius:12px;padding:14px 20px;box-shadow:0 12px 32px rgba(0,0,0,.7)">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:6px">
          <span data-who style="font-size:15px;font-weight:bold"></span>
          <span data-role style="font-size:11px;padding:2px 7px;border-radius:999px;background:rgba(255,255,255,.1);color:#cbd5e1"></span>
        </div>
        <div data-txt style="font-size:16px;line-height:1.65;min-height:48px;color:#fff8ee"></div>
        <div style="text-align:right;font-size:11px;color:#94a3b8;margin-top:4px">클릭 / Space / Enter 로 계속 ▶</div>
      </div>

      <!-- 플래시 오버레이 -->
      <div data-flash style="position:absolute;inset:0;z-index:9;pointer-events:none;opacity:0;transition:opacity .12s"></div>
    `;
    document.body.appendChild(root);
    requestAnimationFrame(() => { root.style.opacity = '1'; });

    const canvas = root.querySelector('[data-bg]') as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const stage = root.querySelector('[data-stage]') as HTMLElement;
    const poll = root.querySelector('[data-poll]') as HTMLElement;
    const bar = root.querySelector('[data-bar]') as HTMLElement;
    const pctA = root.querySelector('[data-pct-a]') as HTMLElement;
    const pctB = root.querySelector('[data-pct-b]') as HTMLElement;
    const whoEl = root.querySelector('[data-who]') as HTMLElement;
    const roleEl = root.querySelector('[data-role]') as HTMLElement;
    const txtEl = root.querySelector('[data-txt]') as HTMLElement;
    const flashEl = root.querySelector('[data-flash]') as HTMLElement;
    const skipBtn = root.querySelector('[data-skip]') as HTMLButtonElement;

    const resize = () => { canvas.width = Math.max(320, innerWidth); canvas.height = Math.max(240, innerHeight); };
    resize();
    addEventListener('resize', resize);

    // 배경 파티클 생성
    const drops = Array.from({ length: 110 }, () => ({
      x: Math.random(), y: Math.random(), s: 0.4 + Math.random() * 0.9, v: 0.5 + Math.random() * 1.1,
      c: ['#ff94c8', '#ffe468', '#68f0c8', '#88c8ff'][Math.floor(Math.random() * 4)],
    }));

    let raf = 0;
    let t0 = performance.now();
    let cookieFallen = false;
    let gunshotGlow = 0;
    let lightning = 0;

    const drawBg = (now: number) => {
      const dt = Math.min(0.05, (now - t0) / 1000);
      t0 = now;
      const W = canvas.width, H = canvas.height;
      const sec = now / 1000;

      if (def.theme === 'rain_cookie') {
        // 비 내리는 어두운 심야 부두 + 번개 + 발렌/제노 대치 실루엣!
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#04060d'); g.addColorStop(0.65, '#0b1020'); g.addColorStop(1, '#05070e');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        if (Math.random() < 0.004) lightning = 0.45;
        if (lightning > 0) {
          ctx.fillStyle = `rgba(180,210,255,${lightning})`;
          ctx.fillRect(0, 0, W, H);
          lightning = Math.max(0, lightning - dt * 1.8);
        }
        // 부두 수평선 + 가로등 희미한 불빛
        ctx.fillStyle = '#070a14';
        ctx.fillRect(0, H * 0.62, W, H * 0.38);
        const lamp = ctx.createRadialGradient(W * 0.5, H * 0.38, 6, W * 0.5, H * 0.38, H * 0.36);
        lamp.addColorStop(0, 'rgba(180,140,255,0.22)'); lamp.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = lamp; ctx.fillRect(0, 0, W, H);
        // 왼쪽 발렌 실루엣 (총격 뒤 쓰러짐!)
        ctx.save();
        ctx.translate(W * 0.33, H * 0.63);
        if (cookieFallen) { ctx.rotate(-Math.PI / 2); ctx.translate(-10, 12); }
        ctx.fillStyle = '#181422';
        ctx.beginPath(); ctx.arc(0, -68, 18, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(-22, -48, 44, 62);
        ctx.strokeStyle = 'rgba(255,110,110,0.45)'; ctx.lineWidth = 2; ctx.strokeRect(-22, -48, 44, 62);
        ctx.restore();
        // 오른쪽 제노(성간단 총수) 실루엣 + 총구 섬광
        ctx.save();
        ctx.translate(W * 0.67, H * 0.63);
        ctx.fillStyle = '#140c24';
        ctx.beginPath(); ctx.arc(0, -72, 19, 0, Math.PI * 2); ctx.fill();
        ctx.fillRect(-24, -52, 48, 68);
        // 팔 내밀기
        ctx.fillRect(-58, -42, 38, 10);
        ctx.strokeStyle = 'rgba(192,120,255,0.55)'; ctx.lineWidth = 2; ctx.strokeRect(-24, -52, 48, 68);
        if (gunshotGlow > 0) {
          const mg = ctx.createRadialGradient(-62, -37, 2, -62, -37, 68 * gunshotGlow);
          mg.addColorStop(0, 'rgba(255,255,220,1)');
          mg.addColorStop(0.4, 'rgba(255,90,60,0.75)');
          mg.addColorStop(1, 'rgba(255,40,40,0)');
          ctx.fillStyle = mg; ctx.beginPath(); ctx.arc(-62, -37, 68 * gunshotGlow, 0, Math.PI * 2); ctx.fill();
          gunshotGlow = Math.max(0, gunshotGlow - dt * 2.8);
        }
        ctx.restore();
        // 쏟아지는 빗줄기
        ctx.strokeStyle = 'rgba(170,205,255,0.34)'; ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (const d of drops) {
          d.y = (d.y + dt * d.v * 1.4) % 1;
          d.x = (d.x - dt * 0.14 + 1) % 1;
          ctx.moveTo(d.x * W, d.y * H);
          ctx.lineTo(d.x * W - 6, d.y * H + 18 * d.s);
        }
        ctx.stroke();
      } else if (def.theme === 'lab' || def.theme === 'neostella') {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, def.theme === 'neostella' ? '#16042a' : '#180814');
        g.addColorStop(1, '#050814');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        // 배양 캡슐 빛기둥 + 파동
        const pulse = 0.5 + 0.5 * Math.sin(sec * (def.theme === 'lab' ? 6 : 3.2));
        const col = def.theme === 'neostella' ? `rgba(210,100,255,${0.2 + pulse * 0.25})` : `rgba(255,55,80,${0.14 + pulse * 0.2})`;
        ctx.fillStyle = col;
        ctx.fillRect(W * 0.34, H * 0.1, W * 0.32, H * 0.68);
        ctx.strokeStyle = def.theme === 'neostella' ? 'rgba(240,140,255,0.65)' : 'rgba(110,245,190,0.5)';
        ctx.lineWidth = 2;
        ctx.strokeRect(W * 0.34, H * 0.1, W * 0.32, H * 0.68);
        // 떠오르는 배양 기포 / 초능력 링
        for (const d of drops) {
          d.y = (d.y - dt * d.v * 0.22 + 1) % 1;
          ctx.fillStyle = def.theme === 'neostella' ? 'rgba(235,140,255,0.55)' : 'rgba(100,255,180,0.45)';
          ctx.beginPath(); ctx.arc(d.x * W, d.y * H, 2.5 * d.s, 0, Math.PI * 2); ctx.fill();
        }
      } else if (def.theme === 'victory') {
        const g = ctx.createLinearGradient(0, 0, 0, H);
        g.addColorStop(0, '#162450'); g.addColorStop(0.5, '#3b2462'); g.addColorStop(1, '#1a203c');
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        for (const d of drops) {
          d.y = (d.y + dt * d.v * 0.28) % 1;
          d.x = (d.x + Math.sin(sec * 2 + d.s * 6) * dt * 0.04 + 1) % 1;
          ctx.fillStyle = d.c;
          ctx.fillRect(d.x * W, d.y * H, 6 * d.s, 3.5 * d.s);
        }
      } else {
        // rally / shadow
        const g = ctx.createLinearGradient(0, 0, W, H);
        if (def.theme === 'rally') { g.addColorStop(0, '#0e3642'); g.addColorStop(0.5, '#182444'); g.addColorStop(1, '#441626'); }
        else { g.addColorStop(0, '#140c28'); g.addColorStop(1, '#080a16'); }
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        for (const d of drops) {
          d.y = (d.y - dt * d.v * 0.1 + 1) % 1;
          ctx.fillStyle = 'rgba(255,235,170,0.35)';
          ctx.fillRect(d.x * W, d.y * H, 2.5, 2.5);
        }
      }
      raf = requestAnimationFrame(drawBg);
    };
    raf = requestAnimationFrame(drawBg);

    let idx = 0;
    let typing = 0;
    let fullText = '';
    let finished = false;

    const closeAll = () => {
      if (finished) return;
      finished = true;
      clearInterval(typing);
      cancelAnimationFrame(raf);
      removeEventListener('resize', resize);
      removeEventListener('keydown', onKey);
      root.style.opacity = '0';
      setTimeout(() => { root.remove(); done(); }, 650);
    };

    const showToBeContinued = () => {
      stage.innerHTML = '';
      (root.querySelector('[data-dlg]') as HTMLElement).style.display = 'none';
      const ov = document.createElement('div');
      ov.style.cssText = 'position:absolute;inset:0;z-index:12;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;opacity:0;transition:opacity 1.1s';
      ov.innerHTML = `
        <div style="font-size:15px;letter-spacing:.45em;color:#ff4d6d;margin-bottom:14px">✦ TEAM ASTRAL ✦</div>
        <div style="font-size:26px;letter-spacing:.35em;color:#f8fafc">— To Be Continued —</div>
        <div style="margin-top:20px;font-size:12px;color:#94a3b8">잠시 후 메인 화면으로 돌아갑니다…</div>
      `;
      root.appendChild(ov);
      requestAnimationFrame(() => { ov.style.opacity = '1'; });
      setTimeout(() => closeAll(), 2900);
    };

    const renderBeat = (i: number) => {
      if (i >= beats.length) {
        if (def.theme === 'rain_cookie') { showToBeContinued(); return; }
        closeAll();
        return;
      }
      const b = beats[i];
      if (b.sfx) sfx.play(b.sfx);
      if (b.gunshot) {
        sfx.play('gunshot');
        gunshotGlow = 1.4;
      }
      if (b.fallen) cookieFallen = true;
      if (b.flash) {
        flashEl.style.background = b.flash;
        flashEl.style.opacity = '1';
        setTimeout(() => { flashEl.style.opacity = '0'; }, b.gunshot ? 260 : 180);
      }
      if (b.shake) {
        root.animate(
          [{ transform: 'translate(0,0)' }, { transform: 'translate(-10px,6px)' }, { transform: 'translate(10px,-6px)' }, { transform: 'translate(-6px,4px)' }, { transform: 'translate(0,0)' }],
          { duration: 320, easing: 'ease-out' },
        );
      }
      if (b.supportPct !== undefined) {
        poll.style.display = 'block';
        bar.style.width = `${b.supportPct}%`;
        pctA.textContent = `${b.supportPct}%`;
        pctB.textContent = `${100 - b.supportPct}%`;
      } else {
        poll.style.display = 'none';
      }

      if (b.lumi?.length) {
        stage.innerHTML = b.lumi.map((sp) => `
          <div style="width:144px;height:144px;background:url('assets/lumi/hd/${sp}.png') 0 0 / 864px 144px no-repeat;image-rendering:pixelated;filter:drop-shadow(0 0 18px rgba(220,140,255,.75));animation:lumiFloat 2.2s ease-in-out infinite"></div>
        `).join('') + '<style>@keyframes lumiFloat{0%,100%{transform:translateY(0) scale(1)}50%{transform:translateY(-10px) scale(1.04)}}</style>';
      } else {
        stage.innerHTML = '';
      }

      whoEl.textContent = b.speaker || ' ';
      whoEl.style.color = b.color;
      roleEl.textContent = b.role ?? '';
      roleEl.style.display = b.role ? 'inline-block' : 'none';

      fullText = b.text;
      txtEl.textContent = '';
      clearInterval(typing);
      let k = 0;
      typing = window.setInterval(() => {
        k++;
        txtEl.textContent = fullText.slice(0, k);
        if (k % 3 === 0 && !b.gunshot) sfx.play('talk');
        if (k >= fullText.length) { clearInterval(typing); typing = 0; }
      }, b.gunshot ? 45 : 24);
    };

    const advance = () => {
      if (finished) return;
      if (typing) { clearInterval(typing); typing = 0; txtEl.textContent = fullText; return; }
      idx++;
      renderBeat(idx);
    };

    const onKey = (e: KeyboardEvent) => {
      if ([' ', 'Enter', 'e', 'E'].includes(e.key)) { e.preventDefault(); advance(); }
      else if (e.key === 'Escape') closeAll();
    };
    addEventListener('keydown', onKey);
    root.addEventListener('pointerdown', (e) => {
      if (e.target === skipBtn) return;
      advance();
    });
    skipBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (def.theme === 'rain_cookie') showToBeContinued();
      else closeAll();
    });

    renderBeat(0);
  });
}

/** 솔라리스 최종 엔딩: 스크롤 크레딧 → 암전 → 충격 쿠키 영상("탕") → 메인 화면(로그인 창) 복귀! */
export async function playSolarisEndingAndCookie(
  heroName: string,
  solarisChapters: string[],
  scenes: CreditScene[] = [],
  onReturnToTitle?: () => void,
): Promise<void> {
  music.play('ending');
  await showCredits(
    heroName,
    [
      '— 제2부 · 솔라리스 군도 완결 —',
      ...solarisChapters,
      '공명회 지지율 100% · 공존의 시대 개막',
    ],
    scenes,
  );
  // 잠시 깊은 암전 뒤 쿠키 영상 시작!
  await new Promise<void>((r) => setTimeout(r, 700));
  await playStoryCutscene('solaris_cookie_ending', heroName);
  onReturnToTitle?.();
}
