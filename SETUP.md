# PARTNERS 서버 연결 안내

계정, 카드, 비밀번호는 직접 입력하셔야 합니다. 비밀번호나 서비스 계정 키는 저장소와 대화창에 올리지 마세요.

## 1. Firebase 프로젝트
1. https://console.firebase.google.com 에서 **새 프로젝트** 추가 (개인 Google 계정, 학교 시스템과 분리)
2. 이 프로젝트만 Blaze 요금제로 변경하고 예산 알림 5,000원 설정 (알림은 통지만 하며 사용을 멈추지 않음)
3. Firestore Database 만들기: Standard, 데이터베이스 ID `(default)`, 프로덕션 모드, 위치 `asia-northeast3 (서울)`
4. Storage 시작하기: 프로덕션 모드, 위치 `us-west1` (무료 한도 적용 리전, 나중에 변경 불가)
5. Authentication > 이메일/비밀번호 사용 설정
   - 설정 > 사용자 작업에서 '만들기(가입)' 켜기: PARTNERS CLUB 회원 가입에 필요(v2). 관리자 권한은 `users` 문서(콘솔에서만 지정)가 따로 지키므로 가입이 열려도 관리자가 될 수 없다
   - 설정 > 승인된 도메인에 `collinsst10-cmyk.github.io` 추가
6. Authentication > 익명(Anonymous) 사용 설정: '대표와 상담하기'에서 고객이 이 기기의 자기 대화만 다시 볼 수 있게 한다(이름·연락처와 무관)

## 2. 관리자 계정
1. Authentication > 사용자 추가 (이메일, 강한 비밀번호) 후 UID 복사
2. Firestore > 컬렉션 `users` > 문서 ID에 UID 입력
   - `role` (string) = `admin`
   - `active` (boolean) = `true`
3. 대표 계정에만 `owner` (boolean) = `true` 추가. 대표만 상담 채팅·'지금 상담 가능', AI 예산, 계정 추가·중지를 할 수 있다. `owner`가 없는 관리자는 개발자
4. 개발자 추가는 대표가 관리자 화면 '관리자 계정 및 권한'에서 한다(개발자가 먼저 로그인해 UID 확인 → 대표가 UID 입력). 로그인 계정 생성(1번)만 콘솔에서

## 3. 보안 규칙 배포
프로젝트 폴더에서:

    npx firebase-tools login
    npx firebase-tools deploy --only firestore:rules,storage --project 프로젝트ID

Storage 규칙이 Firestore를 조회하므로, 권한 부여를 묻는 질문에 Yes 를 선택합니다.

## 4. 웹 앱 설정
프로젝트 설정 > 내 앱 > 웹 앱 추가 후, 표시되는 설정값을 `js/config.js` 에 입력하고 배포합니다.
이 값은 공개되어도 되는 식별자이며 실제 접근은 보안 규칙이 막습니다.
Google Cloud 콘솔 > 사용자 인증 정보에서 이 API 키의 HTTP 리퍼러를 사이트 주소로 제한하는 것을 권장합니다.

## 5. (선택) 이미 저장한 사진의 '가리기' 편집
저장소에 CORS 설정이 필요합니다. 설정 전에는 원본을 다시 추가해 가리면 됩니다.

    gcloud storage buckets update gs://버킷이름 --cors-file=cors.json

## 정식 공개 전
`index.html` 과 `car/index.html` 의 `robots` noindex 를 지우면 검색에 노출됩니다.

## 고객용·관리용 분리 (2026-12-01)
새 메뉴는 **보안 규칙을 먼저 배포한 뒤** 사이트를 배포해야 동작합니다. 순서가 바뀌면 관리용의 상담·손익·시장·수요 화면이 열리지 않습니다.

    npx firebase-tools deploy --only firestore:rules,storage --project partners-8333e

