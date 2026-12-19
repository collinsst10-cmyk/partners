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
| `functions/lib/service.js` | 키, 연결 테스트, 조회, 저장 자료 우선 응답, 오류 기록 |
| `functions/lib/history.js` `store.js` | 매물 합치기·가격 이력·보관 기한, 날짜별 통계 / Firestore 읽기·쓰기 |
| `functions/lib/quota.js` | 요청 전 차감, 일·월 한도, 응답 머리글 반영 |
| `functions/lib/providers/` | 업체별 어댑터(`policy` `quota` `provides`). 추가 시 파일 생성 후 `index.js`에 등록 |
| `functions/lib/normalize.js` | 공통 매물 구조. 원문에 없는 값은 null(미확인) |
| `admin/js/mkdata.js` `mkcalc.js` `mkt.js` | 호출, 계산, 화면 |

- 업체: encar-api.com(비공식, 이용약관 문서 없음). 키는 Secret Manager `market-encarapi-key`에만, 전용 계정 `market-fn`.
- 호출량: 무료 일 100회·월 3,000회. 실제 응답은 한 번에 50대(문서상 500), 가격순(`priceAsc`)으로 받아야 누락이 없다. 전체 약 23회 → 하루 최대 4번. 확보율 97% 미만이면 화면 경고.
- 확인된 무료 한도는 낮출 수만 있다. 실패한 요청도 센다.
- 호출은 관리자가 누를 때만. 화면 이동·고객 접속은 호출하지 않는다. 자동 갱신은 서버가 거절(`setAuto`).
- 재사용: 전부 받은 자료(확보 97% 이상)는 그날(한국 날짜) 하루 동안 '불러오기'를 눌러도 외부 호출 없이 그대로 돌려준다. 일부만 받은 자료는 5분.
- 고객 가격 경쟁력: 관리자 화면이 새 자료를 받으면 `admin/js/mkvalue.js`가 판매 중 차량의 `report/value`를 자동 계산(`mkcalc.valueCompare`). 출처 표기 '엔카 매물 N대'.
- 결과 저장: 불러온 매물은 서버 DB에 누적한다. `get`(화면 열기)은 저장 자료만 읽고 외부 호출이 없다. `refresh`(최신 데이터 불러오기)는 5분 안에 저장한 자료가 있으면 그것을 돌려주고(키를 바꾼 뒤는 예외), 아니면 API를 부른 뒤 저장한다. 실패하면 저장 자료를 그대로 둔다.
- 중복 방지: 출처+고유번호(`provider:id`)로 하나만 둔다. 같은 조회 안에서 겹친 매물도 합친다.
- 가격 이력: 값이 바뀔 때만 `hist`에 {at, p}를 더한다(최근 30건). `first` `firstPrice` `last` `active` `goneAt`을 함께 둔다.
- 판매 종료 추정: 전체를 받은 조회(확보 97% 이상)에서 빠진 매물만 `active: false`. 일부만 받은 조회로는 판단하지 않는다. 다시 나오면 판매 중으로 되돌린다.
- 날짜별 통계(한국 날짜): 그날 마지막 조회의 전체·모델·모델|트림별 매물 수, 중앙값, 사분위, 최저·최고·평균과 그날 합계 신규·인하·인상·종료 수. 첫 수집일은 신규로 세지 않는다.
- 보관 기한: 업체 `policy.store`가 false면 `policy.retainDays`(encar-api.com 30일) 뒤 삭제, `policy.keepStats`가 true면 통계는 유지. 저장 문서에 키를 두지 않는다. 사진은 사용하지 않는다.
- 세대(하이랜드·주니퍼) 표기가 거의 없어 동급 비교에 세대가 섞일 수 있다.
- 정책 값은 어댑터 `policy`에 확인일과 근거 주소를 함께 적는다. 평가 기준은 `appSettings/market`(`min` `low` `high`).
- 허용 도메인은 `functions/.env` `MARKET_ORIGINS`.

### 남은 설계 (미확정)
- 영구 저장: 서면 허용을 받으면 `policy.store`를 근거와 함께 true로 바꾼다(보관 기한 해제).
- 자동 갱신: 서면 허용 후 Cloud Scheduler → 같은 `refresh`, 남은 호출에서 수동 조회 몫 확보. 관심 매물(`watch`)은 미구현.
- 판매 완료 확정은 근거가 있을 때만. 업체 간 매물을 합치지 않는다.

