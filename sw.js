// PARTNERS 앱(PWA) 서비스 워커. 고객용 화면만 다룬다.
// 원칙: 항상 네트워크를 먼저 쓴다(매물·가격이 바로 바뀌어야 하므로). 브라우저 캐시(GitHub Pages 10분)도 거치지 않고 서버에 바뀌었는지 묻는다(바뀌지 않았으면 짧은 304 응답). 연결이 끊겼을 때만 저장해 둔 화면을, 그것도 없으면 오프라인 안내를 보인다.
// 관리용(/admin/), 다른 사이트(Firebase·글꼴 등), GET 이 아닌 요청은 건드리지 않는다.
// 화면 파일을 크게 바꾸면 VER 를 올린다. 이전 저장분은 새 워커가 켜질 때 지운다.
const VER = 'partners-v5';
const OFFLINE = new URL('offline.html', self.registration.scope).href;
const PRE = ['offline.html', 'assets/icons/icon-192.png', 'manifest.webmanifest'].map(p => new URL(p, self.registration.scope).href);

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(PRE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('partners-') && k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const mine = url => url.origin === location.origin && url.href.startsWith(self.registration.scope) && !url.pathname.includes('/admin/');

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || !mine(url)) return;
  e.respondWith((async () => {
    try {
      const res = await fetch(new Request(req, { cache: 'no-cache' }));
      // 정상 응답만 저장한다. 화면 주소의 검색어(차량 id 등)는 그대로 구분해 저장된다
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(VER).then(c => c.put(req, copy)).catch(() => {}); }
      return res;
    } catch (err) {
      const hit = await caches.match(req);
      if (hit) return hit;
      if (req.mode === 'navigate') return (await caches.match(OFFLINE)) || Response.error();
      throw err;
    }
  })());
});
