# 포트폴리오 작품 영상 업로드 계획 (YouTube · X)

분석일: 2026-12-18 · 기준: kdy20716.github.io 「대표 작품」 섹션 (웹 미니게임 아케이드 · VALORANT 대회 페이지 제외)
채널: YouTube **Luna Owl (@LunaOwl_games)** · X **@Luna__Owl** · 디스코드는 올리지 않음

## 1. 대상 작품 한눈에 보기

| # | 작품 | 폴더 | 플레이/링크 | 이미 있는 영상 | 상태 |
|---|------|------|------------|---------------|------|
| 0 | 루미 스텔라 | `Stardew-Valley` | lumistella.vercel.app | 트레일러 4K | ✅ 2026-12-18 업로드 완료 (youtu.be/m7eNgTxQYrs, X 고정) |
| 1 | 말랑블라스트 (Unity 모바일 퍼즐) | `mallang-blast` | Google Play `com.MallangGames.MallangBlast` · kdy20716.github.io/mallang-blast | **있음** (16:9 · 9:16) | 🟢 바로 업로드 가능 |
| 2 | Sky Dash (로블록스 러닝 시뮬레이터) | `Roblox-game` | roblox.com/games/112202436911534 | 쇼츠 2개 (세로) · 가로 영상 없음 | 🟡 쇼츠는 바로 · 가로 트레일러는 새로 촬영 |
| 3 | OX Quiz Survival (로블록스 100인 OX) | `OX-Game` | roblox.com/games/136856742713632 | **없음** (스크린샷 · PDF만) | 🔴 새로 촬영 필요 |
| 4 | 픽픽 PickPick (1 vs 1 이미지 투표 웹서비스) | `pickpick-client` · `pickpick-app-client` · `pickpick-server` | pickpick.dev (응답 200, 정상) | **없음** | 🟡 웹 화면 녹화로 제작 가능 |
| 5 | 천공의 계승자 (UE5, 2027 여름 공개) | 로컬 폴더 없음 | 포트폴리오에도 "베일에 싸인 프로젝트" | 없음 | ⏸ 비공개 단계 — 이번엔 제외 권장 (나중에 티저) |

> 포트폴리오 링크 확인 완료: Sky Dash = 112202436911534, OX = 136856742713632 (둘 다 정상).

## 2. 이미 있는 영상 파일 (그대로 쓸 수 있음)

| 파일 | 해상도 | 길이 | 크기 | 용도 제안 |
|------|--------|------|------|-----------|
| `mallang-blast/영상제작/Sequence 01.mp4` | 1920×1080 | 3:17 | 67MB | YouTube 본편 (가로 플레이 영상) |
| `mallang-blast/assets/gameplay_promo.mp4` | 1920×1080 | 1:02 | 79MB | YouTube 1분 프로모 / X 게시물 |
| `mallang-blast/발표자료/말랑블라스트_1분_영상/말랑블라스트_1분_영상.mp4` | 1920×1080 | 1:02 | 123MB | 위와 같은 1분 영상(고화질판) |
| `mallang-blast/영상제작/말랑 블라스트 플레이 영상.mp4` | 764×1532 (세로) | 3:30 | 23MB | 쇼츠용 원본 (60초 이하로 잘라야 함) |
| `Roblox-game/marketing/shorts/short1_lv1_vs_lv10000.mp4` | 1080×1920 | 0:17 | 8.7MB | YouTube Shorts · X 바로 업로드 |
| `Roblox-game/marketing/shorts/short2_growth_lv1_to_lv10000.mp4` | 1080×1920 | 0:28 | 16.8MB | YouTube Shorts · X |

썸네일 소재: `Roblox-game/marketing/thumb_1_runner.png` 등 3장 · `OX-Game/portfolio/img/*` · `mallang-blast/영상제작/MALLANG_GAMES_LOGO_*` · 포트폴리오 `asset/pickpick/*`.

## 3. 파일 권한 · 촬영 필요 여부