## AI (서버 함수 `ai`)
현재 구현만 적는다. 검토 결과·단계 계획·권한 정책은 `AI.md`.
| 위치 | 역할 |
|---|---|
| `functions/index.js` `ai` | 관리자 확인(로그인 + `users/{uid}`, 익명 로그인은 고객 취급), 고객은 `run`만 |
| `functions/lib/ai/service.js` | 작업 확인 → 설정·권한 → 같은 자료 결과 재사용 → 최대 비용 예약 → 호출 → 실제 비용 정산·기록 |
| `functions/lib/ai/tasks.js` | 허용 작업(`ping` `copy` `talk`)과 지시문·자료 길이·출력 상한. 브라우저는 작업 이름과 자료만 보낸다 |
| `functions/lib/ai/budget.js` | 설정 정리, 예산(`admin`·`customer`) 한국 날짜 기준 하루 횟수·사람(세션)당 횟수·월 비용, 예약·정산 |
| `functions/lib/ai/providers.js` | OpenAI(Responses API, `store:false`), Claude(Messages API 2026-10-21, 기본 공급자, 모의 서버로 검증·실제 키 확인 전) |
| `admin/js/ai-service.js` `ai.js` | 호출, AI 설정 화면. 실패하면 문구 틀 그대로 |
- 회원 스튜디오 사진 `carStudio`(v4.27, 관리자만): 업무앱이 회원 차 대표 사진을 보내면 Vertex AI Gemini 이미지 모델(기본 `gemini-2.5-flash-image`, 위치 global, 환경 변수 `STUDIO_MODEL`·`STUDIO_LOCATION`)이 차는 두고 배경을 어두운 스튜디오로 바꾸고 번호판 글자를 지운다. 키 없이 `ai-func` 계정 토큰(roles/aiplatform.user). 하루 30장 한도(`studioUse/{날짜}`, 서버 전용). 결과는 업무앱이 `vehicles/{차}/{사진}_studio.jpg`로 저장, `members.cars[].studio`·`studioMid`(실패 시 `studioTry`·`studioAt`, 하루 뒤 재시도). 장당 비용 미확인.
- 키: Secret Manager `ai-{공급자}-key`, 전용 계정 `ai-func`. 관리자 화면에서 등록하면 서버로만 간다. 이전 버전은 폐기.
- 설정 `appSettings/ai`(관리자): 사용, 공급자, 모델, 추론 강도(선택), 단가(USD/100만 토큰), 환율(자동 `fxAuto`: 서버가 공개 환율 open.er-api.com을 12시간마다 받아 `aiCache/fx-usdkrw`에 두고, 실패하면 마지막 값→직접 입력값 순. 기준일이 3일 넘으면 관리 화면에 경고), 관리자·고객 예산, App Check 필수. 단가·환율이 없으면 호출하지 않는다.
- 비용: 요청 전 `(자료 글자 수 + 400 + 이미지 수×2000) × 입력 단가 + 출력 상한 × 출력 단가`를 예약하고, 응답의 실제 토큰으로 정산. 공급자가 거절(4xx·429·5xx)하면 0원, 응답을 못 받으면 최대 비용. 5분 넘게 정산 안 된 예약은 최대 비용으로 확정.
- 중복: 같은 서버의 같은 요청은 결과 공유, 다른 서버에서 처리 중이면 거절(`busy`). 고객 작업은 같은 자료 결과를 `aiCache`에서 재사용(횟수 차감 없음).
- 개발: 에뮬레이터는 모의 서버(`AI_MOCK_URL`, 기본 5598)만 부른다. `AI_LIVE=1`일 때만 실제 공급자(개발용 키, 메모리 보관).

