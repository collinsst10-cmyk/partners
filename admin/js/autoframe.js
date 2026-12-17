// 사진 구도 자동 맞춤(업무앱·PC 공용). 고객 화면에서 잘리면 안 되는 영역(ft·fb)이 없는 사진을 찾아
// 업무앱 업로드와 같은 AI 작업(photos)으로 정해 vehicleMedia에 넣는다. PC에서 올린 사진·v3.84 이전 사진이 대상
// 앱을 열 때 뒤에서 한 번 돈다. 차량 rev가 그대로면(사진이 안 바뀌었으면) 다시 읽지 않는다(이 기기 기억)
import { fs, mediaPath, demo } from '../../js/core/firebase.js';
import * as api from './api.js';

const KEY = 'partners.frameDone', MAX_CALLS = 30;
let running = null;
const shrink = blob => createImageBitmap(blob).then(im => { const k = Math.min(1, 512 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', .8); });

export function autoFrame() { return running ||= run().finally(() => { running = null; }); }
async function run() {
  if (demo || !api.currentUser()) return 0;
  const { call, settings, ready } = await import('./ai-service.js');
  if (!ready(await settings())) return 0;
  let done = {}; try { done = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch {}
  const f = await fs(), vs = (await api.listVehicles()).filter(v => !v.deletedAt && !v.isTest && done[v.id] !== (v.rev ?? 0));
  let calls = 0, n = 0;
  for (const v of vs) {
    const ms = (await f.getDocs(f.collection(f.db, 'vehicles', v.id, 'vehicleMedia'))).docs.map(d => ({ id: d.id, ...d.data() })).filter(m => !(m.ft >= 0) && !m.fa && m.type !== 'video');
    let ok = true;
    for (let k = 0; k < ms.length; k += 8) {
      if (calls >= MAX_CALLS) return n; // 한 번에 너무 많이 쓰지 않는다. 남은 건 다음에 앱을 열 때
      const part = ms.slice(k, k + 8);
      try {
        const images = await Promise.all(part.map(async m => shrink(await (await fetch(await api.adminUrl(mediaPath(v.id, m.id, 's')))).blob())));
        calls++;
        const r = await call('run', { vid: v.id, task: 'photos', data: { count: part.length }, images }), got = new Map((r.text?.items || []).map(x => [x.i, x]));
        // 못 정한 사진은 fa(시도함)만 남겨 다시 보내지 않는다(고객 화면은 가운데 기준)
        await Promise.all(part.map((m, i) => { const x = got.get(i); return f.updateDoc(f.doc(f.db, 'vehicles', v.id, 'vehicleMedia', m.id), x?.t != null ? { ft: x.t, fb: x.b } : { fa: true }).then(() => { if (x?.t != null) n++; }); }));
      } catch (e) { console.warn('사진 구도 자동 맞춤 실패', v.id, e); ok = false; break; }
    }
    if (ok) { done[v.id] = v.rev ?? 0; try { localStorage.setItem(KEY, JSON.stringify(done)); } catch {} }
  }
  return n;
}