- **파일 권한 문제 없음**: 모든 폴더(`C:\Users\kdy02\문서\GitHub\*`)를 읽을 수 있음.
- **업로드 제약** (지난번 확인):
  - 브라우저 도구로 올릴 수 있는 파일은 **약 10MB까지** → X용은 720p로 다시 인코딩(가능), **YouTube 본편(수십 MB)은 사용자가 업로드 창에서 직접 파일 선택** → 그 뒤 제목·설명·태그·공개는 Claude가 처리.
  - YouTube **맞춤 썸네일은 채널 전화 인증 후에만 가능** (현재 미인증 → 루미 스텔라 썸네일도 대기 중). 인증: YouTube Studio › 설정 › 채널 › 기능 사용 자격요건.
- **새로 촬영해야 하는 것**
  - **OX Quiz Survival**: 영상 0개. 로블록스 클라이언트 녹화가 필요 → 사용자가 직접 플레이 녹화(OBS 또는 Roblox 내장 녹화 / Win+Alt+R). 100인 게임 특성상 **사람이 여럿 있을 때** 찍는 게 좋음(용암 붕괴 장면). 혼자 플레이 모드로도 기본 흐름은 촬영 가능.
  - **Sky Dash 가로 트레일러**: 세로 쇼츠만 있음. 월드 이동 · 숫자 장애물 파괴 · 펫 · 환생 장면 30~60초 녹화 필요(사용자).
  - **픽픽**: 웹서비스라 Claude가 브라우저 화면 녹화(ffmpeg 화면 캡처)로 제작 가능. 단, 로그인이 필요한 화면(투표 만들기 등)은 사용자가 로그인해 둬야 함 · 실제 유저 게시물/사진이 찍히므로 **개인정보 노출 여부 확인 필요**.

## 4. 작품별 업로드 계획

| 작품 | YouTube | X | 필요 작업 |
|------|---------|---|-----------|
| 말랑블라스트 | 본편 `Sequence 01.mp4`(3:17) + Shorts(세로 영상 60초 컷) | 1분 프로모를 720p 10MB 이하로 줄여 게시 | 쇼츠 컷 편집 · X용 인코딩 · 썸네일 |
| Sky Dash | Shorts 2개 바로 + (촬영 후) 가로 트레일러 | short1(8.7MB) 바로 게시 가능 | 가로 트레일러 촬영 → 편집 |
| OX Quiz Survival | 트레일러 + Shorts | 트레일러 컷 | **촬영 필요** → 편집(자막: "10초 안에 O/X", "용암 붕괴") |
| 픽픽 | 서비스 소개 영상(1분) | 30초 컷 | 화면 녹화 → 자막 편집 |

공통 설명 틀: 한 줄 소개 → 주요 특징 3~5개 → 플레이/다운로드 링크 → 포트폴리오(kdy20716.github.io) → 해시태그. 루미 스텔라 때처럼 X 게시물에 영상 + 링크.

## 5. 다음에 이어서 할 순서

1. **(사용자)** YouTube 채널 전화 인증 → 맞춤 썸네일 가능하게.
2. **(Claude)** 말랑블라스트: 쇼츠 컷 · X용 인코딩 · 썸네일 · 제목/설명/태그 초안 작성 → 사용자가 업로드 창에서 파일 선택 → 나머지 입력 · 게시 · X 게시.
3. **(Claude)** Sky Dash 쇼츠 2개 업로드 + X 게시.
4. **(사용자)** OX Quiz Survival · Sky Dash 가로 플레이 녹화 → 아래 폴더에 넣기:
   - `Stardew-Valley/marketing/portfolio-videos/raw/ox/`
   - `Stardew-Valley/marketing/portfolio-videos/raw/skydash/`
5. **(Claude)** 녹화본 편집(컷 · 자막 · 로고 · BGM) → 업로드.
6. **(Claude)** 픽픽 화면 녹화(로그인 여부 · 노출 정보 확인 후) → 편집 → 업로드.
7. 천공의 계승자는 공개 시점(2027) 티저 때 진행.

## 6. 참고: 링크 모음

- 말랑블라스트 Google Play: https://play.google.com/store/apps/details?id=com.MallangGames.MallangBlast
- 말랑블라스트 웹: https://kdy20716.github.io/mallang-blast/
- Sky Dash: https://www.roblox.com/games/112202436911534
- OX Quiz Survival: https://www.roblox.com/games/136856742713632
- 픽픽: https://pickpick.dev/
- 포트폴리오: https://kdy20716.github.io/