## 계약금 결제 (서버 함수 `pay`, 토스페이먼츠 결제위젯)
- 지금은 테스트 키만(클라이언트 `test_gck_`, 비밀 `test_gsk_`). 실결제 키는 서버·규칙이 거절한다. 실제 결제는 결제대행사 계약 후 별도 작업.
- 고객: `info`(금액·환불 안내·공개 키), `prepare`(주문번호·금액을 서버가 만듦), `confirm`(저장한 주문과 금액이 같고 차량이 판매 중일 때만 토스 승인 요청 → 결제 기록·차량 `contract`·업무 앱 새 문의), `abort`(실패·취소 기록). 관리자: `refund`·`list`·`status`·`setKey`.
- 비밀 키: Secret Manager `pay-toss-key`(업무 앱 운영관리 > 계약금 결제에서 등록, 다시 보여 주지 않음). 개발은 모의 결제사(`PAY_MOCK_URL`, `PAY_LIVE=1`이면 토스 테스트 서버).

## 미연동 (허가·계약 필요)
헤이딜러, 기타 외부 시세, 카카오톡 링크 미리보기(서버 필요), 외부 캘린더, 알림 발송. 상태는 `TASKS.md`.

## PC HOME 운영 통계 `homeStats` 예약 함수 (v5.150)
- 30분마다(한국 시간), 서비스 계정 ai-func, 제한 시간 300초. `functions/lib/homestats.js`. 외부 API 호출 없음(SNS 숫자는 SNS 동기화 함수가 쓴 `snsDays`·`snsMedia`를 복사).
- 읽기: 새 이용 기록만(마지막 처리 5분 전부터, 처리한 번호로 중복 제거) + 접수(어제·오늘) + SNS 스냅숏 2건/채널 + 기기 묶음(최대 32건). 첫 실행은 최근 181일 기록을 한 번 읽음(한 번에 최대 3만 건, 남으면 다음 실행에 이어서). 예상 Firestore 비용: 하루 약 2~5천 읽기·100~200 쓰기(무료 한도 안).
- AI 운영 브리핑 `homebrief`(AI CENTER 'HOME 운영 브리핑', ECO 등급, 관리자 예산): 하루 한 번(07시 이후 첫 실행), 입력 1.5천·출력 300 토큰 이하 → 하루 몇 원 수준(월 100원 안팎 예상, 첫 실행 뒤 AI CENTER 사용 기록으로 확인). 꺼짐·긴급 중지·예산 초과·오류·규칙 위반 문장이면 규칙형 요약(오류만 1번 다시 시도).

## 수요 분석 월간 자동 조사 `demandResearchMonthly`·`demandResearch` (v5.110)
- 매달 16일 09:00(한국, 전월 이전등록 통계 발표 뒤) + 관리자 '지금 조사'(20시간에 1번, 실행 중 10분 잠금). 서비스 계정 ai-func, 제한 시간 540초.
- AI 작업 `dresearch`(관리자 예산): Claude Opus 5.5 + 서버 도구 `web_search_20260318`(최대 12회, 한국 위치). Claude 키 필요(OpenAI 설정이어도 이 작업은 Claude). 멈춤(`pause_turn`)은 1번 이어 받기.
- 비용: 웹 검색 1천 회당 10달러(Anthropic 가격표, 2026-12-19 확인) + 토큰. 예약 = 입력 여유 12만 토큰 + 출력 상한 + 검색 12회, 정산 = 실제 토큰 + 실제 검색 수. 예상 1회 약 1~2천 원(첫 실행 뒤 실제 값 확인 필요).
- 출처 확인(`functions/lib/demand-research.js`): 응답 인용(cited_text)에 없는 숫자·인용 없는 자료·필수 항목 빠진 자료·이미 있는 자료는 제외하고 이유를 `appSettings/demandResearch.dropped`에 남긴다. 결과는 `insights` 검토 대기(draft).

