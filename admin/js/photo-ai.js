// PC 매물등록 사진 AI 자동 처리(v4.67): 업무앱(biz/js/shoot.js, v4.42)과 같은 AI 작업(photos)으로
// 구도 분류, 고객 화면 잘림 영역(ft·fb), 번호판 자동 가림, 개인정보 자동 확인을 한다. 사람이 보이는 사진은 대표가 직접 확인한다.
// 사진을 올린 직후, 그리고 편집 화면을 열 때 아직 확인되지 않은 저장된 사진(PC에서 올린 예전 사진)에 한 번 돈다.
import { SHOTS } from '../../js/core/shots.js';
import { plateMask, autoChecked } from '../../biz/js/review-calc.js';

// 작은 사진(긴 변 512px, JPEG) — 업무앱과 같은 크기
export const thumb = src => new Promise((ok, no) => { const im = new Image(); im.onload = () => { const k = Math.min(1, 512 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', .7)); }; im.onerror = no; im.src = src; });

let aiP = null;
const aiApi = () => aiP ??= import('./ai-service.js').then(async a => (await a.settings().then(a.ready).catch(() => false)) ? a : null).catch(() => null);

// 이 기기에서 이미 AI가 본 저장 사진(사람이 보여 확인으로 못 넘긴 사진을 열 때마다 다시 보내지 않는다)
const SEEN = 'partners.photoAiSeen', idOf = m => m.orig || m.id; // 다시 만들면 id가 바뀌므로 원본 기준
const seen = () => { try { return new Set(JSON.parse(localStorage.getItem(SEEN) || '[]')); } catch { return new Set(); } };
const remember = ids => { try { localStorage.setItem(SEEN, JSON.stringify([...seen(), ...ids].slice(-2000))); } catch {} };
export const unseen = list => { const s = seen(); return list.filter(m => !s.has(idOf(m))); };

// items: 사진들, url(m): 작은 사진 주소, kit: mediaKit(가림을 넣고 원본에서 다시 만든다), step(text): 진행 문구
// 결과 { n: 구도 정한 장수, mask, person, ok }. AI 설정이 없으면 null
export async function photoAi(items, { vid, url, kit, step = () => {} }) {
  if (!items.length) return null;
  const a = await aiApi(); if (!a) return null;
  const R = { n: 0, mask: 0, person: 0, ok: 0, done: 0 };
  for (let k = 0; k < items.length; k += 8) {
    const part = items.slice(k, k + 8); step(`AI가 사진을 정리하는 중 ${k}/${items.length}`);
    try {
      const images = await Promise.all(part.map(async m => thumb(await url(m))));
      const r = await a.call('run', { vid, task: 'photos', data: { count: part.length }, images });
      for (const x of r.text?.items || []) {
        const m = part[x.i]; if (!m) continue;
        if (x.t != null) { m.ft = x.t; m.fb = x.b; }
        if (!m.shot && x.shot !== 'misc' && SHOTS[x.shot]) { m.shot = x.shot; m.category = SHOTS[x.shot].cat; R.n++; }
        // 번호판: AI 상자를 모자이크로(원본은 그대로). 지금 사진에서 찾은 번호판이라 예전 가림 다시 확인(recheck)은 필요 없다. 회전·수평·자르기를 한 사진은 위치가 달라 손대지 않는다
        let masked = !!m.ed?.masks?.length;
        if (x.p && !masked && !m.ed?.crop && !m.ed?.rot && !m.ed?.tilt) { kit.edit(m).masks = [plateMask(x.p)]; delete m.recheck; kit.queue(m); masked = true; R.mask++; }
        if (x.person) R.person++;
        if (!m.checked && autoChecked(m.shot || x.shot, masked, x.person)) { m.checked = true; R.ok++; }
      }
      R.done += part.length; remember(part.map(idOf));
    } catch (e) { console.error('사진 AI 자동 처리 실패', e); R.err = e; break; }
  }
  step('');
  return R;
}

// 처리 결과 한 줄(업무앱 사진 상태 줄과 같은 말)
export const aiNote = R => R ? [R.n && `구도 ${R.n}장 분류`, R.mask && `번호판 ${R.mask}장 가림`, R.ok && `개인정보 ${R.ok}장 확인`, R.person && `사람이 보이는 사진 ${R.person}장은 직접 확인`].filter(Boolean).join(' · ') : '';
