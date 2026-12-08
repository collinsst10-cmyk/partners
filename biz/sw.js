// PARTNERS Business(/biz/) 서비스 워커. 설치와 오프라인 안내만 맡는다.
// 업무 자료(상담·매물·고객)는 저장하지 않는다. 화면 파일은 항상 네트워크 먼저, 끊겼을 때만 저장본을 쓴다.
const VER = 'biz-v1';
self.addEventListener('install', e => { e.waitUntil(caches.open(VER).then(c => c.addAll(['./', 'biz.css'])).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('biz-') && x !== VER).map(x => caches.delete(x)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  // 같은 주소의 /biz/ 화면 파일(GET)만. Firebase·사진·다른 화면은 건드리지 않는다
  if (r.method !== 'GET' || u.origin !== location.origin || !u.href.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(new Request(r, { cache: 'no-cache' })).then(res => {
    if (res.ok && res.type === 'basic') { const c = res.clone(); caches.open(VER).then(x => x.put(r, c)).catch(() => {}); }
    return res;
  }).catch(async () => (await caches.match(r)) || (r.mode === 'navigate' ? caches.match('./') : Response.error())));
});
