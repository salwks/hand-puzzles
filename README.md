# Game Field (모션 트래킹)

웹캠 핸드 트래킹(MediaPipe)으로 만든 3D 손으로 말과 조각을 집어 옮기는 퍼즐 모음. Three.js 3D, 마우스/터치도 지원.

- **마지막 한 말** (`chess.html`) — 4×4 판에서 매 수마다 반드시 말을 잡아 하나만 남긴다.
- **다섯 칸** (`penta.html`) — 펜토미노 조각을 돌리고 뒤집어 5×N 판을 빈칸 없이 채운다.
  - 회전: 집은 채 손목 비틀기(1.6배 증폭, 90° 스냅) · 마우스 휠 · R/Q/E · 도크 버튼
  - 뒤집기: 집은 채 손을 뒤집기(손바닥↔손등, 2D 관절 배치의 부호로 판정) · 우클릭 · F · 도크 버튼
  - 조각은 집은 지점을 축으로 돌고 뒤집히며, 놓일 자리는 판 위에 초록(가능)/붉은(불가) 자국으로 표시된다.
- **마작** (`mahjong.html`) — AI 세 명과 치는 리치 마작 동풍전. 산에서 패를 집어 오고, 하천에 버리고, 버릴 패를 비틀어 눕히면 리치, 남의 버림패를 끌어오면 퐁·치·깡·론.
- **고스톱** (`gostop.html`) — AI 두 명과 치는 3인 고스톱. 손패를 집어 같은 달 위에 내려치고(빠를수록 세게 '짝!'), 더미를 집어 뒤집고, 엄지 척은 고 · 손바닥은 스톱.
- **물놀이** (`water.html`) — 물이 든 수조를 손으로 휘젓는 놀이. WebGPU에서는 [Splash](https://github.com/matsuoka-601/Splash)(MIT, `vendor/splash/`)의 입자 물(MLS-MPM), 그 밖에서는 얕은 물 방정식 수면 버전. 배경 스카이박스: three.js 예제 "Bridge2" (Emil Persson, aka Humus, http://www.humus.name — 출처 표기 조건으로 무료).
- **궤도 방어** (`orbit.html`) — 가운데 우주선으로 사방에서 돌진하는 적(15종)과 스테이지 보스(5종)를 막는 슈팅. 펴진 손의 손목 각도로 포신을 겨누는 다이얼 조작(±90° → 360°), 레이저 자동 연사, 주먹 = EMP. 규칙 엔진 `app/orbit-logic.js`, 테스트 `tools/test-orbit-logic.mjs`. 효과음: Kenney "Sci-fi Sounds"·"Digital Audio" (CC0, `assets/sfx/orbit/`).
- **성냥개비** (`match.html`) — 7세그먼트 수식(+ − × =)과 정사각형·삼각형 도형 퍼즐. 성냥을 핀치로 집어 옮기고, 정답이면 성냥 머리에 불이 붙음. 문제는 시드로 무한 생성되고 모든 답을 전수 탐색으로 검증(정확히 k번 이동, 답 1~2개), 단계 5개. 규칙 엔진 `app/match-logic.js`, 테스트 `tools/test-match-logic.mjs`. 성냥 긋는·타는 소리: BigSoundBank (CC0, `assets/sfx/match/`).
- **주차장 탈출** (`parking.html`) — 6×6 슬라이딩 퍼즐: 차를 집어 제 방향으로만 밀어 빨간 차를 출구로. 문제는 Michael Fogleman의 슬라이딩 블록 퍼즐 데이터베이스(MIT, https://github.com/fogleman/rush)에서 단계별로 고른 2,659개(`tools/pick-parking.mjs` → `app/parking-db.js`), 최소 수·힌트는 브라우저 안 BFS 풀이기. 규칙 엔진 `app/parking-logic.js`, 테스트 `tools/test-parking-logic.mjs`. 밝은 회색 플라스틱 판(솟은 칸 타일, 오른쪽 셋째 줄 출구, 앞쪽 서랍의 문제 카드)과 옆모습을 조형한 광택 플라스틱 승용차·골 파인 짐칸 트럭. 조명: Poly Haven "Studio Small 09" HDRI (CC0, `assets/hdri/`).
- **빛의 길** (`laser.html`) — 5×5 빛 꺾기 퍼즐: 조각(목표·거울, 양면 거울, 빔 분할기, 통과점, 칸 막이)을 핀치로 놓고, 살짝 집었다 놓거나 손목을 비틀어 돌립니다. 빛은 실시간으로 추적. 문제는 빛을 따라가는 탐색으로 즉석 생성하며 답이 하나뿐인 것만 냅니다(입문·초급·중급·고급). 규칙 엔진 `app/laser-logic.js`, 테스트 `tools/test-laser-logic.mjs`(무차별 대입과 대조). 조명·책상은 주차장 탈출과 공유(`app/studio.js`).
- **도미노 연쇄** (`domino.html`) — 6×6 도미노 사슬 퍼즐: 8방향 도미노는 45°까지만 꺾어 이어지고, 회전판은 90° 꺾고, 막이에서 멈춥니다. 목표물을 초록 → 노랑 → 빨강 순서로, 도미노는 모두 쓰러뜨리면 성공. 도미노를 핀치로 세우고 살짝 집었다 놓거나 손목을 비틀어 45°씩 돌린 뒤, 빨간 시작 도미노를 살짝 집어 밉니다. 문제는 사슬을 따라가는 탐색으로 즉석 생성하며 답이 하나뿐인 것만 냅니다. 규칙 엔진 `app/domino-logic.js`, 테스트 `tools/test-domino-logic.mjs`(무차별 대입과 대조).
- **코드 요원** (`hacker.html`) — 3단계 코딩 퍼즐: 5×5 판에서 요원이 프로그램 칸의 이동 타일을 한 박자씩 실행하고, 2×2 회전 발판은 정해진 박자에 저절로 돕니다. 작성(열쇠 카드를 줍고 출구로) → 교란(타일 순서는 그대로, 좌우로만 밀어 함정으로) → 방어(붙은 두 타일을 연결해 모든 교란 차단)의 세 단계. 타일은 핀치로 옮기고 밉니다. 문제는 즉석 생성하며, 어떤 정답 프로그램으로 풀어도 교란과 방어가 가능한 것만 냅니다. 규칙 엔진 `app/hacker-logic.js`, 테스트 `tools/test-hacker-logic.mjs`(무차별 대입과 대조).
- `index.html` — 게임 선택 화면.

## 공개 사이트 (games.serious-lab.com)

사이트 파일은 `sh tools/build-site.sh`로 `_site/`에 모은다(도구·로그·개발 서버 제외, 숨긴 게임 제외). 배포는 Cloudflare Workers(Compute): main에 푸시하면 Cloudflare가 빌드 명령 `sh tools/build-site.sh`, 배포 명령 `npx wrangler deploy`(`wrangler.jsonc`)로 올린다. Custom domain `games.serious-lab.com`. 보안 헤더는 `_headers`(HSTS, nosniff, 카메라는 이 사이트만, 다른 사이트의 iframe 삽입 금지).

- 도메인: Cloudflare Worker의 Custom domain `games.serious-lab.com` (serious-lab.com DNS도 Cloudflare).
- 광고: Google AdSense. 승인 후 `node tools/set-site.mjs --adsense ca-pub-… --slot-hub … --slot-guide … --email …`
  → `app/site-config.js`, `ads.txt`, 각 페이지의 확인용 메타 태그가 채워진다. 설정 전에는 광고 코드가 아예 실리지 않는다.
- 광고는 게임 목록(`index.html`)과 게임 방법(`guide.html`)에만 둔다. 게임 화면에는 손 커서·핀치 클릭이 광고에 닿지 않도록 광고를 두지 않는다(자동 광고를 켤 때도 게임 페이지는 제외할 것).
- 정책 페이지: `about.html`, `guide.html`, `privacy.html`, `terms.html`, `credits.html`(외부 자료 라이선스), `404.html`, `sitemap.xml`, `robots.txt`.
- 진단 로그와 WiLoR 보정은 localhost에서만 켜지고, 공개 사이트에서는 보정 패널에서도 숨겨진다.

## 다국어 (한국어 · English · 日本語 · 简体中文)

페이지는 하나, 언어는 런타임에 바꾼다. 한국어 원문이 번역 키다.

- `app/i18n-boot.js`(head): `?lang=` → 저장된 선택 → 브라우저 언어 순으로 정하고, 영어·일본어·중국어 간체면 사전(`app/i18n/en.js`, `ja.js`, `zh.js`)을 불러온다.
- `app/i18n-apply.js`(게임 코드 직전 defer): 정적 문구를 블록(innerHTML) 단위로 번역하고 언어 선택기를 단다. 나중에 화면에 들어오는 한국어도 사전에 있으면 번역한다.
- `app/t.js`: 코드 속 문구는 `t('…')`, 문장은 ``t`${n}수 남음` ``(키 `{0}수 남음`). 규칙용 데이터(패·화투 이름 등)는 한국어 그대로 두고 화면에 나갈 때 값으로 번역한다.
- 문구를 바꾸거나 더하면: `node tools/i18n-wrap.mjs app/<파일>.js`(새 한국어 문자열 감싸기) → 브라우저에서 정적 문구 수집 후 `node tools/i18n-extract.mjs` → `tools/translations/*.json`에 번역 추가 → `node tools/i18n-build.mjs tools/translations/{mahjong,gostop,pages,puzzles,arcade,overrides}.json`(빠진 키·자리표시자·태그 검사).
- 숨긴 세 게임(빛의 길·도미노 연쇄·코드 요원)은 아직 한국어만.

## 실행

카메라(getUserMedia)와 ES 모듈 때문에 `file://`이 아닌 localhost로 열어야 한다.

```bash
python3 serve.py
```

→ http://localhost:8765

## 구조

공통
- `app/stage.js` — 3D 무대: 렌더러, 스탠드 조명·그림자, 가죽 테이블, 카메라, 트윈, 추적 손(게임 씬이 상속)
- `app/shell.js` — 공통 UI: 카메라/손 입력 → 드래그 이벤트, 보정 패널, 추적 표시, 토스트, 시작 화면
- `app/hand.js` — MediaPipe HandLandmarker → 미러링/스무딩된 커서, 핀치, 손목 롤(roll), 손 뒤집힘(facing)
- `app/rigged-hand.js` — 사실적인 손: WebXR generic-hand 스킨 메시(`assets/hand-*.glb`, MIT)를 랜드마크로 리타게팅
- `app/materials.js` — 절차적 PBR 재질: 니스 칠한 나무(색·범프 맵), 상아, 가죽, 접촉 그림자
- `app/log.js`, `tools/analyze_log.py` — 진단 로그

마지막 한 말
- `app/game.js` — 규칙, DFS 솔버, 퍼즐 생성기 · `app/pieces.js` — 3D 말 · `app/scene.js` — 체스 씬 · `app/main.js` — 게임

다섯 칸
- `app/penta-logic.js` — 조각 정의, 회전/뒤집기 변환(three.js 회전과 같은 규약), 정확 덮개 솔버, 생성기
- `app/penta-scene.js` — 판·조각(외곽선 압출), 집은 지점 축 회전/뒤집기, 놓일 자리 표시, 화면비별 트레이 배치
- `app/penta.js` — 게임 상태, 손목 비틀기/손 뒤집기 → 회전·뒤집기, 탭 선택, 힌트, 되돌리기

## WiLoR 3D 보정 (선택)

[WiLoR](https://github.com/rolpotamias/WiLoR)(단일 이미지 3D 손 메시 복원)를 보조 엔진으로 붙일 수 있다.
브라우저가 웹캠 프레임을 `ws://localhost:8766`으로 보내고, 서버가 3D 관절과 손바닥 좌표계를 돌려준다.
M1에서 ViT-H 백본이 프레임당 ~300 ms라 실시간은 아니므로, MediaPipe가 커서·핀치(60 fps)를 맡고
WiLoR는 손바닥 방향(뒤집기)과 손목 각도(회전)만 ~3 fps로 보정한다. 서버가 없으면 자동으로 MediaPipe만 쓴다.

```bash
python3 -m venv .venv-wilor && .venv-wilor/bin/pip install setuptools wheel numpy   && .venv-wilor/bin/pip install --no-build-isolation "git+https://github.com/warmshao/WiLoR-mini" websockets opencv-python
./start-wilor.sh     # 첫 실행 시 모델(~2.5 GB)을 내려받는다
```

보정 패널의 「WiLoR 3D 보정」 스위치로 끄고 켤 수 있다. 서버·클라이언트: `wilor_server.py`, `app/wilor-client.js`.

마작
- `app/mj-logic.js` — 샹텐, 대기, 분해, 역 24종, 부수, 점수, 울기, AI 버림패 (`tools/test-mj-logic.mjs`) · `app/mj-scene.js` — 펠트 테이블, 2층 패(상아·비취), 산·손패·하천·울기 배치. 패 그림은 [FluffyStuff/riichi-mahjong-tiles](https://github.com/FluffyStuff/riichi-mahjong-tiles)(CC0, `assets/tiles/`) · `app/mj.js` — 대국 진행, 울기 창, 리치, 화료·유국 정산, AI · `app/sound.js` — 효과음·징글. 녹음 샘플은 [Kenney](https://kenney.nl) Casino Audio · Impact Sounds · Music Jingles (CC0, `assets/sfx/`)

고스톱
- `app/gs-logic.js` — 화투 48장, 한 턴 판정(뻑·쪽·따닥·싹쓸이·폭탄·흔들기), 점수, 고 배수, 광박·피박·고박·나가리 정산, AI (`tools/test-gs-logic.mjs`) · `app/gs-scene.js` — 담요 테이블, 화투 카드, 내려치기·흔들림 · `app/gs.js` — 판 진행, 고/스톱 손 모양 인식, 가이드. 화투 그림은 Wikimedia Commons [SVG Hwatu](https://commons.wikimedia.org/wiki/Category:SVG_Hwatu) (CC BY-SA 4.0, `assets/hwatu/`)

## 손 인식 진단 로그

카메라를 켜고 플레이하면 프레임별 수치(핀치 비율, 임계값, 손 속도, 추적 신뢰도, 커서)와
집기/놓기 이벤트가 `logs/<세션>.jsonl`에 기록된다(영상은 기록하지 않음, localhost 전용).

```bash
python3 tools/analyze_log.py
```
