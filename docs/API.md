# API

설정·배포 명령은 `SETUP.md`. 여기에는 구조와 정책만 둔다.

## Firebase (브라우저)
- 설정값 `js/config.js`는 공개 식별자다. 실제 접근은 보안 규칙이 막는다. API 키의 HTTP 리퍼러를 사이트 주소로 제한 권장.
- 고객 읽기: `js/core/public-api.js`(목록·상세), `js/core/suite-api.js`(추천·리포트·시세·예약 시간). 권한 거부는 '없음'으로 처리.
- 관리 쓰기: `admin/js/api.js`, `admin/js/suite.js`.
- 온라인 접수 공개 전 App Check(reCAPTCHA) 적용 권장. 규칙은 형식·크기·시간만 제한하고 대량 자동 접수는 막지 못한다.

## 시장분석 API (서버 함수 `market`)
| 위치 | 역할 |
|---|---|
| `functions/index.js` | 관리자 확인(로그인 토큰 + `users/{uid}`), 오류 정리 |
| `functions/lib/service.js` | 키, 연결 테스트, 조회, 임시 보관, 오류 기록 |
| `functions/lib/quota.js` | 요청 전 차감, 일·월 한도, 응답 머리글 반영 |
| `functions/lib/providers/` | 업체별 어댑터(`policy` `quota` `provides`). 추가 시 파일 생성 후 `index.js`에 등록 |
| `functions/lib/normalize.js` | 공통 매물 구조. 원문에 없는 값은 null(미확인) |
| `admin/js/mkdata.js` `mkcalc.js` `mkt.js` | 호출, 계산, 화면 |

- 업체: encar-api.com(비공식, 이용약관 문서 없음). 키는 Secret Manager `market-encarapi-key`에만, 전용 계정 `market-fn`.
- 호출량: 무료 일 100회·월 3,000회. 실제 응답은 한 번에 50대(문서상 500), 가격순(`priceAsc`)으로 받아야 누락이 없다. 전체 약 23회 → 하루 최대 4번. 확보율 97% 미만이면 화면 경고.
- 확인된 무료 한도는 낮출 수만 있다. 실패한 요청도 센다.
- 호출은 관리자가 누를 때만. 화면 이동·고객 접속은 호출하지 않는다. 자동 갱신은 서버가 거절(`setAuto`).
- 결과 보관: 서버 메모리 5분, 관리자 브라우저 `localStorage`(`mkSnap:v1`, uid별, 갱신 버튼으로만 교체). DB 저장 안 함. 사진 사용 안 함.
- 세대(하이랜드·주니퍼) 표기가 거의 없어 동급 비교에 세대가 섞일 수 있다.
- 정책 값은 어댑터 `policy`에 확인일과 근거 주소를 함께 적는다. 평가 기준은 `appSettings/market`(`min` `low` `high`).
- 허용 도메인은 `functions/.env` `MARKET_ORIGINS`.

### 2단계 설계안 (미확정, 서면 허용 후 `policy.store` `policy.auto`를 근거와 함께 바꾼 뒤 구현)
- `mkListings/{업체:번호}`: source, firstAt, lastAt, 기본 정보, firstPrice, price, state(selling·unseen·soldConfirmed). 바뀐 매물만 쓰기. 하위 `history`(at, kind, from, to)
- `mkDaily/{날짜}_{업체}`: 모델·트림·세대별 매물 수, 중앙값, 평균, 신규, 인하. `mkWatch/{업체:번호}`: 관심 매물
- 조회에 없으면 unseen, 판매 완료는 근거가 있을 때만. 업체 간 매물을 합치지 않는다
- 자동 갱신은 Cloud Scheduler → 같은 `refresh`, 남은 호출에서 수동 조회 몫(9회) 확보

## AI (`admin/js/ai-service.js`)
- 비밀 키를 브라우저에 두지 않는다. 승인된 https 중계 서버 주소가 `appSettings/ai`에 설정된 경우에만 호출(로그인 토큰 전달).
- 기본 꺼짐, 하루 30회·월 10,000원 한도, 호출마다 `aiUsageLogs` 기록.
- 외부 문구 속 지시가 동작을 바꾸지 못하도록 데이터와 지시를 분리해 보낸다.
- 중계 서버 미연결 상태에서는 등록된 차량 정보로 문구 틀을 채운다.

## 미연동 (허가·계약 필요)
헤이딜러, 기타 외부 시세, 카카오톡 링크 미리보기(서버 필요), 외부 캘린더, 알림 발송. 상태는 `TASKS.md`.
