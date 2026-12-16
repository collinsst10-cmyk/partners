// PARTNERS 앱(PWA) 서비스 워커. 고객용 화면만 다룬다.
// 화면 주소(HTML): 항상 네트워크 먼저. 브라우저 캐시(GitHub Pages 10분)도 거치지 않고 서버에 바뀌었는지 묻는다. 매물·가격·문구가 바로 바뀌어야 하므로.
// 화면 부품(JS·CSS·아이콘·이미지): 저장본으로 바로 열고 뒤에서 서버에 확인해 새것으로 바꿔 둔다. 메뉴를 옮길 때 부품마다 서버를 기다리던 지연(부품이 부품을 부르는 6~7단계)을 없앤다.
//   새로 배포된 것을 놓치지 않게: 화면 주소의 응답(ETag·Last-Modified)이 이전과 다르거나 더 새것이면 부품 저장본을 모두 지우고 그 화면부터 서버에서 새로 받는다.
// 연결이 끊겼을 때는 저장해 둔 화면을, 그것도 없으면 오프라인 안내를 보인다.
// 관리용(/admin/)·업무 앱(/biz/), 다른 사이트(Firebase·글꼴 등), GET 이 아닌 요청은 건드리지 않는다.
// 화면 파일을 크게 바꾸면 VER 를 올린다. 이전 저장분은 새 워커가 켜질 때 지운다.
const VER = 'partners-v10';
const OFFLINE = new URL('offline.html', self.registration.scope).href;
const PRE = ['offline.html', 'assets/icons/icon-192.png', 'manifest.webmanifest'].map(p => new URL(p, self.registration.scope).href);
const STAMP = new URL('__deploy', self.registration.scope).href; // 마지막으로 본 배포 표시(화면 응답의 Last-Modified·ETag)
const DROP = new URL('__drop', self.registration.scope).href; // 부품 확인 중 새 배포를 알아챔 → 다음 화면 이동 때 저장본을 모두 지운다

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VER).then(c => c.addAll(PRE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('partners-') && k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

const mine = url => url.origin === location.origin && url.href.startsWith(self.registration.scope) && !url.pathname.includes('/admin/') && !url.pathname.includes('/biz/');
const isPage = (req, url) => req.mode === 'navigate' || req.destination === 'document' || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
const keep = (req, res) => { if (res.ok && res.type === 'basic') { const copy = res.clone(); return caches.open(VER).then(c => c.put(req, copy)).catch(() => {}); } };
const fresh = req => fetch(new Request(req, { cache: 'no-cache' }));

// 배포가 바뀌었는지: 같은 화면의 ETag 가 달라졌거나, Last-Modified 가 지금까지 본 것보다 새로우면
async function deployChanged(req, res) {
  const c = await caches.open(VER), [old, st] = await Promise.all([c.match(req), c.match(STAMP)]);
  const lm = Date.parse(res.headers.get('last-modified') || '') || 0, seen = st ? +(await st.text()) || 0 : 0;
  const et = res.headers.get('etag'), oldEt = old?.headers.get('etag');
  const changed = (et && oldEt && et !== oldEt) || (lm && lm > seen && seen > 0);
  if (lm > seen) await c.put(STAMP, new Response(String(lm)));
  return changed;
}
async function dropParts() {
  const c = await caches.open(VER), keys = await c.keys();
  await Promise.all(keys.filter(r => { const u = new URL(r.url); return u.href !== STAMP && !PRE.includes(u.href) && !isPage(r, u); }).map(r => c.delete(r)));
  checked.clear();
}

// 같은 부품을 짧은 시간에 여러 번 확인하지 않는다. 새 배포는 화면 주소 응답으로 알아채 저장본을 지우므로(dropParts),
// 부품마다의 확인은 10분에 한 번이면 된다. 메뉴를 옮길 때마다 부품 수십 개를 다시 묻던 통신이 사진·매물 자료와 다투던 것(버벅임)을 없앤다.
// 휴대폰은 워커를 자주 껐다 켜서 메모리 기록이 사라지므로 저장본이 받아진 시각(Date)도 함께 본다
const checked = new Map(), RECHECK_MS = 6e5;
function revalidate(req, hit) {
  const k = req.url, t = checked.get(k) || Date.parse(hit?.headers.get('date') || '') || 0;
  if (t && Date.now() - t < RECHECK_MS) return;
  checked.set(k, Date.now());
  return fresh(req).then(async res => {
    // 부품이 바뀌었으면(새 배포) 이 하나만 새것으로 바꾸지 않는다. 지금 화면은 이전 부품끼리 그대로 두고,
    // 다음 화면 이동 때 저장본을 한꺼번에 비워 새 부품끼리 받는다. 옛 부품과 새 부품이 섞이면 모듈 연결이 실패해 빈 화면이 된다(v3.91).
    if (res.ok && hit && partChanged(hit, res)) return caches.open(VER).then(c => c.put(DROP, new Response('1')));
    return keep(req, res);
  }).catch(() => checked.delete(k));
}
const partChanged = (a, b) => { const h = (r, n) => r.headers.get(n); const e1 = h(a, 'etag'), e2 = h(b, 'etag'), l1 = h(a, 'last-modified'), l2 = h(b, 'last-modified'); return e1 && e2 ? e1 !== e2 : !!(l1 && l2 && l1 !== l2); };

self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || !mine(url)) return;
  if (isPage(req, url)) {
    e.respondWith((async () => {
      try {
        const res = await fresh(req);
        if (res.ok && res.type === 'basic') { if (await deployChanged(req, res).catch(() => false) || await caches.match(DROP)) await dropParts(); await keep(req, res); }
        return res;
      } catch (err) {
        const hit = await caches.match(req);
        if (hit) return hit;
        if (req.mode === 'navigate') return (await caches.match(OFFLINE)) || Response.error();
        throw err;
      }
    })());
    return;
  }
  e.respondWith((async () => {
    const hit = await caches.match(req);
    if (hit) { e.waitUntil(Promise.resolve(revalidate(req, hit))); return hit; }
    const res = await fresh(req);
    checked.set(req.url, Date.now());
    e.waitUntil(Promise.resolve(keep(req, res)));
    return res;
  })());
});

