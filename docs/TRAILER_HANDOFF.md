# 🎬 루미 스텔라 (LUMI STELLA) 공식 트레일러 V3 작업 내역 & 학교 이어하기 인수인계서

> **작성일**: 2026-12-15  
> **목적**: 집 PC에서 완료한 공식 트레일러 V3(1080p · 30.000fps CFR · 1분 57초) 작업 전체 내역과 음원/촬영/마스터링 파이프라인을 정리하여, **학교 PC에서 Git Pull만으로 즉시 이어서 작업·수정·추가 영상 제작**을 할 수 있도록 만든 상세 가이드입니다.

---

## 1. GitHub 업로드 파일 vs 제외 파일 (용량 관리)

GitHub 단일 파일 100 MB 제한을 고려하여 **대용량 원본 마스터(259 MB) 및 임시 프레임 폴더는 `.gitignore`로 제외**하고, **웹 공유용 경량 완성본(62.6 MB) + 핵심 소스 에셋 + 제작 스크립트**만 올렸습니다.

### ✅ GitHub에 올라간 파일 (`git pull` 시 학교 PC에 바로 받아짐)
| 경로 | 용량 | 설명 |
|---|---:|---|
| `trailer/lumi-stella-trailer-web.mp4` | `62.6 MB` | **트레일러 V3 최종 완성본** (`1920×1080`, `30.000fps CFR`, `H.264 4.47 Mbps`, `AAC 160kbps 48kHz`, `1:57.4`) |
| `trailer/assets/title_logo_en.png` | `280 KB` | 엔딩용 투명 PNG 정중앙 영문 로고 (`LUMI STELLA / SEEDS OF STARLIGHT`) |
| `trailer/assets/cutscene_1_sunrise_farm.jpg` | `773 KB` | 애니 컷씬 1 — 별빛 농장 일출과 스타팅 3종 |
| `trailer/assets/cutscene_2_harbor_world.jpg` | `838 KB` | 애니 컷씬 2 — 물결항 출항과 넓은 세계 |
| `trailer/assets/cutscene_3_star_altar.jpg` | `827 KB` | 애니 컷씬 3 — 설산 별의 제단 전설 루미 각성 |
| `trailer/assets/cutscene_4_title_bg.jpg` | `726 KB` | 애니 컷씬 4 — 별빛 밤하늘 (예비/소개영상용) |
| `trailer/assets/sfx_coldopen_tension.wav` | `1.54 MB` | 콜드 오픈 전용 무BGM 긴장 사운드 (바람·서브베이스·심장박동 + `4.20s` 천둥 `쿠궁!` + 아침 새소리) |
| `trailer/assets/sfx_thunder_1.wav` | `1.01 MB` | 클라이맥스 1차 천둥 번개 효과음 (`콰과강!`) |
| `trailer/assets/sfx_thunder_2.wav` | `844 KB` | 클라이맥스 2차 3연속 번개 효과음 |
| `trailer/assets/sfx_dark_impact.wav` | `450 KB` | 별의 제단 조우 직후 즉시 암전(`확 어두워짐!`) 임팩트 붐 |
| `trailer/assets/storyboard_v3_20.png` | `3.37 MB` | 최종 마스터 20컷 전체 스토리보드 검수 이미지 |
| `trailer/assets/key_highlights_v3.png` | `1.36 MB` | 핵심 6장면 검수 시트 (0.2초 번개 실루엣·침실 기상·농사·폭풍 실루엣·제단 조우·집 앞문 진입) |
| `trailer/assets/finale_logo_v3.png` | `847 KB` | 최종 엔딩 프레임 (아늑한 3D 집 실내 + 엄마·벽난로 + 정중앙 영문 `LUMI STELLA` 로고) |
| `trailer/scripts/assemble_trailer_v3.mjs` | `17 KB` | FFmpeg 최종 23컷 스티칭 + 오디오 믹싱 + 1080p 마스터링 스크립트 |
| `trailer/scripts/run_capture_v3.mjs` | `7.5 KB` | Headless Chrome + Vite + 30fps 프레임 수집/자동 인코딩 러너 |
| `trailer/scripts/gen_coldopen_sfx.mjs` | `4.8 KB` | 콜드 오픈 긴장·천둥 효과음(`sfx_coldopen_tension.wav`) 생성기 |
| `trailer/scripts/vite.nohmr.mjs` | `0.7 KB` | 촬영 중 파일 수정으로 인한 페이지 새로고침(HMR) 방지용 Vite 설정 |
| `docs/TRAILER_HANDOFF.md` | 본 문서 | 학교 이어하기용 전체 인수인계서 |