## 회원 NEWS `teslaNews` 예약 함수 (v4.13)
- 매일 08:00(한국) 공개 RSS(구글 뉴스 한국어·영어 검색, Electrek 테슬라) 제목·요약문·링크만 읽는다. 4일 넘은 기사·이미 본 기사는 뺀다. 새 기사가 없으면 AI를 부르지 않는다.
- AI 작업 `tnews`(관리자 예산): 최대 6개 소식(22자 제목, 70자 요약, 태그, v4.25 앱 안에서 읽는 핵심 정리 pts 2~3줄·오너 한 줄 own), FSD 새 이정표·중국산 3·Y 국내 승인은 다른 매체 2곳 이상일 때만(서버 검사). 결과는 `teslaNews/feed`. 서비스 계정 ai-func. 피드 하나가 막혀도 계속.
- v4.33: `tnews`가 한국 승인 절차의 새 단계(kr.steps)·현황 문장(kr.note)도 돌려준다(다른 매체 2곳 이상일 때만 저장, 기본 단계는 `tesla-news.js` KR_STEPS). `notifyFsd`(문서 변경 트리거): `teslaNews/feed.krcn`이 처음 생기면 알림을 켠 회원에게 푸시 1회, `notifyLogs` kind fsd.
- v4.51: `tnews`가 새 소프트웨어 업데이트(sw)도 돌려준다(버전 모양 검사, 다른 매체 2곳 이상, 글자 수 제한). 기본 항목은 `js/core/fsd.js` SW_BASE(출처: Teslaoracle·TeslaNorth 2026.44.25, teslacharger.co.kr·windsubok8.kr 한국 v14.2 Lite). 구글 뉴스 소프트웨어 업데이트 검색 피드 2개 추가.
- 기본 타임라인(확인한 날짜)은 `js/core/fsd.js` BASE. 출처: Electrek·Teslaoracle(v15 2026-11-21), TeslaNorth FSD release history(v8~v14), Seoul Economic Daily·EVXL(한국 미국산 3·Y 2026-07-10), 뉴스와 2026-12-16(중국산 특례 신청 10-22·보완 12-07).

## CONTENT STUDIO 소재 수집 `contentCollect`·`contentCollectDaily`, AI 작업 `cs_ideas` (v4.69)
- 수집(AI 없음, 무료): 매일 08:20(한국) + 관리자 '새로 모으기'(10분에 1번). 출처 = 회원 NEWS `teslaNews/feed` 재사용, 구글 뉴스 검색 RSS(자동차·기술·전기차·중고차·해외·계절 관리), Electrek, 구글 트렌드 한국 공개 RSS(자동차 검색어만), YouTube Data API `videos.list chart=mostPopular`(대한민국·자동차 분류, 할당량 1단위, `biz-youtube-key` 비밀이 있을 때만), PARTNERS 공개 판매 매물. 제목·요약문·링크만 저장. 코드 `functions/lib/content-sources.js`.
- `cs_ideas`(관리자 예산, maxIn 12000·maxOut 4200, 같은 입력 6시간 캐시): 기획 방향·관심 분야·개수(5~8)·시청자, 수집 소재(최대 30), 이미 만든 콘텐츠·받은 아이디어(중복 제외)를 보내 구조화 JSON 아이디어를 받는다. 응답 검사: 근거 번호가 없으면 '일반 지식', 점수 1~5, 빈 제목·중복 제거. 사람이 예상 비용을 보고 누를 때만 실행.

## CONTENT STUDIO 제작 계획 `cs_plan`·`cs_scene` (v4.71)
- `cs_plan`(관리자 예산, maxIn 9000·maxOut 9000·대기 170초·캐시 24시간): 아이디어·참고 자료(최대 12)·스타일 프리셋·단위(세로/가로 영상·캐러셀·피드·스토리·썸네일·커뮤니티)와 길이·허용 제작 방식·예산 상한 → 구조화 JSON 계획. 응답 검사: 요청 단위만, 영상은 장면만·이미지는 장만, 허용 밖 제작 방식은 첫 허용 방식, 길이 1~600초, 자료 번호 범위, '추천'·느낌표 정리.
- `cs_scene`(maxOut 900·캐시 6시간): 장면·장 하나 재기획(앞뒤·요청 문구).
- 작업별 대기 `timeoutMs`(service.js, 기본 45초). `ai` 함수 제한 180초, 관리자 브라우저 대기 185초.
- 소재 수집: 광고성 제목(`AD_RE`: 견적·가격비교·특가·쿠폰 등) 제외.

## 회원 화면 촬영 `memberScan` (v4.9)
- 인증 회원(`members/{uid}.status == verified`)만. `read`: 사진 1~4장(장당 1.5MB 이하)을 AI 작업 `mscan`(관리자 예산)으로 읽고 결과를 `memberScan/{uid}.last`에 30분 보관, 회원별 하루 3·한 달 20회(넘으면 숫자 없이 '잠시 후'). `save`: 보관한 값만 `members/{uid}.scan.{차량}`·`odo.{차량}`에 쓴다. 사진은 저장하지 않는다.

