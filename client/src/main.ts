import './style.css';
import { loadLooks, warmIllust } from './ui/Illust';
import { ads } from './ui/Ads';
void loadLooks().then(warmIllust);
ads.init();
import Phaser from 'phaser';
import { BootScene } from './scenes/BootScene';
import { FarmScene } from './scenes/FarmScene';
import { BattleScene } from './scenes/BattleScene';
import { installFullscreenHotkey } from './ui/Fullscreen';
import { applyUiScale } from './ui/Scale';

const params = new URLSearchParams(location.search);

// ?wakePreview → 서버 기동 대기 화면("서버가 켜지는 중...") 프리뷰
if (params.has('wakePreview')) {
  void import('./net/serverWake').then((m) => m.showWakePreview());
}
// ?illust → 게임 대신 인물 일러스트 테스트 페이지
else if (params.has('illust')) {
  void import('./ui/IllustTest').then((m) => m.showIllustTest());
}
// ?dex → 기라티나 신오도감 기준 210마리 루미 도감 개발/연동 테스트 페이지
else if (params.has('dex')) {
  void import('./ui/PokedexTest').then((m) => m.showPokedexTest());
}
// ?3d → 포켓몬 4세대식 3D 시험판 (?3d=home 처럼 시작 장소 지정)
else if (params.has('3d')) {
  void import('./three/Proto3D').then((m) => m.start(params.get('3d') || 'town'));
}
// 픽셀 아트 렌더링: 안티앨리어싱 끔 + 정수 좌표 반올림 → 선명한 레트로 그래픽
else {
  // 창 · 메뉴 크기를 화면에 맞춤 (전체화면 · 큰 모니터에서 커지고 작은 창에서 줄어듦) + 전체화면 단축키 F · F11
  applyUiScale();
  installFullscreenHotkey();
  const game = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'game',
    backgroundColor: '#14201a',
    pixelArt: true,
    antialias: false,
    roundPixels: true,
    scale: { mode: Phaser.Scale.RESIZE, width: window.innerWidth, height: window.innerHeight },
    scene: [BootScene, FarmScene, BattleScene],
  });
  // 모바일 회전(세로↔가로) · 전체화면 · 주소창 축소 시 Phaser 캔버스/뷰포트가 이전 세로 크기에 고정되는 문제 방지
  let resizeRaf = 0;
  const syncPhaserViewport = () => {
    if (resizeRaf) cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      resizeRaf = 0;
      const vv = window.visualViewport;
      const w = Math.max(1, Math.round(vv?.width || window.innerWidth));
      const h = Math.max(1, Math.round(vv?.height || window.innerHeight));
      if (Math.round(game.scale.width) !== w || Math.round(game.scale.height) !== h) {
        game.scale.resize(w, h);
      }
      game.scale.refresh();
    });
  };
  window.addEventListener('resize', syncPhaserViewport);
  window.addEventListener('orientationchange', () => {
    syncPhaserViewport();
    window.setTimeout(syncPhaserViewport, 160);
    window.setTimeout(syncPhaserViewport, 420);
  });
  document.addEventListener('fullscreenchange', () => {
    syncPhaserViewport();
    window.setTimeout(syncPhaserViewport, 150);
  });
  document.addEventListener('webkitfullscreenchange', () => {
    syncPhaserViewport();
    window.setTimeout(syncPhaserViewport, 150);
  });
  window.visualViewport?.addEventListener('resize', syncPhaserViewport);
}
