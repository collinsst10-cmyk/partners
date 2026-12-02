# PROJECT

## 목적
- 테슬라 중고차만 다루는 판매 플랫폼 PARTNERS. 차량 판매와 매출 향상이 최우선이다.
- 고객용은 신뢰와 구매 가능성, 관리용은 운영 효율과 수익을 기준으로 판단한다.

## 플랫폼 구성
| 영역 | 주소 | 기준 기기 | 역할 |
|---|---|---|---|
| 고객용 SHOWROOM | `/` 와 하위 페이지 | 모바일 우선 | 차량 탐색, 신뢰 확보, 상담·예약 전환 |
| 관리용 BUSINESS | `/admin/` | PC 우선 | 차량·고객·매입·손익·분석·홈페이지 운영 |

두 영역은 같은 Firebase 데이터베이스를 쓰고, 공개 여부는 서버 보안 규칙이 정한다.

## 개발 로드맵 (STEP 01~09)
01 실판매 기반 · 02 고객 맞춤 추천 · 03 디지털 쇼룸 · 04 구매 행동 유도 · 05 고객 신뢰 · 06 구매 가치 분석 · 07 구매 의사결정 지원 · 08 판매·고객 관리 · 09 AI·업무 자동화
- 01~09 모두 1차 구현·배포됨. 단계별 상태와 남은 항목은 `TASKS.md`.
- 이와 별개로 2026-12-01의 '고객용·관리용 분리 6단계' 로드맵이 있었다(1단계 구조 구축 완료). 단계 번호를 말할 때 어느 로드맵인지 구분한다.

## 기술 구조
- 빌드 없는 HTML/CSS/JS 모듈. 페이지별 폴더(`cars/`, `car/` …)에 `index.html`.
- Firebase: Auth(이메일·비밀번호, 관리자만), Firestore(서울), Storage(us-west1), Cloud Functions(시장분석 `market`, asia-northeast3).
- 호스팅: GitHub Pages(`main` 푸시 = 사이트 배포). 프로젝트 `partners-8333e`.
- 공통 코드: 고객 `js/core/`, `js/pages/`; 관리 `admin/js/`(메뉴는 `admin/js/menu.js`); 서버 `functions/`.
- 테스트: Firebase 에뮬레이터 + 브라우저 자동화(`tests/`).

## 공개 전 조건
- 정식 공개 전까지 `index.html`, `car/index.html`의 `robots noindex` 유지.
- 온라인 접수는 개인정보 처리방침 확정(`docs/PRIVACY_DRAFT.md` 초안) 후 켠다.
