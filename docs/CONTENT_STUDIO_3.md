# CONTENT STUDIO 3.0 영상 품질 고도화 (v5.140)

CONTENT STUDIO 2.0(`docs/CONTENT_STUDIO_2.md`, 서버 `functions/lib/cs2/*`, onCall `studio`) 위에 얹는 층이다. 새 메뉴·새 함수·새 게시 시스템을 만들지 않는다. 서버는 `functions/lib/cs3/*`를 같은 `studio` 함수에 action으로 붙이고(`studio3()`), 화면은 `admin/js/cs3.js`를 기존 화면 안에 끼운다.

상태 표기: **실제** = 실제 데이터·실제 계산으로 동작 / **Mock** = 테스트에서 가짜 응답으로만 확인 / **미검증** = 실제 외부 호출을 한 번도 안 함 / **미구현**.

## 1. 단계별 상태

| PHASE | 내용 | 상태 | 위치 |
|---|---|---|---|
| 01 최신 모델 조사 | 공식 문서로 확인한 모델만 등록, 모두 꺼진 채 시작 | 등록 실제, 생성 호출 미검증 | `cs3/catalog.js`, `cs2/registry.js`, `cs2/adapters.js`(fal Kling 4.5 Preview·O3 4K, Higgsfield `hfBody`) |
| 02 MODEL RADAR | 목록 변화 감지(새 모델·가격·버전·중단), 대체 후보, 직접 등록(공식 https 출처 필수), 확인 표시 | 실제(등록 목록 기준). 공급사 목록 API 자동 조회는 미구현 | `cs3/radar.js`, action `radarScan·radarManual·radarSeen·retire` |
| 02 활성 승인 | 단가 미확인·어댑터 없는 모델은 활성 거부, 실사용 기록 없으면 대표 확인(force) 필요 | 실제 | `approveCheck` → `cs2/service.js` model action |
| 03 공급자 비교 | 같은 모델·방식·해상도 조건만 비교, 5·10·30초, 최소 과금, 다시 만들기, 채택 1건당(실사용 3회 이상만) | 실제 계산, 단가는 공식 표 기준 | `cs3/offers.js`, action `offers`, AI 설정 › 모델 관리 위 |
| 04 LITE·PRO·ULTRA | 공정 차이(검수 단계·비교 수·감독 점검), ULTRA FHD 선택 가능(서버 기준). 기존 상한·서버 차단 그대로 | 서버 실제. 비용대 카드(cs-pick.js)는 2.0 작업 소관이라 손대지 않음 | `cs3/tiers.js`, action `tier` |
| 05 REFERENCE | 직접 올린 영상: 컷 수·평균 장면 길이·분당 컷·첫 3초 컷·밝기·음량 실측(ffmpeg). 링크: YouTube 공식 oEmbed 제목·채널만(영상 분석 아님 표시). 대표 메모 10항목, 연출 리듬만 프리셋으로(원본 대사·장면 저장 안 함) | 실측 Mock 검증(ffmpeg 출력 파싱), AI 시각 분석 미구현 | `cs3/reference.js`, `studioRefs`, 저장 `content/refs/raw/` |
| 06 BRAND KIT | 색·글꼴·자막·로고 위치·말투·채널별 CTA, 연결 정보는 업체 정보에서 읽기만, 자산 권리 기록, 버전 | 설정 저장 실제. 자산 파일 올리기 미구현 | `cs3/brand.js`, `appSettings/studio2.brand`, `#/cs/brand` |
| 07 SERIES | 기본 6개(TESLA BATTLE·NEWS·GUIDE·CHECK PARTNERS·TESLA STORY·PARTNERS PICK), 다음 회차 기획, 중복 주제 확인. 매물 시리즈는 AI 생성 금지 유지 | 실제 | `cs3/series.js`, `studioSeries`, AI CREATE › 시리즈 |
| 08 AI DIRECTOR PRO | 시청자·가치·반전·장면 목적·AI 생성 이유, 반복 줌·슬라이드 과다·첫 장면 3초 초과 경고, 차량 확인표 9항목 | 실제(규칙). 기획 AI 스키마 확장은 실제 호출 미검증 | `cs3/directorpro.js`, `aicenter/storyboard.js`, `cs2/director.js` |
| 09 VOICE & SOUND | 실제 음성 길이로 전체 길이 재계산, 목표 5% 초과 시 줄일 장면 제안 + 대표 확인, PRO·ULTRA는 저품질 음성 잠금 거부 | 재계산 실제. 음성 비교 생성 화면 미구현 | `cs3/timeline.js`, action `timeline·voiceLock` |
| 10 ARENA | 2.0 비교 그대로 + 공급자 비교 연결 | 블라인드 평가·프레임 비교 미구현 | — |
| 11 VIDEO ENGINE PRO | — | 미구현(트랙 편집 등은 기존 엔진) | — |
| 12 MULTI CHANNEL | 채널별(YouTube·Shorts·Reels·IG 카드·홈페이지·카카오) 비율·길이·안전 영역·자르기 방식(피사체 위치), UTM 링크, 대표 승인 필요. 게시는 기존 SNS 시스템 | 계획 실제, 실제 재구성 렌더 미구현 | `cs3/export.js`, action `exportPlan` |
| 13 QUALITY GATE | 기술·연출·사실·콘텐츠 4그룹, 측정·규칙·AI·대표 구분, 미검증 표시, 상태 수정 필요/검토 필요/게시 가능/대표 승인 완료 | 실제 | `cs3/gate.js`, 장면 스튜디오 5단계 |
| 14 PERFORMANCE | 실제 수집한 성과만, 그룹별 표본 3개 미만은 결론 없음, 인과 주장·매출 표시 없음 | 실제(contentStats). 시청 유지율·상담 연결은 미수집 | `cs3/learn.js` |
| 15 UI/UX | 상단 메뉴 그대로. AI CREATE 탭 새로 만들기·만드는 중·시리즈·레퍼런스, 브랜드 킷은 설정 안, 모델 관리는 AI 설정 안. 1280·1440·1920 페이지 스크롤 0, 긴 설정 화면은 구역 단위 넘김 | 실제(예시 미리보기) | `admin/js/cs3.js`, `admin/cs2.css` `.s3-*` |
| 16 테스트 A–E | 견적만, 테스트 프로젝트 준비(생성 안 함) | 실제 | `cs3/testlab.js`, action `tests·testSetup` |