1. 규칙 배포
2. 사이트 배포(커밋·푸시)
3. 관리용 로그인 > 사업 설정 > 데이터 연동 설정에서 확인 후 켜기
   - 온라인 접수: 개인정보 처리방침을 준비하고 수집 항목·보유 기간(`js/core/model.js`의 `CONSENT`)을 확인한 뒤
   - 이용 통계: 처리방침에 이용 기록 수집을 안내한 뒤
   - 둘 다 기본은 꺼짐이며, 꺼져 있으면 서버가 쓰기를 거부합니다.
4. 관리용 > 수요분석 > 파일 불러오기에서 `private/수요분석-기초자료.json` 선택
   - `private/` 는 저장소에 올라가지 않습니다. 저장소가 공개이므로 페르소나·전략 자료를 코드에 넣지 마세요.

온라인 접수를 공개하기 전에 Firebase App Check(reCAPTCHA) 적용을 권장합니다. 규칙으로 형식·크기·시간을 제한하지만 대량 자동 접수까지 막지는 못합니다.

화면 구조는 `docs/FEATURES.md`, 데이터 구조와 권한은 `docs/DATA.md` 에 있습니다.

## HOME 개편 (2026-12-02)
- HOME 전용 파일: `css/home.css`, `js/intro.js`(점등 연출 여부), `assets/hero/`(차량, 헤드라이트, 후광 이미지). 글자와 버튼은 이미지에 없습니다.
- 새 이용 기록 종류(`home` `cta` `model` `consult` `vcar`)는 `firestore.rules` 를 배포해야 저장됩니다. 배포 전에는 이 기록만 저장되지 않고 화면은 정상입니다.
- HOME 구역 구성이 크게 바뀌면 `js/core/model.js` 의 `HOME_VER` 를 올립니다. 이전에 저장한 순서는 쓰지 않습니다.

## STEP 03 디지털 쇼룸 (2026-12-02)
- 보안 규칙 변경은 없습니다. 사이트만 배포하면 됩니다.
- 화면: `js/pages/buy.js`(목록, 필터) `js/core/showcard.js`(카드) `js/core/detail.js`(상세) `js/core/move.js`(위치 복원, 전환) `css/showroom.css` `css/car.css`
- 차량 문서에 추가된 값: `purposes`(구매 목적) `related`(관련 차량) `videoTitle` `videoKind` `showDrop`. `priceWas` `priceDropAt` 은 공개 중인 가격을 내릴 때 자동으로 기록됩니다. 예전 차량은 빈 값으로 처리됩니다.
- 새로 올리는 사진은 화면용(s, m)을 WebP로 저장합니다. 파일 이름은 그대로 .jpg 이고 형식은 contentType 으로 구분합니다.
- '신규 입고'는 등록 후 30일, '가격 인하'는 관리자가 켠 뒤 30일까지만 표시됩니다.

## 차량 등록 화면 개편 (2026-12-02)
- **`storage.rules` 배포가 필요합니다.** 사진 원본을 관리자만 볼 수 있는 `originals/` 에 보관합니다(촬영 위치와 가리기 전 번호판이 남아 있으므로 공개하지 않음). 배포 전에도 사진 저장은 정상이며 원본만 보관되지 않습니다.
- 이미 저장한 사진의 회전·가리기에는 위 5번(CORS) 설정이 필요합니다.
- 색상 추가: `js/core/colors.js`, 촬영 구도와 권장 순서: `js/core/shots.js`
- 미리보기 창: `admin/preview.html`(창), `admin/js/pvwin.js`(등록 화면 쪽). 실제 고객용 `/car/` 를 그대로 띄우므로 고객 화면을 바꾸면 자동으로 반영됩니다.

## STEP 02~09 배포 순서
1. `npx firebase-tools deploy --only firestore:rules,storage --project partners-8333e`
2. 사이트 배포(main에 병합 후 푸시)
3. 관리자 > 사업 설정 > 시스템 상태에서 'STEP 02~09 보안 규칙'이 작동인지 확인

