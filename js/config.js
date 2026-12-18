// Firebase 웹 앱 설정. Firebase 콘솔 > 프로젝트 설정 > 내 앱 에서 복사해 넣습니다.
// 이 값은 공개되어도 되는 식별자입니다. 실제 접근 권한은 firestore.rules / storage.rules 가 막습니다.
// 서비스 계정 키(JSON)나 비밀번호는 절대 여기에 넣지 마세요.
export const firebaseConfig = {
  apiKey: 'AIzaSyDvAUsyHyDvil1Mdvv3T5Wd5zwrRmMA-_8',
  authDomain: 'partners-8333e.firebaseapp.com',
  projectId: 'partners-8333e',
  storageBucket: 'partners-8333e.firebasestorage.app',
  appId: '1:957653512159:web:8af844394efc70f4e31e6a',
  // 휴대폰 알림(FCM)에 꼭 필요하다(없으면 알림 켜기가 missing-app-config-values로 실패). 프로젝트 번호 = appId 가운데 숫자
  messagingSenderId: '957653512159',
};

// 공개 키(브라우저에 있어도 되는 값). 비어 있으면 그 기능은 꺼진다.
// appCheck: Firebase 콘솔 > App Check > 웹 앱 Fraud Defense(reCAPTCHA Enterprise) 사이트 키(가짜 접수·과금 공격 방어)
// vapid: Firebase 콘솔 > 프로젝트 설정 > 클라우드 메시징 > 웹 푸시 인증서의 키 쌍(업무앱 휴대폰 알림)
// ga: Google Analytics 4 측정 ID(G-로 시작, 운영관리 '이용 통계'가 켜져 있을 때만 고객 화면에서 사용)
export const siteKeys = { appCheck: '6LcBG0cuAAAAAOlTkKMQUffJknREaekcnuGs98Ek', vapid: 'BBb9T5GYBDUlvzo2NhCngWMAHEhYEHqBg9CujfIEpxy9pvgun1_VN4hOhJ3JsXVNd6woeEmD2lbl7g6riVdhqmI', ga: 'G-KNFPHP83EB' };