## CONTENT STUDIO 이미지 `contentVisual` (v4.72)
- onCall, 관리자만, 512MiB·540초. 입력 `{pid, items:[{id, ratio, prompt, shot}], approvedWon, look}`. Vertex `generateContent`(responseModalities IMAGE, imageConfig.aspectRatio), 서버 서비스 계정 토큰(키 없음). 모델은 `appSettings/contentStudio.imgModel`(기본 gemini-2.5-flash-image).
- 비용: 장당 공식 단가 × 환율(`aiCache/fx-usdkrw`)로 예약 → 응답 토큰으로 확정. 승인액·하루·월 한도 초과 시 멈추고 `stop` 반환. 같은 키 재사용 0원.

## CONTENT STUDIO 음향 (v4.74)
- `contentMotion`에 `action: addAudio` 추가: `kind: music`(출처 필수, 7MB까지 MP3·WAV·M4A) · `kind: voice`(대표 녹음, `consent: true` 필수). 시작(`start`)은 프로젝트 `audio` 설정을 읽어 음성 단계(`voicing`)부터 돈다.
- 음성: Google Cloud Text-to-Speech v1beta1 `text:synthesize`(SSML, LINEAR16 48kHz, `enableTimePointing: SSML_MARK`). 서버 서비스 계정으로만 호출, 키 없음. 승인액·하루/월 한도 안에서만, 결과 불확실 시 재호출 없음.

## CONTENT STUDIO 영상 `contentMotion`·`contentMotionWork` (v4.73)
- `contentMotion` onCall(관리자): `{action: start|status|cancel|retry, pid, board, approvedWon}`. 렌더는 하지 않고 작업만 낸다(60초 안에 응답).
- `contentMotionWork` Firestore 트리거(`contentJobs/{jid}/scenes/{tid}` 생성, 2GiB·2vCPU·540초): 장면 렌더(@napi-rs/canvas → ffmpeg-static libx264) 또는 최종 합치기. 외부 호출은 AI 영상을 켠 경우의 Vertex Veo(`predictLongRunning`·`fetchPredictOperation`, us-central1, 서비스 계정 토큰)뿐.
- 촬영 영상 AI 편집(v5.2): Google Cloud Speech-to-Text V2 `recognizers/_:recognize`(동기, 55초 조각, ko-KR, 낱말 시각). 서버 서비스 계정으로만 호출, 키 없음. `contentCut`(onCall) + `contentCutWork`(트리거 `contentJobs/{jid}/cuts/{tid}`, 16GiB·4vCPU·540초, 동시에 6. 원본은 Storage JSON API `alt=media`로 바로 읽음). 승인액·하루/월 한도 안에서만, 응답이 끊기면 다시 부르지 않음
- 사진은 Storage 경로 또는 Firebase Storage 주소(`firebasestorage.googleapis.com`·`storage.googleapis.com`)에서만 읽는다.

## CONTENT STUDIO 게시 `contentPublish` (v4.76)
- onCall(관리자): `{action: request|cancel|resolve|status, pid, platform: youtube|instagram, mode: manual|api, meta{title,text,tags,link}, url, at}`. `manual`은 직접 올린 주소 기록, `api`는 설정 `live` + 어댑터 연결 + 대표 계정일 때만.
- 어댑터(코드만, 미연결): YouTube Data API v3 `videos.insert`(재개 업로드), Instagram Graph API `/{ig-user-id}/media` → `media_publish`. 토큰은 Secret Manager에 두고 서버에서만 쓴다(연결 시).
- AI 작업 `cs_meta`: 계획·대사 → YouTube 제목/설명/태그, Instagram 캡션/해시태그. 링크·이모지·희소성 표현 제거.

## CONTENT STUDIO 성과 `contentStats` (v4.77)
- onCall(관리자, biz-home 서비스 계정): `{action: collect, force}` → 게시 완료 기록의 YouTube 영상 통계 수집(Data API `videos.list` + Analytics `reports`, 6시간 간격). `{action: manual, pid, platform, values}` → 직접 입력.
- Instagram 인사이트 어댑터는 코드만(미연결).

`contentPilot`(호출, asia-northeast3): 자동 운영 지금 실행(대표)·작업 제작 처리·건너뛰기(관리자). 매일 실행은 `contentCollectDaily`가 함께 돌린다. 외부 API·유료 호출 없음.
