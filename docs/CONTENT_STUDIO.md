# PARTNERS | AI CONTENT STUDIO 개발 계획

> 사용자 계획(2026-12-18)을 개발 문서로 정리한 것. 구현된 것과 계획을 구분한다. 진행 현황은 맨 아래 §11에서 갱신한다.

## 1. 목적

PC 관리자(PARTNERS BUSINESS PC)에 AI 콘텐츠 기획·제작·편집·배포 통합 작업공간 `CONTENT STUDIO`를 만든다.

- PARTNERS를 사람들이 즐겨 보는 **테슬라·자동차 전문 미디어 브랜드**로 키워 신규 고객 유입을 맡긴다.
- 매물 홍보에 한정하지 않는다. 테슬라·자동차 뉴스, 기술, 상식, 문화, 재미를 폭넓게 다룬다.
- 직접 판매 홍보보다 자발적으로 보고 공유하는 콘텐츠가 먼저다. 쌓인 인지도·전문성·신뢰가 회원 가입과 차량 판매·매입으로 이어지게 한다(`docs/BUSINESS.md` §10).
- 최종 목표는 자동화 LEVEL 5(월간 예산·운영 방향만 정하면 자동 운영). 처음에는 LEVEL 1(직접 주제 입력 + AI 제작)부터 확장 가능한 기반을 만든다.

| LEVEL | 내용 |
|---|---|
| 1 | 직접 주제 입력 후 AI 제작 |
| 2 | AI 아이디어 중 선택해 제작 |
| 3 | 아이디어·스타일·예산 선택 후 자동 제작 |
| 4 | AI가 기획·제작, 사람은 검수 |
| 5 | 월간 예산·운영 방향만 정하고 자동 운영(게시는 정책에 따라 승인) |

## 2. 원칙

- 기존 PC 관리자 화면·테마(v4.66 업무앱 테마)와 부품(`admin/js/kit.js`, `ui.js`, `suite.js`)을 쓴다. 고객 사이트와 다른 업무 화면에는 손대지 않는다.
- 기존 인프라 우선: Claude(`ai` 서버 함수·예산·사용 기록), Vertex AI(서비스 계정), Cloud TTS, Firestore, Storage, Firebase Auth.
- AI 모델·외부 API는 교체 가능한 어댑터로 둔다. 영상·음성 모델은 가격·품질·권한을 확인한 뒤 고른다(지금 고정하지 않는다).
- 제작 단계는 하나씩 자동 저장하고, 언제든 이전 단계로 돌아가 고칠 수 있다.
- 작동하지 않는 버튼·가짜 수치 금지. 연결 전인 지표는 '연결 전'으로 둔다.
- 키·SNS 토큰은 서버(Secret Manager)에만. 브라우저·Firestore·저장소에 두지 않는다.
- **비용이 드는 AI·미디어 생성과 외부 게시는 사용자 승인 없이 실행하지 않는다.** 승인한 예산을 넘는 작업은 서버가 막는다.
- 신뢰(§9)를 대중성보다 앞에 둔다.

## 3. 기존 기능 분석과 재사용 (2026-12-18 기준)

| 기존 기능 | 위치 | 상태 | CONTENT STUDIO에서 |
|---|---|---|---|
| Claude AI 서버 함수·예산·비용 기록 | `functions/lib/ai/*`, `admin/js/ai-service.js`, `aiUsageLogs` | 배포됨 | 기획·대본·수정의 AI 호출. 새 작업(task)만 `tasks.js`에 더한다. 예산은 관리자 AI 예산과 별도 '콘텐츠 예산'으로 센다(PHASE 05) |
| 업무앱 홍보 만들기 (v4.65, PR 246) | `biz/js/promo.js`, 서버 task `promo`, `functions/lib/voice.js` | PR 미배포 | **흡수**: 매물 카드뉴스(1080×1350) 그리기, 쇼츠 대본 구조 `{title, scenes{p,sub,say}}`, 사실 검사(`check()`), Cloud TTS 음성(`voice`)을 PARTNERS 카테고리·이미지 제작·음성 어댑터로 재사용. 업무앱 화면은 그대로 두고(휴대폰 빠른 홍보) PC에서는 CONTENT STUDIO가 같은 서버 기능을 부른다 |
| PC 매물 세로 영상 (v4.66, PR 247) | `admin/js/video.js` | 배포됨 | **흡수**: 사진 슬라이드 9:16 캔버스 렌더·MP4 저장(MediaRecorder)을 브라우저 무료 렌더러로 재사용. 메뉴의 '영상 제작' 자리는 CONTENT STUDIO가 대신하고, 이 화면은 CONTENT STUDIO 안 '매물 사진 영상'으로 남긴다 |
| 테슬라 뉴스 수집 | `functions/lib/tesla-news.js`(매일 08시), `teslaNews` | 배포됨 | PHASE 02에서 그대로 읽는다(v4.69). RSS 해석 `parseRss`도 재사용 |
| 유튜브 채널 연결·분석 | `functions/lib/youtube-oauth.js`(readonly·analytics 범위), 데이터 분석 › 유튜브 분석 | 배포됨 | ANALYTICS 채널 지표. 게시(업로드)는 범위가 달라 PHASE 09에서 다시 동의 받는다 |
| 유입 경로 추적 | `?s=` 공유 링크, `members.src`, 데이터 분석 '순환' | 배포됨 | 콘텐츠별 링크(`?s=cs_<id>`)로 홈페이지 유입·가입·상담 전환을 잰다(PHASE 10) |
| Vertex 이미지 편집 | `functions/lib/studio.js`(carStudio, Gemini 이미지) | 배포됨 | 이미지 어댑터의 첫 구현 후보. **실제 매물 사진의 차량은 바꾸지 않는다**(배경·연출만) |
| 매물 사진·번호판 가림 | `vehicleMedia`(checked), v4.42 자동 가림 | 배포됨 | PARTNERS 카테고리는 확인된 실제 사진만 쓴다 |

## 4. 메뉴 (제안 · 6개 유지)

사용자가 정한 PC 메뉴 6개(HOME·매물관리·회원관리·데이터 분석·영상 제작·운영 관리)를 늘리지 않는다. **'영상 제작' 자리를 `CONTENT STUDIO`가 대체**한다(사용자 확인 2026-12-18).

```
CONTENT STUDIO
  HOME        제작·운영 현황
  CREATE      기획 → 플랫폼 → 스타일 → 예산 → 계획 → 승인 → 제작 → 수정 → 최종 승인
  LIBRARY     프로젝트·결과물 보관
  PUBLISH     게시·예약
  ANALYTICS   채널·콘텐츠 성과
  SETTINGS    AI·예산·브랜드·계정
  ─ 도구
  매물 세로 영상   (v4.66)
```

**v4.72 (사용자 결정 2026-12-18)**: 대표에게 보이는 메뉴는 HOME·CREATE·LIBRARY 3개. 게시·성과·설정·매물 세로 영상은 화면 오른쪽 위 설정 아이콘(`#/cs/settings`) 안에서 연다(주소 유지, 메뉴 `hide`).

**v5.100**: PUBLISH·ANALYTICS를 독립 타일로 승격, 설정 안 '채널 연결'(`#/cs/channels`) 추가. SNS 연동 설계는 `docs/SNS_OPERATIONS.md`.

주소: `#/cs`, `#/cs/create`, `#/cs/library`, `#/cs/publish`, `#/cs/analytics`, `#/cs/settings`, 프로젝트 `#/cs/create?id=…`. 예전 `#/video`는 그대로 열린다.

## 5. 데이터 구조

새 컬렉션은 하나만 만든다. 대표·개발자(관리자)만 읽고 쓴다.

**`contentProjects/{id}`** (PHASE 01)

| 필드 | 내용 |
|---|---|
| `title`, `topic`, `cat` | 제목, 핵심 주제, 소재 분류(§6 CATEGORIES) |
| `stage` | `idea` 아이디어 · `planning` 기획 중 · `ready` 제작 대기 · `producing` 제작 중 · `review` 검수 대기 · `revising` 수정 중 · `scheduled` 예약 게시 · `published` 게시 완료 · `failed` 실패 · `archived` 보관 |
| `step` | CREATE에서 마지막으로 연 단계(이어서 작업) |
| `idea` | `{ hook, target, outline[], sources[{title,url,at}] }` (PHASE 03부터 AI가 채움) |
| `outs` | 플랫폼·유형 `['yt_shorts','ig_reels', …]` |
| `style` | 스타일 키 |
| `budget` | `{ tier, capWon }` 승인 전 선택값 |
| `lens` | 단위별 길이 `{ vert: 45(초), carousel: 7(장) }` (v4.71) |
| `plan` | 제작 계획·스토리보드(v4.71, 아래 스키마 v1) |
| `cost` | `{ estWon, approvedWon, actualWon }` 예상·승인·실제를 따로 |
| `publish` | `{ at, channels[], urls{} }` (PHASE 09) |
| `vid` | PARTNERS 매물과 연결할 때 차량 id |
| `createdBy`, `createdAt`, `updatedAt` | |

**`appSettings/contentStudio`**: 월 예산(`monthWon`), 기본 예산 등급(`tier`), 예산 등급별 상한(`tiers`). 예산은 사업 결정이라 **대표만 바꾼다**(보안 규칙).

**`contentSources/{id}`** (v4.69, 서버만 쓰기): 제목 `t`·요약 `sum`·분류 `cat`·종류 `kind`(news 뉴스·trend 검색 트렌드·video 인기 영상·listing 매물)·매체 `src`·원문 `url`·게시일 `pubAt`·수집일 `at`·키워드 `kw`·유사 소재 `dup`·이미 다룬 프로젝트 `made`·확인 상태 `verify`(link 원문 있음·checked 관리자 확인). 수집 상태 `appSettings/contentCollect`.

**`contentIdeas/{id}`** (v4.69): AI 아이디어 결과 묶음 `{ dir, mode(new·similar·reframe), opts, ideas[], cost{est, actual, cached}, by, at }`. 아이디어 상태 new·saved·dismissed·used(→ `projectId`). 프로젝트로 넘기면 `contentProjects.idea`에 Hook·전개·연출·참고 자료·확인 필요 사실·평가가 들어간다.

