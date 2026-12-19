# PARTNERS CONTENT STUDIO — SNS 통합 운영 설계

기존 CONTENT STUDIO(`docs/CONTENT_STUDIO.md`)를 YouTube·Instagram 연동 기반 제작·게시·성과·매출 전환 시스템으로 넓힌다. 새로 만들기보다 기존 엔진(아이디어·기획·이미지·영상·음성·편집·게시 기록·성과·자동 운영)을 재사용한다. Instagram AI 자동 운영(PARTNERS — TESLA LIFE)은 이 설계의 한 부분(§9)이다.

## 1. 확인한 공식 사양 (2026-12-19)

| 항목 | 확인 내용 | 출처 |
|---|---|---|
| YouTube 업로드 | `videos.insert` 범위 `youtube.upload`(또는 youtube·force-ssl). 업로드 전용 할당 기본 하루 100회·분당 100회, 다른 호출은 하루 10,000단위 | [videos.insert](https://developers.google.com/youtube/data/reference/rest/v3/videos/insert), [할당·감사](https://developers.google.com/youtube/data/guides/quota_and_compliance_audits) |
| YouTube 비검증 프로젝트 | 현재 문서는 비검증 프로젝트 업로드도 비공개로 잠기지 않는다고 적음. 할당 증설만 감사 필요 | 위 할당·감사 문서 |
| Google OAuth | 테스트 모드 앱의 갱신 토큰은 보통 7일 만료 → 운영 전 앱 게시(프로덕션) 필요. `youtube.upload`는 민감 범위라 Google 앱 확인 요구 가능 | [OAuth 만료](https://developers.google.com/identity/protocols/oauth2#expiration) |
| Instagram 로그인 | `www.instagram.com/oauth/authorize` → `api.instagram.com/oauth/access_token`(단기 1시간) → `graph.instagram.com/access_token`(장기 60일) → `refresh_access_token`(24시간 뒤, 만료 전). 프로페셔널 계정만 | [Business Login](https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/business-login) |
| Instagram 권한 | `instagram_business_basic`, `instagram_business_content_publish`, `instagram_business_manage_insights`(+댓글·메시지는 쓰지 않음) | 위 문서, [Insights](https://developers.facebook.com/documentation/instagram-platform/insights) |
| Instagram 접근 수준 | 직접 소유·관리하는 계정을 앱 대시보드에 추가하면 Standard Access로 충분, 남의 계정을 다룰 때만 Advanced Access(앱 검수) | 위 문서 |
| Instagram 성과 | 데이터 없으면 0이 아니라 빈 값, 팔로워 100명 미만은 일부 지표 없음, 계정 지표 90일 보관 | Insights 문서 |

**미확인(구현 단계에서 재확인)**: Instagram 미디어 지표 이름 전체 목록(PHASE 03), 게시 API의 AI 표시(AI info) 지원 여부(PHASE 06), 앱 개발 모드에서 실제 게시 가능 여부, Shorts 판정 방식(세로·길이 기준).

## 2. 계정 구조 (PHASE 01 구현)

- **자리(slot)** 단위: `youtube_main` 대표 채널(매형 기존 채널만 허용) · `instagram_test` 개발자 테스트 · `instagram_main` 사업용(준비되면). 자리는 코드 한 줄로 늘린다.
- 관리자 로그인(Firebase)과 SNS 인증 계정은 별개. `by`(연결한 관리자)와 `extId`(SNS 계정)를 따로 기록.
- 연결 권한: 대표 = 모든 자리, 개발자 = 테스트 자리만, 직원 = 보기만.
- 계정 교체(다른 extId): 예전 계정 이력(`history`)을 남기고 `gen` 증가, 그 플랫폼의 예약·대기 게시를 `held`(멈춤 · 다시 승인)로 바꾼다. 해제도 같다.
- 테스트 계정: `autoPost` 항상 false. 게시마다 별도 명시 승인(PHASE 06).
- 같은 SNS 계정을 두 자리에 연결 불가.

## 3. 메뉴 (v5.130)

HOME · AI CREATE · 영상 편집 · LIBRARY · **CHANNEL** · PUBLISH · ANALYTICS. 설정(톱니바퀴) 안: SETTINGS, 채널 연결(`#/cs/channels`), AI 설정, 장면 스튜디오, 매물 세로 영상.

| 메뉴 | 맡는 일 (중복 금지) |
|---|---|
| LIBRARY | PARTNERS에서 만든 원본·자산 |
| **CHANNEL** (`#/cs/channel?p=youtube|instagram`) | 실제 SNS 계정과 이미 올라간 게시물: 영상·댓글·재생목록·브랜딩·진단 |
| PUBLISH | 새 게시·예약 |
| ANALYTICS | 성과·전환 분석 |
| 설정 › 채널 연결 | 계정 연결·권한(PHASE 01). CHANNEL은 연결 안 됐으면 이리로 안내 |

## 4. 데이터

| 컬렉션 | 내용 | 접근 |
|---|---|---|
| `snsAccounts/{slot}` | platform, role, label, extId, name, handle, avatar, type, followers, media, scopes, stage(read·publish), state(connected·reauth·limited·error·disconnected), err, tokenExp, connectedAt, lastSync, by, autoPost, gen, history[] | 관리자 읽기, 서버만 씀 |
| `snsTokens/{slot}` | AES-256-GCM 암호문 box, extId, exp | 서버 전용 |
| `snsMedia/{slot}__{videoId}` | 동기화한 영상: kind, title, desc, tags, thumb, privacy, publishedAt, sec, views·likes·comments, carId(매물 연결), h(변경 감지) | 관리자 읽기, 서버만 씀 |
| `snsComments/{slot}__{commentId}` | 댓글 수신함: videoId, author, text, at, replied, cat, prio, state(open·done·ignored·spam), catBy | 관리자 읽기, 서버만 씀 |
| `snsDays/{slot}__{YYYYMMDD}` | 일별 스냅숏: followers, views, media, watchMin(연동 전 null) — PC HOME도 읽음 | 관리자 읽기, 서버만 씀 |
| `snsAuth/{sha(state)}` | 일회용 승인 시도(10분, PKCE verifier) | 서버 전용 |
| `contentPublish/{pid}_{platform}` | 기존 + state `held`, (PHASE 06) `acct` 자리 | 기존과 같음 |

비밀(Secret Manager, 서버 계정 biz-home): `biz-sns-crypt-key`(토큰 암호화 키, 비어 있으면 서버가 처음 한 번 생성), `biz-instagram-app-key`(앱 ID·시크릿 JSON, 관리자 화면에서 등록), 기존 `biz-youtube-client-key`·`biz-youtube-oauth-key`(대표 채널 재승인 시 새 갱신 토큰으로 이어 씀 → 업무앱 통계 유지).

서버 함수: `snsAuth`(onCall: start·disconnect·check·setup·appKey), `snsOAuthCallback`(공개 콜백 `https://asia-northeast3-partners-8333e.cloudfunctions.net/snsOAuthCallback`), `snsDaily`(매일 06:10 상태 확인·Instagram 토큰 미리 연장).

오류 처리: 401·invalid_grant·IG 190 → `reauth`(다시 승인), 할당·429·IG 4/17/32/613 → `limited`, 403 → 권한 부족, 그 외 `error`. 토큰·원문 응답은 로그·화면·DB 평문에 남기지 않는다.

## 5. 단계 (PHASE)

| PHASE | 내용 | 재사용 | 상태 |
|---|---|---|---|
| 01 계정 연결·인증 | 위 §2·§4, 채널 연결 화면, 메뉴 승격 | youtube-oauth.js, secrets.js | **v5.100 구현** |
| 02 YouTube 동기화·CHANNEL | §5-1 02-A~F | content-stats.js, business-home.js | **02-A·B(읽기)·C(수신함) v5.130 구현** |
| 03 Instagram 동기화·CHANNEL | 프로필·게시물·Reels·인사이트, 댓글·AI 초안, 최근 12개 피드 미리보기·새 게시물 적용 시뮬레이션, 색감·차종·구도·소재 중복, 브랜드 일관성. instagram_test 자동 게시 항상 OFF, 테스트 계정 개인 데이터 접근 범위 점검(basic·insights만, 메시지·댓글 관리 권한 요청 안 함) | content-stats.js `instagramInsights` 모의 어댑터 | 예정 (Meta 설정 후) |
| 04 HOME 개편 | 운영 현황만(매출·계약 금액 금지): 구독자·조회수, 팔로워·도달, 채널별 추이, 미답변 댓글, 확인 필요 문의, 예약·제작 현황, 인기 콘텐츠, AI 추천 소재, 연결 오류. 좌측 메뉴와 겹치는 바로가기 제거 | snsAccounts·snsDays·snsComments 읽기 (PC HOME 스레드 v5.150과 같은 문서) | 예정 |
| 05 채널별 파생본 | 원본 프로젝트 1개 → YouTube 일반·Shorts·Reels·피드·카드뉴스. 화면비·자막 안전영역·CTA·제목·해시태그. 생성 결과 재사용(원장 해시) | cs-plan, content-visual/motion, cs-pub metaOf | 예정 |
| 06 게시·예약 | 복수 채널 선택, 채널별 미리보기·수정, 즉시·예약·취소, 캘린더, 상태 6종, 실패 채널만 재시도, 대표 승인 기본, 미지원 = 수동 업로드 묶음. 실제 어댑터 연결(YouTube 재개 업로드, IG 컨테이너→publish) | content-publish.js(모의 어댑터 완성) | 예정 · **실게시 전 승인** |
| 07 매출 전환 추적 | 조회 → 유입 → 매물 조회 → 상담 → 방문 예약 → 계약 → 오너. UTM(`utm_campaign=cs&utm_content=프로젝트ID`) + 채널별 클릭 가능한 링크 위치(YouTube 설명·고정 댓글, IG 프로필 링크·스토리 링크). 추적 불가 = 미확인. 제작비·상담당·계약당 비용 | track.js, cs-stats convOf, 데이터 분석·판매 관리 | 예정 |
| 08 AI 성과 추천 | 상담·계약 기여 우선, 조회수 보조. 최소 표본 3 | cs-opt.js, contentPilot | 예정 |

### 5-1. PHASE 02 YouTube 세부 (사용자 보완 2026-12-19)

| 단계 | 내용 | 상태 |
|---|---|---|
| 02-A 동기화 | 채널 지표 + 업로드 영상 전체(최대 1,000개), 바뀐 영상만 씀(증분), 일별 스냅숏 `snsDays`, 매일 06:10 자동 + '지금 불러오기' | **v5.130** |
| 02-B 기존 영상 관리 | 일반·Shorts·라이브 구분(API에 Shorts 표시 없음: 3분 이하 + 소유자 화면비 세로 = Shorts, 화면비 모르면 'Shorts(추정)'), 검색·종류·정렬, 관련 매물 연결(PARTNERS 기록). **다음**: 제목·설명·태그·공개 상태 수정, 맞춤 썸네일, AI 개선 제안, 변경 전후 비교·승인, 수정 전 원본 보관 | 읽기·매물 연결 v5.130 |
| 02-C 댓글 | 통합 수신함, 미답변 우선, 구매·가격·차량 질문·일반·불만·스팸 후보 규칙 분류(무료), 채널 답글 여부, 처리 상태·분류 수정. **다음**: 구매 문의 우선 알림, 매물 DB 검색 + AI 답변 초안, 대표 확인 후 답글 등록(`comments.insert`, youtube.force-ssl), AI 자동 답글 기본 OFF. 댓글 본문은 신뢰하지 않는 입력(지시로 쓰지 않음, 화면은 글자로만) | 수신함 v5.130 |
| 02-D 재생목록 | 조회·생성·수정·영상 추가/제외, 차종·주제별 AI 분류 제안, 기존 재생목록 유지 | 예정 |
| 02-E 브랜딩 | 채널 정보·배너·키워드 조회(동기화 때 `brand` 저장), 소개·키워드 수정(`channels.update`), AI 배너 제작(`channelBanners.insert`). 프로필 사진 변경은 API 미지원 → YouTube Studio 링크 | 조회 v5.130 |
| 02-F AI 채널 진단 | 인기 영상·주제, 구독 기여 영상, 차종별 관심, 시청 유지·이탈(Analytics `audienceRetention` 영상별), 댓글 반복 질문, 후속·재활용 후보, 제목·썸네일 제안. 제공되지 않는 통계는 추정하지 않음. 결과 → AI CREATE 추천 | 예정 |

쓰기 작업(영상 수정·답글·재생목록·채널 정보)은 `manage` 권한 단계(youtube.force-ssl)를 따로 받고, 대표 승인 전에는 실행하지 않는다.

### 5-2. YouTube AI 자동 운영 YT-1~YT-7

| 단계 | 내용 | 재사용 |
|---|---|---|
| YT-1 기존 채널·콘텐츠 분석 | 02-F 진단 결과 | snsMedia, Analytics |
| YT-2 소재 수집·선정 | 뉴스·매물·점검 리포트·댓글 반복 질문·진단 추천 | content-sources, teslaNews, cs_ideas |
| YT-3 일반 영상 기획·제작 | 구매 가이드·실매물 리뷰·모델 비교·대표 검수 리포트·기능 정보 | cs_plan, contentVisual/Motion, 영상 편집(대표 촬영) |
| YT-4 Shorts 자동 제작 | 일반 영상·IG Reels·CINEMATIC에서 파생(9:16, 자막 안전영역) | PHASE 05 파생본 |
| YT-5 기존 원본 재활용 | 원본 파일이 확보된 영상만 재편집(YouTube에서 내려받지 않음) | 영상 편집(cut) |
| YT-6 썸네일·제목·설명·예약 | 대표 승인 후 게시 | content-publish |
| YT-7 성과·후속 추천 | 상담·계약 기여 우선, 조회수 보조 | cs-opt, PHASE 07 |

대표 직접 촬영 영상과 AI 제작물이 공존하고, 기존 채널의 전문성·신뢰 톤을 유지한다.

## 6. 안전 원칙

- 실제 SNS 게시·외부 공개는 사용자 승인 전 실행 금지. 기본값 대표 승인 후 게시. 긴급 전체 게시 중지(§9).
- 운영 화면 가상 통계 금지. 미연결 = 연결 버튼, 미수집 = '수집 전', 실제 0만 0.
- 실제 매물 정보만 사용, 확인 안 된 차량 정보 생성 금지(기존 서버 규칙: 매물 콘텐츠 AI 이미지·영상 금지 유지).

## 7. 비용 (SNS API)

YouTube Data·Analytics, Instagram Graph API 호출은 무료(할당 안). 동기화는 하루 1회 + 화면에서 누를 때만. Secret Manager 비밀 2개 추가(무료 한도 6개 활성 버전 공유, 넘으면 개당 약 US$0.06/월). Functions 실행은 기존 사용량과 합산(소량).

## 8. 사용자가 직접 할 설정

`SETUP.md` › SNS 채널 연결 참고. 요약: Google OAuth 클라이언트에 새 리디렉션 URI 추가·앱 게시 상태 확인, Secret Manager 비밀 2개 만들기와 biz-home 권한, Meta 앱 만들기(Instagram 제품, 리디렉션 URI, 테스트 계정 역할 추가), 관리자 화면에서 Instagram 앱 ID·시크릿 등록.

## 9. Instagram AI 자동 운영 — PARTNERS · TESLA LIFE (사용자 사양 2026-12-19)

목표: 대표가 따로 만들지 않아도 AI가 기획 → 형식 선택 → 제작 → 캡션 → 품질 검수 → 예약 → 성과 분석 → 다음 기획 반영. 일 최대 1개, 월 예산·초과 자동 중지. 기존 contentPilot(매일 08:20 소재 수집·작업 제안)·아이디어·기획·이미지·영상·렌더·뉴스 수집(teslaNews)·매물 DB·점검 리포트를 재사용한다.

**초기 비율**(성과에 따라 PHASE 08이 조정): TESLA LIFE 30 · CINEMATIC 20 · TESLA GUIDE 20 · IN STOCK 15 · TESLA NOW 10 · PARTNERS 5.

| 단계 | 내용 | 재사용·새로 만들 것 |
|---|---|---|
| IG-1 운영 설정 | 설정 안 '자동 운영': 계정별 자동 게시 승인(테스트 계정 불가), 비율, 하루 최대 1개, 월 예산, **긴급 전체 게시 중지** 스위치(모든 대기·예약 held) | contentPilot 설정 확장, snsAccounts.autoPost |
| IG-2 형식·템플릿 | 릴스(9:16)·피드(4:5)·캐러셀 전용 템플릿, 블랙/화이트/실버·영화적 조명·절제된 타이포, 로고·광고 문구 과다 금지 | cinema.js look 프리셋, 카드뉴스(promo-maker) |
| IG-3 중복 방지·그리드 | 최근 12개 게시물 색·소재·차종·구도 분석(이미지 AI 1회/게시물, 결과 저장 재사용), 프로필 3열 그리드 미리보기 | PHASE 03 미디어 목록 |
| IG-4 매물·사실 안전 | 게시 직전 판매 상태·가격 재확인(바뀌면 held), 실매물 외관·옵션 왜곡 금지, AI 연출 이미지는 실매물과 분리 표기, 출처 불명 뉴스 보류, 허위 후기·출고 사례 금지, 권리 확인 음악만 | content-publish run() 전 검사, 기존 rights 규칙 |
| IG-5 매일 자동 흐름 | 소재 → 기획 → 형식 → 제작 → 캡션·해시태그 → 품질 검수(cs-quality) → 예약. 실패 단계만 재시도, 같은 소재 반복 방지 | contentPilot unattended 모드(지금은 '제안'만) |
| IG-6 HOME 요약 | 제작 중·예약·게시 완료·오류, 조회·도달·저장·공유·팔로워 증감만. 매출·계약 금액은 HOME 제외 | PHASE 04와 함께 |
| IG-7 최적화 | 성과로 비율·형식 조정, YouTube 재가공·IG 독립 기획 둘 다 | cs-opt.js |

### 예상 AI 비용 (Instagram, 하루 1개 = 월 30개)

단가: 글 AI(아이디어·기획·캡션) 실측 약 60원/회, 이미지 gemini-3.1-flash-image $0.067 ≈ 97원/장, Veo 3.1 $0.20/초(소리 없음, 공식 요금표 2026-12-18), 환율 약 1,450원/$ 가정.

| 형식(월 개수) | 1개 예상 | 월 |
|---|---|---|
| TESLA LIFE (9) AI 연출 사진 4장 + 글 | 약 500원 | 약 4,500원 |
| CINEMATIC (6) AI 영상 15초 + 글·음악 | 약 4,500원 | 약 27,000원 |
| TESLA GUIDE (6) 카드뉴스 + 이미지 1장 | 약 250원 | 약 1,500원 |
| IN STOCK (4~5) 실사진·글만 | 약 100원 | 약 500원 |
| TESLA NOW (3) 검증 뉴스·글만 | 약 100원 | 약 300원 |
| PARTNERS (1~2) 실사진·글만 | 약 100원 | 약 200원 |
| 중복 분석·주간 성과 분석 | - | 약 2,000원 |
| **합계** | | **약 36,000원/월** (AI 영상 없이 CINEMATIC을 실사진 렌더로 하면 약 10,000원) |

AI 영상 CINEMATIC을 하려면 월 한도 변경이 필요하다. **결정(2026-12-19)**: AI 영상으로 만들고 월 한도 50,000원(하루 한도는 그대로 3,000원 — 영상 1편이 넘으면 그날 확인 요청). Instagram·YouTube API 자체는 무료.

## 10. 공통 예산 (YouTube + Instagram, 월 50,000원)

월 50,000원은 두 채널 합산 총예산이다(사용자 2026-12-19). 하루 한도 3,000원은 그대로라 AI 영상 1편(약 4,500원)을 만드는 날은 대표 확인이 한 번 필요하다(IG-1에서 정리).

| 항목 (월) | 개수 | 1개 | 합계 |
|---|---|---|---|
| Instagram 계획(§9, CINEMATIC 6편 포함) | 30 | - | 약 36,000원 |
| YouTube 일반 영상(가이드·비교, 이미지 8장 + 음성 4분) | 4 | 약 1,000원 | 약 4,000원 |
| YouTube 매물 리뷰(실사진·대표 촬영, 글·음성만) | 4 | 약 200원 | 약 800원 |
| YouTube Shorts(CINEMATIC·Reels 재사용, 렌더만) | 12 | 약 100원 | 약 1,200원 |
| 댓글 AI 답변 초안 | 약 150 | 약 5원 | 약 750원 |
| 채널 진단·주간 성과 분석 | 4 | 약 300원 | 약 1,200원 |
| **합계** | | | **약 44,000원** (여유 약 6,000원) |

절약 원칙: Veo 영상은 한 번 만들어 Reels·Shorts·YouTube 일반 영상에 함께 쓰기(원장 해시로 같은 생성 재사용), 실매물 사진·대표 촬영 원본 우선, 기존 렌더 엔진 사용. 예산이 모자라면 우선순위 IN STOCK·구매 가이드 > CINEMATIC > LIFE. 실행 중·예약 작업의 예상 비용을 남은 예산에서 먼저 빼고, 넘기 전에 자동 중단(서버 원장 예약). 채널별·전체 예상 비용과 남은 예산 기반 제작 계획 화면은 PHASE 05에서 만든다. 단가는 실측(글 약 60원/회) + 공식 요금(이미지 $0.067/장, Veo 3.1 $0.20/초, 타입캐스트 $0.09/1천 자), 환율 1,450원 가정.
