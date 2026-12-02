# PARTNERS 서버 연결 안내

계정, 카드, 비밀번호는 직접 입력하셔야 합니다. 비밀번호나 서비스 계정 키는 저장소와 대화창에 올리지 마세요.

## 1. Firebase 프로젝트
1. https://console.firebase.google.com 에서 **새 프로젝트** 추가 (개인 Google 계정, 학교 시스템과 분리)
2. 이 프로젝트만 Blaze 요금제로 변경하고 예산 알림 5,000원 설정 (알림은 통지만 하며 사용을 멈추지 않음)
3. Firestore Database 만들기: Standard, 데이터베이스 ID `(default)`, 프로덕션 모드, 위치 `asia-northeast3 (서울)`
4. Storage 시작하기: 프로덕션 모드, 위치 `us-west1` (무료 한도 적용 리전, 나중에 변경 불가)
5. Authentication > 이메일/비밀번호 사용 설정
   - 설정 > 사용자 작업에서 '만들기(가입)' 끄기 권장
   - 설정 > 승인된 도메인에 `collinsst10-cmyk.github.io` 추가

## 2. 관리자 계정
1. Authentication > 사용자 추가 (이메일, 강한 비밀번호) 후 UID 복사
2. Firestore > 컬렉션 `users` > 문서 ID에 UID 입력
   - `role` (string) = `admin`
   - `active` (boolean) = `true`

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

### 화면 구조
| 영역 | 주소 | 코드 |
|---|---|---|
| 고객용 | `/` `/cars/` `/car/` `/sell/` `/guide/` `/story/` `/reviews/` `/contact/` | `js/core/site.js`(공통 틀), `js/pages/` |
| 관리용 | `/admin/` | `admin/js/menu.js`(메뉴와 화면 연결), `admin/js/` |

### 데이터 구조
| 저장소 | 고객 | 내용 |
|---|---|---|
| `vehicles`, `featuredVehicles`, `dealerProfiles`, `homepageSettings`, `contents` | 공개한 것만 읽기 | 차량, 추천, 업체, 홈페이지 설정, 콘텐츠 |
| `leads` | 접수가 켜진 동안 작성만 | 구매·판매·방문·희망 매물 상담 |
| `events` | 수집이 켜진 동안 작성만 | 방문, 조회, 검색, 클릭, 접수 기록 |
| `vehicleFinance`, `expenses` | 차단 | 매입가, 판매가, 비용 |
| `marketListings`, `insights` | 차단 | 시장 자료, 수요분석 자료 |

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
    npx firebase-tools deploy --only functions:market --project partners-8333e

함수 이미지 정리 정책을 묻는 질문에는 1일을 선택합니다. 사이트 주소가 바뀌면 `functions/.env` 의 `MARKET_ORIGINS` 에 새 주소를 쉼표로 적고 다시 배포합니다.

### 4. 키 등록
관리용 > 중고차 시장분석 > API 연동 관리에서 키 등록 → 연결 테스트(1회) → 시장 현황에서 매물 조회(50대씩, 1,100대 기준 약 23회. 하루 최대 4번).
'응답 구조'에 빠진 항목이 표시되면 `functions/lib/providers/encarapi.js` 를 실제 응답에 맞춥니다.

설계와 확장 방법은 `docs/MARKET.md` 에 있습니다.
