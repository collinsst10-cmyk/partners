# AI CENTER

PARTNERS 전체 AI를 한곳에서 관리하는 계층. 대표는 예산·품질(등급)·자동화 수준만 정하고, 모델 선택·대체·검증·비용 집계는 서버가 한다.
시작 v5.30(2026-12-19, 요청 원문 = 프로젝트 스레드 'AI CENTER 통합 구축하기'). 구현과 계획을 구분한다: **[구현]** 코드·테스트 있음, **[부분]** 서버만 또는 일부, **[계획]** 아직 없음.

## 원칙
- 기존 시스템 재사용: AI 실행(`functions/lib/ai/service.js`), 예산(aiQuota 관리자·고객, contentLedger 콘텐츠), 환율(`fx.js`), 단가표(`ai/budget.js` PRICES, `content-visual.js` IMG_MODELS, `content-motion.js` VID_MODELS, `content-audio.js`), 키(Secret Manager `ai-<공급자>-key`). 새 단가표·새 예산 원장을 만들지 않는다.
- 기본값 = 기존 동작 그대로. AI CENTER 설정을 저장하기 전에는 모델·한도·자동화가 바뀌지 않는다(모든 업무 '수동', 통합 한도·작업당 한도 없음).
- 운영 설정값(관리자 하루 30회·월 1만원, 고객 하루 100회·월 1만원·방문자 3회, 콘텐츠 하루 3천원·월 3만원)은 바꾸지 않았다. 통합 월 한도 5만원은 '설정 지원'만(대표가 BUDGET에서 넣어야 적용).
- 확인되지 않은 모델은 id·단가를 적지 않고 활성화하지 않는다(Gemini Omni·Kling·Seedance = 후보, 미등록). Astra 영상 이해, Typecast 실제 호출은 미검증 그대로.
- 유료 호출은 화면에서 예상 비용을 보여 주고 확인한 뒤에만(모델 연결 확인 1원 미만, 비교 시험 견적 → confirm 금액 일치해야 실행).

## 구조
| 파일 | 역할 |
|---|---|
| `functions/lib/aicenter/catalog.js` | MODEL HUB: 공급자·모델 목록(기존 단가표에서 가져옴), 업무 묶음 GROUPS(기존 작업 → 업무), 상태 8단계 계산 |
| `policy.js` | 운영 등급 ECO·BALANCED·PRO·SIGNATURE, 업무별 설정 정리, 자동화 항목·수준, 대표 전용 값 |
| `gate.js` | 세 예산 합계·긴급 중지·통합 월 한도 판정, 월말 예상, 50·80·100% 단계, 이상 지출 |
| `router.js` | AI ROUTER: 수동 / 모델 지정 / AUTO, 검증된 모델만, 오류율·예산 압박 반영, 대체 모델 |
| `pipeline.js` | MULTI AI 단계 실행 엔진(병렬·재사용·실패/수정 단계와 뒤 단계만 다시·최대 비용·대표 확인 정지) + 권장 구성 3종 |
| `storyboard.js` | AI DIRECTOR 작업(`cs_direct`)·STYLE LOCK·스토리보드 편집(추가·삭제·순서·잠금·수정·복제·선택 장면만 다시) |
| `stats.js` | 성과 집계·개선 추천(최소 표본 30회·평가 3건, 자동 변경 없음) |
| `redact.js` | 외부 전송·지식 저장 전 개인정보 제거(전화·주민·이메일·차량번호·차대번호) |
| `center.js` | 서버 동작 `ai` 함수의 `c.<동작>`: overview·models·policy·save·stop·resume·history·restore·verify·compareEstimate·compareRun·compareRate·compareList·knList·knSave·knApprove·perf |
| `tasks.js` | 추가 작업 `ac_compare`(모델 비교), `cs_direct`(AI DIRECTOR) |
| `admin/js/aicenter.js`, `admin/aic.css` | PC 화면 6개 메뉴 |

기존 파일 변경: `ai/service.js`(설정 읽기·라우터·대체 호출·업무 OFF·작업당 한도·지식 첨부, 화면 요청은 서버 전용 옵션 불가), `ai/store.js`(예약 트랜잭션에서 다른 예산도 읽어 게이트, 호출마다 `aiCenter/h-YYYYMM`에 모델·업무·날짜·차량별 합계), `ai/budget.js`(reserve가 게이트 호출), `content-visual.js` ledgerOf.reserve(콘텐츠 예약도 같은 게이트 → 'stop'·'total'), `functions/index.js`(작업 등록, `c.` 라우팅, owner 판정, carStudio 중지 확인·비용 기록), `firestore.rules`, `admin/js/menu.js`.

