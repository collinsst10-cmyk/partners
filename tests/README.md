# 테스트

실제 서버 대신 Firebase 에뮬레이터(Java 21 필요)에서 실행합니다.

1. 빈 폴더에서 `npm i firebase-tools firebase @firebase/rules-unit-testing puppeteer-core`
2. `firebase.json`, `firestore.rules`, `storage.rules`, `rules.test.mjs`, `e2e.mjs` 를 그 폴더에 복사
3. 보안 규칙: `ROOT=. npx firebase emulators:exec --project demo-partners --only auth,firestore,storage "node rules.test.mjs"`
4. 업무 흐름: 에뮬레이터를 켜고 `node tests/serve.cjs` 로 사이트를 띄운 뒤 `node e2e.mjs` (에뮬레이터의 테스트 데이터를 초기화합니다)

주소가 localhost 이면 항상 에뮬레이터에 연결됩니다. 실제 서버에는 배포 주소에서만 연결됩니다.
한글 경로에서 에뮬레이터가 켜지지 않으면 `JAVA_TOOL_OPTIONS=-Djdk.net.unixdomain.tmpdir=C:/Windows/Temp` 를 지정합니다.

단계 안내와 필수 항목 안내(차량 등록, 딜러 정보, 입력창, 고객 상담 양식)는 `node e2e-guide.mjs` 로 확인합니다.
고객용·관리용 분리와 데이터 연동은 `node e2e-platform.mjs` 로 확인합니다. `SEED` 에 수요분석 자료 파일 경로를 주면 불러오기도 확인합니다.
디지털 쇼룸(판매 목록, 상세, 갤러리, 관리자 연동)은 `node e2e-showroom.mjs` 로 확인합니다.
에뮬레이터 포트를 바꿔 쓰는 경우 `FS_PORT` `AU_PORT` `ST_PORT` 를 지정합니다.

차량 등록 화면(미리보기 창, 색상, 사진 관리)은 `node e2e-editor.mjs` 로 확인합니다. `storage.rules` 를 함께 복사해야 합니다.

STEP 02, 04~09는 `node calc.test.mjs`(계산)와 `node e2e-suite.mjs`(화면과 업무 흐름)로 확인합니다. e2e-suite는 `SITE` `OUT` `FS` `AU` `ST` 로 사이트 주소, 화면 저장 폴더, 에뮬레이터 포트를 지정합니다.

내 차 판매·매입관리 흐름은 에뮬레이터(auth·firestore·storage)와 `node tests/serve.cjs`를 켜고 `FB_DIR=firebase를 설치한 폴더 node tests/e2e-sell.cjs`(Playwright, 에뮬레이터 데이터를 지움).
차량 링크 미리보기 HTML은 `node tests/share.test.mjs` 로 확인합니다(에뮬레이터 불필요).
업무앱 데이터 분석 집계 규칙은 `node tests/analysis.test.mjs` 로 확인합니다(에뮬레이터 불필요).
업무앱 교체·재구매 연락 대상 계산은 `node tests/switch.test.mjs` 로 확인합니다(에뮬레이터 불필요).
차량별 관심도 집계와 배지 판정은 `node tests/interest.test.mjs` 로 확인합니다(에뮬레이터 불필요).
PHOTO STUDIO 보정 엔진은 `node tests/studio.test.mjs`(에뮬레이터 불필요), 화면과 업무 흐름은 에뮬레이터를 켜고 `SITE=사이트폴더 FS AU ST 포트 node e2e-studio.mjs`(사이트를 직접 띄움, 기본 Chrome)로 확인합니다.

시장분석 서버 로직은 `node tests/market.test.mjs` 로 확인합니다(에뮬레이터 불필요).
화면은 에뮬레이터(auth, firestore, storage)를 켜고 `functions` 에서 `npm i` 한 뒤 `node tests/mock-encar.mjs`, `node tests/fn-host.mjs`, `node tests/serve.cjs` 를 띄우고 `node e2e-market.mjs` 로 확인합니다. 모의 업체의 값은 실제 시장 자료가 아닙니다.
두 세션이 같은 에뮬레이터 포트를 쓰면 서로의 데이터를 지웁니다. 전용 포트를 쓰세요.

