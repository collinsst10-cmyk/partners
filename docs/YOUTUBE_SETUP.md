# PARTNERS YouTube 연동

프로젝트는 `partners-8333e`이고 함수 리전은 `asia-northeast3`다. 대상은 [중고차파트너강대표](https://www.youtube.com/channel/UChHeNz6dd99zbti8WCRHong)다.

## Google Cloud와 OAuth

1. [Google Auth Platform](https://console.cloud.google.com/auth/overview?project=partners-8333e)에서 사이트 운영자 정보와 동의 화면을 설정한다. 외부 테스트 모드에서는 채널 소유자 Google 계정을 테스트 사용자로 추가한다. 테스트 모드에서 이 범위로 발급한 갱신 토큰은 보통 7일 후 만료되므로 지속 운영 전에 게시 상태와 Google에 표시되는 앱 검증 요구사항을 확인한다. [Google OAuth 토큰 만료 안내](https://developers.google.com/identity/protocols/oauth2#expiration)
2. OAuth 클라이언트 유형은 **웹 애플리케이션**으로 한다. 승인된 리디렉션 URI에 다음 주소를 전체 문자열 그대로 등록한다.

   ```text
   https://asia-northeast3-partners-8333e.cloudfunctions.net/youtubeOAuthCallback
   ```

   OAuth 웹 서버 흐름은 이 HTTPS 콜백을 사용한다. Firebase 로그인 공급자 설정은 그대로 둔다. [Google 웹 서버 OAuth 안내](https://developers.google.com/identity/protocols/oauth2/web-server)
3. 요청 범위는 `https://www.googleapis.com/auth/youtube.readonly`와 `https://www.googleapis.com/auth/yt-analytics.readonly`다. 공개 조회용 API 키의 API 제한 목록에는 **YouTube Data API v3**를 선택한다. 브라우저 HTTP 리퍼러 제한은 이 서버 호출 방식에 맞지 않는다. [API 키 제한](https://cloud.google.com/api-keys/docs/add-restrictions-api-keys)

## Secret Manager 등록

[Secret Manager](https://console.cloud.google.com/security/secret-manager?project=partners-8333e)에서 다음 이름으로 비밀을 만든다. 일반적인 Google Cloud 콘솔 입력을 사용하면 비밀이 명령 이력에 남지 않는다.

| 비밀 이름 | 초기 값 |
| --- | --- |
| `biz-youtube-key` | 공개 조회용 API 키 |
| `biz-youtube-client-key` | OAuth 웹 클라이언트 값의 JSON. 필드는 `client_id`, `client_secret` |
| `biz-youtube-oauth-key` | 채널 승인 때 콜백이 버전을 추가한다. 콘솔에서 초기 값 없이 만들 수 없으면 아래 CLI로 컨테이너만 만든다. |

```powershell
gcloud secrets create biz-youtube-oauth-key --project partners-8333e --replication-policy=automatic
```

함수 런타임 계정은 `biz-home@partners-8333e.iam.gserviceaccount.com`이다. 이 서비스 계정을 만들고 프로젝트의 `roles/datastore.user`를 부여한다. `biz-youtube-key`와 `biz-youtube-client-key` 각각에 `roles/secretmanager.viewer`와 `roles/secretmanager.secretAccessor`를 부여한다. 함수가 비밀 버전 목록에서 활성 버전을 찾은 후 값을 읽는 데 두 권한이 필요하다. `biz-youtube-oauth-key`에는 `roles/secretmanager.secretVersionManager`와 `roles/secretmanager.secretAccessor`를 부여한다. GA4를 이미 연결한 경우 `biz-ga4-key`에도 해당 함수 계정의 목록·읽기 권한을 부여한다. 배포자는 이 런타임 계정을 사용할 권한이 필요하다. [Secret Manager 액세스 제어](https://cloud.google.com/secret-manager/docs/access-control)

Secret Manager API, 두 YouTube API와 기존 Functions 2세대 배포 서비스의 활성 상태를 확인한다. Firebase 프로젝트의 기존 요금제를 확인하고 신규 결제 연결이나 요금제 변경은 승인 후 진행한다.

## 배포와 채널 소유자 승인

1. 저장소 루트에서 기존 Firebase 배포 계정으로 `firebase deploy --project partners-8333e --only functions:businessHome,functions:youtubeOAuthCallback,firestore:rules`를 실행하고 기존 GitHub Pages 게시 절차로 모바일 앱을 함께 반영한다. 공개 콜백은 Google의 브라우저 리디렉션을 받으며, 시작 함수는 기존 Firebase 대표 관리자 로그인과 역할을 확인한다.
2. 매형이 [PARTNERS Business](https://collinsst10-cmyk.github.io/partners/biz/#/ops/youtube)에 대표 관리자 계정으로 로그인한다. **운영관리 → 외부 서비스 연동 → YouTube 계정 연결**을 누른다.
3. Google 화면에서 **중고차파트너강대표** 채널을 소유한 계정을 선택하고 두 읽기 항목을 허용한다. 브랜드 계정 선택 화면이 나오면 해당 채널을 선택한다. 돌아온 화면에서 연결 상태와 HOME의 Overview·YouTube 통계를 확인한다. 자동 갱신 권한이 취소되거나 만료되면 **YouTube 권한 다시 승인**을 사용한다.
4. Firebase 서버가 만료 시간, 일회용 OAuth state, PKCE, 시작자의 대표 권한과 승인된 채널 ID를 확인한다. 갱신 토큰은 Secret Manager에 저장하고 브라우저에는 연결 결과만 전달한다. 연결 전 통계는 미연동 또는 승인 필요로 표시한다.

## 예상 비용

- 소규모 사용과 기존 무료 할당량 여유를 전제로 추가 비용은 **월 US$0 예상**이다. YouTube 공개 조회는 활성 인스턴스에서 6시간, 내부 통계는 1시간 캐시한다. 재시작 시 캐시는 다시 채워지며, YouTube API는 프로젝트 할당량의 적용을 받는다. [YouTube Data API 할당량](https://developers.google.com/youtube/data/determine_quota_cost)
- Secret Manager 무료 한도는 결제 계정의 활성 버전 6개와 월 접근 10,000회다. 다른 서비스가 사용하는 비밀도 함께 계산한다. 한도를 넘는 자동 복제 비밀은 활성 버전당 약 US$0.06/월, 추가 접근은 10,000회당 US$0.03이다. [Secret Manager 요금](https://cloud.google.com/secret-manager/pricing)
- Functions 2세대의 실행·네트워크, Firestore, 빌드 및 이미지 저장소는 기존 프로젝트 사용량과 합산된다. 상시 실행 인스턴스는 설정하지 않았다. [Firebase 요금](https://firebase.google.com/pricing)

## 확인 범위

OAuth state 변조·만료·재사용, 다른 채널·권한 누락·관리자 권한 회수, 서버 측 토큰 갱신을 테스트했다. Chrome 모바일 에뮬레이션의 320·390·430px에서 외부 서비스 연동 메뉴와 승인 전 상태를 확인했다. 실제 Secret 값 등록, 운영 함수 배포, 채널 소유자 승인과 운영 API 응답은 별도 확인이 필요하다.