### ⛔ GitHub에서 제외된 대용량 파일 (`.gitignore` 등록 완료 — 집 PC 로컬 보관)
- `trailer/lumi-stella-trailer.mp4` (`259.6 MB` — 유튜브 업로드용 초고화질 CRF 16 마스터, `18.55 Mbps`)
- `docs/trailer/Lumi-Stella-Trailer.mp4` (`179.0 MB` — 이전 버전 영상)
- `trailer/frames_v3/`, `trailer/raw_v3/`, `trailer/seg_v3_final/` (임시 프레임/클립/세그먼트)
- `botw_track03_erhu_brass.wav` (`19.5 MB` — 아래 Flow Music 링크에서 언제든 1클릭 재다운로드 가능)

> **참고**: 촬영에 임시로 사용했던 게임 코드 훅(`client/src/main.ts`, `client/src/three/Stage3D.ts`, `client/src/trailer/`)은 모두 깔끔하게 원복·삭제되어 현재 `main` 브랜치는 프로덕션 게임 코드가 전혀 오염되지 않은 깨끗한 상태입니다.

---

## 2. 트레일러 V3 핵심 개선 사항 (V2 → V3 변화)

1. **뚝뚝 끊김 완전 제거 (Locked `30.000fps CFR`)**
   - 기존 V2의 `MediaRecorder(captureStream)` 가변 프레임(14~22fps) + FFmpeg `setpts` 늘림 방식을 폐기.
   - Phaser 엔진의 `game.loop.sleep()` + `game.step(simTime, 33.333333)`으로 **매 프레임 1/30초씩 정밀 스텝 → JPEG 저장 → FFmpeg `-framerate 30` 인코딩**으로 전환.
   - `ffprobe` 검증 결과 `r_frame_rate=30/1`, `avg_frame_rate=30/1` 완벽 고정 달성.
2. **100% 3D 디오라마 + 최신 개편 마을 맵 전면 반영**
   - 예전 2D 배틀 화면(`BattleScene`)을 **완전히 제거**하고, 모든 인게임 컷을 Three.js `#stage3d` 로우 앵글 3D(`el = 16°~30°`) + HD-2D 틸트시프트·블룸·태양 그림자 ON으로 촬영.
   - 최신 커밋(`e787f95`, `d1b70d1`)으로 개편된 **단풍마을(`maple`)**, **마천루 대도시 크라운 시티(`crown`)**, **눈보라 서리마을(`frost`)** 반영.
3. **무BGM 악몽 콜드 오픈 (`0:00 ~ 0:07.8`) 추가**
   - 첫 화면은 BGM 없이 어두운 먹구름 속으로 서서히 줌인되며 긴장감 있는 바람·심장박동·서브베이스 사운드만 깔림.
   - **`0:04.20`에 번개가 `쿠궁!` 치며 딱 0.2초(6프레임: `f=126..131`) 동안 전설 루미(별무리) 실루엣**만 번쩍 보인 뒤 암전 → 햇살 드는 3D 2층 침실(`home_2f`)에서 화들짝 잠에서 깨어남.
4. **초반 스타팅 선택 + 생활 액션(괭이·물뿌리개·돌캐기·나무캐기) 추가**
   - 3D 연구소(`in_lab`)에서 새록·모락·찰랑 중 첫 파트너 선택 → 농장에서 실제 **괭이질(`hoe`) + 물뿌리개(`water`)**, **곡괭이 돌캐기(`pick`)**, **도끼 나무캐기(`axe`)** 정면 클로즈업 3D 촬영.
