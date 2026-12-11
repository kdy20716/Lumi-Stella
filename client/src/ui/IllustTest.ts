// 일러스트 테스트 페이지: http://localhost:5173/?illust
//  - 모든 인물 카드 (AI 그림이면 'AI', 아직 없으면 '임시 SVG' 표시) · 포즈 · 표정 · 성격
//  - 카드를 누르면 실제 대화창으로 미리보기 (게임 화면 대신 마을 느낌 배경)
//  - 그림 만들기: 프로젝트 맨 위 .env 에 GEMINI_API_KEY → npm run gen:illust (-- --only mom,rival_f)
import { AI_ILLUST, hasAiIllust, illustFrameColors, illustHtml, loadLooks, personaOf } from './Illust';
import { PLAYER_FRAMES } from '@shared/data/playerFrames';
import { ui } from './UI';
import illustSpec from '@shared/data/illust.json';

const SPEC = illustSpec as Record<string, { name: string; role: string; persona: string; pose: string; face: string }>;
const POSE_KO: Record<string, string> = { wave: '손 흔들기', cross: '팔짱', hips: '허리에 손', think: '턱 괴고 생각', cheer: '주먹 응원', point: '손가락으로 가리키기', clasp: '두 손 모으기', behind: '뒷짐' };
const FACE_KO: Record<string, string> = { smile: '웃음', grin: '활짝', calm: '차분', smug: '자신만만', gentle: '다정', serious: '진지' };
const SAMPLE: Record<string, string[]> = {
  mom: ['열다섯 살 생일 축하해! 엄마가 준비한 선물이야.', '먼 길을 떠나도 연락 자주 하렴~'],
  rival_m: ['늦었잖아! 이번 경주는 내 승리야.', '첫 여행의 시작은… 너와의 대결이야!!!'],
  rival_f: ['늦었잖아! 이번 경주는 내 승리야.', '첫 여행의 시작은… 너와의 대결이야!!!'],
  minsu: ['배지를 땄다고? …좋아, 새 볼 만드는 법을 알려 주지.'],
  professor: ['오오, 흥미롭군! 루미가 진화하는 순간을 봤나?'],
};

interface CatInfo {
  prefix: string;
  name: string;
  color: string;
}

function getCategory(id: string): CatInfo {
  if (id === 'player' || /^([mf][1-4])$/.test(id)) return { prefix: 'PL', name: '플레이어', color: '#2563eb' };
  if (id.startsWith('rival_')) return { prefix: 'RV', name: '라이벌', color: '#ea580c' };
  if (['mom', 'professor', 'mayor', 'sora', 'hana', 'minsu', 'nurse', 'park', 'juni', 'luna', 'teo', 'mio', 'doyun', 'villager'].includes(id)) {
    return { prefix: 'TW', name: '마을주민', color: '#16a34a' };
  }
  if (id.startsWith('leader')) return { prefix: 'GM', name: '체육관관장', color: '#ca8a04' };
  if (id.startsWith('elite') || id === 'champion') return { prefix: 'EL', name: '사천왕/마스터', color: '#9333ea' };
  if (id.startsWith('villain_') || id.startsWith('grunt_')) return { prefix: 'VL', name: '성간단(악당)', color: '#dc2626' };
  if (id.startsWith('nurse_')) return { prefix: 'NS', name: '센터간호사', color: '#db2777' };
  if (id.startsWith('shop_')) return { prefix: 'SH', name: '마을상점', color: '#0d9488' };
  if (id.startsWith('craft_')) return { prefix: 'CR', name: '공방장인', color: '#7c3aed' };
  if (id.startsWith('cafe_')) return { prefix: 'CF', name: '카페/쉼터', color: '#d97706' };
  if (id.startsWith('guide_')) return { prefix: 'GD', name: '안내/교통', color: '#0891b2' };
  if (id.startsWith('prof_')) return { prefix: 'PR', name: '박사/학자', color: '#4f46e5' };
  if (id.startsWith('city_')) return { prefix: 'CT', name: '도시/빌딩', color: '#475569' };
  if (id.startsWith('tr_') || ['bugkid', 'lass', 'fisher', 'hiker', 'woodcutter', 'miner', 'swimmer', 'skier', 'explorer', 'researcher', 'gentleman', 'lady', 'ace_m', 'ace_f'].includes(id)) {
    return { prefix: 'TR', name: '배틀트레이너', color: '#b45309' };
  }
  if (id.startsWith('extra_')) return { prefix: 'EX', name: '실내/주민', color: '#65a30d' };
  return { prefix: 'OT', name: '기타NPC', color: '#52525b' };
}

