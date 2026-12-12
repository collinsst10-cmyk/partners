// Read-only mobile baseline and regression capture. Uses the existing Playwright test stack.
const { chromium, devices } = require('playwright');

const site = new URL(process.env.SITE || 'https://collinsst10-cmyk.github.io/partners/');
if (!site.pathname.endsWith('/')) site.pathname += '/';
const round = n => Math.round(n);
const storageObject = url => {
  const u = new URL(url);
  return u.hostname === 'firebasestorage.googleapis.com' ? decodeURIComponent(u.pathname.split('/o/')[1] || '') : '';
};

async function capture(context, path, visit) {
  const page = await context.newPage();
  try {
    const cdp = await context.newCDPSession(page);
    const requests = new Map();
    await cdp.send('Network.enable');
    if (process.env.SLOW === '1') await cdp.send('Network.emulateNetworkConditions', {
      offline: false, latency: 150, downloadThroughput: 200000, uploadThroughput: 93750,
    });
    cdp.on('Network.requestWillBeSent', ({ requestId, request, timestamp, type }) => {
      const object = storageObject(request.url);
      if (type === 'Image' || object) requests.set(requestId, { url: request.url, object, start: timestamp, kind: type });
    });
    cdp.on('Network.responseReceived', ({ requestId, response, timestamp }) => {
      const r = requests.get(requestId);
      if (!r) return;
      r.status = response.status;
      r.ttfbMs = round((timestamp - r.start) * 1000);
      r.cacheControl = Object.entries(response.headers).find(([k]) => k.toLowerCase() === 'cache-control')?.[1];
      r.cache = Boolean(r.cache || response.fromDiskCache || response.fromServiceWorker || response.fromPrefetchCache);
      r.headersAt = timestamp;
    });
    cdp.on('Network.requestServedFromCache', ({ requestId }) => {
      if (requests.has(requestId)) requests.get(requestId).cache = true;
    });
    cdp.on('Network.loadingFinished', ({ requestId, timestamp, encodedDataLength }) => {
      const r = requests.get(requestId);
      if (!r) return;
      r.transferBytes = encodedDataLength;
      if (r.headersAt) r.downloadMs = round((timestamp - r.headersAt) * 1000);
    });
    cdp.on('Network.loadingFailed', ({ requestId, errorText }) => {
      if (requests.has(requestId)) requests.get(requestId).error = errorText;
    });
    await page.addInitScript(() => {
      const state = window.__imagePerformance = { lcp: null, cls: 0, imageCls: 0, loads: new WeakMap() };
      for (const type of ['largest-contentful-paint', 'layout-shift']) {
        if (!PerformanceObserver.supportedEntryTypes.includes(type)) continue;
        new PerformanceObserver(list => {
          for (const e of list.getEntries()) {
            if (type === 'largest-contentful-paint') state.lcp = Math.round(e.startTime);
            else if (!e.hadRecentInput) {
              state.cls += e.value;
              if (e.sources.some(s => s.node?.nodeName === 'IMG')) state.imageCls += e.value;
            }
          }
        }).observe({ type, buffered: true });
      }
      document.addEventListener('load', ({ target: img }) => {
        if (img.nodeName !== 'IMG') return;
        const loaded = performance.now();
        const sample = { loadedMs: Math.round(loaded), postLoadDecodeWaitMs: null, nextFrameMs: null };
        state.loads.set(img, sample);
        img.decode().then(() => {
          sample.postLoadDecodeWaitMs = Math.round(performance.now() - loaded);
          requestAnimationFrame(() => requestAnimationFrame(() => { sample.nextFrameMs = Math.round(performance.now()); }));
        }).catch(() => {});
      }, true);
    });
    const response = await page.goto(new URL(path, site).href, { waitUntil: 'domcontentloaded', timeout: 30000 });
    if (!response?.ok()) throw new Error(`Navigation returned HTTP ${response?.status()}`);
    const settleMs = Number(process.env.SETTLE_MS || 8000);
    await new Promise(resolve => setTimeout(resolve, settleMs));
    const snapshot = await page.evaluate(() => {
      const state = window.__imagePerformance;
      const images = [...document.images].filter(img => {
        const r = img.getBoundingClientRect();
        return r.width && r.height && r.top < innerHeight && r.bottom > 0 && r.left < innerWidth && r.right > 0 && img.checkVisibility({ opacityProperty: true, visibilityProperty: true });
      }).map(img => ({
        url: img.currentSrc || img.src, w: img.naturalWidth, h: img.naturalHeight,
        ready: img.complete && img.naturalWidth > 0, loading: img.loading, priority: img.fetchPriority,
        ...state.loads.get(img),
      }));
      return { lcpMs: state.lcp, cls: state.cls, imageSourceCls: state.imageCls, images };
    });
    const frequencies = new Map();
    for (const r of requests.values()) frequencies.set(r.url, (frequencies.get(r.url) || 0) + 1);
    const connections = [...requests.values()].map(({ url, start, headersAt, ...r }) => ({
      ...r, asset: r.object || new URL(url).pathname, repeated: frequencies.get(url) > 1,
      urlLookup: Boolean(r.object && new URL(url).searchParams.get('alt') !== 'media' && r.kind !== 'Image'),
    }));
    const firstScreenImages = snapshot.images.map(({ url, ...img }) => ({ ...img, asset: url ? storageObject(url) || new URL(url).pathname.slice(0, 250) : '' }));
    return { path, visit, settleMs, ...snapshot, images: firstScreenImages, connections };
  } finally {
    await page.close();
  }
}

async function main() {
  const browser = await chromium.launch({ executablePath: process.env.CHROME || undefined });
  try {
    const context = await browser.newContext({ ...devices['Pixel 7'], reducedMotion: 'reduce' });
    const paths = process.argv.slice(2);
    for (const visit of ['first', 'repeat']) {
      for (const path of paths.length ? paths : ['', 'cars/', 'cars/?wish=1']) {
        console.log(JSON.stringify(await capture(context, path, visit)));
      }
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