## 2. 모델·공급자 (공식 문서 확인 2026-12-19)

| 모델 | 공급자 · API ID | 단가(USD/초) | 비고 |
|---|---|---|---|
| Kling 4.5 Preview 이미지→영상 | fal `kling/v4.5-preview/image-to-video` | 480p 0.049 · 1080p 0.197 | 3–45초, 시작·끝 프레임. 연결됨(키 등록 후 테스트) |
| Kling 4.5 Preview 텍스트→영상 | fal · Higgsfield `kling-video/v4.5-preview/text-to-video` | 같음 | Higgsfield 480p = draft |
| Kling O3 4K 이미지→영상 | fal | 4k 0.42 | 서비스 지역 제한 표기 있음(미확인) |
| Seedance 2.5 참고→영상 | Higgsfield `bytedance/seedance-2.5/reference-to-video` | 공식 표 기준 참고가 0.206, 해상도별 미확인 | 4–30초, 참고 이미지 최대 9 |
| Seedance 2.6 / 2.6 Flash / 2.5 | BytePlus ModelArk `dreamina-seedance-2-6-261215` 등 | 2.6: 720p 0.253 · 1080p 0.622 · 4k 1.011 | 비교용 후보(어댑터 없음) |
| Kling 4.5·Seedance 2.6/2.5·Veo 3.1·HappyWan·Wan 3·Hailuo 3·Gen-4.5 | Runway API (1크레딧=0.01) | 예: kling_4_5 1080p 24.6크레딧/초, veo3.1 20(무음)/40(소리) | 비교용 후보, 최소 과금 반영 |
| HappyWan·HappyWan Prime·Wan 3.0 | Alibaba Model Studio | 미확인 | 후보 |
| Ray 3.2 | Luma | 미확인(크레딧 단위 불일치) | 후보 |
| Veo 3.1 | Vertex `veo-3.1-generate-001` | 0.20(무음) | 기존 그대로 |

상업 이용 조건·한국 사용 가능 여부는 대부분 **미확인**(AI 설정에서 '조건 미확인'으로 표시, 비교에서 빠짐). 웹 전용 서비스는 '직접 등록'으로만.

## 3. 키·계정이 필요한 것 (지금 막지 않음)

- 이미 있는 것: fal.ai 키(등록됨), Higgsfield 보관함(빈 값) → https://cloud.higgsfield.ai 에서 키 발급 후 AI 설정 › 공급자 연결.
- 새 공급자(어댑터를 만들 때만 보관함 생성): Runway https://dev.runwayml.com · BytePlus https://console.byteplus.com/ark · Alibaba https://modelstudio.console.alibabacloud.com · Luma https://lumalabs.ai/api
- ElevenLabs(음성, 2.0에서 권장) https://elevenlabs.io/app/settings/api-keys

## 4. 테스트 A–E 최대 비용(견적, 생성 안 함)

화면 AI 설정 › 최신 모델·테스트에서 모델별 원화 견적을 보여 준다(환율 설정값). 실행은 대표가 모델을 '테스트'로 켜고 장면 스튜디오에서 승인할 때만. 고품질 전용 예산·영상별 상한·일/월 한도는 그대로 적용.

## 5. 배포 순서 (사용자 "배포" 후)

최신 main 합치기 → 저장 규칙(`content/refs/raw`) + Firestore 규칙(`studioSeries`·`studioRefs`) → 함수 `studio` → 함수 `ai`(기획 스키마, 한 번에 하나씩) → 사이트. 새 보관함·IAM 변경 없음.

## 6. 남은 것

비용대 카드에 ULTRA FHD 선택 추가(2.0 작업과 조율), 채널별 재구성 실제 렌더, 레퍼런스 AI 시각 분석, 브랜드 자산 파일 올리기, ARENA 블라인드 평가, 음성 비교 화면, Runway·BytePlus 어댑터, 공급사 목록 API 자동 조회, 성과 시청 유지율·상담 연결.