5. **전설 루미 배틀 씬 제거 & 요청된 시네마틱 클라이맥스 구현**
   - 전설 루미 5종 스포일러 배틀을 모두 빼고:
     - **전설 기믹 돌파**: 바다의 신전 파도타기·봉인 빔(`ocean_shrine`) → 루미나 3D 프리즘 레이저(`gym_lumina`) → 고대 첨탑 황금 빛기둥(`spire_n_top`) → 서리마을 눈보라(`frost`)
     - **폭풍 먹구름 천둥(`콰과강!`) + 전설 루미(별무리) 실루엣** (10.15초 30fps 전용 애니메이션 + 1차/2차 번개 효과음 싱크)
     - **어두운 구름이 흐르는 3D 미궁(`star_maze`) & 깊은 동굴(`coronet_deep`)** (반투명 구름 안개 레이어 오버레이)
     - **빗속 3D 별의 제단(`altar`) 전설 루미 조우 + 애니 각성 클로즈업 → 곡의 마지막 대폭발 타격(`1:41.8`)에 맞춰 즉시 암전(`확 어두워짐!`)**
6. **집 앞문 실제 진입 수정 & 정중앙 영문 로고 엔딩**
   - V2에서 우편함(`x=344`)·표지판(`x=392`)에 걸려 못 들어가던 문제를 해결하여, 정중앙 `x=368` 경로로 **실제 집 앞문(`y=196`) 안으로 완전히 걸어 들어감** (`alpha` 자연 페이드인-도어).
   - 이어서 엄마와 벽난로가 기다리는 아늑한 3D 집 실내(`home`)로 전환되며 **화면 정중앙 영문 `LUMI STELLA / SEEDS OF STARLIGHT` 로고**가 3번 곡 솔로 피아노 리프라이즈와 함께 마무리됨.

---

## 3. Google Flow Music 신곡 목록 (야생의 숨결 편성 OST)

계정: `doyeon0716 (PLUS)` · 잔여 크레딧: `21` · 라이브러리: <https://www.flowmusic.app/library/my-songs>

| 번호 | 곡 제목 | 길이 | 상태 / 용도 | Flow Music 링크 |
|---:|---|---:|---|---|
| **1번** | **`BotW Authentic Erhu & Full Symphony (1m40)`** | `1:42` | **⭐ 별도 게임 소개 영상용으로 찜!** (사용자 극찬) | <https://www.flowmusic.app/song/558c12a8-7564-43de-8138-d02979f4bfc6> |
| 2번 | `BotW Authentic Erhu & Full Symphony (1m40) - Take 2` | `1:42` | 예비 테이크 | <https://www.flowmusic.app/song/da14b5bb-5caa-488f-8544-fe538d001d3d> |
| **3번** | **`BotW Grand Piano, Erhu & Heroic Brass (1m40)`** | `1:41` | **✅ 현재 트레일러 V3 최종 채택곡!** | <https://www.flowmusic.app/song/2e1c9fa2-e15b-498e-b52f-290696a24367> |
| 4번 | `BotW Grand Piano, Erhu & Heroic Brass (1m40) - Take 2` | `1:39` | 예비 테이크 | <https://www.flowmusic.app/song/861ad365-406f-44a0-80af-291d7d2500c3> |

> **직접 WAV 다운로드 엔드포인트 (로그인된 브라우저 또는 curl/fetch)**:  
> - 3번 곡: `https://media.flowmusic.app/clips/2e1c9fa2-e15b-498e-b52f-290696a24367.wav` (`48000Hz Stereo 16-bit`, `101.54s`, `19.50 MB`)  
> - 1번 곡: `https://media.flowmusic.app/clips/558c12a8-7564-43de-8138-d02979f4bfc6.wav`

