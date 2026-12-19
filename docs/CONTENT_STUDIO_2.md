# CONTENT STUDIO 2.0 — 확장형 멀티 AI 영상 제작 (v5.70)

기준: v5.40 + PR 290(AI CENTER v5.30) + PR 267(애니메이션 기반 v4.98). 목표는 최신 AI 모델을 계속 추가하고, 장면마다 강점이 다른 AI를 섞어 편집 기술 없이도 고품질 테슬라 콘텐츠를 만드는 기반이다.
이 문서는 실제 구현 / Mock 검증 / 실제 호출 미검증을 구분한다. 기존 CONTENT STUDIO 흐름(`docs/CONTENT_STUDIO.md`)과 예산(하루 3,000원·월 30,000원)은 그대로다.

## 구조
| 층 | 파일 | 내용 |
|---|---|---|
| 모델 목록 | `functions/lib/cs2/registry.js` | 공급자(기존 Anthropic·OpenAI·Google·Typecast + Higgsfield·ElevenLabs·fal.ai·Replicate), 모델 상태(active·inactive·test·retired), 상업 이용, 단가, 후보 모델(API ID 미확인 = 사용 불가) |
| 공통 연결 | `functions/lib/cs2/adapters.js` | 공급자별 어댑터: capabilities·estimateCost·validateInput·submitJob·getJobStatus·cancelJob·downloadResult·normalizeError |
| 자동 조합 | `functions/lib/cs2/router.js` | 모드 AUTO·ECO·STANDARD·CINEMATIC·SIGNATURE·CUSTOM. 실제 평가 3회 이상만 근거로 쓰고 없으면 '미검증' 표시, 품질 모드에서 저화질 자동 대체 없음 |
| AI 감독 | `functions/lib/cs2/director.js`, `aicenter/storyboard.js` | 장면별 구조화 스토리보드(연출·카메라·렌즈·빛·움직임·소리·생성 방식). 매물은 항상 실촬영 |
| 스타일 고정 | `functions/lib/cs2/stylelock.js` | 차량 레퍼런스 사진(Storage 경로만)을 모델별 형식으로 변환. 외형 일관성은 사람 확인 |
| 비교(ARENA) | `functions/lib/cs2/arena.js` | 한 장면을 여러 AI로 견적 → 대표 승인 → 생성 → 채택·폐기·다시·고정 |
| 음성 | `functions/lib/cs2/voice.js` | 발음 사전(FSD·kWh 등), 용도별 성우 설정, 문자 타이밍 → 자막, 음악 자동 덕킹. 목소리 복제 없음 |
| 예산 | `functions/lib/cs2/budget.js` | 기본 예산(기존 한도) + 고품질 전용 예산(기본 꺼짐, 대표만). 한 트랜잭션 예약, 중복 키, 과금 불명확이면 재시도 금지 |
| 검수 | `functions/lib/cs2/qc.js` | ffmpeg 측정(정지·검은 화면·무음·음량) + 사람 확인 항목. 검사한 항목만 점수, 대표 승인 전 게시 불가 |
| 성과 | `functions/lib/cs2/perf.js` | 콘텐츠 태그·UTM 링크. 실제 수집된 값만 |
| 서버 함수 | `functions/index.js` `studio` | 관리자 전용 onCall. 키·모델 켜기·고품질 예산·최종 승인은 대표만 |
| 화면 | `admin/js/cs2.js`, `cs2-api.js`, `cs-pick.js`, `admin/cs2.css` | AI 설정 6탭(#/cs/ai), 장면 스튜디오 5단계(#/cs/studio?id=), 제작 방식 고르기 |

## 제작 방식 고르기 (아이디어·추천에서 '제작')
- 비용대 3개: **PRO**(실제로 올릴 고품질, 크게) · **MASTER**(브랜드 필름·최고급, 크게) · LITE(테스트용, 기존 BASIC~CINEMA 등급, 하루 한도 안).
- 비용대를 누르면 세부 선택지: PRO 1080p(상한 3만)·4K(6만), MASTER 4K 두 AI 비교(10만)·Seedance 2.5(15만).
- '부터' 금액 = 30초 전 장면 AI·1회 생성 공식 단가(2026-12-19, 환율 1,450원 가정). 상한(capWon)은 서버 `approve`가 막는다.
- PRO·MASTER는 고품질 전용 예산으로만 생성. 대표가 AI 설정 › 예산 관리에서 켜기 전에는 견적까지만 된다.

## LIBRARY / AI CREATE
- LIBRARY = 완성본만(최종 검토 승인, 예약·게시, 촬영 영상은 편집본 완성). 탭: 완성 · 게시 완료 · 보관함.
- 만드는 중인 콘텐츠는 AI CREATE 첫 화면 '만드는 중' 탭에서 골라 이어서 끝낸다(촬영 영상은 '영상 편집').
- 장면 스튜디오에서 대표가 최종 승인하면 완성본(approved)이 되어 LIBRARY로 간다. 승인을 거두면 다시 만드는 중.

## 공식 문서 확인(2026-12-19)
- fal.ai 큐 API, Seedance 2.5 reference-to-video(초당 $0.2205~1.84), Kling 3.0 4K image-to-video(초당 $0.42)
- Higgsfield(인증 `Key id:secret`, 상태·취소), 확인된 모델 경로는 Soul v2 이미지뿐(단가 미공개)
- ElevenLabs TTS with-timestamps(v3·Multilingual v2 $0.08/1천 자), SFX·Music은 단가만 확인(연결 코드 없음)
- Replicate predictions API
- Veo 3.1(기존 어댑터): 소리 없이 초당 $0.20

## 상태
- 실제 구현: 위 서버 모듈·함수·규칙·화면 전부(배포 전).
- Mock 검증: `node tests/cs2.test.mjs`(공급자 응답 모양, 예산·승인·중복·과금 불명확, 전체 흐름), 화면은 예시 미리보기.
- 실제 호출 미검증: 모든 신규 공급자 생성, Veo 레퍼런스 이미지 필드, ai-func의 서명 URL(signBlob 권한), 실제 품질·소요 시간.

## 배포 순서 (대표 승인 후)
1. Secret 보관함 만들기: `ai-fal-key`, `ai-elevenlabs-key`, `ai-higgsfield-key`, `ai-replicate-key`(ai-func에 secretAccessor·secretVersionManager, 그 보관함만). 서명 URL용 `iam.serviceAccounts.signBlob` 확인.
2. 보안 규칙(studio* 컬렉션, appSettings/studio2 서버 전용)
3. 서버 함수 `studio`, `ai`(스토리보드 스키마 변경)
4. 사이트
되돌리기: appSettings/studio2 삭제 = 고품질 예산 꺼짐, 기존 흐름은 영향 없음.
