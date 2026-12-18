# 🛠️ 루미 스텔라: 별빛의 씨앗 — 개발 · 제작 가이드 (Developer README)

> 🎮 **게임 소개 및 플레이어 가이드는 루트 [`README.md`](../README.md)를 참고해 주세요.**

이 문서는 **루미 스텔라: 별빛의 씨앗**의 로컬 실행, Firebase/Vercel/Oracle Cloud 배포, 아키텍처, 픽셀아트·맵·일러스트 생성 파이프라인 및 검증 방법을 정리한 제작자용 문서입니다.

---

## 목차

1. [기술 스택 & 시스템 개요](#-기술-스택--시스템-개요)
2. [빠른 시작 (로컬 개발)](#-빠른-시작-로컬-개발)
3. [Firebase 로그인 · 저장 설정](#-firebase-로그인--저장-설정)
4. [배포: Vercel(프론트) + Oracle Cloud(백엔드)](#-배포-vercel프론트--oracle-cloud백엔드-socketio)
5. [프로젝트 구조](#-프로젝트-구조)
6. [아키텍처 메모](#-아키텍처-메모)
7. [그래픽 · 맵 · 일러스트 생성 파이프라인](#-그래픽--맵--일러스트-생성-파이프라인)
8. [검증 및 테스트 명령어](#-검증-및-테스트-명령어)
9. [운영 · 관리자 · 보안 & 결제](#-운영--관리자--보안--결제)
10. [관련 문서](#-관련-문서)

---

## 🧱 기술 스택 & 시스템 개요

- **클라이언트**: Vite + TypeScript + Phaser 3 + Three.js (2.5D/3D 디오라마 `Stage3D.ts` · `Interior3D.ts` · `BattleStage3D.ts`) + Tailwind CSS DOM 오버레이 UI
- **백엔드**: Node.js + Socket.io 권한 서버 (`server/index.ts`) — 방 단위 가시성, 실시간 동기화, 배틀·포획·제작·상점 검증
- **인증 & 저장**: Firebase Authentication (Google 로그인) + Firestore (`server/storage.ts`, 미설정 시 로컬 JSON 자동 폴백)
- **결제**: PayPal Orders v2 실결제 연동 (`server/payment.ts`)
- **오디오**: 파일 없이 WebAudio API로 실시간 합성하는 BGM 시퀀서(`Music.ts`, `tracks.ts` 28곡) + 재질별 발소리/상호작용 효과음(`Sfx.ts`)
- **아트 파이프라인**: 의존성 0 코드 생성 픽셀아트(`tools/art/*.mjs`) + 247명 전원 캐릭터 대화 일러스트(`client/public/assets/illust/`) + 데이터 주도 맵 생성기(`tools/map/*.mjs`, 178개 맵)

---

## ⚡ 빠른 시작 (로컬 개발)

**Windows**: 루트의 `start-game.bat` 더블클릭 → 패키지 설치 + 멀티플레이 서버 + 게임(`http://localhost:5173`)이 한 번에 실행됩니다.

### 싱글플레이(클라이언트 단독)

```bash
npm install
npm run dev          # http://localhost:5173 → 스토리 모드 / 혼자 시작하기
```

### 멀티플레이(권한 서버 + 클라이언트)

```bash
npm run server       # http://localhost:2567 (Socket.io 권한 서버 + 저장)
npm run dev          # http://localhost:5173 → 구글 계정으로 시작
```

- **LAN 접속**: 같은 와이파이의 친구는 `http://<내PC주소>:5173`으로 접속하면 같은 PC의 서버(2567 포트)에 자동 연결됩니다. 다른 서버를 쓰려면 `.env`의 `VITE_SERVER_URL` 또는 URL 뒤에 `?server=http://주소:2567`을 붙입니다.
- **개발용 다중 창 테스트(로그인 생략)**: 서버를 `DEV_AUTH=1` 환경변수로 실행한 뒤 `http://localhost:5173/?dev=이름`으로 접속합니다. (프로덕션/클라우드에서는 관리자 권한 부여가 원천 차단됩니다.)

---

## 🔐 Firebase 로그인 · 저장 설정

구글 계정 로그인 시 진행 상황(가방 · 골드 · 루미 · 농장 밭 · 외형 · 도감)이 서버에 자동 저장됩니다. 게임 서버(`npm run server`)는 그대로 두고, Firebase는 인증과 영속 저장소 역할만 담당합니다.

1. [Firebase 콘솔](https://console.firebase.google.com) → 프로젝트 `farmar-simulater`
2. **Authentication → 로그인 방법 → Google → 사용 설정**
3. **Authentication → 설정 → 승인된 도메인**: `localhost`는 기본 포함. LAN/배포 도메인 사용 시 해당 도메인 추가
4. **Firestore Database → 데이터베이스 만들기** (프로덕션 모드, 서울 `asia-northeast3` 권장) → 규칙 탭에 `firestore.rules` 반영
5. **프로젝트 설정 → 서비스 계정 → 새 비공개 키 생성** → 발급된 JSON을 `server/serviceAccountKey.json`으로 저장 (`.gitignore` 처리됨)

> 5번 키 파일이 없으면 서버가 자동으로 `server/saves/*.json` 로컬 파일 저장 모드로 동작합니다. 웹 클라이언트 설정값은 `shared/firebaseConfig.ts`에 정의되어 있습니다.

---

## ☁️ 배포: Vercel(프론트) + Oracle Cloud(백엔드, Socket.io)

실시간 통신은 **Socket.io**를 사용합니다. 패킷 이름 = 메시지 종류(`join`, `move`, `action`, `players` 등)이며, 타입 정의는 `shared/protocol.ts`에 있습니다. 웹소켓이 차단된 네트워크에서는 자동으로 HTTP 롱폴링으로 전환됩니다.

### 프론트엔드 (Vercel)
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variables**: `VITE_SERVER_URL=https://161-33-52-143.sslip.io` (Oracle 서버 주소) 설정 후 재배포 (Vite 빌드 시 주입)
- **관련 코드**: `client/src/net/serverUrl.ts` (우선순위: `?server=` → `VITE_SERVER_URL` → 같은 호스트 2567), `client/src/net/Authority.ts`

### 백엔드 (Oracle Cloud Always Free VM, Ubuntu · Node 22)
- **처음 설치**: VM에서 `sudo bash setup-oracle.sh [도메인]` (`scripts/setup-oracle.sh`) → Node 22 · PM2 · Caddy(무료 HTTPS, `<ip>.sslip.io`) · 자동 배포까지 한 번에 설정
- **배포 폴더**: `/opt/lumi-stella` (GitHub `main` 그대로) · 저장 데이터: `/opt/lumi-stella-data/saves` · 설정: `/opt/lumi-stella/.env` (`CLIENT_ORIGIN`, `SAVE_DIR`, `FIREBASE_SERVICE_ACCOUNT` 등)
- **실행**: PM2 프로세스 `lumi-stella-server` (`npm run server`, 재부팅 시 자동 시작) · Caddy 가 443 → 2567 프록시
- **자동 배포**: `main`에 푸시하면 **1분 안에** 서버에 적용 (`scripts/oracle-autodeploy.sh`, systemd 타이머 `lumi-autodeploy.timer`)
  - 서버 코드(`server/` · `shared/` · 맵 · `package*.json`)가 바뀐 커밋만 재시작 (접속자 잠깐 끊김) · 그 밖의 커밋은 코드만 받아 둠
  - 재시작 뒤 `/health`가 응답하지 않으면 이전 커밋으로 자동으로 되돌림
  - 기존 서버에 처음 켤 때: `cd /opt/lumi-stella && sudo git pull && sudo bash scripts/oracle-autodeploy.sh install`
  - 기록: `tail -n 50 /var/log/lumi-autodeploy.log` · 끄기: `sudo systemctl disable --now lumi-autodeploy.timer`
- **헬스 체크**: `https://161-33-52-143.sslip.io/health` → `lumi-stella server ok`
- **환경변수 예시**: `.env.example`을 복사해 `.env`로 사용 (커밋 제외)

---

## 📁 프로젝트 구조

```text
client/                 # Vite 프론트엔드 루트
  index.html            # 메인 진입점 (SEO · OG · AdSense 메타 포함)
  public/
    intro/index.html    # 검색엔진용 공식 소개 정적 페이지 (/intro/)
    privacy/index.html  # 개인정보처리방침 페이지 (/privacy/)
    sitemap.xml         # 검색엔진 사이트맵 (/, /intro/, /privacy/)
    robots.txt, ads.txt
    assets/             # tools/ 가 생성·관리하는 PNG/JPG/JSON
      characters/       # 캐릭터 도트 스프라이트 시트
      portraits/        # 도트 초상화
      illust/           # 247명 캐릭터 대화 일러스트 (.jpg/.png + index.json)
      maps/             # 178개 Tiled 호환 맵 JSON
  src/
    main.ts             # Phaser 설정 (pixelArt, roundPixels)
    scenes/             # BootScene(로드·애니), FarmScene(메인 루프), BattleScene(배틀)
    three/              # 2.5D/3D 디오라마 (Stage3D, Interior3D, BattleStage3D)
    world/              # World(타일맵·오브젝트), Grid(충돌·A*)
    entities/           # Character, Player, Npc, Trainer, Partner, RemotePlayer, Animals
    farm/               # FarmRenderer (경작지 오토타일 + 작물)
    fx/                 # Atmosphere (낮밤·조명·날씨·파티클)
    net/                # Authority (Local / Network 권한자 추상화)
    audio/              # Sfx(효과음 합성), Music(배경음악 시퀀서), tracks(28곡)
    ui/                 # DOM 오버레이 UI · 폴더블폰 앱 · 대화창 · 상점
shared/                 # 클라이언트·서버 공용 로직 및 데이터
  types.ts, protocol.ts
  data/                 # crops, items, recipes, npcs, shops, creatures, moves, trainers, playerFrames 등
  sim/                  # FarmSimulation(권한 로직), Battle(배틀 엔진), MapInfo, lifeDex, antiCheat
server/
  index.ts              # Socket.io 권한 서버 (방 단위 가시성, 초대, 자동 저장)
  auth.ts               # Firebase ID 토큰 검증 (Google 공개키, 무의존성)
  storage.ts            # 저장소: Firestore(firebase-admin) 또는 로컬 JSON
  payment.ts            # PayPal Orders v2 결제 생성·캡처·영속화
  config.ts             # 관리자 이메일 등 서버 설정
tools/
  art/                  # 코드 기반 픽셀아트 생성기 & 일러스트 인덱서
  map/                  # 지방 설계(region-spec) · 맵/동굴/체육관 생성기 · 도달성 검증기
  data/                 # 생활 도감 등 데이터 생성 스크립트
  test/                 # 시뮬레이션·기능 통합 테스트
docs/                   # 개발자·포트폴리오·QA 문서
```

---

## 🧠 아키텍처 메모

- **서버 권한(Authoritative Simulation)**: 클라이언트는 `ActionIntent`(예: `useTool(slot, tx, ty)`)만 전송하고, `FarmSimulation`과 `Battle.ts`가 거리·에너지·소지품·전투 계산을 검증한 뒤 이벤트를 브로드캐스트합니다. 싱글플레이는 동일한 시뮬레이션을 브라우저에서 실행하는 `LocalAuthority`를 사용하므로 씬 코드가 100% 공유됩니다.
- **이동 동기화**: 내 캐릭터는 로컬 즉시 이동(Client-side Prediction), 서버는 속도·충돌 검증 후 이상 시 `correct` 보정(Reconciliation), 타 플레이어는 110ms 버퍼 선형 보간(Entity Interpolation)으로 부드럽게 표시합니다.
- **데이터 기반 설계**: 작물·아이템·레시피·NPC 대사·상점·루미·기술·트레이너는 `shared/data/` 수정만으로 게임과 서버에 동시 반영됩니다.
- **타일 & 농장 상태**: `SoilState.Unplowed / Plowed / Watered` + `CropInstance(stage)`. 농장별 치운 장애물과 설치물은 주인 단위로 영속 저장되며 서버도 동일 충돌 규칙을 검증합니다.
- **2.5D 높낮이 생성**: `tools/map/lib.mjs`의 `terrace()`, `ledge()`, `plateau()`, `hill()`이 맵 JSON의 `Cliff` 레이어를 생성해 3단 마을 구조·계단·일방통행 턱을 구현합니다.
- **동굴 자동 생성**: 맵 시드 기반 셀룰러 오토마타(`tools/map/cavegen.mjs`)로 굴 지형을 생성합니다.

---

## 🎨 그래픽 · 맵 · 일러스트 생성 파이프라인

### 1. 픽셀아트 & 맵 재생성

```bash
npm run gen          # = npm run gen:art + npm run gen:map
```

- **루미 스프라이트**: `tools/art/creatures.mjs` (귀·꼬리·무늬 파츠 조합)
- **건물 실내**: `tools/art/interior.mjs`의 `ROOMS` (벽지·바닥·가구 그림과 맵 동시 생성)
- **캐릭터 외형·스프라이트**:
  - 외형 정의: `tools/art/looks.mjs` + `tools/art/npc-looks.mjs` + `tools/art/illust-colors.json`
  - 스프라이트 렌더러: `tools/art/char.mjs` (`ANIMS` 애니메이션 포즈, 브론즈 둥근테·반투명 렌즈 안경 `drawGlasses`, `avatar-parts.mjs` 스타일 공방 파츠)
  - 지방 지도: `tools/art/regionmap.mjs`
- **맵 레이아웃**: `tools/map/region-spec.mjs` 설계도 하나로 178개 맵·충돌·워프·8대 체육관 퍼즐·트레이너·야생 출현·마을 텃밭을 일괄 생성합니다.

### 2. 캐릭터 대화 일러스트 (247 / 247명 등록 완료)

- **인덱스 갱신**: `npm run illust:index` → `client/public/assets/illust/index.json` 자동 생성 및 비율/누락 검증
- **일러스트 색상 추출**: `node tools/art/illust-colors.mjs <id...>` → `tools/art/illust-colors.json`에 머리·피부·의상 대표색 저장 (도트 외형 동기화용)
- **Gemini 일러스트 생성 스크립트**: `.env`에 `GEMINI_API_KEY` 설정 후 `npm run gen:illust` (`--only`, `--force`, `--dry`, `--model` 지원)
- **미리보기 테스트 페이지**: `npm run dev` 후 `http://localhost:5173/?illust`에서 일러스트 카드 및 실제 대화창(낮·밤·실내 배경) 확인 가능

---

## ✅ 검증 및 테스트 명령어

```bash
npm run typecheck               # TypeScript 전체 타입 검사
npm run build                   # tsc --noEmit && vite build 프로덕션 빌드
node tools/map/check-world.mjs  # 178개 맵 워프·연결성 검사
node tools/map/check-paths.mjs  # 모든 맵(체육관 퍼즐·파도타기 해류 포함) 도달성 검사
npm run test:features           # 체육관 기믹·해랑·별빛 교도소·안티치트 통합 시뮬레이션 테스트
npm run illust:index            # 전체 캐릭터 일러스트 등록·비율 검증
```

---

## 🛡️ 운영 · 관리자 · 보안 & 결제

- **관리자 권한 검증**: `server/config.ts`의 `ADMIN_EMAILS` 계정에 한해 서버가 Firebase ID 토큰의 서명·만료·`email_verified`를 직접 검증해 `[admin]` 칭호와 휴대폰 **🛡 관리자 앱**(접속자 확인·이동·소환·강퇴·밴·채팅금지·교도소 수감/석방·지급·PG 점검)을 활성화합니다.
- **안티치트 & 별빛 교도소**: `shared/sim/antiCheat.ts`가 세이브 변조·비인가 패킷을 감지하면 지하 5층 독방에 수감하며, 노역 석방 또는 탈옥 후 선행 갱생 루트를 서버가 추적합니다.
- **PayPal 실결제**: `server/payment.ts`에서 주문 생성 → 승인 캡처 → 영속 저장(`_cash_orders.json` / Firestore) 및 모바일 결제 이탈 시 재접속 자동 복구 지급을 처리합니다.

---

## 📚 관련 문서

- 🎮 **[게임 공식 소개 (루트 README)](../README.md)**
- 🌍 **[세계관 설정집 (`WORLD.md`)](../WORLD.md)** — 대사·아이템·맵 추가 시 기준 문서
- 🧭 **[개발 로드맵 (`ROADMAP.md`)](../ROADMAP.md)**
- 📂 **[포트폴리오 기술 문서 (`docs/PORTFOLIO.md`)](PORTFOLIO.md)**
- 🧪 **[수동 QA 테스트 체크리스트 (`docs/qa-manual-tests.md`)](qa-manual-tests.md)**