CONTENT STUDIO 2.0(멀티 AI 어댑터·자동 조합·예산·비교·검수·전체 흐름)은 `node tests/cs2.test.mjs`(네트워크·유료 호출 없음, 공급자 응답은 가짜).

AI AGENT(v5.60) 규칙은 `node tests/agent.test.mjs`(에뮬레이터 불필요), 서버(업무 생성·중복·재확인·예산·재시도·권한·데모 격리)는 `functions`에서 `npm ci` 후 에뮬레이터(firestore) 안에서 `FS_PORT=<포트> node tests/agent-server.test.mjs`(모의 공급자, 실제 AI 호출 없음, 데이터를 지움).
AI CENTER(예산 게이트·라우터·지식·단계 실행·스토리보드·성과·서버 동작)는 `node tests/aicenter.test.mjs`(에뮬레이터·네트워크 불필요, 유료 호출 없음).
AI 서버 로직은 `node tests/ai.test.mjs`(에뮬레이터 불필요, 모의 공급자). 서버 함수 권한·기록은 `functions` 에서 `npm ci` 한 뒤 에뮬레이터(firestore) 안에서 `FS_PORT=<포트> node tests/ai-server.test.mjs`(포트를 꼭 맞출 것, 모의 공급자 5598). 실제 AI 호출 없음.
많이 묻는 질문 집계는 `node tests/faq.test.mjs`(에뮬레이터 불필요).
회원 NEWS 소식 모으기·AI 결과 검사·타임라인은 `node tests/tesla-news.test.mjs`(에뮬레이터·네트워크 불필요).

에뮬레이터가 `failed to open a new selector`로 바로 꺼지면 Windows 사용자 폴더 이름(한글)이 들어간 임시 경로 때문입니다. 영문 폴더를 만들고 `JAVA_TOOL_OPTIONS="-Djdk.net.unixdomain.tmpdir=C:/Projects/jtmp -Djava.io.tmpdir=C:/Projects/jtmp"`를 지정한 뒤 실행하세요. `e2e.mjs`는 main에서도 같은 두 곳(차량 없을 때 안내, 사진 가리기 화면)에서 멈추는 예전 검사이며, 현재 기준 검증은 `e2e-suite.mjs`입니다.
PARTNERS CLUB 회원 권한과 화면 분기는 에뮬레이터(auth·firestore)와 `node tests/serve.cjs`를 켜고 `FB_DIR=firebase를 설치한 폴더 node tests/e2e-club.cjs` 로 확인합니다(Playwright).
계약금 결제 서버 로직은 `functions`에서 `npm ci` 후 에뮬레이터(firestore) 안에서 `FS_PORT=<포트> node tests/pay-server.test.mjs`(모의 결제사 5597). 화면 흐름(신청→결제 성공·거절·취소→업무 앱 환불)은 `e2e-pay.mjs`를 puppeteer-core 설치 폴더에 복사해 에뮬레이터(auth, firestore) 안에서 `SITE=<저장소> FS AU FN 포트 node e2e-pay.mjs`. 브라우저의 토스 위젯은 모의 객체, 실제 결제 없음.
알림(입고·가격 인하 판정, 솔라피 발송 형식, 업무앱 푸시 문구, 차량 sitemap)은 `node tests/notify.test.mjs` 로 확인합니다(에뮬레이터 불필요).
휴대폰 기기별 화면 점검(에뮬레이터 불필요, 예시 미리보기): `node tests/serve.cjs`를 켜고 `OUT=저장폴더 node tests/device-matrix.cjs`(Playwright). `ONLY=home,car` `DEV=se,a`로 좁힐 수 있고, 문제 0건이면 종료 코드 0. 화면을 고친 작업은 배포 전에 이 점검을 통과해야 한다.
직원 관리(직원 ID·메뉴 권한, v5.3)는 같은 준비로 `FB_DIR=... node tests/e2e-staff-perm.cjs`.

수요 분석 월간 자동 조사(v5.110) 출처 확인·비용·저장은 `node tests/demand-research.test.mjs`(에뮬레이터 불필요, 모의 공급자, 실제 웹 검색 없음).
