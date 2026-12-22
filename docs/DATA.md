# DATA

권한의 원본은 `firestore.rules`, `storage.rules`다. 바꾸면 규칙 테스트(`tests/rules.test.mjs`)와 이 표를 함께 고친다.

## Firestore
| 컬렉션 | 고객(비로그인) | 내용 |
|---|---|---|
| `homepageSettings/optionArt` | 누구나 읽기, 관리자 쓰기 | 옵션 공통 사진 `items['모델|세대|옵션키'] = { path: 'site/opt_…', credit }`. 목록에 없는 옵션은 옵션키 `c:이름`(v4.93, 사진이 있는 동안만 칸이 있음). 세대 구분은 `js/core/options.js` |
| `homepageSettings/extsvc` | 누구나 읽기, 관리자 쓰기 | 구매 준비 외부 조회 `items[{id, kind: loan|ins, name, svc, logo, desc, url, on, order}]`. 없으면 `js/core/extsvc.js` 기본값. HTTPS·승인 도메인(`DOMAINS`)만 저장·노출. 조회 결과·개인정보는 받지 않음 |
| `vehicles` | 공개한 것만 읽기 | 차량(소유 이력 `legal.owners` 이전 소유자 수·`legal.region` 등록 지역, 보험처리 `legal.insCount`·`legal.insAmount`(만원), 이력 조회 `legal.histSrc`·`legal.histAt`, 추가 영상 `videoMore`(한 줄에 '제목 | 주소'), 핵심 옵션 `condition.optTop`(옵션 키 최대 2개, 업무앱 스마트 옵션 등록에서 지정), 처음 등록가 `priceFirst`, 공개). 하위 `vehicleMedia`(사진, AI가 정한 잘림 방지 영역 `ft`·`fb` 높이 %, AI가 정하지 못하면 `fa` true로 다시 보내지 않음), `report`(리포트 `main`·시세 `value`·ASK 검토 답변 `qa` {published, items, sig}), `documents`(`pub==true`만), `priceHistory`, `private`(관리자 전용: `data`, `work` 입력 시간(`ms` 총 활동 시간·`sessions`·`firstAt`·`doneAt`/`doneMs` 등록 완료·`pubAt`/`pubMs` 첫 공개, v5.50), `photos` 사진별 보정 기록(스타일 사본·강도·글자 레이어)·차량 스타일·차량 TEXT 템플릿) `private/data`에 대표의 생각 `optCheck`(주요 옵션 확인 상태 `{키:{s:yes|no, src:ai|rec|own}}`, 고객에게는 yes만 `condition.options` 줄로)·`ceoInsight`(appealCategory·appealReason·targetCustomer·ownershipValue·sincereMessage·updatedAt)와 AI 소개글 초안 `ceoCopy`(card·main·points·story·at), 서류 AI 읽은 결과 `aiRead`(`insp`·`reg`·`hist`·`soft` 등 종류별 `{items, ids, at, doc}`, 공개 전 확인·값 불일치 판단용, v4.39~)도 둔다(관리자만). `aiUsageLogs`에는 차량 번호 `vid`와 처리 시간 `ms`도 남긴다(v4.41) |
| `featuredVehicles`, `dealerProfiles`, `homepageSettings`(+`banners`), `contents` | 공개분 읽기 | 추천, 업체·딜러(`dealerProfiles/main.phone` = 고객 화면 전화·문자 버튼의 유일한 번호. PC 상담 채널 설정과 업무앱 대표 프로필 '상담 전화번호'가 같은 값을 고친다), 홈페이지 설정(`homepageSettings/main.askLive` ASK PARTNERS 자유 질문 AI 스위치(대표만), `homepageSettings/main.trust` 안심 구매 문구 `{warranty|refund|delivery|steps: {on, `homepageSettings/cost` 할부·구매 비용 기준 `{rate, rates{24,36,48,60}, down, months, taxRate, reg, fee, taxNote, rateAt}`, `homepageSettings/live` 지금 상담 가능 `{on, until}`: 관리자 상담 화면·업무 앱 스위치, 밤 9시 자동 꺼짐, `homepageSettings/cost` 비용 기본값, `homepageSettings/listed`(+`listed1`…) 고객 판매 목록 묶음 `{v, sig, n, parts, cars[]}`(판매 중 공개 차량의 목록용 값, 150대당 1건, 관리자 화면이 차량 목록을 받을 때 맞춤), `homepageSettings/interest` 관심 배지 차량 목록 `rising`·`steady`와 최근 7일 조회 많은 판매 중 차량 `top`(최대 3, 7일 3회 이상)·숫자 없음, 관리자 '차량별 관심도'를 열 때 갱신·8일 지나면 미표시), 가이드·후기·FAQ 등 |
| `proposals` | 활성·미만료 문서를 ID로 읽기 | 맞춤 추천 페이지. 고객 이름·연락처는 저장 불가(허용 항목만). 메모는 `proposalNotes`(관리자) |
| `bookingSlots` | 날짜별 읽기(확정 시각 `taken`, 요청 중 시각 `req`만. 고객은 `req`에 시각 하나만 추가) | 예약자는 `bookingOwners`(관리자). 확정·변경·취소 때 `req`에서 풀림 |
| `leads` | 접수가 켜진 동안 작성만 | 구매·판매·방문·희망 매물 상담. 차량 상세 ASK에서 물어본 질문은 `detail.summary`('ASK 질문: …'), 관리 화면이 만든 AI 통화 포인트는 `aiNote {need, first[], at}` |
| `sellQuotes` | 휴대전화 인증(전화 로그인)한 본인만 읽기. 접수가 켜진 동안 `leads`와 함께 생성(문서 번호 `uid_모델연식`, 같은 번호·차량 중복 차단). 고객은 `more`·`nMore`·`photos`(늘리기만, 12장)·`reqAt`만 수정 | 내 차 판매 고객용 견적: `car`{model,trim,year,km}, 상세 `more`(키는 `sellspec.js` FIELDS), `purpose`(sell·switch·price), `want`, `timing`, `ad`, `member`, `authAt`(전화 인증 시각, 초)·`consentAt`(동의 시각). 접수는 최근 1시간 안에 인증한 세션만(v3.64, `leads`에도 같은 두 값). 관리자가 `status`·`offer`(만원)·`validUntil`·`final`(실제 매입가)·`msg`를 쓴다. 확인값(`checked`)·기록·종료 사유(`lostWhy`)·`boughtVehicleId`는 같은 번호의 `leads`(관리자 전용)에만. MEMBERS(이메일 로그인)와 권한 분리. 관리자가 같은 번호의 `leads` 상태를 바꾸거나 지우면 이 문서도 함께 바뀌고 지워진다(`admin/js/data.js`) |
| `events` | 수집이 켜진 동안 작성만 | 방문, 조회(같은 기기·차량 24시간 1회), 관심 등록·해제, 검색, 클릭, 접수. 세션 번호 `sid`와 기기 임시 번호 `vid`(localStorage, 이름·연락처 없음). 차량 삭제 후에도 남아 분석에 쓴다. 관리자 기기는 받은 기록을 IndexedDB(`partners-admin`)에 두고 새 기록만 받는다(`admin/js/evcache.js`, 콘솔에서 지운 기록은 그 기기 보관본에 남음). 차량 추천은 `rs`(시작, 세션당 1회)·`find`(완료, 같은 조건 세션당 1회, `n` 추천 수, `c` 선택 조건: 예산·인원·용도·주행·충전·취향·모델·시기·중요 조건의 선택지 값만)·`rnext`(결과 후 비교·희망 매물 이동). 차량 상세 섹션 체류(v3.51): `sec` + page `dw.초.초…`(순서 고정 `model.js` `DW_KEYS`, 섹션당 최대 999초, 화면에 보인 시간만), `n`=마지막 섹션 번호, 상세 한 번 볼 때 1건(화면을 떠날 때 전송, 일부 브라우저에서 유실 가능) |
| 기기 저장(유입 경로, v4.36) | 고객 기기 localStorage만 | `psrc` = 마지막 유입 출처 `{o, at}`. 출처 표시(`?s=`·utm·`?ref=`)나 다른 사이트·앱 안 브라우저로 들어오면 갱신, 출처 없는 방문은 30일 안이면 이것을 이번 세션 `src`로 씀. 연락처 없음 |
| 기기 저장(관심차량) | 고객 기기 localStorage만 | `wish`(차량 번호 목록, 기존 그대로), `wish-meta`(차량별 담을 때 가격 `p`·시각 `t`·이름 `n`·희망 가격 `want`), `wish-alert`(가격 알림 동의 `on`·`at`). 연락처 없음. 집계는 `events`의 wish·unwish·compare·share·cta(`ask`·`wish-car`·`alert`)·consult(`wish-*`·`compare-*`)로 익명 |
| 기기 저장(업무 앱 계정) | 관리자 기기 localStorage만 | `partners-biz-me`(uid·이메일·이름·대표 여부): 업무 앱을 바로 열기 위한 지난번 확인 결과. 권한이 아니며(자료는 보안 규칙이 지킴) 로그아웃·권한 없음·다른 계정이면 지운다(v3.67) |
| `consults`(+`messages`) | 본인(비회원 익명 로그인 또는 MEMBERS 회원 계정) 대화만 읽기·이어 쓰기(접수가 켜진 동안 시작). 고객은 `pushToken`(답장 알림 기기 토큰, 빈 값=끔)만 따로 바꿀 수 있음(v4.46) | 대표와 상담하기. 이름·연락처(선택)·주제·문의 차량, 마지막 글, 새 글 표시. 읽기·답변·종료·삭제는 대표(`users.owner == true`)만, 일반 관리자도 차단. 글 수정 불가 |
| `users` | 차단(본인 문서만 읽기) | 관리자 권한(`role: admin`, `active: true`). `owner: true` = 대표, 없으면 개발자. 대표 지정은 Firebase 콘솔에서만. 대표는 직원·개발자 추가(`role`·`active`·`name`·`kind`·`perm`·`loginId`)·중지·재사용·구분·권한 변경 가능, 대표 계정·`owner`·`role`·`loginId` 변경과 삭제는 불가. v5.3 `kind`: `staff`(직원) | `dev`(개발자, 없으면 개발자) — 직원은 개발 기간 예외(devOn) 없음. `perm`: 메뉴별 켜고 끔(cars·talk·data·cs·ops), 화면에서만 숨김. `loginId`: 직원 ID(로그인 이메일 `ID@id.<프로젝트>.firebaseapp.com`) |
| `members` | 본인 문서만 읽기(휴대전화 로그인, 예전 이메일 회원도 허용), 인증 요청(이름·인증한 번호·메모, status pending)만 쓰기. 목록·승인·차량 연결은 관리자만 | PARTNERS CLUB 회원. 일반 회원 가입 때 유입 경로 `src`(source·medium·campaign·content·ref, v4.36, 이름·연락처 없음). 관리자가 판매 기록 확인 후 `status: verified`, 구매 차량 요약 `cars`(이름·연식·관리번호·사진 주소·최초 등록일), `customerId`(연락처가 같은 고객), `scan.{차량}`(회원이 테슬라 화면을 찍어 확인한 주행거리·공기압·배터리·타이어, 서버만 씀), `privacyVer`(가입 때 본 처리방침 시행일, v4.38). 본인이 지우면 탈퇴(v4.38, care 하위 기록은 남음), `sw`(업무앱 교체·재구매 연락 기록: 때·횟수·방법·이유 키, 관리자만 씀, v4.37) |
| `members/{uid}/care` | 본인(인증 회원)만 읽기, 쓰기는 관리자 | 관리·정비·배터리 진단 기록. 회원 문서의 `cars[]`에 구매일·가격·km·타이어 규격·배터리·다음 일정(`next`)·예상 매입가(`tradeEst`)·시세(`value`, 출처 있을 때만), `docs[]`(서류 경로), 본인이 바꾸는 `notify`·`odo`·`pushToken`(관리 일정 알림 기기 토큰, 예약 함수 notifyCare가 7일 전·하루 전 발송) |
| `memberInvites` | 무작위 24자 ID로만 읽기, 사용은 1회·기한 안·초대받은 번호로 인증한 회원만·회원 문서와 함께 | 구매 인증 초대 |
| `memberCatalog` | 인증 회원만 읽기, 쓰기는 관리자 | 타이어·서비스·혜택·제휴 매장(`kind:'shop'`: 이름·지역·휴대폰·works·closed 요일·from/to, v4.29)(`on`만 공개), `config`(지인 추천) |
| `shopAccess` | 관리자만(매장 화면은 서버 함수 `shop`이 key로 확인) | 제휴 매장 전용 링크 key·매장 휴대폰 알림 토큰(문서 id = 매장 id, v4.29) |
| `teslaNews` | 로그인한 회원(일반·오너, v4.19)·관리자 읽기, 쓰기는 서버 함수만 | `feed`: 회원 NEWS 소식(items: 제목·두 줄 요약·핵심 정리 pts·오너 한 줄 own·태그·매체·출처 링크·날짜, 최대 24; v 저장 형식 판), 서버가 더한 FSD 이정표(tl, 출처 2곳 이상), 중국산 FSD 국내 승인 확인(krcn), 한국 승인 절차 단계·현황 문장(kr, v4.33, 출처 2곳 이상), 소프트웨어 업데이트(sw, v4.51: 버전·날짜·제목·달라지는 점·받는 차·말 풀이, v4.56 소개 문장 sum·기능별 풀이 more, 최근 6개, 출처 2곳 이상), 이미 본 기사 키(seen). 기사 본문·사진 없음 |
| `memberScan` | 서버 함수만(브라우저 접근 없음) | 회원 화면 촬영 횟수(하루·한 달)와 확인 대기 중인 읽기 결과(30분). 사진은 저장하지 않음 |
| `memberRequests` | 인증 회원이 본인 것만 작성·읽기 | 견적·예약·상담. 제휴 매장 예약은 shopId·shopName·date·time(v4.29)과 제3자 제공 동의 판 `consent`(필수, v4.38), 매장 확정(status booked·shopState·shopReply)은 서버 함수 `shop`. 처리 상태·답변·견적(예상)·금액(확정)은 관리자 |
| Storage `memberDocs/{uid}` | 본인(인증 회원)만 열람, 올리기는 관리자 | 계약서·성능점검기록부 등 |
| `customers`, `vehicleStatusHistory`, `appSettings` | 차단 | 고객(연락처로 leads 연결), 상태 이력, 앱 설정(`ai`, `market`, `homeTasks`, `bizHome` 업무 앱 HOME 월 판매 목표(`goals.YYYY-MM`)·영업 기회 기준(`opp`), `photoStyles` 사진 스타일·즐겨찾기, `textTemplates` TEXT 템플릿 등) |
| `vehicleFinance`, `expenses` | 차단 | 매입가·매입일·매입처·판매 고객 상담(`sellerLeadId`), 최종 판매가·계약일·판매일·인도(`delivery`, v5.50)·구매 고객/상담, 비용(차량·항목·금액·날짜·메모, 같은 값 중복은 한 번만 합산). `appSettings/inventory`(v5.50): 보유 기간 기준·목표 수익·진단 기준·진단 처리(`dx`). 매입 확정한 상담은 `leads.boughtVehicleId` |
| `marketListings`, `insights`, `auctionListings` | 차단 | 직접 입력한 시장 자료, 수요분석·전략(`insights/faqAsk-YYYYMM`: 서버가 센 고객 ASK 질문 문장·횟수, `insights/faq`: AI 질문 묶음. v5.110 월간 자동 조사: 서버가 `draft:true`·`auto`·`run`·`cites`(인용 주소·문장)·`replaces`로 검토 대기 저장, 관리자가 반영하면 `draft:false`, 대신한 예전 자료는 `archived`(날짜)로 화면에서 내림. 조사 상태 `appSettings/demandResearch`는 서버만 쓰기), 매입 후보 |
| `contentProjects` | 차단 | CONTENT STUDIO 프로젝트(관리자만 읽기·쓰기): 제목·분류·단계·플랫폼·스타일·예산 상한·비용(예상/승인/실제)·게시 정보. v4.71: 단위별 길이 `lens`, 제작 계획 `plan`(스키마 v1: 대본·장면/장·제작 방식·사실 확인·리소스 수량, `docs/CONTENT_STUDIO.md` §5). `appSettings/contentStudio` 콘텐츠 예산은 대표만 저장. v4.72: `type`·`vis`·`aiMax`·`auto`·`car`(확인된 매물 사실), 장면별 `asset`(src listing/asset/graphic/ai, path·url·need), 설정 `mode`·`dayWon`·`monthWon`·`imgModel` |
| `contentAssets` | 차단 | CONTENT STUDIO 생성 이미지 보관(v4.72): 서버만 만들고 관리자는 읽기·`reusable`만 수정. 파일 Storage `content/{pid}/` |
| `contentAssets` 음향(v4.74) | 차단 | `kind` narration(장면 음성: 모델·설정·`key`·글자 수·길이·타임포인트)·music(등록 음원: 출처·YouTube/Instagram 사용 가능·라이선스 비용)·caption(SRT·VTT 경로·자막 타임라인)·audioMix·finalVideo. 프로젝트 `audio`(대표 선택)·`plan.audio`(적용된 계획)·`cost.ttsWon`, 원장 `tts`. 파일 Storage `content/{pid}/a/`, `content/_lib/` |
| `contentJobs/m_{pid}` (+`scenes/*`) | 차단 | 영상 제작 작업(v4.73): 장면 목록·상태·임대·외부 작업 이름·완성본. `scenes/*`는 서버가 장면 실행을 내는 트리거 문서(클라이언트 접근 없음). 프로젝트 `video.{vert|long}`(경로·길이·audio·qc), `cost.vidWon`·`cost.renderWon`. `contentAssets.kind` clip·video 추가, Storage `content/{pid}/m/` |
| `contentJobs` · `contentLedger` | 차단 | 이미지 제작 작업 상태(임대·장면별 상태) · 하루/월 이미지 비용 원장. 관리자 읽기, 쓰기는 서버만 |
| `contentJobs/c_{pid}` (+`cuts/*`) | 차단 | 촬영 영상 AI 편집 작업(v5.2): 받아 적은 낱말·자막 단위·남길 구간·편집본 경로. `cuts/*`는 서버 트리거 문서. 원본은 Storage `content/{pid}/raw/src.*`(관리자만 올림), 원본·편집본은 7일 뒤 자동 삭제(완성본은 PC에 저장), 편집 선택은 `contentProjects.cut` |
| `contentSources` | 관리자 읽기, 쓰기는 서버 함수(`contentCollect`)만. 관리자는 `verify`(원문 확인 표시)만 바꿀 수 있다 | CONTENT STUDIO 소재: 제목·요약·분류·종류(news·trend·video·listing)·매체·원문 URL·게시일·수집일·키워드·유사 소재(dup)·이미 다룬 프로젝트(made)·확인 상태. 30일 지나면 서버가 지움(확인했거나 다룬 것은 남김). 수집 상태는 `appSettings/contentCollect`(서버만 쓰기) |
| `contentIdeas` | 차단(관리자만) | AI 아이디어 결과 묶음: 방향·설정·아이디어(제목·Hook·전개·스타일·플랫폼·평가·참고 자료·확인 필요 사실·상태 new/saved/dismissed/used)·비용(예상·실제·캐시). 다시 열 때 AI 비용 없음 |
| `snsAccounts/{slot}` | 차단 | SNS 채널 연결(v5.100): 자리별 플랫폼·역할·SNS 계정(extId·이름·핸들·팔로워)·권한 단계·상태·마지막 확인·교체 이력. 토큰 없음. 관리자 읽기, 쓰기는 서버만 |
| `homeStats/summary` | 차단(관리자 읽기, 쓰기는 서버만) | PC HOME 통계(v5.150, 서버 `homeStats` 30분마다): 수집 시작일 `since`, 마지막 집계 `at`, 일별 `days.{YYYY-MM-DD}` = 순방문자 `uv`·신규 `nv`·재방문 `rv`·시간대별 첫 방문 `hn[24]`·조회 `views`·관심 등록 `wish`(기기·차량 하루 1회)·웹 접수 `lead`·구매 상담 `consult`·방문 예약 `visit`·유입 `src.{youtube,instagram,naver,google,kakao,other,direct}`(하루 첫 방문 기준 기기 수, 표시 없으면 direct)·차량별 `cars.{id}=[조회, 관심]`·캠페인별 `cmp`(영상별 유입 확장용), 최근 181일만. 기간 순방문자 `uniq.w7/w30/w90 {uv,nv,rv,puv}`, SNS 사업용 채널 일별 `sns.{slot}.days`(snsDays 복사)·최근 게시물 `recent`, 운영 브리핑 `brief {day, at, src ai|rule, text, facts}`. 이름·연락처 없음 |
| `homeWork/*`·`homeVids/*` | 차단(서버 전용) | 집계 작업용: 처리 위치 `state`(마지막 시각·겹침 구간 번호), 그날 센 기기 `d-날짜`(어제·오늘만 남김), 기기 임시 번호별 처음 본 날·최근 방문일 번호(첫 글자별 묶음, 181일) |
| `snsMedia`·`snsComments`·`snsDays` | 차단 | v5.130 CHANNEL: 동기화한 YouTube 영상·댓글 수신함·일별 채널 지표. 관리자 읽기, 쓰기는 서버만(매물 연결·댓글 상태도 서버 함수) |
| `snsTokens/{slot}`·`snsAuth/{id}` | 차단 | 암호화 토큰·일회용 승인 시도. 서버 전용(읽기·쓰기 모두 차단) |
| `contentPublish/{pid}_{platform}` | 차단 | 게시 기록(v4.76): 방식(api·manual)·상태·예약 시각·게시 글·주소. 관리자 읽기, 쓰기는 서버 함수만(중복 게시 차단). `appSettings/contentPublish`(자동 게시 켜기 `live`)는 대표만 저장. 프로젝트 `pub`(게시 글 초안)·`publish`(상태 요약)·`approved`(최종 검수)·`vers[]`(이전 버전) |
| `contentStats/{pid}_{platform}` | 차단 | 콘텐츠 성과(v4.77): 조회·좋아요·댓글·공유·저장·도달·시청 분·평균 시청·구독 증가(받지 못하면 null), `src` api·manual, 일별 조회 기록. 관리자 읽기, 쓰기는 서버 함수만. `appSettings/contentStats`(수집 상태)는 서버만 |
`contentPilot/{YYYYMMDD}` | 자동 운영이 예약한 오늘의 제작 작업(주제·소재·한도·상태 proposed/made/dismissed) | 관리자 읽기, 서버만 쓰기
`appSettings/contentPilot` · `contentPilotState` | 자동 운영 방향(대표만 저장) · 실행 기록·이번 달 제작 수(서버만 쓰기) | 관리자 읽기
| `collectionLogs`, `auditLogs` | 차단 | 추가만 가능한 기록 |
| `priceAlerts` | 접수가 켜진 동안 작성만(휴대폰·동의 필수) | (지금 화면에서 쓰지 않음, 문자 알림용) 관심차량 가격 인하 알림 신청(차량·번호·희망 가격). 발송 횟수·마지막 가격은 서버만, 관리자는 중지(`active`)만 |
| `pushAlerts` | 작성만(이름·연락처 없음) | 고객 휴대폰 알림 신청: `kind` price(차량·희망 가격)·stock(모델), 기기 토큰. 발송 횟수·마지막 가격은 서버만, 입고는 보내면 삭제 |
| `pushTokens` | 차단(관리자 본인 기기만) | 업무앱 휴대폰 알림 토큰, `off`: 이 기기에서 끈 알림 종류(consult·buy·visit·sell) |
| `notifyLogs` | 차단 | 고객 문자·알림톡 발송 기록(번호 가림). 서버만 쓰고 관리자 읽기 |
| `appSettings/analytics` | 차단(관리자 읽기·쓰기) | 업무앱 데이터 분석 설정: `retainMonths`(이용 기록 보유 개월, 0=제한 없음). 지난 기록 삭제는 대표 화면에서 확인 후 실행 |
| `appSettings/notify` | 차단(대표만 쓰기) | 문자 발송 켜기·발신번호·알림톡 템플릿. 키는 Secret Manager `notify-solapi-key` |
| `aiUsageLogs` | 차단 | AI 사용 기록. 서버 함수만 쓰고 관리자는 읽기만 |
| `payments`, `payLocks`, `payQuota` | 브라우저 쓰기 차단(`payments`는 관리자 읽기) | 계약금 결제 기록·결제 중 잠금(15분)·하루 시도 수. 서버 함수(`pay`)만 쓴다. 설정은 `appSettings/payment`(`enabled`, 기본 계약금 `deposit` 만원·기본값 100, 환불 안내 `refundText`, 테스트 공개 키 `clientKey`), 매물별 계약금은 `vehicles.deposit`(만원, 비우면 기본값) |
| `aiQuota`, `aiCache` | 브라우저 전부 차단 | 서버 함수 전용(AI 예산별 사용량·예약, 같은 자료 결과) |
| `agentTasks`, `agentLog`, `agentBrief`, `agentLedger`, `appSettings/agent` | 브라우저 전부 차단(설정은 관리자 읽기만) | AI AGENT(v5.60, `docs/AI_AGENT.md`): 업무(유형·원본 참조·버전·기한·상태·담당·시도·실행 만료·비용·오류, 원문 복제 없음)·활동 기록·하루 브리핑·월 AI 비용 원장·설정. 서버 함수만 쓴다. `leads`·`customers.noContact` = 연락 거부 표시(대표) |
| `appSettings/aiCenter` | 관리자 읽기, 쓰기 차단 | AI CENTER 설정 원본(서버 함수 `ai` 'c.save'만 씀, 예산 값·중지 해제는 대표). v5.30 |
| `aiCenter`, `aiCenterHistory`, `aiCompare` | 브라우저 전부 차단 | AI CENTER 월별 기록(`h-YYYYMM` 모델·업무·날짜·차량별 합계)·설정 변경 이력·모델 비교 결과. 서버 함수 전용, v5.30 |
| `studioModels`, `studioArena`, `studioJobs`, `studioLedger`, `studioRadar` | 관리자 읽기, 쓰기 차단 | CONTENT STUDIO 2.0 모델 상태·평가, 장면 비교 견적, 생성 작업, 예산 예약(r_키·p월·j_프로젝트), 새 모델 알림. 서버 함수 studio 전용, v5.70. 설정은 `appSettings/studio2`(서버만 쓰기) |
| `studioSeries`, `studioRefs` | 관리자 읽기, 쓰기 차단 | CONTENT STUDIO 3.0 시리즈 설정·회차 기록, 참고 영상 측정값·대표 메모·프리셋(원본 영상·대사 저장 안 함). 서버 함수 studio 전용, v5.140. 브랜드 킷은 `appSettings/studio2.brand`, 참고 영상 원본은 Storage `content/refs/raw/`(관리자 올리기, 500MB) |
| `aiKnowledge` | 관리자 읽기, 쓰기 차단 | PARTNERS 지식(초안·승인·버전). 저장·승인은 서버 함수, 승인본만 AI에 참고 자료로. v5.30 |
| `marketApi`, `marketQuota` | 브라우저 전부 차단 | 서버 함수 전용(설정, 호출량) |
| `marketData/{업체}`(+`parts/{n}`), `marketDaily/{업체}_{YYYY-MM}` | 브라우저 전부 차단 | 외부 API 매물 누적·가격 이력, 날짜별 시세 통계. 서버 함수 전용, 관리자는 `market` 함수로만 읽음 |

대표 전용 쓰기: `homepageSettings/live`(지금 상담 가능), `homepageSettings/cost`(할부 기본값), `appSettings/ai`의 예산(`admin`, `customer.enabled·day·monthWon·sessionDay`). 개발자는 그 밖의 관리자 자료를 모두 읽고 쓴다(사업주 결정 2026-12-09). 단 판매 대수·매출·이익 합계 화면은 대표에게만 보인다(화면 숨김, 규칙 제한 아님, 2026-12-10).

## Storage
| 경로 | 접근 |
|---|---|
| `vehicles/{id}/` | 공개 차량 사진(화면용 WebP, 이름은 .jpg), 공개 문서 PDF |
| `privateDocs/{id}/` | 관리자 |
| `originals/{id}/` | 관리자. 촬영 위치·가리기 전 번호판 포함 원본 |
| `leads/{id}/` | 고객 작성만(이전 내 차 판매 양식 사진 0~5.jpg) |
| `sellQuotes/{id}/` | 본인 견적에만 올리기(0~11.jpg, 덮어쓰기 불가), 열람·삭제는 관리자 |
| `site/` | 홈페이지 이미지 |

## 저장 정책
- 고객에게 공개하는 문서는 허용한 필드만 쓸 수 있게 규칙에서 제한한다.
- 접수·통계는 기본 꺼짐. 꺼져 있으면 서버가 쓰기를 거부한다. 동의 항목·보유 기간은 `js/core/model.js` `CONSENT`.
- 외부 시장 API 결과는 업체 `policy`가 허용하는 범위에서만 서버 DB에 둔다. 영구 저장이 확인되지 않은 업체(현재 encar-api.com)는 매물·가격 이력을 마지막 확인 뒤 `retainDays`(30일)가 지나면 지운다. 날짜별 통계는 매물 번호·링크 없는 집계라 계속 둔다(→ `API.md`).
- 업무 완료 체크(`appSettings/homeTasks`)는 오늘 날짜만 저장.
- 사진 보정: 원본(`originals/`)은 그대로 두고 결과만 새 사진 번호로 바꿔 저장한다. 사진마다 적용한 스타일의 사본과 보정값을 `private/photos`에 남겨, 스타일을 고치거나 지워도 기존 사진은 바뀌지 않는다. 기록 없는 예전 사진을 원본에서 다시 만들면 번호판 확인을 다시 받는다. 글자 레이어는 차량 정보 변수({모델명} 등)로 저장하고, 결과 사진은 저장할 때 최신 차량 정보로 다시 만든다(`txv`).
- 예전 문서의 새 필드는 빈 값으로 처리한다(`withDefaults`). 기존 데이터 형식과 링크를 깨지 않는다.

## 실제·테스트·예시 데이터 구분
| 구분 | 위치 |
|---|---|
| 실제 | 배포 주소에서만 운영 Firebase에 연결 |
| 테스트 | 주소가 localhost면 항상 에뮬레이터(`demo-partners`). 운영에 테스트 자료를 넣지 않는다 |
| 예시 | 예시 모드: 탭 메모리, '예시 이미지' 표시, 끝내면 삭제 |
| 비공개 원본 | `private/`(git 제외). 수요분석 자료 등. 관리자가 직접 불러와 `insights`에 저장 |

Markdown 문서에 API 키, 고객 개인정보, 매입가·전략 자료를 적지 않는다.