규칙보다 사이트가 먼저 나가면 가격 수정과 새 화면의 저장이 거부됩니다.

## 시장분석 API (2026-12-02)
외부 매물 조회는 서버 함수(`functions/`)를 거칩니다. API 키는 Google Secret Manager에만 보관하며 저장소, 브라우저, Firestore에 두지 않습니다.

### 1. API 키 발급
https://www.encar-api.com/ko 에서 이메일로 무료 키를 받습니다. 결제 수단은 등록하지 않습니다.

### 2. 서버 계정과 키 보관함 (Google Cloud Shell에서 한 번)

    gcloud config set project partners-8333e
    gcloud services enable secretmanager.googleapis.com cloudfunctions.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com
    gcloud iam service-accounts create market-fn --display-name="시장분석 서버 함수"
    gcloud projects add-iam-policy-binding partners-8333e --member="serviceAccount:market-fn@partners-8333e.iam.gserviceaccount.com" --role="roles/datastore.user" --condition=None
    gcloud secrets create market-encarapi-key --replication-policy=automatic
    gcloud secrets add-iam-policy-binding market-encarapi-key --member="serviceAccount:market-fn@partners-8333e.iam.gserviceaccount.com" --role="roles/secretmanager.secretAccessor"
    gcloud secrets add-iam-policy-binding market-encarapi-key --member="serviceAccount:market-fn@partners-8333e.iam.gserviceaccount.com" --role="roles/secretmanager.secretVersionManager"

### 3. 배포 (규칙 → 함수 → 사이트)

    npm --prefix functions install
    npx firebase-tools deploy --only firestore:rules --project partners-8333e
    (v3.40 notifyCare 예약 함수) Cloud Scheduler API 사용: https://console.cloud.google.com/apis/library/cloudscheduler.googleapis.com?project=partners-8333e — 배포 뒤 notifycare Cloud Run 서비스에도 notify-fn의 run.invoker 부여(위와 같은 명령)
    npx firebase-tools deploy --only functions:market --project partners-8333e

함수 이미지 정리 정책을 묻는 질문에는 1일을 선택합니다. 사이트 주소가 바뀌면 `functions/.env` 의 `MARKET_ORIGINS` 에 새 주소를 쉼표로 적고 다시 배포합니다.

### 4. 키 등록
관리용 > 중고차 시장분석 > API 연동 관리에서 키 등록 → 연결 테스트(1회) → 시장 현황에서 매물 조회(50대씩, 1,100대 기준 약 23회. 하루 최대 4번).
'응답 구조'에 빠진 항목이 표시되면 `functions/lib/providers/encarapi.js` 를 실제 응답에 맞춥니다.

설계와 정책은 `docs/API.md`, 2·3단계 계획은 `docs/TASKS.md` 에 있습니다.

## AI 서버 함수 (2026-12-09, 승인 후 배포)
AI는 서버 함수 `ai`를 거칩니다. 키는 Secret Manager에만 두고, 관리자 화면에서 등록하면 서버로만 갑니다. 아래 `$P`는 Firebase 프로젝트 ID입니다(개인 계정·주소를 코드에 적지 않습니다).

### 1. 서버 계정과 키 보관함 (Cloud Shell에서 한 번)

    P=<프로젝트 ID>
    gcloud iam service-accounts create ai-func --display-name="AI 서버 함수" --project $P
    gcloud projects add-iam-policy-binding $P --member="serviceAccount:ai-func@$P.iam.gserviceaccount.com" --role="roles/datastore.user" --condition=None
    # 쓰는 공급자마다(기본 Claude). OpenAI도 쓰면 for 목록에 openai 추가
    for K in claude; do
      gcloud secrets create ai-$K-key --replication-policy=automatic --project $P
      gcloud secrets add-iam-policy-binding ai-$K-key --project $P --member="serviceAccount:ai-func@$P.iam.gserviceaccount.com" --role="roles/secretmanager.secretAccessor"
      gcloud secrets add-iam-policy-binding ai-$K-key --project $P --member="serviceAccount:ai-func@$P.iam.gserviceaccount.com" --role="roles/secretmanager.secretVersionManager"
    done
    # 회원 스튜디오 사진(carStudio, v4.27): Vertex AI 이미지 모델 사용 권한
    gcloud services enable aiplatform.googleapis.com --project $P
    gcloud projects add-iam-policy-binding $P --member="serviceAccount:ai-func@$P.iam.gserviceaccount.com" --role="roles/aiplatform.user" --condition=None

