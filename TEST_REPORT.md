# 테스트 결과 (2026-12-02, step-02-09 799fc1f)

모두 에뮬레이터와 Edge(Chromium) 자동화 결과다. 운영 서버와 실제 기기는 포함하지 않는다.

| 테스트 | 결과 |
|---|---|
| 보안 규칙 tests/rules.test.mjs | 318 통과 (2026-12-03, 차량 관심도 반영 d116612) |
| 차량 관심도 집계 tests/interest.test.mjs | 8 통과 (2026-12-03) |
| 계산 tests/calc.test.mjs | 26 통과 |
| STEP 02·04~09 tests/e2e-suite.mjs | 110 통과 |
| STEP 01 업무 흐름 tests/e2e.mjs | 100 통과 |
| 플랫폼 tests/e2e-platform.mjs | 205 통과 |
| STEP 03 쇼룸 tests/e2e-showroom.mjs | 104 통과 |
| 차량 등록 화면 tests/e2e-editor.mjs | 83 통과 |

- 고객 화면 8종을 360, 375, 390, 412, 430, 768, 1280px에서 확인: 가로 스크롤 없음
- 관리자 390px 11개 화면: 가로 스크롤 없음
- 성능(최신 main 병합 전 측정, 병합 후 재측정 안 함. 로컬, CPU 4배 감속, 4Mbps·150ms, 3회 중앙값): HOME LCP 0.9초, 목록 1.9초, 상세 1.8초, 비용 2.5초, 찾기 2.3초. CLS 최대 0.055. 같은 조건에서도 실행 부하에 따라 상세가 3.7초까지 나온 적이 있어 실제 기기 측정이 필요하다. INP는 측정하지 않았다
- 발견해 고친 결함: 예약 시간 버튼이 상담 종류 버튼과 충돌, 초안 입력칸 id 중복, 비용 화면 밀림(CLS 0.30→0), 추천 미리보기 지연

## PHOTO STUDIO (2026-12-02, photo-studio, 에뮬레이터·Chrome)
| 테스트 | 결과 |
|---|---|
| 보정 엔진 tests/studio.test.mjs | 27 통과 |
| PHOTO STUDIO tests/e2e-studio.mjs (PC 1600px, 모바일 390px) | 46 통과 |
| 회귀: 차량 등록 tests/e2e-editor.mjs / 예시 미리보기 tests/e2e-demo.mjs | 82 / 33 통과 |
- 시험 그림(어두운 실내, 번호판, 흐린 사진)으로 확인했다. 실제 차량 사진에서의 보정 품질과 스타일 값은 첫 등록 때 확인이 필요하다.

## 차량 사진 단계 작업공간 (2026-12-02, photo-step, 에뮬레이터·Chrome)
| 테스트 | 결과 |
|---|---|
| 차량 등록 tests/e2e-editor.mjs (작업 현황·분류별 보기·분류 안 순서·일괄 보정 추가, 고객 상세 360/390/430px) | 87 통과 |
| PHOTO STUDIO tests/e2e-studio.mjs / 보정 엔진 tests/studio.test.mjs | 46 / 27 통과 |
| 단계 안내 tests/e2e-guide.mjs | 82 통과 |
- 예시 모드에서 PC 1440px·모바일 375px 화면 확인(가로 스크롤 없음). 구도 카드 추가, 차량 상태 끌어다 놓기, 편집 진입, 영상 배지 확인.

## 확인하지 못한 것
iPhone Safari, Android Chrome, 카카오톡 인앱 브라우저 실기기, 실제 전화·카카오톡 연결, 운영 서버에서의 저장·업로드

## 운영 확인 (배포 후)
운영 주소의 화면 15종을 390px Edge로 열어 스크립트 오류와 가로 스크롤이 없음을 확인했다. HOME에서 favicon 404 하나만 있다. 로그인 뒤 관리자 화면과 실제 저장은 확인하지 않았다.