## 데이터
- `appSettings/aiCenter` 설정 원본(서버만 씀, 관리자 읽기): tier, route{업무: mode·tier·model·fallback·off}, auto{항목: 수준}, maxWon{업무}, totalMonthWon, alerts, off[모델], retries, stop·stopAt·stopBy.
- `aiCenter/h-YYYYMM` 이번 달 기록(서버만): m{모델: n·err·ms·won·lastOk·lastErr·cut}, t{작업}, d{일: 원}, v{차량: 원}. 호출 1건당 쓰기 1회 추가.
- `aiCenterHistory` 설정 변경 이력(before/after, 되돌리기), `aiCompare` 모델 비교 결과·대표 평가(서버만).
- `aiKnowledge` PARTNERS 지식(관리자 읽기, 저장·승인은 서버): kind·title·body·source·groups·status(draft/approved/archived)·version·prev.

## 예산 처리(PHASE 04)
- 예약 → 실행 → 정산은 기존 방식 그대로(관리자·고객 = aiQuota 예약·정산, 콘텐츠 = contentLedger 예약·차액 정산). 응답을 못 받으면 최대 비용으로 확정(이중 과금 대신 과다 계상 쪽으로 안전하게).
- 새로 더한 것: 각 예약 트랜잭션이 `appSettings/aiCenter`와 다른 예산 문서를 함께 읽어 긴급 중지·통합 월 한도를 판정 → 동시 호출에도 합계가 한도를 넘지 않음(테스트).
- 대체 호출·재시도는 각각 따로 예약·정산. 같은 요청 중복은 기존 hash 예약·같은 서버 공유로 차단.
- 작업당 최대 비용(업무별): 넘으면 `approval` 오류(예상 금액 포함) → 관리자 확인 후 `approve:true`.
- 남은 일: 콘텐츠 영상·음성의 환율 확인 불가 시 고비용 차단(현재 1450원 대체값 사용, CONTENT STUDIO 스레드와 조율), 예산 알림 푸시(지금은 화면 경고만).

## PHASE 진행
| PHASE | 상태 | 내용 |
|---|---|---|
| 01 현황·구조 | 구현 | 아래 '현황 조사' |
| 02 UI | 구현 | 대표용 OVERVIEW = 비용 한도·AI 품질(전체 품질이 업무별 추천 등급을 한 단계씩 이동, 'AI가 알아서 고르기' 켜야 적용)·AI가 하는 일 켜기/끄기 3가지만. PC 'AI CENTER' 그룹(기존 'AI 설정' 자리): OVERVIEW · INTELLIGENCE(업무별 품질 / PARTNERS 지식 / 혼합 실행) · MODELS(모델 / 비교 시험 / 연결·키 = 예전 `settings/ai`) · AUTOMATION · BUDGET · PERFORMANCE. 1280·1440·1920 한 화면(작업 공간 안 스크롤), 가로 넘침 0 |
| 03 MODEL HUB | 구현 | 상태 8단계(키 등록과 실제 성공 구분), 연결 확인, 같은 입력 비교·평가·채택. 미디어 모델 상태는 콘텐츠 원장 종류별 합계로 판단(모델별 기록은 [계획]) |
| 04 BUDGET | 구현 | 위 '예산 처리'. 남은 일 2건 |
| 05 ROUTER | 구현 | AUTO·지정·수동, 검증 모델만, 이유 표시(관리자 응답 `why`), 대체 1회 |
| 06 MULTI AI | 부분 | 엔진·구성·테스트 완료, 각 화면 실행 버튼 연결은 [계획] |
| 07 QUALITY | 구현 | 전체 + 업무별 등급, 등급별 후보·검수·이미지·해상도·길이·재생성·1회 최대 비용. 등급은 AUTO 업무의 모델 선택에 적용, 콘텐츠 제작 구성은 CONTENT STUDIO 등급이 원본 |
| 08 AUTOMATION | 부분 | OFF는 서버가 실제 차단. 추천·승인·자동은 값 저장 + 각 기능의 현재 동작 표시(연결 [계획]). 발송·게시·고비용 제작은 자동 실행 불가 |
| 09 KNOWLEDGE | 구현 | 저장(개인정보 제거·버전)·대표 승인·승인본만 업무별로 AI에 참고 자료로 첨부(지시로 따르지 않게 명시) |
| 10 CONTENT STUDIO 통합 | 부분 | 콘텐츠 원장을 통합 게이트·OVERVIEW·BUDGET에 연결. 모델·예산은 기존 CS 설정이 원본(중복 설정 없음). 제작 전 등급 비교 화면은 CS CREATE(기존) |
| 11 DIRECTOR·STORYBOARD | 부분 | `cs_direct` 작업·STYLE LOCK·장면 편집 함수·테스트. CS CREATE 안 CINEMATIC 화면은 [계획](CONTENT STUDIO 스레드와 겹치지 않게 다음 단계) |
| 12 VIDEO ENGINE | 기존 재사용 | contentMotion 작업 큐(contentJobs, 페이지를 닫아도 진행, 실패 장면만 다시, 중복 과금 방지)와 Veo 어댑터. Kling·Seedance는 공식 API·상업 조건·계정 확인 전 [계획] |
| 13 QUALITY·EDITING | 기존 재사용 | cs-quality 100점 점검, cs-edit 부분 수정, 컷 편집(contentCut). AI 영상 분석 검수(Astra)는 지원 확인 전 [계획] |
| 14 PERFORMANCE | 구현 | 모델·업무·차량별 호출·성공률·응답·비용, 대표 평가·채택률, 계약 1건당 글 AI 비용. 수정률·재생성률·등록 시간 절감은 미측정으로 표시 |
| 15 OPTIMIZATION | 구현 | 더 싼 검증 모델·오류 잦은 모델·예산 여유 추천(근거·표본 표시), 자동 변경 없음, 변경 이력·되돌리기 |