// 서비스 워커가 켜지기 전에 이미 받은 부품(첫 방문)을 저장해 둔다. 다음 메뉴부터 바로 열리게
self.addEventListener('message', e => {
  if (e.data?.type !== 'warm' || !Array.isArray(e.data.urls)) return;
  e.waitUntil(caches.open(VER).then(async c => {
    for (const u of e.data.urls.slice(0, 80)) {
      let url; try { url = new URL(u); } catch { continue; }
      if (!mine(url) || isPage({}, url) || await c.match(u)) continue;
      try { const res = await fetch(u); if (res.ok && res.type === 'basic') await c.put(u, res); } catch {}
    }
  }));
});

// 휴대폰 알림(서버 함수 notifyVehicle이 FCM 데이터 메시지로 보냄): 관심차량 가격 인하·희망 모델 입고
self.addEventListener('push', e => {
  let d = {}; try { const j = e.data?.json() || {}; d = j.data || j; } catch {}
  if (!d.title) return;
  e.waitUntil(self.registration.showNotification(d.title, { body: d.body || '', icon: new URL('assets/icons/icon-192.png', self.registration.scope).href, tag: d.link || 'partners', data: { link: d.link || self.registration.scope } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const link = e.notification.data?.link || self.registration.scope;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.startsWith(self.registration.scope) && !x.url.includes('/biz/') && !x.url.includes('/admin/'));
    return c ? c.focus().then(w => (w || c).navigate(link)).catch(() => self.clients.openWindow(link)) : self.clients.openWindow(link);
  }));
});