### 3번 곡 정밀 음향 파형 분석 결과 (`botw_track03_erhu_brass.wav`)
- `0:00.0 – 0:16.8`: 잔잔한 인상주의 솔로 그랜드 피아노 (`-27 ~ -38 dB`, `16.0~17.0s`에 `-49.9 dB` 완전 호흡 정지)
- `0:17.2`: **`+18 dB` 급상승** — 플루트 · 현악 · 얼후 모험 테마 진입 (`-21 dB`, `29.2s`에 `+10.2 dB` 리듬 상승)
- `0:41.0`: **타이코 북 · 금관 돌입** (`-16.2 dB`, `46.4s` `+7.1 dB`, `52.0s` `-15.6 dB`)
- `0:58.2`: **얼후 + 오케스트라 대형 고조** (`-15.6 dB`)
- `1:10.0 (70.0s)`: **풀 포르티시모 클라이맥스 돌입** (`-14.0 dB`) → `1:16.0 (76.0s)` **곡 전체 최고 음량 `-13.5 dB`**
- `1:34.0 (94.0s)`: **마지막 웅장한 금관·심벌즈 대폭발 타격 (`-13.2 dB`)** → `94.2~98.5s` 콘서트홀 잔향 소멸 → `99.0s` 완전 정적
- **엔딩 오디오 연출**: `94.0s` 대폭발 타격(= 트레일러 `1:41.80`)에서 화면을 즉시 암전시키고, 0.7초 정적 호흡 후 **3번 곡 자체의 초반 솔로 그랜드 피아노 구간(`0:02.4~0:17.0`, `14.6s`)을 리프라이즈**하여 귀환 및 영문 로고 엔딩을 완벽히 연결함.

### 3번 곡 생성 프롬프트 (추가 변주 제작 시 참고)
```text
Epic live orchestral open-world fantasy trailer soundtrack, 100 seconds, instrumental only, no vocals, cinematic Hollywood concert hall production, extreme dynamic contrast from whisper-soft to earth-shaking fortissimo. Featuring hauntingly expressive solo erhu, impressionist acoustic grand piano, solo oboe and flute, celestial harp, lush emotional symphony strings, noble French horn section, dramatic brass swells, and thunderous taiko percussion with orchestral cymbals. Arc: begins with sparse, delicate high-register acoustic piano notes and faint wind-like string harmonics (0:00-0:18); blossoms into a joyous, sweeping pastoral melody with soaring flute, warm strings, and nimble harp (0:18-0:42); darkens with tense staccato cellos and accelerating taiko drum war-beats (0:42-0:56); explodes into an unforgettable majestic orchestral climax where passionate solo erhu and heroic French horn brass soar together over pounding taiko drums and massive sweeping strings, peaking with an electrifying brass swell and sudden abrupt cutoff (0:56-1:23); closes in sudden stillness with fragile, nostalgic solo piano chords echoing softly into quiet peace (1:23-1:40).
```
*(주의: Flow Music은 `"Debussy"`, `"Zelda"` 같은 실명/저작권 키워드가 들어가면 `tool_call_failure`가 나므로 악기명·화성 스타일로만 묘사할 것!)*

---

## 4. 전체 23컷 마스터 타임라인 (`1:57.43`)