export async function showIllustTest() {
  await loadLooks();
  document.body.classList.remove('overflow-hidden');
  document.body.style.overflow = 'auto';
  const root = document.getElementById('ui')!;
  root.classList.remove('pointer-events-none');
  root.style.overflowY = 'auto';
  root.style.overflowX = 'hidden';
  root.style.pointerEvents = 'auto';
  root.style.height = '100vh';
  const ids = Object.keys(SPEC);
  const ai = ids.filter(hasAiIllust).length;

  // 번호 부여 카운터
  const catCounters: Record<string, number> = {};
  const codeMap: Record<string, { code: string; label: string; color: string }> = {};
  for (const id of ids) {
    const cat = getCategory(id);
    catCounters[cat.prefix] = (catCounters[cat.prefix] || 0) + 1;
    const num = String(catCounters[cat.prefix]).padStart(2, '0');
    codeMap[id] = {
      code: `${cat.prefix}-${num}`,
      label: cat.name,
      color: cat.color,
    };
  }

  let previewSprite = 'm1';
  const renderFrames = () => PLAYER_FRAMES.map((f) => `
    <button class="pf-shop-card" data-pf="${f.id}">
      <div class="pf-shop-pic ${f.cssClass}">${illustHtml(previewSprite)}</div>
      <div class="pf-shop-meta">
        <span class="pf-rarity pf-r-${f.rarity}">${f.badge} ${f.rarityLabel}</span>
        <span class="pf-price">${f.suggestedPrice.toLocaleString()}</span>
      </div>
      <b>${f.name}</b>
      <small>id: ${f.id} · ${f.cssClass}</small>
      <div class="illt-sub">${f.desc}</div>
    </button>
  `).join('');

  const page = document.createElement('div');
  page.className = 'illt pointer-events-auto';
  page.innerHTML = `
    <div class="illt-head">
      <div><b>🎨 대화 일러스트 테스트</b> <span>${ids.length}명 중 AI 그림 ${ai}장${AI_ILLUST.model ? ` · ${AI_ILLUST.model}` : ''}</span></div>
      <div class="illt-help">그림 만들기: <code>.env</code> 에 <code>GEMINI_API_KEY=키</code> → <code>npm run gen:illust</code> (일부만: <code>npm run gen:illust -- --only mom,rival_f</code> · 다시: <code>--force</code>) → 이 페이지 새로고침<br>
      카드를 누르면 실제 대화창으로 미리 봐요 · <a href="./">게임으로 돌아가기</a></div>
      <label class="illt-bg">배경 <select data-bg><option value="day">낮 마을</option><option value="night">밤</option><option value="room">실내</option></select></label>
    </div>
    <section class="pf-showcase">
      <div class="pf-showcase-head">
        <div>
          <b>🖼️ 유저 구매용 초상화 테두리 디자인 12종 (상점 연동용)</b>
          <span class="pf-showcase-sub">카드를 클릭하면 하단 실제 대화창에서 장착 미리보기를 확인할 수 있어요 · 데이터: <code>shared/data/playerFrames.ts</code></span>
        </div>
        <label class="illt-bg">미리보기 캐릭터
          <select data-pf-char>
            <option value="m1">남주 1 (m1)</option><option value="m2">남주 2 (m2)</option><option value="m3">남주 3 (m3)</option><option value="m4">남주 4 (m4)</option>
            <option value="f1">여주 1 (f1)</option><option value="f2">여주 2 (f2)</option><option value="f3">여주 3 (f3)</option><option value="f4">여주 4 (f4)</option>
          </select>
        </label>
      </div>
      <div class="pf-showcase-grid" data-pf-grid>${renderFrames()}</div>
    </section>
    <div class="illt-grid">${ids.map((id) => {
      const [pose, face] = personaOf(id), s = SPEC[id];
      const meta = codeMap[id];
      const fc = illustFrameColors(id);
      return `<button class="illt-card" data-id="${id}">
        <div class="illt-pic" style="--pc:${fc.base};--pc-d:${fc.dark};--pc-l:${fc.light}">${illustHtml(id)}</div>
        <div class="illt-code" style="background:${meta.color};">${meta.code}</div>
        <div class="illt-tag ${hasAiIllust(id) ? 'ai' : ''}">${hasAiIllust(id) ? 'AI' : '임시 SVG'}</div>
        <b>${s.name}</b> <small>${id}</small><div class="illt-sub">[${meta.label}] ${s.role} · ${POSE_KO[s.pose ?? pose]} · ${FACE_KO[s.face ?? face]}</div>
      </button>`;
    }).join('')}</div>`;
  root.appendChild(page);
  const setBg = (v: string) => { document.body.dataset.illbg = v; };
  setBg('day');
  page.querySelector<HTMLSelectElement>('[data-bg]')!.onchange = (e) => setBg((e.target as HTMLSelectElement).value);
  const bindFrameCards = () => {
    page.querySelectorAll<HTMLButtonElement>('[data-pf]').forEach((b) => {
      b.onclick = () => {
        const fid = b.dataset.pf!;
        const f = PLAYER_FRAMES.find((x) => x.id === fid);
        if (!f) return;
        ui.dialogue.show({
          name: '주인공',
          title: `${f.badge} ${f.name} (${f.rarityLabel})`,
          sprite: previewSprite,
          color: f.colors.primary,
          frame: f.id,
          pages: [f.desc, `상점 연동용 클래스: "${f.cssClass}" (권장 가격 ${f.suggestedPrice.toLocaleString()})`],
        });
      };
    });
  };
  bindFrameCards();
  page.querySelector<HTMLSelectElement>('[data-pf-char]')!.onchange = (e) => {
    previewSprite = (e.target as HTMLSelectElement).value;
    page.querySelector<HTMLElement>('[data-pf-grid]')!.innerHTML = renderFrames();
    bindFrameCards();
  };
  page.querySelectorAll<HTMLButtonElement>('[data-id]').forEach((b) => {
    b.onclick = () => {
      const id = b.dataset.id!, s = SPEC[id];
      const fc = illustFrameColors(id);
      ui.dialogue.show({ name: s.name, title: s.role, sprite: id, color: fc.base, pages: SAMPLE[id] ?? [`안녕! 나는 ${s.name}. (${s.persona})`, '대화창에서 이렇게 보여요. 클릭하면 닫혀요.'] });
    };
  });
}
