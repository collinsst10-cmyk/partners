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