| # | 영상 시간 | 음악 `M` | 씬 / 클립명 | 길이 | 전환 | 핵심 연출 |
|---:|---|---|---|---:|---|---|
| 01 | `0:00.00 – 0:04.95` | 무BGM | `v3_00_coldopen_nightmare` | `4.95s` | 1f 컷 | 먹구름 줌인 → **`0:04.20` 번개 `쿠궁!` + 0.2초 별무리 실루엣** → 암전 |
| 02 | `0:04.92 – 0:08.27` | 무BGM | `v3_00b_wakeup_bed` (`home_2f`) | `3.35s` | fade `0.50s` | 2층 3D 침실 침대 곁에서 화들짝 기상 |
| 03 | `0:07.77 – 0:13.47` | `0:00.0` | `cutscene_1_sunrise_farm` | `5.70s` | fade `0.45s` | **3번 곡 솔로 그랜드 피아노 진입** · 별빛 농장 일출 (2× 켄번즈) |
| 04 | `0:13.02 – 0:19.27` | `0:05.2` | `v3_01_pick_starter` (`in_lab`) | `6.25s` | fade `0.45s` | 3D 연구소 테이블 위 새록·모락·찰랑 중 새록 선택 |
| 05 | `0:18.82 – 0:25.37` | `0:11.0` | `v3_02_farm_dawn` (`farm`) | `6.55s` | fade `0.30s` | 꽃잎 날리는 아침 농장, 새록과 첫 산책 |
| 06 | `0:25.07 – 0:31.42` | `0:17.3` | `v3_03_farm_hoe_water` (`farm`) | `6.35s` | fade `0.25s` | **`+18 dB` 플루트·현악·얼후 진입** · 실제 괭이질(흙) + 물뿌리개(물보라) |
| 07 | `0:31.17 – 0:35.07` | `0:23.4` | `v3_04_mine_rock` (`farm`) | `3.90s` | fade `0.25s` | 실제 곡괭이질(`pick`) 바위 채광 + 3D 파편·스파크 |
| 08 | `0:34.82 – 0:38.72` | `0:27.0` | `v3_05_chop_tree` (`farm`) | `3.90s` | fade `0.25s` | 실제 도끼질(`axe`) 사과참나무 벌목 + 나무조각·낙엽 |
| 09 | `0:38.47 – 0:43.52` | `0:30.7` | `v3_06_new_maple_bike` (`maple`) | `5.05s` | fade `0.25s` | 최신 개편 단풍마을 자전거 라이딩 |
| 10 | `0:43.27 – 0:48.32` | `0:35.5` | `v3_07_new_crown_city` (`crown`) | `5.05s` | fade `0.25s` | 최신 개편 크라운 마천루 대도시 광장 질주 |
| 11 | `0:48.07 – 0:54.02` | `0:40.3` | `cutscene_2_harbor_world` | `5.95s` | fade `0.30s` | **타이코 북 돌입** · 항구 출항 여객선 (2× 켄번즈) |
| 12 | `0:53.72 – 0:58.47` | `0:45.9` | `v3_08_ocean_shrine` (`ocean_shrine`) | `4.75s` | fade `0.20s` | 전설 기믹 1 — 바다의 신전 파도타기 + 시안 봉인 빛기둥 |
| 13 | `0:58.27 – 1:01.62` | `0:50.5` | `v3_09_gym_lumina` (`gym_lumina`) | `3.35s` | fade `0.20s` | 전설 기믹 2 — 루미나 3D 프리즘 레이저 돌파 |
| 14 | `1:01.42 – 1:04.77` | `0:53.6` | `v3_10_spire_beam` (`spire_n_top`) | `3.35s` | fade `0.20s` | 전설 기믹 3 — 고대 첨탑 황금 하늘 빛기둥 각성 |
| 15 | `1:04.57 – 1:07.92` | `0:56.8` | `v3_11_new_frost_storm` (`frost`) | `3.35s` | fade `0.30s` | 최신 개편 서리마을 눈보라 돌파 |
| 16 | `1:07.62 – 1:17.77` | `0:59.8` | `v3_12_thunder_silhouette` | `10.15s` | fade `0.25s` | **클라이맥스 1**: 폭풍 먹구름 + 1·2차 천둥(`콰과강!`) + 별무리 실루엣 |
| 17 | `1:17.52 – 1:23.37` | `1:09.7` | `v3_13_star_maze` (`star_maze`) | `5.85s` | fade `0.25s` | **클라이맥스 2**: 구름 안개 낀 3D 별의 미궁 (`70s` 풀 포르티시모!) |
| 18 | `1:23.12 – 1:28.67` | `1:15.3` | `v3_14_coronet_deep` (`coronet_deep`) | `5.55s` | fade `0.25s` | **클라이맥스 3**: 구름 낀 깊은 어둠 동굴 (`76s` 최고 음량 `-13.5 dB`!) |
| 19 | `1:28.42 – 1:35.77` | `1:20.6` | `v3_15_altar_encounter` (`altar`) | `7.35s` | fade `0.20s` | **클라이맥스 4**: 빗속 3D 별의 제단 별무리 조우 (배틀 없음!) |
| 20 | `1:35.57 – 1:41.77` | `1:27.8` | `cutscene_3_star_altar` | `6.20s` | **즉시 암전** | 별의 제단 애니 클로즈업 → **`M=94.0s` 최종 대폭발과 동시에 확 어두워짐!** |
| 21 | `1:41.73 – 1:42.58` | `1:33.9` | `s19_black_breath` | `0.85s` | fade `0.25s` | 정적 호흡 + `sfx_dark_impact.wav` (`101.72s`) |
| 22 | `1:42.33 – 1:48.33` | 피아노 리프라이즈 | `v3_16_enter_house` (`farm`) | `6.00s` | fade `0.50s` | **3번 곡 솔로 피아노 복귀** · 별빛 농장 집 앞문(`x=368`) 안으로 직접 진입 |
| 23 | `1:47.83 – 1:57.43` | 피아노 리프라이즈 | `v3_17_home_interior` (`home`) | `9.60s` | fade out | 엄마·벽난로가 기다리는 3D 실내 + **정중앙 영문 `LUMI STELLA` 로고** |

