# 테스트

실제 서버 대신 Firebase 에뮬레이터(Java 21 필요)에서 실행합니다.

1. 빈 폴더에서 `npm i firebase-tools firebase @firebase/rules-unit-testing puppeteer-core`
2. `firebase.json`, `firestore.rules`, `storage.rules`, `rules.test.mjs`, `e2e.mjs` 를 그 폴더에 복사
3. 보안 규칙: `ROOT=. npx firebase emulators:exec --project demo-partners --only auth,firestore,storage "node rules.test.mjs"`
4. 업무 흐름: 에뮬레이터를 켜고 `node tests/serve.cjs` 로 사이트를 띄운 뒤 `node e2e.mjs` (에뮬레이터의 테스트 데이터를 초기화합니다)

`js/config.js` 의 `projectId` 가 비어 있고 주소가 localhost 일 때만 에뮬레이터에 연결됩니다.
한글 경로에서 에뮬레이터가 켜지지 않으면 `JAVA_TOOL_OPTIONS=-Djdk.net.unixdomain.tmpdir=C:/Windows/Temp` 를 지정합니다.