**`contentProjects.plan` 스키마 v1** (v4.71 PHASE 04): `{ v:1, at, title, goal, message, hook, script, ending, cta, music, src[](참고 자료), refs[](쓴 자료 번호), checks[{t, ok}], cost{est, actual, cached, at}, log[{t:'plan'|'scene', won, cached, at}], manual?, res, boards[] }`.
- `boards[]` = 같은 스토리보드를 쓰는 묶음 `{ k, outs[], len, scenes[], pages[], text }`. k: `vert` 세로 영상(Shorts·Reels) · `long` 가로 영상 · `carousel` · `feed` · `story` · `thumb` · `post`(커뮤니티 글).
- 장면 `scenes[]`: `id, role, s(시작초), e(끝초), dur, shot(화면 구성), vis(제작 방식), imgP·vidP(영문 생성 프롬프트), say(내레이션), sub(자막), fx(전환), sfx(음향), refs[], fact(none·need·ok), edited`.
- 장 `pages[]`: `id, role(cover·info·ending·single…), head, sub, layout, img(이미지 설명), imgP, vis, refs[], fact, edited`.
- `res` 제작 리소스(PHASE 05 비용 계산 입력): `{ vis{방식: 개수}, secs{방식: 초}, scenes, pages, sayChars, imgPrompts, vidPrompts, ceo, text }`. 저장할 때마다 다시 계산.

나중 단계(만들 때 추가): `contentProjects/{id}/versions`(결과물 버전), `contentJobs`(서버 작업 큐, 서버만 쓰기), `contentLedger`(비용 원장, 서버만 쓰기). 파일은 Storage `content/{id}/…`.

## 6. 중앙 설정값 (`admin/js/cs-config.js`)

화면에 흩지 않고 한 파일에서 관리한다. SETTINGS에서 바꿀 수 있는 값은 `appSettings/contentStudio`가 덮어쓴다.

- **소재 분류 13개**: TESLA NEWS·TECH·LIFE·GUIDE, AUTO NEWS·TECH·CULTURE·KNOWLEDGE, COMPARISON, ENTERTAINMENT, MARKET, FUTURE, PARTNERS
- **플랫폼·유형**: YouTube(Shorts·일반 영상·Community·Thumbnail), Instagram(Reels·Feed·Carousel·Story). 규격은 `FMT`(§11 PHASE 04 표)
- **스타일 프리셋** `STYLE_SET`, **제작 방식** `VIS` 8종, **예산 등급별 허용 방식** `TIER_VIS`(가안), 장면 역할 `ROLES`, 내레이션 적정 속도 `SAY_CPS`(초당 3~7자, 가안)
- **제작 스타일 10개**: CINEMATIC, DOCUMENTARY, VIRAL, NEWS, INFOGRAPHIC, MAGAZINE, STORYTELLING, HUMOR, MINIMAL, CEO
- **예산 등급**: BASIC 500원 · STANDARD 2,000원 · PREMIUM 2,500원 · CINEMA 3,000원(v4.84, 하루 한도 3,000원 안. 내부 키 `signature`) · CUSTOM. **UI 가안의 상한**이며 실제 API 가격이 아니다. PHASE 05에서 모델 단가로 예상 비용을 계산해 등급별 구성을 동적으로 만든다

## 7. 로드맵과 완료 기준

각 단계는 PR 하나 이상, 기능 검수 + 기존 관리자 화면 회귀 확인 후 사용자 승인으로 배포한다.

| PHASE | 범위 | 완료 기준 |
|---|---|---|
| 01 기반 | 메뉴, HOME, 6개 하위 화면 틀, 프로젝트 데이터·상태, 자동 저장, CREATE 단계 틀(주제 직접 입력·플랫폼·스타일·예산 선택), LIBRARY 검색·복제·보관, 설정 저장, 보안 규칙 | 새 프로젝트를 만들고 단계를 오가며 저장·이어서 작업이 된다. HOME 수치가 실제 프로젝트에서만 나온다(가짜 수치 0). 비용 드는 호출 0. 규칙 테스트 통과. 기존 메뉴·화면 회귀 없음 |
| 02 트렌드 | `teslaNews` + 허용된 뉴스·공식 발표 RSS/API 수집 서버 함수, 출처·수집 시각·원문 링크 저장(`contentSources`), 중복 소재 검사 | 소재마다 출처·시각·링크가 있다. 같은 소재가 두 번 제안되지 않는다. 수집이 실패해도 화면이 깨지지 않는다 |
| 03 AI 기획 | Claude task `cs_ideas`·`cs_refine`: 아이디어 카드(제목·Hook·이유·타깃·평가 5항목·구성·추천 플랫폼/유형/스타일/길이·난이도·출처), 저장·삭제·재생성·수정 | 평가는 '조회수 예측'이 아닌 AI 의견으로 표시. 출처 없는 사실은 '미확인'. 호출 1회 비용이 기록된다 |
| 04 제작 설정 | 플랫폼별 규격(공식 문서 확인값), 길이, Claude task `cs_plan`으로 대본·장면별 스토리보드 | 승인 전 화면에 계획 전체와 예상 비용이 보인다. 계획 수정이 저장된다 |
| 05 예산 | 모델 단가표(중앙), 예상·최대 비용 계산, 등급별 구성 자동 산출, 월 예산·프로젝트 상한, 서버 비용 원장, 초과 차단, 추가 비용 승인 | 서버가 승인액을 넘는 호출을 거절한다. 예상·실제·수정·재시도 비용이 따로 보인다. 같은 입력 결과를 재사용(캐시) |
| 06 이미지 | Feed·Carousel·Story·Thumbnail: 카드뉴스 그리기(PR 246 재사용) + 이미지 어댑터(Vertex), 미리보기·수정 | 매물 콘텐츠는 실제 사진만. 생성 이미지에는 생성 표시가 남는다 |
| 07 영상 | Shorts·Reels·일반 영상, TTS(PR 246 `voice`), 자막, 음악(라이선스 확인된 것만), 서버 합성(FFmpeg, §8), 작업 큐·진행률·재시도 | 브라우저를 닫아도 서버 작업이 이어진다. 실패한 단계만 다시 한다. 같은 작업이 두 번 과금되지 않는다(멱등 키) |
| 08 편집 | 좌 장면 목록·중 미리보기·우 속성/AI 수정·하 타임라인, 부분 재생성, 버전·복원, 전후 비교 | 원본이 보존되고 이전 버전으로 돌아갈 수 있다. 유료 수정은 비용 확인 후 실행 |
| 09 배포 | 다운로드·직접 게시 패키지 → YouTube 업로드·Instagram 게시 API(계정·심사 확인 후), 예약, 캘린더, 게시 기록·재시도·중복 방지 | 최종 승인된 결과물만 게시. 초기에는 게시 직전 사람 승인 필수 |
| 10 성과 | YouTube Analytics(연결됨)·Instagram Insights, `?s=cs_<id>` 유입→가입·상담·판매 신청 | 추적값과 추정치를 구분. 받을 수 없는 지표는 비워 둔다 |
| 11 최적화 | 성과를 다음 기획의 자료(컨텍스트)로 넣기, 스타일·예산 추천 | 재학습 없이 프롬프트 자료로만 쓴다 |
| 12 자동화 | 정기 트렌드 분석, 자동 아이디어, 예산 내 자동 제작, 검수 요청, 승인 기반 게시, LEVEL 설정 | 월 예산 안에서만 돈다. 게시 자동화 수준은 사용자가 정한다 |

## 8. 예상 기술 문제

- **장시간 영상 렌더링**: 사이트는 GitHub Pages(정적), 서버는 Firebase Functions(2세대, Cloud Run 기반). 짧은 세로 영상은 브라우저 캔버스(v4.66 방식)로 무료 렌더가 가능하지만 브라우저를 닫으면 멈춘다. 서버 렌더는 Cloud Run Job 또는 2세대 함수 + Cloud Tasks 큐에 FFmpeg를 넣는 안을 PHASE 07에서 비교한다(실행 시간 상한·메모리·비용을 공식 문서로 확인).
- **작업 큐·멱등성**: `contentJobs/{id}`에 단계별 상태를 두고, 각 유료 호출에 `projectId+단계+입력 해시` 멱등 키를 써서 재시도 때 이중 과금을 막는다. 쓰기는 서버만.
- **Storage 용량·비용**: 영상 원본·버전이 쌓인다. 보관 기간·정리 규칙 필요.
- **외부 자료 수집**: 공식 API·RSS·허용된 방식만. 스크래핑 금지 사이트 제외. 수집 시각·출처·링크 기록.
- **SNS 게시 권한**: YouTube 업로드는 `youtube.upload` 범위 동의가 새로 필요하고, 감사(audit) 전 앱의 업로드는 비공개로 제한될 수 있다. Instagram 게시는 비즈니스/크리에이터 계정 + Meta 앱 검수가 필요하다. 확인 전에는 다운로드·직접 게시로 대신한다.
- **AI 생성물 표시**: 플랫폼별 AI 생성 콘텐츠 표시 정책을 게시 설정에 반영.

## 9. 신뢰·품질

- 실제 차량 상태·사양을 AI가 만들거나 바꾸지 않는다. 매물 콘텐츠는 실제 사진·영상이 먼저다.
- 뉴스는 날짜·출처를 확인하고, 확인되지 않은 내용은 사실과 구분해 표시한다.
- 타인 콘텐츠 무단 복제 금지. 이미지·영상·음원은 사용 권한을 기록한다.
- 대표 얼굴·목소리 복제는 대표의 명시적 동의가 있어야 한다.
- 과장된 낚시 제목·허위 희소성 금지. 안전·기술 정보는 검수한다.

## 10. 외부 API 의존성과 비용 구조

금액은 공식 가격표에서 확인해 SETTINGS의 단가표에 넣는다. 확인 전 숫자는 문서·코드에 확정값으로 쓰지 않는다.