---

## 5. 학교 PC에서 이어서 수정 / 재촬영 / 재마스터링하는 법

### A. 컷 타이밍 · 오디오 볼륨 · 로고만 빠르게 수정할 때 (재촬영 불필요)
1. Flow Music에서 3번 곡 WAV(`2e1c9fa2-e15b-498e-b52f-290696a24367.wav`)를 받아 로컬에 저장.
2. `trailer/scripts/assemble_trailer_v3.mjs` 상단의 경로(`BRAIN`, `SCRATCH`, `RAW_V3`, `MUSIC`)를 학교 PC 경로에 맞게 수정.
   - `TITLE_LOGO_EN`, `SFX_*`, `CUTSCENE_*`는 이미 레포 `trailer/assets/` 안에 들어있음!
3. FFmpeg 설치 확인 후 `node trailer/scripts/assemble_trailer_v3.mjs` 실행.

### B. 특정 인게임 3D 씬을 새로 찍거나 다른 최신 마을을 추가 촬영할 때
1. **임시 촬영 훅 2파일에만 추가** (촬영 끝나면 반드시 `git checkout -- client/src/main.ts client/src/three/Stage3D.ts`로 원복!):
   - `client/src/main.ts`: `new Phaser.Game(...)`을 `const game`으로 받고 `params.get('trailer') === 'v3'`일 때 `./trailer/director_v3` 동적 임포트.
   - `client/src/three/Stage3D.ts`:
     - `WebGLRenderer`: `preserveDrawingBuffer: location.search.includes('trailer=')`
     - `syncSprite`: `if (sp.getData('hd'))` → `LinearFilter`, `if (!opts?.yBias && !sp.getData('noTint'))`
     - `syncLabel`: `if (window.__TRAILER_HIDE_LABELS__) return;`
     - `update` 카메라: `window.__TRAILER_CAM__` (`el`, `zoom`, `yaw`, `tx`, `tz`, `lookY`, `shake`, `dark`) 오버라이드 지원.