## 현황 조사(PHASE 01, 2026-12-19 코드 기준)
- 글 AI: 서버 함수 `ai` 하나(관리자·고객 예산 분리, 작업 26종: copy·talk·reply·check*·recommend·story·docs·photos·optart·demand·caption·ask·askg·qa·leadnote·faq·mscan·tnews·cs_ideas·cs_plan·cs_scene·cs_meta·cs_cut). memberScan(회원)·teslaNews(매일)도 이 경로. 공급자 Claude·OpenAI, 모델은 `appSettings/ai`(model·customer.model·csModel).
- 이미지: contentVisual(Gemini·OpenAI 이미지, contentLedger img), carStudio(Gemini 2.5 Flash Image, 하루 30장, 비용 기록 없음 → v5.30부터 예상 비용 기록).
- 영상·음성·받아 적기: contentMotion(Veo, Google TTS, Typecast)·contentCut(chirp_2), contentLedger vid·tts·stt.
- 중복: 예산 원장 2개(aiQuota·contentLedger) → 통합 게이트로 합산(원장은 유지). 단가표 분산 → catalog가 참조만. 관리자 화면 `scrub`와 서버 redact 규칙 동일.
- App Check: 고객 AI에 `appCheck` 설정만 있고 사이트 App Check 미적용. 정상 고객 차단 위험 검증 전 강제하지 않음(`alerts-seo` 기록 참고). 적용 순서: reCAPTCHA Enterprise 키 → 사이트 초기화 → 모니터링 1주 → 서버 강제.

## 배포·되돌리기
- 순서: 보안 규칙(`firestore.rules`: appSettings/aiCenter 서버 전용, aiCenter·aiCenterHistory·aiCompare 차단, aiKnowledge 읽기) → 서버 함수 `ai,memberScan,carStudio,teslaNews,contentVisual,contentMotion,contentMotionWork,contentCut,contentCutWork`(ai 모듈·ledgerOf를 쓰는 함수) → 사이트.
- 되돌리기: 설정 문제는 BUDGET › 변경 이력 '이전 값으로' 또는 `appSettings/aiCenter` 삭제(기본값 = 기존 동작). 코드 문제는 이전 커밋으로 함수·사이트 재배포. 새 컬렉션은 남아도 기존 기능에 영향 없음.
- 테스트: `node tests/aicenter.test.mjs`(27건), 기존 `ai.test.mjs`·콘텐츠 테스트, 규칙 `rules.test.mjs`.