| 영역 | 1순위 | 과금 단위 | 확인할 곳 |
|---|---|---|---|
| 기획·대본·수정 | Claude(Anthropic API, 기존 `ai` 함수) | 입력·출력 토큰 | 관리자 AI 설정 단가표(`functions/lib/ai/budget.js`) |
| 이미지 | Vertex AI(Gemini 이미지·Imagen) | 이미지 장 수 | [Vertex AI 가격](https://cloud.google.com/vertex-ai/generative-ai/pricing) |
| 영상 클립 | Vertex AI Veo 등(어댑터) | 생성 초 | 같은 가격표 — 단가가 커서 SIGNATURE 등급에만 |
| 음성 | Cloud Text-to-Speech(기존 `voice`) | 글자 수 | Cloud TTS 가격표 |
| 합성 | 브라우저 캔버스(무료) / Cloud Run FFmpeg | vCPU·메모리·초 | Cloud Run 가격표 |
| 저장 | Firebase Storage | GB·월, 내려받기 | Firebase 가격표 |
| YouTube 게시·분석 | YouTube Data API·Analytics API | 일일 할당량(무료) | [할당량 계산](https://developers.google.com/youtube/v3/determine_quota_cost) |
| Instagram 게시·분석 | Instagram Graph API | 계정별 24시간 게시 한도(무료) | [Content Publishing](https://developers.facebook.com/docs/instagram-platform/content-publishing/) |

비용 원칙: 콘텐츠별 비용 추적, 월 예산, API별 사용량, 예상/실제 구분, 수정·재시도 비용 별도, 승인 예산 초과 차단, 추가 유료 작업 승인, 같은 결과 재사용.

## 11. 진행 현황

| 단계 | 상태 |
|---|---|
| PHASE 01 기반 | v4.68 PR 작성. 메뉴(영상 제작 자리 대체)·HOME·CREATE 단계 틀·LIBRARY·PUBLISH/ANALYTICS 연결 전 화면·SETTINGS 예산·`contentProjects` 규칙. 배포 전 |
| PHASE 02 트렌드 | v4.69 PR 249. 서버 함수 `contentCollect`(관리자, 10분 1회)·`contentCollectDaily`(08:20). 출처 아래 표. 같은 기사 건너뜀, 비슷한 제목(낱말 60% 이상 겹침) `dup`, 이미 만든 프로젝트와 50% 이상 겹치면 `made`. 배포 전 — 실제 피드 응답은 배포 후 확인 |
| PHASE 03 AI 기획 | v4.69 PR 249. CREATE 첫 화면 AI 기획 방향 8개·세부 설정, AI 작업 `cs_ideas`(구조화 JSON), 아이디어 카드·상세·평가 8항목, 제작·저장·유사·다른 관점·수정·관심 없음, HOME AI INSIGHTS. 배포 전 — 실제 AI 품질·비용은 배포 후 1~2회 시험으로 확인 |
| PHASE 01~03 배포 | 2026-12-18 22:4x KST. 규칙 → 함수(`contentCollect`·`contentCollectDaily`·`ai`) → 사이트(PR 249 squash 1349039). 배포 직전 AI 서버 대기 45초 문제 발견 → 작업별 대기(`timeoutMs`, cs_ideas 150초)·ai 함수 180초·브라우저 185초로 고쳐 재배포 |
| PHASE 04 AI CREATIVE DIRECTOR | v4.71 PR. FORMAT·STYLE 고도화, `cs_plan`·`cs_scene`, PLAN 작업공간. 미배포 |
| PHASE 04 UX + PHASE 05 VISUAL ENGINE | v4.72 PR 251(v4.71과 한 PR). 메뉴 3개·원클릭 제작·결과 검토·이미지 엔진·자산 보관·비용 원장. 미배포 |
| PHASE 06 MOTION ENGINE | v4.73 PR 251(같은 PR). 서버 렌더러·장면별 방식 자동 결정·비동기 작업·AI 영상 어댑터(꺼짐)·결과 검토 영상 재생. 미배포 |
| PHASE 07 AUDIO ENGINE | v4.74 PR 251(같은 PR). 음성(TTS 어댑터)·발음 사전·음성 길이 동기화·자막 7종·효과음·배경음악(권리 확인 음원만)·믹스·품질 검사. 실제 음성 합성은 미실행(승인 전), 미배포 |
| PHASE 08 AUTO EDITOR | v4.75 PR 251(같은 PR). 결과 검토 안 자동 점검·말로 수정·부분 재생성·수정 비용·버전 비교/복원·최종 승인. AI 다시 쓰기는 기존 cs_scene 재사용(실호출 미실행). 미배포 |
| PHASE 09 PUBLISH | v4.76 PR 251(같은 PR). 게시 준비 화면·게시 글(초안/AI)·썸네일·내려받기 묶음·직접 올린 주소 기록·중복 차단은 실제 동작. YouTube·Instagram API 게시·예약은 어댑터와 모의 테스트까지(계정 연결·검수 전, 실연동 필요). 미배포 |
| PHASE 10 ANALYTICS | v4.77 PR 251(같은 PR). YouTube 성과 수집(공개 통계 + 채널 분석)·직접 입력·콘텐츠별/주제별/스타일별 집계·PARTNERS 유입 전환·HOME 연동. 실제 API 수집은 배포 후 확인 필요, Instagram 인사이트는 어댑터만. 미배포 |
| PHASE 11 AI OPTIMIZATION | v4.78 PR 251(같은 PR). 실제 성과 비교(최소 표본)·조언·저성과 개선 제안·후속편 추천·AI 아이디어 요청에 성과 반영. 계산은 무료, 실제 데이터가 쌓여야 동작(지금은 성과 0건). 미배포 |
| PHASE 12 AUTO PILOT | v4.79 PR 251(같은 PR). 운영 방향 설정·주제 비중 예약·목표/예산 차단·하루 한 건·HOME 작업 칸·기록. 자동은 예약까지(제작은 대표 확인, 게시는 승인 뒤). AI 아이디어 자동 생성·무인 제작은 미연결. 미배포 |

### PHASE 02 출처 (v4.69)

| 소재 유형 | 출처 | 방식 |
|---|---|---|
| 테슬라 뉴스 | 회원 NEWS `teslaNews/feed`(이미 AI 요약·출처 있음), Electrek 테슬라 RSS | 재사용·공개 RSS |
| 자동차 뉴스·해외 이슈 | 구글 뉴스 검색 RSS(한국어·영어) | 공개 RSS, 제목·요약문·링크만 |
| 자동차 기술·전기차·미래 모빌리티·중고차 시장 | 구글 뉴스 검색 RSS(분류별 검색어) | 공개 RSS |
| 계절별 관리 정보 | 구글 뉴스 검색 RSS(달마다 검색어 변경) | 공개 RSS |
| 인기 검색 트렌드 | 구글 트렌드 한국 공개 RSS(자동차 관련 검색어만 남김) | 공개 RSS |
| 인기 영상 | YouTube Data API `videos.list` 인기 차트(대한민국·자동차 분류) | 공식 API, 키(`biz-youtube-key`) 있을 때만 |
| PARTNERS 매물 | 공개 판매 중 차량(이름만) | 자체 DB |
| 자동차 역사·문화·상식·엔터테인먼트 | 수집 대상 아님 | AI 일반 지식 아이디어로 내고 '일반 지식 · 사실 확인 필요'로 구분 |

수집하지 못한 출처는 `appSettings/contentCollect.err`에 남기고 화면에 '못 가져온 출처'로 보인다. 인스타그램 인기 콘텐츠·네이버 검색 트렌드는 공식 API 권한·약관 확인 전이라 넣지 않았다.

### PHASE 03 평가 기준 (1~5, 조회수 예측 아님)
대중성(관심 적은 사람도 흥미) · 호기심(제목·첫 장면만으로 궁금) · 공유 가능성 · 시의성(5=이번 주 이슈) · 지속성 · 차별성 · 제작 효율(5=쉬움) · 브랜드 적합성. 정의 원본은 `functions/lib/ai/tasks.js` `CS.score`.

### 비용 (v4.69)
- 소재 수집: AI 없음. 서버 함수 실행·YouTube 할당량 1단위/회만.
- 아이디어: `cs_ideas` 1회 = 입력 최대 12,000자 + 출력 최대 4,200토큰. 화면이 모델 단가·환율로 '최대 약 N원'을 먼저 보여 주고, 확인해야 실행. 관리자 AI 예산(일·월 한도)에서 차감, `aiUsageLogs`에 기록(task `cs_ideas`). 같은 조건은 6시간 캐시(비용 없음), 결과는 `contentIdeas`에 남아 다시 열어도 비용 없음. 다시 받기·유사·다른 관점은 각각 1회 호출.

### 배포 후 첫 실제 수집 (2026-12-18, 무료)
- 118건(뉴스 97, 매물 21). 118건 모두 매체·게시일·원문 링크 있음. 중복 판정 8건(같은 기사를 여러 매체가 쓴 경우), 제작 표시 0건.
- 출처별: 회원 테슬라 소식 16, 매물 21, 나머지 RSS 각 12, 검색 트렌드 0(원인 미확정: 자동차 검색어가 없었을 수 있음), YouTube 인기 영상 미수집(함수 계정에 `biz-youtube-key` 권한 없음, 선택 설정).
- 광고성 글(견적·가격비교 페이지)이 섞여 v4.71에서 제목 필터 `AD_RE` 추가. 관련 약한 해외 글(법률사무소 소식지)은 아직 남음.
- 실제 Claude 아이디어 생성 2회(신규 1·캐시 1)는 관리자 로그인이 필요해 사용자 실행 대기. 실제 비용·품질은 그 뒤 기록.

### PHASE 04 AI CREATIVE DIRECTOR (v4.71)

**플랫폼 규격** (`FMT`, 공식 문서 확인 2026-12-18. 권장 길이는 PARTNERS 가안)

| 유형 | 비율·크기 | 공식 제한 | 권장(가안) | 함께 만드는 단위 |
|---|---|---|---|---|
| YouTube Shorts | 9:16 1080×1920 | 최대 3분, 세로·정사각형 ([도움말](https://support.google.com/youtube/answer/15424877)) | 30초~1분 | 세로 영상 |
| Instagram Reels | 9:16 1080×1920 | 3초~15분(게시 API) | 15초~1분 | 세로 영상 |
| YouTube 일반 영상 | 16:9 1920×1080 | 계정 상태에 따름 | 5~10분 | 가로 영상 |
| YouTube Thumbnail | 16:9 | 가로 640px 이상, 50MB 이하 ([도움말](https://support.google.com/youtube/answer/72431)) | 1장 | 썸네일 |
| YouTube Community | 1:1 이미지 선택 | - | 글 + 1장 | 커뮤니티 글 |
| Instagram Feed | 4:5 1080×1350 | 4:5~1.91:1, 가로 최대 1440px ([게시 API](https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/media)) | 1장 | 피드 |
| Instagram Carousel | 4:5 1080×1350 | 게시 API 최대 10장(앱은 20장) | 5~8장 | 캐러셀 |
| Instagram Story | 9:16 1080×1920 | 영상 컷 3~60초 | 3~5장 | 스토리 |

**제작 방식** (`VIS`): TYPOGRAPHY·MOTION GRAPHIC·REAL ASSET·CEO RECORDING(무료) · LICENSED ASSET·AI IMAGE·IMAGE ANIMATION(저비용) · AI VIDEO(고비용). 예산 등급별 허용(가안): BASIC 무료 4종, STANDARD +LICENSED·AI IMAGE·IMAGE ANIMATION, PREMIUM +AI VIDEO, SIGNATURE·CUSTOM 전부. 실제 매물·차량 상태는 AI 이미지로 꾸미지 않는다(지시문).

**AI 작업**
- `cs_plan`: 입력 = 아이디어(제목·핵심·Hook·전개·차별점·타깃·확인 사실·메모), 참고 자료(최대 12), 스타일+프리셋, 단위·길이, 허용 제작 방식, 예산 상한, 브랜드 가이드. 출력 = 구조화 JSON(위 스키마). 서버 `check`가 단위·역할·제작 방식(허용 밖 → 첫 허용 방식)·길이(1~600초)·자료 번호를 걸러 낸다. 입력 9,000자·출력 9,000토큰·대기 170초·캐시 24시간. 기존 성과 데이터는 아직 없어 넣지 않는다(PHASE 10 뒤).
- `cs_scene`: 장면·장 하나만 재기획(앞뒤 장면·요청 문구 포함). 출력 900토큰·캐시 6시간. 전체 재생성보다 먼저 쓰도록 편집기 아래에 둔다.
- 둘 다 관리자 AI 예산(`aiUsageLogs` task `cs_plan`·`cs_scene`)에서 차감, 화면이 '최대 약 N원'을 먼저 보여 주고 확인해야 실행. 프로젝트 `cost.actualWon`과 `plan.log`에 기록.

**PLAN 작업공간**: 상단(유형·스타일·단위별 길이·예산 상한(가안)·AI 계획 비용), 단위 탭(개요·세로 영상·캐러셀…), 좌 장면·장 목록(역할·시간·제작 방식·사실 확인 점), 중 정적 미리보기(비율 틀 + 자막·문구, '실제 생성 결과가 아닙니다'), 우 편집(역할·길이·제작 방식·화면 구성·내레이션(초당 글자 수)·자막·전환·음향·프롬프트·사실 확인·참고 자료·이 장면만 재기획), 하단(전체 흐름 막대·준비 상태·필요 리소스·비활성 제작 시작). 개요 탭 = 목표·메시지·Hook·전체 대본·마무리·CTA·음악·사실 확인 체크·참고 자료·AI 기록. AI 없이 '직접 작성'으로 빈 계획을 시작할 수 있다.

**준비 상태 점검**: 영상 길이 합계 = 목표(±1초), 내레이션이 장면 길이보다 긴 장면(초당 7자 초과), 빈 장면, 장 수(최대), 빈 핵심 문구, 남은 사실 확인.

**테스트**: `tests/cs-plan.test.mjs`(규격 묶기, cs_plan·cs_scene 입력·검증, 시간·리소스·준비 상태), `tests/content-sources.test.mjs`(광고 필터 추가), 규칙·AI·업데이트 테스트, PC 1440 화면 검수(예시 미리보기). 실제 AI 계획 품질·비용은 배포 후 사용자 승인으로 1회 시험해 여기에 적는다.

**미확인**: 실제 계획 품질·출력 길이(긴 가로 영상은 9,000토큰 안에 다 들어가지 않을 수 있음 → 장면 수 제한 60), 실제 비용, 내레이션 적정 속도 값(가안), 스타일 프리셋의 실제 연출 반영 정도.

**PHASE 05 연동 계획**: `plan.res`(제작 방식별 개수·초, 내레이션 글자 수, 프롬프트 수)에 모델·서비스 단가표를 곱해 예상·최대 비용과 등급별 구성을 계산한다. 서버 비용 원장에서 승인액을 넘는 호출을 막고, 제작 시작 버튼을 그 승인과 연결한다. PR 246 `voice`(내레이션)·카드뉴스 그리기·매물 세로 영상은 PHASE 06~07에서 이 계획을 입력으로 쓴다.

### PHASE 04 UX + PHASE 05 VISUAL ENGINE (v4.72)

원칙: AI가 만들고 대표는 판단만 한다. 모델·프롬프트·기술 설정은 '상세 편집'(기존 PLAN 작업공간, `?edit=1`)과 설정 아이콘 안에만 둔다.

**흐름**: HOME(검토할 콘텐츠 → 오늘의 추천(제목·대표 이미지·이유 한 줄·예상 비용·제작) → 만드는 중 → 최근 성과) / CREATE 첫 화면(한 줄 요청 + 종류, 또는 추천에서 고르기, 'AI 아이디어 여러 개'·'단계별로 직접') → 비용 확인 1번 → AI 기획(`cs_plan`) → 장면별 출처 배정 → AI 이미지(서버) → 결과 검토(미리보기·다시 만들기·이미지 바꾸기·상세 편집·검토 완료). 진행은 4단계 애니메이션 오버레이.

**제작 방식** (`appSettings/contentStudio.mode`): 수동 제작 / 추천 후 원클릭 제작(기본) / 자동 제작 후 검토 대기(비활성 — 엔진 완성·대표 예산·자동화 승인 뒤). 아이디어 카드의 '이 아이디어로 제작'도 원클릭이면 바로 제작 시작.

**추천 소재(무료, 저장된 데이터만)**: 가격 인하 매물, 7일 안 신규 매물, 60일 넘은 장기 재고, 저장·새 AI 아이디어 상위 3. 최대 6개. 이벤트(`TRIGGERS`): 신규 매물·가격 인하·장기 재고는 추천에 반영, 판매 완료·희소 재고·주요 테슬라 뉴스·계절·반복 문의는 구조만. **자동 유료 생성은 켜지 않는다.**

**이미지 우선순위** (`pickSources`, 무료 먼저): 1 PARTNERS 실제 매물 사진 → 2 보관함(`contentAssets` 재사용) → 3 코드 글자·그래픽 → 4 사용 허가 외부 자료(연결 전 → 그래픽 + '사용 허가 자료 필요') → 5 AI 이미지(유형별 최대 장수 `TYPES.ai`).

| 종류 | 시각 자료 | AI 이미지 최대 |
|---|---|---|
| 신규 매물·가격 인하·장기 재고 | 실제 사진(+가격 그래픽) | 0 |
| 테슬라 뉴스 | 허가 자료(연결 전)·그래픽 | 0 |
| 구매 가이드 | AI 이미지 + 인포그래픽 | 4 |
| 관리법 | 일러스트(AI)·그래픽 | 4 |
| 시세 | 데이터 그래픽 | 0 |
| 브랜드 | 고품질 AI | 6 |
| 판매 후기 | 동의받은 실제 사진(연결 전) | 0 |

**실제 매물 보호**: 매물 콘텐츠는 AI 이미지를 배정하지 않고 'AI 새 이미지' 버튼도 없다. 사진 자체는 바꾸지 않는다(색·휠·옵션·흠집·상태·연식 변경, 없는 매물 사진 생성 금지). AI 이미지 지시문은 글자·로고·번호판 없이, 특정 실제 중고차를 그리지 않게 쓴다. 미리보기에 '실제 매물 사진 / AI 생성 이미지 / 그래픽' 표시. 한글 제목·자막·가격은 코드로 합성(이미지 AI에 글자를 맡기지 않음), PNG 저장은 플랫폼 규격.

**이미지 모델** (Vertex AI, 공식 가격표 확인 2026-12-18, 1024px 1장): `gemini-2.5-flash-image` $0.039(기본, **2027-03-15 종료 예정**) · `gemini-3.1-flash-lite-image` $0.034 · `gemini-3.1-flash-image` $0.067. Imagen 4는 2026-06-30 종료. 설정에서 교체(`imgModel`), 서버 어댑터 `geminiImage`가 공통 인터페이스. 비율 9:16·16:9·4:5·1:1. 상업적 사용 조건 세부는 **미확인**(Google 서비스 약관·생성 AI 면책 조항 확인 필요). SynthID 워터마크 포함.

**서버 `contentVisual`** (`functions/lib/content-visual.js`, 관리자만): 승인액(`approvedWon` ≤ 콘텐츠 1개 최대 = `tiers.signature`) 안에서 장면별 승인 없이 실행, 넘으면 멈춤(`stop: approved`). 하루·월 한도(기본 3,000원·30,000원, 설정이 덮어씀)를 `contentLedger/d{YYYYMMDD}`·`m{YYYYMM}`에 먼저 예약 → 실제 토큰 비용으로 정산(예상·확정 분리), 요청 실패(4xx)는 환불, 장면당 2번까지. `contentJobs/{pid}` 10분 임대로 중복 실행 막고, 끊기면 이어서(이미 된 장면 건너뜀). 같은 모델·프롬프트·비율은 `contentAssets` 키로 재사용(0원). 자동 QC: 비율·해상도, 중복(키), AI 생성 표시, 권리 표시. 흠집·모델 일치·장면 적합·일관성 판정은 하지 않는다(보조일 뿐 사실·상태 보장 아님).

**ASSET LIBRARY** (`contentAssets`, 메뉴 없음): 파일 경로(Storage `content/{pid}/…`), 프로젝트·장면, 출처(`origin` ai), 권리(`rights`), 모델·프롬프트·키, 비용(예상·확정), 날짜, 크기·비율, QC, 재사용 여부. 실제 매물 사진은 복사하지 않고 원본 링크만 씀.

**테스트**: `tests/content-visual.test.mjs`(승인액·하루 한도·재사용·이어서·동시 실행·실패 환불·품질), `tests/cs-plan.test.mjs`(출처 배정·매물 AI 금지), 규칙 11건. PC 1440·모바일 390 예시 미리보기 검수. 실제 이미지 품질·비용은 배포 후 사용자 승인으로 시험.

**미확인·남은 일**: 실제 생성 품질·일관성, 상업 이용 조건, ai-func 계정의 Storage 쓰기 권한(배포 시 확인), 브라우저 PNG 저장용 Storage CORS, 사용 허가 외부 이미지 연결, 영상·음성 합성(PHASE 06~07), 게시(PHASE 09).

### PHASE 06 MOTION ENGINE (v4.73)

원칙: 영상 편집 프로그램이 아니다. 메뉴·설정을 늘리지 않고 기존 원클릭 제작 흐름 끝에 '영상' 단계만 붙는다. 대표는 모델·효과를 고르지 않는다.

**장면별 방식 자동 결정** (`functions/lib/content-motion.js` `decide`·`timeline`, 서버가 최종 판단): 1 같은 조건 장면 영상 재사용(`contentAssets.key`) → 2 모션 그래픽 → 3 사진 영상화(실제 매물 사진·보관함·AI 이미지) → 4 AI 영상(설정에서 켠 경우에만, 유형별 상한: 구매 가이드·관리법 1장면, 브랜드 3장면, 그 외 0). **실제 매물 콘텐츠(매물 연결 또는 신규·가격 인하·장기 재고·후기)는 생성 영상 금지 — 서버가 시작·장면 실행·최종 검사 세 곳에서 막는다.** 승인액·한도가 모자라면 AI 영상 장면은 그래픽·사진으로 대체.

**연출** (`functions/lib/motion-render.js`, 코드로 프레임을 그림): 키네틱 타이포(첫 장면·Hook), 숫자 카운트업, 가격 변경(이전 가격 줄 긋기 → 새 가격), 막대 그래프, 차량 제원 목록, 비교(숫자 2개), CTA·브랜드 인트로/아웃트로, 사진 확대·축소·좌우 패닝(최대 1.12배, 색·형태 필터 없음), 장면 전환(fade·fadeblack·slide·wipe·circleopen). 스타일 10종마다 모션 프리셋(`PRESETS`: 확대 폭·등장 시간·전환·강조색·배경). 한글·가격·숫자는 Pretendard(OFL, `functions/fonts/`)로 코드 합성, 긴 문장은 줄바꿈 → 글자 축소. 안전 영역(가안): 9:16 위 250·아래 440·오른쪽 150px 밖에는 글자를 두지 않는다.

**Remotion 검토 결과**: 도입하지 않음. 서버에 Chromium이 필요해 무겁고(렌더 시간·메모리), 직원 4명 이상 영리 조직은 유료 라이선스. 같은 연출을 캔버스(@napi-rs/canvas) + FFmpeg(ffmpeg-static)로 구현 — v4.66 매물 세로 영상과 같은 방식이라 재사용성이 높고 18초 영상 렌더가 약 12초(4코어 기준).

**규격**: 세로 1080×1920 9:16 30fps, MP4 H.264 yuv420p faststart(가로 1920×1080 구조 포함). Shorts·Reels는 같은 파일. 장면 길이 = 스토리보드 길이(정수 초), 전환은 장면 끝에 덧붙여 겹치므로 전체 길이 = 스토리보드 합계. 음성 길이에 맞춘 재조정은 PHASE 07에서 장면 `dur`만 바꿔 다시 렌더(바뀐 장면만).

**서버 작업 구조**: `contentMotion`(onCall, 관리자: start·status·cancel·retry) → `contentJobs/m_{pid}`에 장면 목록·상태 저장 → 장면마다 트리거 문서 `contentJobs/m_{pid}/scenes/*` 생성 → `contentMotionWork`(Firestore 트리거, 2GiB·2vCPU·540초, 동시에 4)가 장면 하나씩 렌더 → 모두 끝나면 합치기(xfade) → Storage `content/{pid}/m/`. 브라우저와 무관하게 진행, 다시 열면 상태 복원. 장면 임대(9분)로 중복 실행 차단, 끊긴 장면은 상태 조회 때 다시 냄, 2번 실패한 장면만 failed → '실패한 장면만 다시'. 임시 파일은 작업마다 지움. Cloud Run Jobs는 쓰지 않음(장면 단위로 나누면 함수 제한 540초 안에 충분, 별도 배포 파이프라인 불필요). 10분 영상까지.

**AI 영상(Veo 3.1, Vertex AI us-central1, 기본 꺼짐)**: 공식 요금표(확인 2026-12-18, 소리 없이 1초당) Lite $0.03(720p)·$0.05(1080p) / Fast $0.08·$0.10 / Veo 3.1 $0.20. 길이 4·6·8초, 비율 9:16·16:9, 이미지→영상 지원. 모델 ID `veo-3.1-generate-001`은 공식 문서 확인, Lite·Fast ID(`veo-3.1-lite-generate-001`·`veo-3.1-fast-generate-001`)와 리전별 제공, 상업 이용 조건은 **미확인**(켜기 전에 확인). 어댑터 `veoVideo`는 start(작업 이름)·poll 모양 — 다른 영상 API도 같은 모양으로 추가.
- 중복 과금 방지: 원장 예약 → 요청 직전 `calling` 기록 → 외부 작업 이름 `op` 저장 → 조회. 응답 없이 끊기면(작업 이름 없음) **다시 부르지 않고** 장면을 `unknown`으로 멈추고 최대 비용으로 셈. 작업 이름이 있으면 조회만 다시. 거절(4xx)은 환불 후 그래픽 대체.

**비용**: 이미지와 같은 원장(`contentLedger`, 종류별 `img`·`vid` 합계 추가)·하루/월 한도·승인액. 구분: 예상(`est.vidWon`·`est.renderWon`) / 제공자 단가 기준 확정(`spentWon`, `cost.vidWon`) / 렌더 계산 비용(`cost.renderWon`, 실행 시간 × 단가 추정값 — 단가 미확인, 제작비 합계에 넣지 않고 따로 표시). **실제 청구 확인 비용은 자동으로 알 수 없음**(Cloud Billing 내보내기 연결 전) → 미구현.

**ASSET LIBRARY 확장** (`contentAssets`): `kind` clip(장면)·video(완성본), 썸네일, 프로젝트·장면, 제작 방식(`engine`·`motion`·`preset`), 모델·프롬프트, 원본 이미지(`src`), 길이·해상도·비율·fps, 비용·렌더 시간, 권리·AI 여부, QC, 재사용 여부.

**자동 품질 검사**: 전체 디코드(재생 가능·파일 손상), 해상도·fps·코덱, 장면·전체 길이, 0.8초 넘는 검은 화면, 한글 자막 넘침(글자 축소 표시), 가격이 현재 매물 가격과 다른지, 실제 매물 콘텐츠의 생성 영상 포함 여부. 화면 품질·사실성·제원 문구·권리는 대표 검토.

**화면**: 제작 진행 5단계(기획·사진·그래픽·AI 이미지·영상·검토). 결과 검토의 세로 영상 탭에 '전체 영상' 재생, MP4 저장, 영상 다시 만들기(바뀐 장면만), 실패한 장면만 다시, 만들기 취소. **'소리가 없는 영상 — 음성·음악(PHASE 07) 전이라 게시용 완성본이 아님'** 표시. 설정 아이콘 안에 'AI 영상(선택)' 스위치·모델·화질(대표만).

**테스트**: `tests/content-motion.test.mjs`(방식 결정, 매물 금지, 작업 흐름·재사용·실패 장면만 다시·취소, AI 영상 승인액·한도·환불·과금 불확실 시 재호출 안 함, 가격 불일치), `tests/motion-render.test.mjs`(실제 렌더 규격), 규칙 620건. 실제 서버 렌더·Veo 호출은 배포 후 확인.

**PHASE 07·08 연결**: 완성본·장면 클립이 `contentAssets`에 있고 장면 `dur`·`key`가 작업에 남아 있어, 음성 길이로 `dur`을 바꾸면 그 장면만 다시 렌더하고 오디오 트랙을 합치면 된다(`final.audio: false` → true). 장면별 편집(PHASE 08)은 같은 `timeline` 항목을 고쳐 다시 내는 구조.

**미확인·남은 일**: 실제 Cloud Functions 환경에서의 렌더 시간·메모리, ai-func 계정의 Storage 읽기·쓰기와 Firestore 트리거 권한(Eventarc), Veo Lite·Fast 모델 ID·상업 조건, 안전 영역 수치(가안), 실제 청구 금액 대조, 기존 영상 파일 재사용(대표 촬영 영상 올리기), 썸네일 자동 선택.

### PHASE 07 AUDIO ENGINE (v4.74)

**목표**: 대표는 주제와 예산만 고르고 결과를 검토한다. 음성·자막·음악·효과음은 AI가 스타일에 맞춰 정한다. 별도 AUDIO 메뉴는 없고 원클릭 흐름(요청 → 기획 → 이미지 → 영상 → 음향·자막 → 검토) 안에서 돈다.

**구성**: `functions/lib/content-audio.js`(설계·순수 계산·TTS 어댑터) + `motion-render.js`(자막 그리기·음성 다듬기·효과음 합성·믹스·측정) + `content-motion.js`의 음성 단계(`voicing`)와 최종 합성. 작업 큐·임대·원장·자산 보관은 PHASE 05·06 것을 그대로 쓴다. v4.65(PR 246)의 `voice` 함수는 아직 병합 전이라 같은 Google Cloud TTS를 쓰는 어댑터를 엔진 안에 두었다(병합되면 한쪽으로 합친다).

**음성**: Google Cloud Text-to-Speech(`ko-KR-Neural2-A/B/C` 100만 자 $16, `ko-KR-Wavenet-D` $4 · 공식 요금표 2026-12-18). 스타일 10종마다 목소리·말 빠르기·음높이·쉼·강조·분위기 프리셋(`VOICE_PRESETS`), 기본은 AI 자동. 어댑터(`googleTts`)만 바꾸면 다른 음성 서비스로 교체된다. 대표(CEO) 스타일은 합성하지 않고 **본인이 올린 녹음 파일만** 쓴다(동의 체크 필수, 얼굴·음성 복제 없음). 목소리 성별·음색은 들어 보고 확정해야 한다(미확인).

**발음**: 화면 글자(`say`)와 읽는 글자(`spoken()`)를 나눈다. 사전: Tesla, Model 3/Y/S/X, FSD, AWD/RWD, LFP/NCM, kWh/kW, VIN, OTA, SOH, km, % 등. 숫자·가격·연식·거리는 SSML로 강조·쉼을 준다. SSML 태그도 과금 글자 수에 들어가므로(`<mark>` 제외) 예상 비용에 반영한다.

**동기화**: 장면마다 음성 1개 → 끝의 무음 제거 → 실제 길이 측정 → 장면 길이 = 앞 여유 0.25초 + 음성 + 뒤 여유 0.45초(최소 1.5초). 초당 글자 수가 7.5를 넘으면 '말이 빠름' 표시. 음성 길이가 바뀐 장면만 다시 렌더하고(장면 `key`에 음성·자막이 들어감), 같은 문장·같은 목소리는 `key`로 재사용한다.

**자막**: TTS 타임포인트(`<mark>`)가 오면 그 시각, 없으면 글자 수 비율로 나눈다(`sync: mark|ratio` 기록). 음성은 10자 조각으로 만들고 자막 스타일에 맞춰 다시 묶으므로(`regroup`) 자막 스타일을 바꿔도 음성을 다시 만들지 않는다. 스타일 7종 STANDARD·KINETIC·KEYWORD·NUMBER·DOCUMENTARY·VIRAL·NEWS, 콘텐츠 스타일별 자동(`CAP_OF`). 안전 영역 안에 2줄까지, 넘치면 글자를 줄이고 검사에 남긴다. 출력: 화면 자막(번인) + SRT + VTT + 자막 타임라인(`contentAssets` caption의 `segments`).

**음향**: 효과음(whoosh·tick·pop·impact)은 FFmpeg로 직접 합성해 권리 문제가 없다. 스타일별 오프닝·전환·숫자 강조 위치를 `sfxPlan`이 정한다. 배경음악은 **등록된 음원 중 출처와 YouTube·Instagram 사용 가능이 모두 확인된 것만**(`pickMusic`) 쓰고, 없으면 음악 없이 만든다. 인터넷 음원 자동 수집은 없다. 믹스: 음성이 나올 때 음악 자동 줄임(sidechain), 음악 페이드 인·아웃, 음량 -14 LUFS·피크 -1.5dB(가안), 리미터, AAC 48kHz 192k, 영상은 다시 인코딩하지 않음.

**오디오 계획 필드**(프로젝트 `plan.audio`): narrationStyle, voicePreset, captionStyle, captionSegments, musicMood, musicAssetId, soundEffects, audioMix. 화면 글자·읽는 글자는 narration 자산의 `text`·`spoken`. 대표가 고른 값은 프로젝트 `audio {voice, cap, music, vol, sfx}`.

**자산**: `contentAssets.kind`에 narration·music·caption·audioMix·finalVideo 추가. 프로젝트·장면, 모델·설정, 입력 `key`, 길이, 경로, 예상·실제 비용, 출처·권리, 생성 여부, 검사 결과, 재사용 여부를 남긴다.

**비용**: 음성 = 과금 글자 수 × 단가(1분 영상 약 20원 안팎, 화면의 예상 상한은 40원). 이미지·영상과 같은 원장(`contentLedger`의 `tts`)과 하루·월 한도, 승인액 안에서만 호출. 음성 요청 결과가 불확실하면 `unknown`으로 멈추고 자동으로 다시 부르지 않는다. 재사용분은 다시 세지 않는다(`billed`). 음악 라이선스 비용은 등록 때 적는 값(`licenseWon`)으로만 기록한다.

**자동 검사**: 음성 누락 장면, 4초 넘는 무음, 음량 편차, 클리핑 위험, 영상·음성 코덱, 전체 길이, 해상도, 자막 넘침, 음악 권리 정보. 발음·몰입감·분위기·사실 정확성은 대표가 직접 듣고 본다(자동 검사가 품질을 보장하지 않는다).

**화면**: 결과 검토의 영상 칸에 소리 상태 한 줄(음성·자막·배경음악·효과음), SRT·VTT 받기, 접힌 '음성·자막·음악 바꾸기'(목소리·자막·배경음악·음량·효과음 → 이대로 다시 만들기, AI 수정 요청). 대표 스타일은 장면별 '대표 녹음 넣기'. 설정에 '배경음악' 등록(파일·이름·출처·분위기·YouTube/Instagram 사용 가능).

**테스트**: `tests/content-motion.test.mjs` 5·6번(음성 흐름·재사용·자막 스타일 변경·음성 없음·음악 권리·실패/불확실·대표 녹음), `tests/motion-render.test.mjs`. 시험 콘텐츠 4종(상식형·기술 다큐·실제 매물·흥미 Reels)은 **음성 합성 없이** 예상 길이로 장면·자막·효과음·믹스까지 무료로 돌려 확인했다.

**PHASE 08 연결**: 작업의 `tl`(장면별 길이·자막·음성 경로)과 자산(장면 클립·narration·music·caption·audioMix)이 편집 타임라인의 재료다. 장면·음성·자막·음악을 따로 바꾸고 해당 단계만 다시 돌릴 수 있다.

**미확인·남은 일**: 실제 TTS 음성 품질·발음·목소리 성별, Neural2의 타임포인트 지원 여부(안 되면 비율 방식), Text-to-Speech API 사용 설정과 ai-func 권한, 실제 청구액 대조, 서버 환경의 믹스 시간, 플랫폼 권장 음량 값, 배경음악 라이선스(대표가 확보·등록).

### PHASE 08 AUTO EDITOR (v4.75)

**목표**: 대표가 결과물을 보고 말로 고치면 AI가 해당 부분만 다시 만든다. 새 메뉴 없이 결과 검토(CREATE) 안의 'AI 점검·수정' 칸에서 끝난다.

**구성**: `admin/js/cs-edit.js`(순수 계산: `analyze`·`parseEdit`·`applyOps`·`applyAi`·`editCost`·`withVer`·`diff`) + `admin/js/cs-editor.js`(화면). 서버 추가 없음. 문장 새로 쓰기는 PHASE 04의 `cs_scene`, 다시 만들기는 PHASE 06·07의 `contentMotion`(장면 `key`가 같은 장면·같은 문장 음성은 재사용)을 그대로 쓴다.

**자동 점검**(무료 규칙, 조회수 예측 아님): 첫 장면 길이(3초)·글자 수(16자)·질문/숫자 여부, 말 길이, 마무리 장면, 사실 확인 남음, AI 이미지 실패, 음성 없음·배경음악 없음·서버 자동 검사 결과. 단계 확인 필요/개선/참고.

**수정 요청**: 쉼표·줄 단위로 나눠 해석한다. 무료: 글자 바꾸기('A'를 'B'로), N초로, 장면 삭제, 그래픽으로, 자막 모양·자막 빼기, 음악 빼기·크게·작게, 효과음, 목소리 바꾸기·빼기. 유료(AI): 그 밖의 문장 수정(쉽게·강하게·질문으로 등). 확인 창에 작업 목록과 예상 최대 비용(AI 다시 쓰기 + 음성 + 렌더)을 보여 준다.

**버전**: `contentProjects.vers[]`에 수정·되돌리기 직전의 계획·음향 설정을 최근 6개 보관(규칙 변경 없음). 비교는 장면별 말·자막·길이·이미지·삭제/추가와 음향 설정 차이. 되돌려도 지금 상태가 버전으로 남는다. 영상 파일 자체는 다시 만든다(바뀐 장면만).

**최종 검수 승인**: '검토 완료' 때 확인 필요 항목이 남아 있으면 한 번 더 묻고 `approved {at, by, vers}`를 남긴다. 승인 뒤 수정·되돌리기를 하면 승인이 풀리고 검수 대기로 돌아간다. PHASE 09 게시 준비는 승인된 콘텐츠만 받는다.

**테스트**: `tests/cs-edit.test.mjs`. **미확인**: 실제 AI 다시 쓰기 품질·비용(유료 호출 미실행), 말로 하는 요청의 해석 범위(규칙에 없는 표현은 AI 다시 쓰기로 넘어감).

### PHASE 09 PUBLISH (v4.76)

**목표**: 최종 검토를 마친 콘텐츠만 게시한다. 처음에는 사람이 직접 올리고, 계정 연결·검수가 끝나면 같은 화면에서 바로 올리기·예약으로 넘어간다. 새 메뉴 없이 결과 검토의 '게시 준비'(`#/cs/create?id=…&pub=1`)에서 한다.

**실제 동작(연동 불필요)**: 플랫폼별 게시 글 초안(`metaDraft`, 무료)·AI로 쓰기(`cs_meta`, 확인 후 유료)·한도 검사(`checkMeta`), 썸네일 후보(영상 첫 화면 + 장면 이미지), 출처 링크(`linkOf`: `utm_source=플랫폼&utm_medium=content&utm_campaign=cs&utm_content=프로젝트ID`, 매물 콘텐츠는 차량 상세로), 내려받기 묶음(MP4·썸네일·SRT·제목/글/태그 파일), '직접 올렸어요' 기록(주소 검증, 게시 완료 단계로).

**모의 구현(실연동 필요)**: `functions/lib/content-publish.js`의 `youtubeAdapter`(YouTube Data API v3 `videos.insert` 재개 업로드, 기본 비공개)·`instagramAdapter`(Graph API Reels 컨테이너 → 처리 대기 → `media_publish`). 모의 fetch로만 검증했고 `functions/index.js`는 어댑터를 붙이지 않았다. 필요: YouTube는 `youtube.upload` 범위 재동의 + Google OAuth 검수(미검수 앱 업로드는 비공개 잠김), Instagram은 비즈니스/크리에이터 계정 + Facebook 페이지 + 앱 검수(`instagram_content_publish`) + 영상의 공개 주소.

**안전 장치**: ① `approved` 없는 콘텐츠 거절 ② 문서 ID `{pid}_{platform}` + 트랜잭션으로 같은 플랫폼 중복 게시·기록 차단 ③ API 게시는 `appSettings/contentPublish.live === true`(대표만 저장) + 어댑터 연결 + 대표 계정일 때만 ④ 게시 실행은 임대로 한 번만 ⑤ 업로드 시작 뒤 실패·끊김은 `unknown`(확인 필요)으로 멈추고 자동·수동 재요청을 막는다. 사람이 '올라갔어요/안 올라갔어요'로 정리 ⑥ 승인 뒤 수정하면(승인 풀림) 대기·예약 건은 올리지 않는다.

**예약**: 예약 시각(60일 안) 저장과 `tick()`(시각이 된 건 처리, 끊긴 건 확인 필요 처리)까지 구현·테스트. 주기 실행(스케줄러 함수)은 PHASE 12의 `contentTick`이 맡는다.

**데이터**: `contentPublish/{pid}_{platform}` { mode api|manual, state scheduled|queued|posting|posted|failed|unknown|canceled, at, meta, file, thumb, url, extId, note, ver, by }(관리자 읽기, 쓰기는 서버만). 프로젝트 `pub {youtube, instagram, thumb}`(게시 글 초안)·`publish.{platform}`(상태 요약)·`stage` scheduled/published.

**테스트**: `tests/content-publish.test.mjs`(승인 필수, 중복 차단, 자동 게시 꺼짐 기본, 대표만, 예약·취소, 실패/불확실, 어댑터 모의, 게시 글·링크·묶음), 규칙 5건. **미확인**: 실제 업로드·게시 API 동작과 할당량, OAuth 검수, Instagram 영상 공개 주소 방식, AI 게시 글 품질.

### PHASE 10 ANALYTICS (v4.77)

**목표**: 추적한 값만으로 어떤 콘텐츠가 조회·상담에 도움이 됐는지 본다. 새 메뉴 없이 HOME·LIBRARY의 성과 칸과 설정의 '성과 자세히'(`#/cs/analytics`)에 둔다.

**수집**(`functions/lib/content-stats.js`, onCall `contentStats`, 기존 유튜브 분석과 같은 서비스 계정 biz-home): 게시 완료 기록(`contentPublish` state posted)의 주소에서 영상 ID를 찾아 ① YouTube Data API `videos.list`(조회·좋아요·댓글, 기존 `biz-youtube` 키) ② YouTube Analytics `reports`(시청 분·평균 시청 초·공유·구독 증가, 기존 채널 분석 동의)를 받는다. 무료 API이며 화면에서 '성과 새로 받기'를 누를 때만, 6시간 간격으로 돈다(PHASE 12의 주기 작업이 하루 한 번 부른다). 한쪽이 실패해도 받은 쪽은 저장한다.

**원칙**: 받은 값만 저장한다. 받지 못한 지표는 `null`이고 화면은 '연결 전'. 0으로 채우거나 추정하지 않는다. 직접 적은 값은 `src: manual`로 구분해 '직접 입력'이라고 보여 준다.

**Instagram**: `instagramInsights` 어댑터(도달·저장·공유·조회·좋아요·댓글)는 코드와 모의 테스트만 있고 붙이지 않았다(비즈니스 계정·앱 검수 필요). 그 전에는 대표가 앱에서 본 숫자를 '직접 입력'한다. 팔로워 성장·도달률은 연결 뒤에 받는다.

**사업 전환**(`admin/js/cs-stats.js` `convOf`): 기존 `events`(방문·차량 조회·전화/카카오/상담 클릭)·`leads`·`members`의 `src`에서 `campaign === 'cs'`이고 `content === 프로젝트ID`인 기록을 센다. 새 수집 코드나 컬렉션은 없다. 링크를 넣지 않은 게시물은 잡히지 않는다.

**집계**: `rowsOf`(콘텐츠별: 플랫폼 합계·제작비·조회 1회당 제작비·전환·영상 길이·첫 장면 특징), `totals`, `groups`(주제·스타일별 평균 조회·제작비·1,000원당 조회·방문·상담. 조회수를 받은 콘텐츠만 평균에 포함), `byPlatform`, `growth`(최근 7일 증가). PHASE 11이 이 결과를 쓴다.

**데이터**: `contentStats/{pid}_{platform}` { extId, src api|manual, views, likes, comments, shares, saves, reach, watchMin, avgViewSec, subs, hist[{d, views}], at }(관리자 읽기, 쓰기는 서버만). `appSettings/contentStats`(마지막 수집 시각·연결 상태, 서버만 씀).

**테스트**: `tests/content-stats.test.mjs`, 규칙 3건. **미확인**: 실제 API 응답·할당량, biz-home 계정의 Firestore 쓰기 권한, Shorts의 시청 분석 지표 범위, Instagram 인사이트 실연동.

### PHASE 11 AI OPTIMIZATION (v4.78)

**목표**: PHASE 10의 실제 성과를 다음 기획에 되돌린다. 숫자를 예측하지 않고 "지금까지 이랬다"만 말한다.

**비교**(`admin/js/cs-opt.js` `insights`, 무료 계산): 주제별·스타일별 평균 조회, 첫 장면이 질문·숫자로 시작했는지, 영상 길이 구간(20초 이하·21~40·41~60·60초 넘음), 스타일별 1,000원당 조회(예산 대비), 중앙값의 1.5배 이상(상위)·절반 이하(하위) 콘텐츠.

**표본 규칙**: 비교하는 묶음마다 조회수를 받은 콘텐츠가 3개 이상(`MIN`)이고 차이가 15%를 넘을 때만 조언으로 내보낸다. 그 전에는 아무 말도 하지 않는다. 화면에도 "콘텐츠 수가 적으면 우연일 수 있어요"라고 적는다.

**쓰이는 곳**: ① 성과 화면 '다음 콘텐츠에 반영할 점'(`advise`) ② 저성과 콘텐츠 개선 제안(`fixOf`: 첫 장면을 질문·숫자로, 첫 화면 16자 안, 반응 좋은 길이·스타일, 평균 시청이 길이의 35% 미만이면 앞부분 줄이기) → 콘텐츠로 바로 이동해 PHASE 08 수정 요청으로 고친다 ③ HOME 오늘의 추천 맨 앞 '후속편'(`followUps`, 프로젝트 `follow`로 중복 방지, 원래 스타일 유지) ④ AI IDEA ENGINE(`perfBrief` → `cs_ideas`의 `data.perf`, 서버 `csPerf`가 길이·형식을 다시 거른다).

**AI 지시**: 잘 된 주제·스타일·첫 장면 방식·길이를 참고하되 그대로 베끼지 않고, 성과 수치를 조회수 예측이나 보장으로 쓰지 않는다. `perf`가 없으면 기존과 똑같이 기획한다.

**테스트**: `tests/cs-opt.test.mjs`. **미확인**: 실제 성과가 아직 없어 조언·후속 추천은 화면에 나타나지 않는다(게시·수집 뒤 확인). 성과를 넣은 AI 아이디어의 품질(유료 호출 미실행).

### PHASE 12 AUTO PILOT (v4.79)

**목표**: 대표가 방향만 정하면 소재 수집 → 오늘 만들 콘텐츠 예약 → 한 번 눌러 제작 → 검수 → 승인 → 게시 → 성과 수집 → 다음 기획 반영이 끊기지 않게 한다.

**운영 방향**(`appSettings/contentPilot`, 대표만 저장): 켜기·일시 중지, 콘텐츠 방향 글, 한 달 제작 목표(기본 8개), 한 달 예산(기본 20,000원), 콘텐츠 1개 한도(기본 2,000원), 제작 요일(기본 월·수·금), 만들 형식, 주제 비중(실제 매물·구매 가이드·차량 관리법·테슬라 뉴스·브랜드·시세 분석). 숫자는 가안이며 대표가 바꾼다.

**하루 실행**(`createPilot().tick`, 매일 08:20 `contentCollectDaily` 안에서. 새 스케줄러 없음): ① 게시 예약 처리 ② 성과 수집 ③ 예약 조건 확인(켜짐·중지 아님·제작 요일·오늘 작업 없음·월 목표 미달·월 예산 여유) ④ 이번 달 만든 비율이 목표 비중보다 가장 모자란 주제 선택 ⑤ 그 주제의 무료 소재로 작업 1건 예약(`contentPilot/{YYYYMMDD}`, 하루 한 건이라 중복 예약이 생기지 않는다).

**소재 순서**: 실제 매물은 가격 인하 → 이번 주 신규 → 60일 넘은 재고(같은 매물·같은 종류는 다시 쓰지 않음). 그 밖의 주제는 저장한 아이디어 → 받아 둔 아이디어 → (테슬라 뉴스) 최근 3일 수집 기사. 없으면 `needIdea` 작업으로 올려 'AI 아이디어 받기'를 안내한다.

**사람이 하는 일**: HOME '자동 운영'에서 `제작`(프로젝트 생성 → 제작 화면에서 예상 비용 확인 뒤 시작) 또는 `건너뛰기`. 게시는 PHASE 09 그대로 검수·승인 뒤에만. 실제 매물 콘텐츠의 AI 이미지·영상 금지 규칙은 그대로 적용된다.

**하지 않는 것(이 버전)**: 대표 확인 없는 유료 제작, AI 아이디어 자동 생성(`ideas` 어댑터 자리만 있고 연결하지 않음, `autoIdeas` 기본 꺼짐), 승인 없는 게시. 완전 무인 운영은 실제 비용·품질을 확인하고 대표가 승인한 뒤에 연다.

**테스트**: `tests/content-pilot.test.mjs`(방향 정리, 주제 비중, 예약 조건, 무료 소재, 하루 한 건, 제작·건너뛰기 처리, 기록, 유료 호출 없음), 보안 규칙 5건. **미확인**: 운영 서버에서의 실제 예약 실행(`ai-func` 계정의 Firestore 쓰기), 예약 실행 시간 안에 게시·성과 수집까지 끝나는지.

### 통합 검증 (v4.79, 2026-12-19)
한 흐름 테스트 `tests/cs-flow.test.mjs`(서버 모듈 6개 + 화면 계산 4개를 한 모의 저장소에 연결). AI 응답·이미지·음성·렌더·YouTube 응답은 모두 모의이며 외부·유료 호출은 0건이다.

| 확인 항목 | 결과 | 방법 |
|---|---|---|
| 소재 수집 → 아이디어 → 예약 → 기획 → 이미지 → 영상·음성 → 수정 → 승인 → 게시 기록 → 성과 → 다음 기획 | 통과(모의) | cs-flow |
| 중복 과금 방지(같은 조건 재사용), 예산 초과 차단(승인액·하루 한도) | 통과 | cs-flow, content-visual, content-motion |
| 실패 단계 재시도(실패 장면만), 부분 재생성(바뀐 장면만), 버전 보관 | 통과 | cs-flow, content-motion, cs-edit |
| 작업 중 브라우저 종료 | 서버 작업은 계속되고 다시 열면 상태를 읽어 이어감(모의 대기열로 확인) | cs-flow. 실제 운영 검증 필요 |
| 프로젝트 자동 저장·복원 | 단계마다 `contentProjects`에 저장, 수정 전 버전 6개 보관 | cs-flow, 예시 화면 |
| 중복 게시 방지, 승인 전 게시 차단, 자동 게시 기본 꺼짐 | 통과 | cs-flow, content-publish |
| 관리자 권한·Firebase 보안 규칙 | 633건 통과(에뮬레이터) | rules.test |
| 기존 기능 회귀 | CONTENT STUDIO 13개 + 기존 17개 테스트 통과. `page-loading`(4건)은 이 작업 전부터 실패, `ai-server`·`pay-server`는 함수 에뮬레이터가 필요해 클라우드에서 실행하지 못함(세 파일 모두 이 PR에서 바꾸지 않음) | tests/*.test.mjs |
| PC 1440·모바일 390 화면 | CONTENT STUDIO 13개 화면 오류 없음(예시 미리보기) | 화면 캡처 |

**실제 운영 검증 필요**: Cloud Functions에서의 렌더·믹스 시간, 서비스 계정 권한(Storage·Eventarc·Firestore), 실제 AI 이미지·음성·기획 품질과 비용, YouTube·Instagram 실제 게시와 성과 수집.

### 운영 배포와 첫 실제 제작 (2026-12-19)
PR 251(v4.71~v4.79)을 운영에 배포했다(보안 규칙 → 함수 9개 → 사이트, Text-to-Speech API 사용 설정). 서버 계정 `ai-func`에 Eventarc 수신 권한과 기본 버킷 쓰기 권한을 대표 승인 뒤 추가했다.

| 단계 | 결과 | 실제 비용(예상) | 시간 |
|---|---|---|---|
| 아이디어 받기 1회 | 성공 | 약 59원(70원) | 25초 |
| 아이디어 받기 2회 | 성공. 받을 때마다 앞서 받은 것을 빼고 새로 만들기 때문에 다시 과금됨 | 약 60원(70원) | 27초 |
| 기획(자율주행 레벨 정리, 인포그래픽, 58초 8장면) | 성공. 대사 긴 장면 4개 경고, 사실 확인 11건 대기 | 약 57원(129원) | 28초 |
| 음성 | 성공 | 31원 | |
| 영상 합성 | 실패. 함수 한 개가 장면 9개를 동시에 처리해 메모리 2GB 초과 | 0원 | |

합계 약 208원(승인 1,500원). 수정은 v4.81(`contentMotionWork` 한 번에 한 장면)이며 배포 뒤 같은 프로젝트를 '다시 만들기'로 이어 간다. **아직 확인하지 못한 것**: 완성 영상 품질, 부분 수정, 실제 AI 이미지, 실제 게시·성과 수집.

v4.80 이후의 영상 연출 개선은 `docs/CINEMA_ENGINE.md`에 적는다.

### 첫 완성 영상 결과와 수정 (v4.83, 2026-12-19)
v4.82 배포 뒤 같은 프로젝트를 '실패한 장면만 다시'로 재시도해 완성했다(장면 8개 약 1분, 합성 약 2분, 추가 비용 0원, 1080×1920 30fps H.264 + AAC, 자막 40줄, 효과음 8개, 배경음악 없음). 1차 테스트 합계 약 208원.

**품질 판정: 게시 수준 아님.** 계획 58초 → 81.5초(말이 길어 장면이 늘어남), 화면이 대부분 어두운 배경 + 흰 글자, 기획 메모성 문구가 화면에 노출, 10초 넘게 같은 글자, 작은 자막. v4.83에서 단계 화면·화면 글 정리·자막 크기·기획 규칙(말 길이, sub 형식)으로 고쳤다. **미검증**: 새 규칙으로 만든 기획의 실제 결과, 부분 수정(예상 10원 표시로 미실행), 소리 품질(사람 청취 필요).

### 영상 편집: 촬영한 영상 AI 편집 (v5.2, 2026-12-19)

**목표**: 대표가 직접 찍은 영상(차량 소개·설명)을 올리면 자막·불필요한 구간 자르기·핵심 문구를 AI가 제안하고, 대표는 확인만 한다. CONTENT STUDIO 하위 메뉴 '영상 편집'(`#/cs/cut`, 사용자 결정 2026-12-19: 메뉴 HOME·CREATE·영상 편집·LIBRARY)에서 시작하고, 프로젝트(`contentProjects.kind = 'cut'`)는 LIBRARY에 같이 보인다. 화면은 한 화면(왼쪽 미리 보기, 오른쪽 줄 목록만 안에서 스크롤).

**흐름**: 올리기(브라우저 → Storage `content/{pid}/raw/src.{mp4|mov|m4v|webm}`, 30분·8GB까지, 이어 올리기) → `contentCut` start(승인액 확인) → `contentCutWork`(트리거 `contentJobs/c_{pid}/cuts/*`)가 원본을 내려받지 않고 Storage 주소에서 바로 읽어 소리 추출(FLAC 16kHz, `cut/audio.flac`에 보관)·무음 찾기 → 55초 조각으로 Google Speech-to-Text V2 받아 적기(380초마다 끊고 이어서) → 자막 단위(`unitsOf`: 쉼 0.45초·26자·4.5초·문장 끝, 군말 분리) → 브라우저가 `cs_cut`(Claude, 150줄씩)으로 편집안(뺄 줄·자막 다듬기·핵심 문구·제목) → 대표가 줄마다 남김/뺌·자막·문구 수정(프로젝트 `cut.units`·`cut.texts`·`cut.opt`에 자동 저장) → `contentCut` render.

**편집본 만들기(긴 고화질 영상)**: `render` 작업이 편집본을 조각으로 나눈다(`partsOf`·`partSecOf`: 1080p30 120초, 4K30 30초, 4K60 15초, HDR은 1/3, 최소 8초, 최대 400조각). 조각마다 트리거 문서를 내어 여러 인스턴스(16GiB·4vCPU, 동시에 6)가 동시에 처리: 원본의 해당 지점부터 읽기 → 남길 구간만 선택 → 크기 맞춤 → ASS 자막 → H.264(CRF 20, 최대 전송률 10~45Mbps) → `cut/p/`에 저장. 조각의 프레임 수를 정확히 맞춰 이어도 소리와 어긋나지 않는다. 실패한 조각은 한 번 다시. 모두 끝나면 `join`이 소리(구간 선택 + 음량 -14 LUFS, 한 번에)를 만들고 조각을 다시 인코딩 없이 이어 `content/{pid}/cut/final-*.mp4`(faststart)로 올린 뒤 조각을 지운다. 결과는 원본 비율·해상도(최대 4K)·프레임 수(24~60).

**보관(사용자 결정 2026-12-19)**: 완성본은 대표 PC에 저장하고 서버에 쌓아 두지 않는다. 편집본은 내려받기 이름(Content-Disposition)을 붙여 올리고 `contentAssets`에 등록하지 않는다. 'PC에 저장' 뒤 '서버 파일 지우기'(`contentCut` clean)로 원본·소리·편집본을 바로 지우거나, 마지막 작업 7일 뒤 `contentCollectDaily`가 `sweep`으로 지운다. 편집 기록(`cut.units` 등)은 남고 다시 편집하려면 다시 올린다.

**재사용**: 비용 원장·하루/월 한도(`ledgerOf`, 종류 `stt`), Pretendard 글꼴, ffmpeg-static, 작업 문서·임대 방식, `ai` 함수의 작업 구조·예산·기록, 대기 표시(`cs-prog.js`). 자막은 영상 위에 직접 입히므로(libass) 기존 장면 렌더러를 거치지 않는다.

**신뢰 규칙**: 화면은 자르고 크기만 맞춘다(색·형태 필터, AI 생성 없음. HDR 촬영본만 일반 색 범위로 변환). 차량 상태 낱말(`PROTECT_RE`: 사고·흠집·수리·교환·누유 등)이 든 줄은 잠겨서 뺄 수 없고, 서버 `checkRanges`가 그 구간의 90% 이상이 남았는지 다시 본다. AI 편집안 검사: 잠긴 줄 빼기 무시, 절반 넘게 빼라는 답 버림, 자막 숫자가 원문과 다르면 원문, 핵심 문구 숫자는 말한 내용·연결 매물의 확인된 값만, 과장 낱말 제외.

**비용**: 받아 적기 1분당 $0.024(Speech-to-Text V2 표준, 데이터 로깅 없음. 공식 요금표 확인 2026-12-19) → 1분 약 35원. AI 편집안은 관리자 AI 예산(5분 영상 기준 최대 수십 원, 화면에 예상액 표시). 자르기·자막 입히기는 제작 한도에서 차감하지 않는다. 다만 서버 계산 비용이 든다(16GiB·4vCPU 1초 약 0.2원 추정 → 10분 4K 영상 수백 원, 미확인·화면 비용에 미포함). 받아 적기 요청 뒤 응답이 끊기면 `unknown`으로 멈추고 다시 부르지 않는다.

**테스트**: `tests/content-cut.test.mjs`(단위·구간·보호·시각 변환·화면과 서버 계산 대조·AI 검사·작업 흐름·환불·불확실 과금·한도), 실제 FFmpeg로 시험 영상 자르기·한글 자막 확인, 저장 규칙 6건, 로컬 HTTP(Range) 원본으로 조각 → 잇기 실제 실행(60프레임 유지, 길이 일치).

**미확인·남은 일**: 실제 받아 적기 정확도와 낱말 시각(모델 `chirp_2`·리전 `us-central1` 가안, 낱말 시각이 없으면 비율로 나눔), Speech-to-Text API 사용 설정과 `ai-func` 권한, 실제 4K·HEVC 원본의 조각 처리 시간(조각당 540초 제한, 시험 영상 4K30은 4코어에서 실시간 정도), 16GiB·4vCPU 인스턴스 6개 할당량, 30분 4K 편집본을 잇는 단계의 메모리(임시 폴더 = 메모리), 아이폰 HEVC·HDR 원본, 브라우저에서 HEVC 원본 미리 보기, 낱말 단위 자르기(지금은 줄 단위 + 군말), 배경음악·효과음(기존 믹스 연결), 게시 준비 화면 연결.

