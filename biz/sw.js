// PARTNERS Business(/biz/) 서비스 워커. 설치와 오프라인 안내만 맡는다.
// 업무 자료(상담·매물·고객)는 저장하지 않는다. 화면 파일은 항상 네트워크 먼저, 끊겼을 때만 저장본을 쓴다.
const VER = 'biz-v2';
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

// 휴대폰 알림(서버 함수 notify가 FCM 데이터 메시지로 보냄): 앱을 보고 있으면 화면 안 알림이 이미 있으므로 띄우지 않는다
self.addEventListener('push', e => {
  let d = {}; try { const j = e.data?.json() || {}; d = j.data || j; } catch {}
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    if (cs.some(c => c.focused && c.visibilityState === 'visible')) return;
    return self.registration.showNotification(d.title || 'PARTNERS Business', { body: d.body || '', icon: '../assets/icons/icon-192.png', badge: '../assets/icons/icon-192.png', tag: d.link || 'biz', renotify: true, data: { link: d.link || './' } });
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const link = e.notification.data?.link || './';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.startsWith(self.registration.scope));
    return c ? c.focus().then(w => (w || c).navigate(link)).catch(() => self.clients.openWindow(link)) : self.clients.openWindow(link);
  }));
});