2. **검증된 장애물 없는 3D 촬영 좌표표** (충돌 그리드 검사 완료):
   - `home_2f` 침실 기상: `(54, 84)` (`bed@(32,80)` 바로 옆, 카메라 `tx: 96/16`)
   - `in_lab` 스타팅 선택: `(136, 146)` → `starter_table@(136, 96)` (`saerok`, `morak`, `chalang` 3종 배치)
   - `farm` 농사(괭이·물뿌리개): `tx=36, ty=21` (`FarmRenderer.apply()` + `Object.keys(CROPS)` 사용, `stage3d.markSoilDirty()`)
   - `farm` 돌캐기(나무 가림 없음): `rock@(312, 288)`, 플레이어 `(312, 304)` 북쪽 바라보기
   - `farm` 나무캐기(나무 가림 없음): `oak_apple@(664, 384)`, 플레이어 `(664, 400)` 북쪽 바라보기
   - `maple` 자전거 도로: `y=424` (`x=300 → 640`)
   - `crown` 마천루 대로: `y=808` (`x=480 → 960`)
   - `frost` 눈보라 대로: `y=872` (`x=340 → 680`)
   - `ocean_shrine` 파도타기: `x=392` (`y=530 → 320`, `player.surfing = true`, `tide_seal_0..2` 플래그)
   - `star_maze` 미궁: `(352, 360)` → 동쪽 → 북쪽
   - `coronet_deep` 깊은 동굴: `(328, 464)` → 북 → 서 → 북
   - `altar` 별의 제단: `(296, 556)` → `(296, 466)`, `byeolmuri.png`(512×512) `@(296, 424)` `scale=0.19, hd=true, noTint=true`
   - `farm` 집 앞문 진입: **`x=368`** (`mailbox@(344,224)`와 `sign@(392,224)` 정중앙!), `y=310 → 196` 직진 진입 (`setPosition` 사용, `Character.x`는 getter-only 주의!)
   - `home` 집 실내: `(120, 152)` → `(120, 102)` (`homeMom`과 벽난로가 자동으로 정면에 나옴!)
3. **단일 클립만 20초 만에 재촬영**:
   ```powershell
   node trailer/scripts/run_capture_v3.mjs v3 "only=v3_16_enter_house"
   ```
   *(주의: `trailer/scripts/vite.nohmr.mjs`를 통해 HMR을 꺼두었으므로 다른 에디터에서 코드를 동시에 수정해도 촬영 중 페이지가 리로드되지 않습니다.)*

### C. 반드시 기억할 기술 트러블슈팅 노트
- **PowerShell 5.1 환경**: `&&`, `||` 사용 불가 → `;`와 `if ($?)` 사용.
- **FFmpeg xfade 타임베이스**: 여러 MP4를 `xfade`로 이을 때 반드시 모든 입력에 `fps=30,settb=AVTB,format=yuv420p`를 적용해야 `EINVAL(4294967274)` 에러가 나지 않음. 하드컷은 `concat` 대신 `duration=0.034`(1프레임) `xfade`로 통일.
- **2D 캔버스 폭풍 구름 속도 최적화**: `ctx.shadowBlur`를 절대 쓰지 말고, 구름은 `480×270` 저해상도 오프스크린 캔버스에 그려 `1920×1080`으로 업스케일링하고 실루엣·번개·눈빛만 `1920×1080` 원본 해상도로 합성하면 16배 이상 빠름.

---

## 6. 학교에서 이어서 진행할 추천 다음 작업 리스트

1. **트레일러 V3 최종 시청 & 미세 튜닝**: `trailer/lumi-stella-trailer-web.mp4`를 직접 재생해 보고 속도·컷 길이·효과음 볼륨 등 다듬고 싶은 부분 피드백 정리.
2. **별도 게임 소개 영상 제작 (Flow Music 1번 곡 활용!)**: 사용자가 극찬한 **1번 곡 (`BotW Authentic Erhu & Full Symphony`, 1:42)**을 메인 테마로 삼아, 스토리·마을·생활·배틀·멀티플레이 기능을 소개하는 2차 프로모션/소개 영상 제작.
3. **남은 전설 루미 3종 일러스트 완성**: 기존 6종(`byeolmuri`, `stella`, `onnuri`, `haerang`, `hwaryun`, `hwiram`) 완료됨. Nano Banana 쿼터 회복 시 남은 3종(`narin`, `banseok`, `cheongyeop`) 생성 및 교체.
4. **Google Search Console & AdSense 모니터링**: `/intro/` 색인 반영 확인 및 `lumistella.vercel.app` 애드센스 승인 결과 체크 (`ads.txt 승인됨`, 검토 대기 상태).
