# 시장분석 설계

## 구조
| 위치 | 역할 |
|---|---|
| `functions/index.js` | 관리자 확인(로그인 토큰 + `users/{uid}`), 오류 정리 |
| `functions/lib/service.js` | 키, 연결 테스트, 조회, 임시 보관, 오류 기록 |
| `functions/lib/quota.js` | 요청 전 차감, 일·월 한도, 응답 머리글 반영 |
| `functions/lib/providers/` | 업체별 어댑터. 추가할 때 이 폴더에 파일을 만들고 `index.js` 에 등록 |
| `functions/lib/normalize.js` | 공통 매물 구조. 원문에 없는 값은 null(미확인) |
| `admin/js/mkdata.js` `mkcalc.js` `mkt.js` | 호출, 계산, 화면 |
| `admin/js/market.js` | 직접 입력한 호가·실거래(기존 기능), 매입 전략 |

서버가 쓰는 문서는 `marketApi/config`, `marketQuota/{업체}` 이며 고객과 관리자 브라우저 모두 접근할 수 없다.
평가 기준은 `appSettings/market` (`min` `low` `high`).

## 지금 지키는 정책
- 업체는 문서와 달리 한 번에 50대만 준다(2026-12-02 확인). 가격순으로 받아야 페이지가 밀리지 않는다. 97% 미만이면 화면에 경고.
- 외부 호출은 관리자가 누를 때만. 화면 이동과 고객 접속은 호출하지 않는다.
- 조회 결과는 서버 메모리에 5분, 관리자 탭에 탭이 열린 동안만. 데이터베이스에 저장하지 않는다.
- 문서에서 확인한 무료 한도는 낮출 수만 있다. 실패한 요청도 센다.
- 자동 갱신은 서버가 거절한다(`setAuto`).
- 정책 값은 어댑터의 `policy` 에 확인일과 근거 주소를 함께 적는다.

## 2단계 (업체의 저장·자동 수집 허용을 문서로 받은 뒤)
`policy.store` `policy.auto` 를 근거와 함께 바꾼 다음 구현한다.
| 문서 | 내용 |
|---|---|
| `mkListings/{업체:번호}` | source, firstAt, lastAt, 차량 기본 정보, firstPrice, price, state(selling, unseen, soldConfirmed). 값이 바뀐 매물만 쓴다 |
| `mkListings/{id}/history/{자동}` | at, kind(price, state), from, to |
| `mkDaily/{날짜}_{업체}` | 모델·트림·세대별 매물 수, 중앙값, 평균, 신규, 인하 |
| `mkWatch/{업체:번호}` | 관심 매물, 메모, 등록 시 가격 |

- 조회에 없으면 unseen. 판매 완료는 확인 근거가 있을 때만.
- 다른 플랫폼 매물은 합치지 않는다. 통계는 업체별로 낸다.
- 자동 갱신은 Cloud Scheduler → 같은 `refresh`. 남은 호출에서 수동 조회 몫(9회)을 남긴다.

## 3단계
`mkDaily` 와 `vehicleFinance` 를 합쳐 차량별 시세 하락 위험, 장기 재고 알림, 신차 가격 변동(`marketListings` 의 kind=new) 영향, 고객 수요(`leads` `events`) 연계.