### 2. 배포 (규칙 → 함수 → 사이트)

    npx firebase-tools deploy --only firestore:rules --project $P
    npx firebase-tools deploy --only functions:ai --project $P

### 3. 설정
관리용 > 사업 설정 > AI 설정: 모델 이름, 단가(공급자 가격표에서 확인한 USD/100만 토큰, 목록 모델은 자동), 환율(기본 자동, 직접 입력은 예비값), 예산(사업주가 정한 금액) 입력 → API 키 등록 → 연결 확인(짧은 요청 1회) → AI 사용 켜기. 고객 화면 AI는 고객 예산을 확인한 뒤 따로 켭니다. App Check를 설정했다면 'App Check 확인된 요청만 받기'를 켭니다.
키 교체: 같은 화면에서 새 키를 등록하면 이전 키는 폐기됩니다. 키는 대화·메일·문서에 남기지 않습니다.

## 차량 링크 미리보기 함수 share (2026-12-09, 승인 후 배포)
카카오톡 등에서 차량 링크를 공유하면 차명·가격·대표 사진이 보이게 합니다. 공개 판매 차량의 공개 정보만 읽습니다.

    gcloud iam service-accounts create share-fn --display-name="링크 미리보기 함수" --project partners-8333e
    gcloud projects add-iam-policy-binding partners-8333e --member="serviceAccount:share-fn@partners-8333e.iam.gserviceaccount.com" --role="roles/datastore.viewer" --condition=None
    $env:FUNCTIONS_DISCOVERY_TIMEOUT=90; npx firebase-tools deploy --only functions:share --project partners-8333e

함수를 먼저 배포한 뒤 사이트를 올립니다(사이트의 공유 버튼이 이 주소를 씁니다). 확인: `https://asia-northeast3-partners-8333e.cloudfunctions.net/share?id=차량ID`. 카카오톡은 미리보기를 저장해 두므로 가격·사진을 바꾼 뒤에는 카카오 공유 디버거(https://developers.kakao.com/tool/debugger/sharing)에서 해당 주소의 캐시를 지웁니다.

## 계약금 결제 함수 pay (2026-12-12, 승인 후 배포)
순서: 보안 규칙 → 함수 → 사이트.
1. 서비스 계정 `pay-fn`을 만들고 Firestore 쓰기(`roles/datastore.user`)와 비밀 `pay-toss-key`의 `secretAccessor`·`secretVersionAdder`·`secretVersionManager`를 준다(시장분석·AI와 같은 방식, 키 이름만 다름). 비밀 보관함 `pay-toss-key`는 값 없이 만들어 둔다.
2. `firebase deploy --only firestore:rules` → `firebase deploy --only functions:pay` → 사이트.
3. 업무 앱 운영관리 > 계약금 결제: 테스트 비밀 키 등록, 계약금·환불 조건 입력, '결제 받기' 켜기.

## 알림·검색·App Check (v3.33, 승인 후 배포)
배포 순서: 보안 규칙 → 서버 함수 → 사이트.

    gcloud iam service-accounts create notify-fn --display-name="알림 함수" --project partners-8333e
    gcloud projects add-iam-policy-binding partners-8333e --member="serviceAccount:notify-fn@partners-8333e.iam.gserviceaccount.com" --role="roles/datastore.user" --condition=None
    gcloud projects add-iam-policy-binding partners-8333e --member="serviceAccount:notify-fn@partners-8333e.iam.gserviceaccount.com" --role="roles/firebasecloudmessaging.admin" --condition=None
    gcloud projects add-iam-policy-binding partners-8333e --member="serviceAccount:notify-fn@partners-8333e.iam.gserviceaccount.com" --role="roles/eventarc.eventReceiver" --condition=None
    (함수 배포 뒤) notifylead·notifyconsult·notifyvehicle Cloud Run 서비스마다: gcloud run services add-iam-policy-binding <서비스> --region asia-northeast3 --member="serviceAccount:notify-fn@partners-8333e.iam.gserviceaccount.com" --role="roles/run.invoker" --project partners-8333e
    gcloud secrets create notify-solapi-key --replication-policy=automatic --project partners-8333e
    gcloud secrets add-iam-policy-binding notify-solapi-key --member="serviceAccount:notify-fn@partners-8333e.iam.gserviceaccount.com" --role="roles/secretmanager.secretAccessor" --project partners-8333e
    gcloud secrets add-iam-policy-binding notify-solapi-key --member="serviceAccount:notify-fn@partners-8333e.iam.gserviceaccount.com" --role="roles/secretmanager.secretVersionManager" --project partners-8333e
    gcloud secrets add-iam-policy-binding notify-solapi-key --member="serviceAccount:notify-fn@partners-8333e.iam.gserviceaccount.com" --role="roles/secretmanager.secretVersionAdder" --project partners-8333e
    npx firebase-tools deploy --only firestore:rules --project partners-8333e
    $env:FUNCTIONS_DISCOVERY_TIMEOUT=90; npx firebase-tools deploy --only functions:share,functions:notifyLead,functions:notifyConsult,functions:notifyVehicle,functions:notifyAdmin,functions:notifyCare --project partners-8333e

공개 키(`js/config.js` `siteKeys`, 비밀 아님):
- App Check: reCAPTCHA 클래식은 지원 중단이라 Fraud Defense(reCAPTCHA Enterprise)를 쓴다. https://console.cloud.google.com/security/recaptcha?project=partners-8333e 에서 웹 키(도메인 collinsst10-cmyk.github.io, 체크박스 문제 끔)를 만들고, https://console.firebase.google.com/project/partners-8333e/appcheck 웹 앱 등록에서 Fraud Defense에 그 사이트 키를 넣는다. 같은 키 → `appCheck`. 며칠 '확인된 요청' 비율을 본 뒤 적용(enforce)을 켠다.
- 휴대폰 알림: https://console.firebase.google.com/project/partners-8333e/settings/cloudmessaging 웹 푸시 인증서 '키 쌍 생성' → `vapid`.
- GA4: https://analytics.google.com 에서 속성·웹 스트림 만들기 → 측정 ID(G-…) → `ga`. 운영관리 '이용 통계'가 켜져 있어야 동작.
- GA4 데이터(업무앱 데이터 분석·HOME): GA4 관리 › 속성 액세스 관리에 서버 함수 계정 `biz-home@<프로젝트>.iam.gserviceaccount.com`을 뷰어로 추가하고, `appSettings/businessHomeSources`에 `gaPropertyId`·`gaStreamId`(숫자 문자열)를 저장한다. 키 파일은 필요 없다(에뮬레이터만 비밀 `biz-ga4-key` 사용).
- 고객 문자: https://solapi.com 가입·발신번호 등록 → API Key/Secret은 업무앱 운영관리 › 고객 문자·알림톡에서 대표가 등록(서버에만 저장). 알림톡만 써도 된다(발신번호 없으면 문자 대체 발송 없음). 카카오 채널 연결 후 `functions/lib/notify.js` `TEMPLATES`의 문구 그대로 템플릿 2개(입고·가격 인하)를 등록·승인받고 채널 ID·템플릿 ID 입력.
- 검색 등록: https://search.google.com/search-console (URL 접두어 `https://collinsst10-cmyk.github.io/partners/`), https://searchadvisor.naver.com 에 사이트 등록 후 `sitemap.xml` 제출. 차량 sitemap(`share?map=1`)은 자체 도메인으로 옮긴 뒤 `robots.txt`로 알린다.

## 개발·운영 분리와 사업주 인수인계
- 운영: 사업주 명의의 Firebase·Google Cloud 프로젝트와 결제 계정, AI 공급자 결제 계정, 도메인. 운영비는 사업주가 부담합니다.
- 개발: 로컬 에뮬레이터(`demo-partners`, 모의 AI 서버)를 기본으로 씁니다. 실제 AI 확인은 개발용 키와 낮은 한도로만 하고 운영 DB를 쓰지 않습니다. 별도 개발용 Firebase 프로젝트를 두면 `.firebaserc` 별칭으로 나눕니다.
- 개발자 권한: 사업주가 프로젝트에 '편집자'(또는 함수 배포·Secret 버전 관리 역할)로 초대합니다. 결제 계정 관리자, 프로젝트 소유자 권한은 사업주만 가집니다.
- 인계 순서: ① 사업주 계정을 프로젝트 소유자·결제 관리자로 추가 ② AI 공급자 결제 계정을 사업주 명의로 만들고 새 키 발급 ③ AI 설정 화면에서 새 키 등록(이전 키 폐기) ④ 사이트 주소가 바뀌면 `functions/.env` `MARKET_ORIGINS`에 추가하고 함수 재배포 ⑤ 개발자 권한을 위임 범위로 조정 ⑥ 관리자 계정(`users/{uid}`) 확인.
- 결제·소유권 설정 변경, 운영 배포, `main` 병합은 매번 사업주 승인 후에 합니다.

## 내 차 판매 휴대전화 인증 (v3.28)
Firebase 콘솔(프로젝트 partners-8333e)에서 한 번만 한다. 켜기 전에는 고객 화면이 접수를 완료로 처리하지 않고 전화·카카오톡을 안내한다.
1. Authentication › 로그인 방법 › **전화** 사용 설정: https://console.firebase.google.com/project/partners-8333e/authentication/providers
2. Authentication › 설정 › **SMS 지역 정책**: 대한민국(KR)만 허용(해외 문자 요금 남용 방지): https://console.firebase.google.com/project/partners-8333e/authentication/settings
3. 같은 설정 › 승인된 도메인에 `collinsst10-cmyk.github.io`가 있는지 확인.
4. 문자 발송은 건당 요금(Blaze 요금제). 예산 알림 권장: https://console.cloud.google.com/billing/budgets?project=partners-8333e (알림일 뿐 발송을 막지는 않는다). 결제 계정 연결 확인: https://console.cloud.google.com/billing/linkedaccount?project=partners-8333e
5. 테스트는 실제 문자 대신 **테스트 전화번호**(로그인 방법 › 전화 › 테스트용 전화번호)로 한다. 운영에서 인증을 건너뛰는 설정은 쓰지 않는다. 사용량: https://console.firebase.google.com/project/partners-8333e/authentication/usage
6. (v3.64) 접수 규칙이 '최근 1시간 안 인증'을 확인하므로 규칙을 먼저 배포한 뒤 사이트를 올린다.
배포 순서: `firebase deploy --only firestore:rules,storage` → 사이트(PR 병합).

## SNS 채널 연결 (v5.100, 승인 후 배포)
설계: `docs/SNS_OPERATIONS.md`. 서버 계정은 기존 YouTube 연동과 같은 `biz-home@partners-8333e.iam.gserviceaccount.com`.
1. [Google Auth Platform › 클라이언트](https://console.cloud.google.com/auth/clients?project=partners-8333e): 기존 웹 클라이언트의 승인된 리디렉션 URI에 `https://asia-northeast3-partners-8333e.cloudfunctions.net/snsOAuthCallback` 추가. [대상(Audience)](https://console.cloud.google.com/auth/audience?project=partners-8333e)이 '테스트'면 갱신 토큰이 7일마다 끊기므로 '프로덕션'으로 게시(게시 권한 단계에서 `youtube.upload` 확인 요청이 나올 수 있음).
2. [Secret Manager](https://console.cloud.google.com/security/secret-manager?project=partners-8333e): 값 없이 비밀 2개 만들기 `biz-sns-crypt-key`(서버가 첫 사용 때 키 생성), `biz-instagram-app-key`(관리자 화면에서 등록). 둘 다 biz-home에 `secretmanager.viewer`·`secretAccessor`·`secretVersionManager`.
   `gcloud secrets create biz-sns-crypt-key --project partners-8333e --replication-policy=automatic` (instagram도 같은 방식)
3. [Meta for Developers](https://developers.facebook.com/apps/): 앱 만들기 → Instagram 제품 › 'Instagram 로그인을 통한 API 설정' → 비즈니스 로그인 설정의 리디렉션 URI에 위 주소 추가 → 앱 역할에 테스트 인스타그램 계정 추가(Instagram 테스터 초대 수락). 계정은 프로페셔널(비즈니스·크리에이터)이어야 함. 직접 관리하는 계정만 쓰므로 Standard Access(앱 검수 불필요, 공식 문서 기준).
4. 관리자 › CONTENT STUDIO › 설정 › 채널 연결에서 Instagram 앱 ID·시크릿 등록 → 각 자리 '연결하기'.
5. 배포: `firebase deploy --project partners-8333e --only firestore:rules` → `--only functions:snsAuth,functions:snsOAuthCallback,functions:snsDaily,functions:contentPublish` → 사이트.

## CONTENT STUDIO 소재 수집·AI 아이디어 (v4.69, 2026-12-18 배포됨)
1. (선택) YouTube 인기 영상 소재: 서버 계정 `ai-func@partners-8333e.iam.gserviceaccount.com`에 비밀 `biz-youtube-key`의 '보안 비밀 접근자' 권한을 준다. 없으면 인기 영상만 빠지고 나머지는 모인다.
2. `firebase deploy --only firestore:rules` → `firebase deploy --only functions:contentCollect,functions:contentCollectDaily,functions:ai` → 사이트.

## CONTENT STUDIO 게시 (v4.76, v4.71~와 함께 승인 후 배포)
규칙 변경 있음(`contentPublish`). 함수 목록에 `functions:contentPublish` 추가. 실제 자동 게시를 열려면 따로: YouTube OAuth에 `youtube.upload` 범위 추가·재동의·Google 검수, Instagram 비즈니스 계정·Facebook 페이지·Meta 앱 검수 → `functions/index.js`의 `createPublish({adapters})`에 어댑터 연결 → 대표가 `appSettings/contentPublish.live` 켜기.

## CONTENT STUDIO 성과 (v4.77, v4.71~와 함께 승인 후 배포)
규칙 변경 있음(`contentStats`). 함수 목록에 `functions:contentStats` 추가(서비스 계정 biz-home, 기존 `biz-youtube`·`biz-youtube-oauth` 비밀 값 사용). biz-home 계정에 Firestore 읽기·쓰기 권한이 있는지 배포 때 확인.

firebase deploy --only functions:contentMotion,functions:contentMotionWork,functions:contentVisual,functions:contentPublish,functions:contentStats,functions:contentPilot,functions:ai,functions:contentCollect,functions:contentCollectDaily

## CONTENT STUDIO 음향 엔진 (v4.74, v4.71~v4.73과 함께 승인 후 배포)
배포 순서·함수 목록은 아래 v4.73과 같다. 추가로 한 번만:
- Cloud Text-to-Speech API 사용 설정: https://console.cloud.google.com/apis/library/texttospeech.googleapis.com?project=partners-8333e
- Cloud Speech-to-Text API 사용 설정(v5.2 촬영 영상 AI 편집): https://console.cloud.google.com/apis/library/speech.googleapis.com?project=partners-8333e · 배포: 저장 규칙 → `functions:contentCut,functions:contentCutWork,functions:ai,functions:contentCollectDaily` → 사이트
- 배경음악은 CONTENT STUDIO 설정 › 배경음악에서 대표가 라이선스를 확보한 파일만 등록한다(없으면 음악 없이 제작).

## CONTENT STUDIO 영상 엔진 (v4.73, v4.71·v4.72와 함께 승인 후 배포)
순서: `firebase deploy --only firestore:rules,storage` → `firebase deploy --only functions:contentMotion,functions:contentMotionWork,functions:contentVisual,functions:ai,functions:contentCollect,functions:contentCollectDaily` → 사이트.
- 새 의존성 `@napi-rs/canvas`·`ffmpeg-static`(설치 때 FFmpeg 실행 파일을 받음), 글꼴 `functions/fonts/`(Pretendard, OFL).
- ai-func 서비스 계정: Storage 버킷 읽기·쓰기('저장소 개체 관리자'), Firestore 트리거 실행용 'Eventarc 이벤트 수신자'(기존 notify 트리거와 같은 설정). 배포 때 오류가 나면 이 두 가지를 먼저 확인.
- AI 영상은 CONTENT STUDIO 설정에서 대표가 켤 때만 호출된다. 켜기 전에 Vertex AI의 Veo 모델 사용 가능 여부(us-central1)·모델 ID를 확인.

## CONTENT STUDIO 이미지 엔진 (v4.72, v4.71과 함께 승인 후 배포)
규칙 변경 있음: `firebase deploy --only firestore:rules,storage` → `firebase deploy --only functions:contentVisual,functions:ai,functions:contentCollect,functions:contentCollectDaily` → 사이트.
- Vertex AI API 사용 설정(v4.27에서 이미 켰으면 생략), ai-func 서비스 계정에 'Vertex AI 사용자' 역할.
- ai-func 서비스 계정이 기본 Storage 버킷에 쓸 수 있어야 한다(없으면 '저장소 개체 생성자'): https://console.cloud.google.com/storage/browser?project=partners-8333e
- (선택) 결과 검토의 'PNG 저장'이 Storage 이미지 위에 글자를 합성하려면 버킷 CORS에 관리자 사이트 주소 GET 허용.

## CONTENT STUDIO 제작 계획 (v4.71, 승인 후 배포)
규칙 변경 없음. `firebase deploy --only functions:ai,functions:contentCollect,functions:contentCollectDaily` → 사이트.

## CONTENT STUDIO 2.0 공급자 키(v5.70)
키는 PC 관리자 CONTENT STUDIO › AI 설정 › 공급자 연결에서 대표가 등록한다(값은 Secret Manager에만). 등록 전에 보관함을 만들고 ai-func에 그 보관함만 권한을 준다.

    for s in ai-fal-key ai-elevenlabs-key ai-higgsfield-key ai-replicate-key; do
      gcloud secrets create $s --replication-policy=automatic
      gcloud secrets add-iam-policy-binding $s --member="serviceAccount:ai-func@partners-8333e.iam.gserviceaccount.com" --role="roles/secretmanager.secretAccessor"
      gcloud secrets add-iam-policy-binding $s --member="serviceAccount:ai-func@partners-8333e.iam.gserviceaccount.com" --role="roles/secretmanager.secretVersionManager"
    done

레퍼런스 사진을 공급자에 넘길 때 15분 서명 URL을 쓴다(ai-func에 `iam.serviceAccounts.signBlob` 필요, 미확인). 배포: 규칙 → 함수 `studio`,`ai` → 사이트.
