// CONTENT STUDIO › 매물 세로 영상(v4.66): 차량을 고르면 등록 사진과 확인된 정보로 세로 영상(9:16, 1080×1920)을 만든다.
// 브라우저 캔버스로 그리고 MediaRecorder로 저장하므로 서버 비용이 없다. 재생은 이 화면 안에서 한다(외부 사이트로 보내지 않음).
// 자막은 입력된 값만 쓴다(빈 값·미확인은 넣지 않음). 번호판·얼굴 확인을 마친 사진만 고를 수 있다. 자동 업로드는 하지 않는다.
import { $, $$, html, set, toast, num, man } from '../../js/core/util.js';
import { fullName, keyFacts, confirmedOptions, STATUS } from '../../js/core/model.js';
import { mediaPath } from '../../js/core/firebase.js';
import * as api from './api.js';
import { head, sec, empty } from './kit.js';

const W = 1080, H = 1920, FPS = 30, END = 2.6;
const LEN = { 15: { n: 5, d: 2.5 }, 30: { n: 9, d: 3 } };
const FONT = '"Pretendard Variable",Pretendard,"Malgun Gothic",sans-serif', BRAND = 'Montserrat,' + FONT;
const isFlaw = m => /^차량 상태/.test(m.category || '');

// 확인된 값으로만 장면 자막을 만든다. [큰 글자, 작은 글자]
export function captions(v) {
  const year = v.year ? `${v.year}년식` : '', km = v.km >= 0 && v.km != null ? `${v.km >= 10000 ? `${(v.km / 10000).toFixed(1).replace(/\.0$/, '')}만` : num(v.km)}km` : '';
  const out = [[fullName(v), [year, km].filter(Boolean).join(' · ')]];
  const facts = keyFacts(v).map(f => f[0]);
  if (facts.length) out.push([facts.slice(0, 2).join(' · '), facts.slice(2).join(' · ')]);
  if (v.ev?.range) out.push([`완충 주행 ${num(v.ev.range)}km`, v.ev.soh != null ? `배터리 상태 ${v.ev.soh}%` : '']);
  const op = confirmedOptions(v).filter(o => !facts.includes(o));
  if (op.length) out.push([op[0], op.slice(1, 3).join(' · ')]);
  if (v.price && ['available', 'contract'].includes(v.status)) out.push([man(v.price), STATUS[v.status] === '판매 가능' ? '' : STATUS[v.status]]);
  return out;
}

export default async function (box) {
  const [vs, dealer] = await Promise.all([api.listVehicles(), api.getDealer().catch(() => null)]);
  const cars = vs.filter(v => !v.deletedAt && !v.isTest && v.photoCount).sort((a, b) => (a.status === 'sold') - (b.status === 'sold') || (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
  const S = { v: null, media: [], pick: [], len: 15, cap: [], imgs: new Map(), raf: 0, rec: null };
  const mime = ['video/mp4;codecs=avc1', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported?.(t));

  set(box, html`${head('매물 세로 영상', '차량을 고르면 등록한 사진과 확인된 정보로 릴스·쇼츠·당근용 세로 영상을 만듭니다. 화면에서 바로 재생해 보고 파일로 저장해 올리세요.')}
    ${cars.length ? html`<div class="vmk">
      <aside class="vmk__cars" aria-label="차량 선택"><ul>${cars.map(v => html`<li><button type="button" data-v="${v.id}"><span class="vmk__th">${v.cover ? html`<img data-path="${mediaPath(v.id, v.cover.mid, 's')}" alt="">` : ''}</span><b>${fullName(v)}</b><small>${[v.year && `${v.year}년`, STATUS[v.status]].filter(Boolean).join(' · ')}</small></button></li>`)}</ul></aside>
      <section class="vmk__stage"><div class="vmk__frame"><canvas id="vcv" width="${W}" height="${H}" aria-label="영상 미리보기"></canvas><p class="vmk__msg" id="vmsg">왼쪽에서 차량을 고르세요</p></div>
        <div class="vmk__ctl"><button class="btn" type="button" id="vplay" disabled>재생</button><button class="btn btn--main" type="button" id="vsave" disabled>영상 저장</button></div>
        <p class="muted small" id="vinfo">${mime ? `저장 형식: ${mime.startsWith('video/mp4') ? 'MP4' : 'WebM(인스타그램은 MP4 변환 필요)'} · 소리 없음` : '이 브라우저는 영상 저장을 지원하지 않습니다. Chrome을 써 주세요.'}</p></section>
      <section class="vmk__opt" id="vopt"></section></div>`
    : empty('영상으로 만들 차량이 없습니다', '사진을 올린 차량이 있어야 합니다.', html`<a class="btn btn--main" href="#/vehicles/new">신규 차량 등록</a>`)}`);
  if (!cars.length) return;
  $$('img[data-path]', box).forEach(async i => { i.src = await api.adminUrl(i.dataset.path).catch(() => ''); });
  const cv = $('#vcv', box), cx = cv.getContext('2d'), msg = t => { const m = $('#vmsg', box); m.textContent = t || ''; m.hidden = !t; };
  document.fonts?.load(`700 80px ${FONT}`).catch(() => {}); document.fonts?.load(`600 40px ${BRAND}`).catch(() => {});

  // 사진은 fetch → 비트맵으로 받아 캔버스가 오염되지 않게 한다(저장 가능)
  const bitmap = id => { if (!S.imgs.has(id)) S.imgs.set(id, api.adminUrl(mediaPath(S.v.id, id, 'l')).then(u => fetch(u)).then(r => r.blob()).then(toImg).catch(() => null)); return S.imgs.get(id); };
  // SVG 등 비트맵으로 못 여는 사진(예시 화면)은 같은 출처 주소의 이미지로 연다(캔버스 오염 없음)
  const toImg = b => createImageBitmap(b).catch(() => new Promise((ok, no) => { const i = new Image(), u = URL.createObjectURL(b); i.onload = () => { ok(i); }; i.onerror = no; i.src = u; }));
  const total = () => S.pick.length * LEN[S.len].d + END;

  async function pickCar(id) {
    stop(); $$('[data-v]', box).forEach(b => b.setAttribute('aria-pressed', b.dataset.v === id));
    msg('사진을 불러오는 중'); S.imgs.clear();
    const d = await api.loadVehicle(id); if (!d) return msg('차량을 찾지 못했습니다');
    S.v = d.vehicle; S.media = d.media.filter(m => m.checked && !isFlaw(m));
    resetPick(); drawOpt(); $('#vplay', box).disabled = $('#vsave', box).disabled = true;
    if (!S.media.length) return msg('번호판·얼굴 확인을 마친 사진이 없습니다. 매물 등록의 사진 단계에서 확인해 주세요.');
    await Promise.all(S.pick.map(bitmap)); msg(''); frame(0.6);
    $('#vplay', box).disabled = false; $('#vsave', box).disabled = !mime;
  }
  function resetPick() { S.pick = S.media.slice(0, LEN[S.len].n).map(m => m.id); const c = captions(S.v); S.cap = S.pick.map((_, i) => c[i] || ['', '']); }

  function drawOpt() {
    const c = S.cap;
    set($('#vopt', box), html`${sec('길이', html`<div class="seg" role="group" aria-label="영상 길이">${Object.keys(LEN).map(k => html`<button type="button" data-len="${k}" aria-pressed="${+k === S.len}">${k}초</button>`)}</div>`)}
      ${sec(`장면 ${S.pick.length}개`, S.pick.length ? html`<ol class="vmk__sc">${S.pick.map((id, i) => html`<li data-i="${i}"><img data-path="${mediaPath(S.v.id, id, 's')}" alt=""><span><input data-c="0" value="${c[i]?.[0] || ''}" maxlength="24" placeholder="큰 자막(비우면 사진만)" aria-label="장면 ${i + 1} 큰 자막"><input data-c="1" value="${c[i]?.[1] || ''}" maxlength="32" placeholder="작은 자막" aria-label="장면 ${i + 1} 작은 자막"></span><button type="button" class="icon" data-rm aria-label="장면 ${i + 1} 빼기">✕</button></li>`)}</ol>` : html`<p class="muted">사진을 아래에서 고르세요.</p>`,
        html`<button class="btn btn--text" type="button" data-reset>자동으로 다시</button>`)}
      ${S.media.length > S.pick.length ? sec('사진 더하기', html`<div class="vmk__add">${S.media.filter(m => !S.pick.includes(m.id)).map(m => html`<button type="button" data-add="${m.id}" aria-label="${m.category || '사진'} 장면에 더하기"><img data-path="${mediaPath(S.v.id, m.id, 's')}" alt=""></button>`)}</div>`) : ''}
      <p class="muted small">자막은 등록된 정보로 자동 작성했습니다. 확인하지 않은 정보는 넣지 않습니다. 마지막 장면은 PARTNERS 상담 안내입니다.</p>`);
    $$('#vopt img[data-path]', box).forEach(async i => { i.src = await api.adminUrl(i.dataset.path).catch(() => ''); });
  }
  box.addEventListener('click', async e => {
    const t = e.target.closest('[data-v],[data-len],[data-rm],[data-add],[data-reset]'); if (!t || S.rec) return;
    if (t.dataset.v) return pickCar(t.dataset.v);
    stop();
    if (t.dataset.len) { S.len = +t.dataset.len; resetPick(); }
    else if ('rm' in t.dataset) { const i = +t.closest('[data-i]').dataset.i; S.pick.splice(i, 1); S.cap.splice(i, 1); }
    else if (t.dataset.add) { if (S.pick.length >= 12) return toast('장면은 12개까지입니다'); S.pick.push(t.dataset.add); S.cap.push(['', '']); }
    else if ('reset' in t.dataset) resetPick();
    drawOpt(); await Promise.all(S.pick.map(bitmap)); frame(0.6);
  });
  box.addEventListener('input', e => { const c = e.target.dataset.c; if (c == null) return; const i = +e.target.closest('[data-i]').dataset.i; (S.cap[i] ||= ['', ''])[+c] = e.target.value; if (!S.raf) frame(i * LEN[S.len].d + LEN[S.len].d * .6); });

  // t초의 화면을 그린다
  const ease = x => x < 0 ? 0 : x > 1 ? 1 : 1 - (1 - x) ** 3;
  async function frame(t, imgs) {
    imgs ||= await Promise.all(S.pick.map(bitmap));
    const { d } = LEN[S.len], n = S.pick.length, i = Math.floor(t / d);
    cx.fillStyle = '#05070D'; cx.fillRect(0, 0, W, H);
    if (i >= n) return endCard(t - n * d);
    const p = (t - i * d) / d, img = imgs[i];
    if (img) { // 가로 사진을 세로 화면에 꽉 채우고 천천히 옆으로 이동 + 살짝 확대(흐린 배경 채우기 없음)
      const z = 1.04 + .06 * p, k = Math.max(W / img.width, H / img.height) * z, w = img.width * k, h = img.height * k, room = w - W;
      const x = -room * (i % 2 ? .62 - .24 * p : .38 + .24 * p);
      cx.drawImage(img, x, (H - h) / 2, w, h);
    }
    const g = cx.createLinearGradient(0, H * .55, 0, H); g.addColorStop(0, 'rgba(5,7,13,0)'); g.addColorStop(1, 'rgba(5,7,13,.86)'); cx.fillStyle = g; cx.fillRect(0, H * .55, W, H * .45);
    const [a, b] = S.cap[i] || [], fade = ease((t - i * d) / .5);
    cx.save(); cx.globalAlpha = fade; cx.translate(0, (1 - fade) * 30); cx.textAlign = 'left'; cx.fillStyle = '#fff';
    if (a) { cx.font = `700 ${fit(a, 84, 940)}px ${FONT}`; cx.fillText(a, 72, H - 330); }
    if (b) { cx.font = `500 ${fit(b, 46, 940, 500)}px ${FONT}`; cx.fillStyle = 'rgba(255,255,255,.78)'; cx.fillText(b, 72, H - 250); }
    cx.restore();
    cx.font = `600 30px ${BRAND}`; cx.fillStyle = 'rgba(255,255,255,.7)'; cx.textAlign = 'left'; spaced('PARTNERS', 72, 140, 12);
    cx.fillStyle = 'rgba(255,255,255,.25)'; cx.fillRect(72, H - 170, W - 144, 4); cx.fillStyle = '#fff'; cx.fillRect(72, H - 170, (W - 144) * ((i + p) / n), 4);
  }
  function fit(s, size, max, wt = 700) { cx.font = `${wt} ${size}px ${FONT}`; const w = cx.measureText(s).width; return w > max ? Math.floor(size * max / w) : size; }
  function spaced(s, x, y, gap) { for (const ch of s) { cx.fillText(ch, x, y); x += cx.measureText(ch).width + gap; } }
  function endCard(t) {
    const f = ease(t / .6); cx.save(); cx.globalAlpha = f; cx.textAlign = 'center'; cx.fillStyle = '#fff';
    cx.font = `600 64px ${BRAND}`; const w = [...'PARTNERS'].reduce((s, ch) => s + cx.measureText(ch).width + 26, -26); cx.textAlign = 'left'; spaced('PARTNERS', (W - w) / 2, H / 2 - 120, 26);
    cx.textAlign = 'center'; cx.font = `500 44px ${FONT}`; cx.fillStyle = 'rgba(255,255,255,.8)'; cx.fillText('테슬라 중고차 전문', W / 2, H / 2 - 20);
    const tel = dealer?.phone || ''; cx.font = `700 60px ${FONT}`; cx.fillStyle = '#fff'; if (tel) cx.fillText(tel, W / 2, H / 2 + 120);
    cx.font = `500 38px ${FONT}`; cx.fillStyle = 'rgba(255,255,255,.7)'; cx.fillText('프로필 링크에서 차량 정보를 확인하세요', W / 2, H / 2 + (tel ? 210 : 120));
    cx.restore();
  }

  function stop() { cancelAnimationFrame(S.raf); S.raf = 0; $('#vplay', box) && ($('#vplay', box).textContent = '재생'); }
  async function play(onEnd) {
    const imgs = await Promise.all(S.pick.map(bitmap)), T = total(), t0 = performance.now();
    $('#vplay', box).textContent = '정지';
    const tick = () => { const t = (performance.now() - t0) / 1000; frame(Math.min(t, T - .001), imgs); if (t < T) S.raf = requestAnimationFrame(tick); else { stop(); onEnd?.(); } };
    S.raf = requestAnimationFrame(tick);
  }
  $('#vplay', box).onclick = () => S.raf ? stop() : S.pick.length && play();
  $('#vsave', box).onclick = async e => {
    if (!S.pick.length || S.rec) return; stop();
    const b = e.currentTarget, chunks = [], st = cv.captureStream(FPS), rec = new MediaRecorder(st, { mimeType: mime, videoBitsPerSecond: 8e6 });
    S.rec = rec; b.disabled = true; b.textContent = '만드는 중…'; $('#vplay', box).disabled = true;
    rec.ondataavailable = x => x.data.size && chunks.push(x.data);
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: mime.split(';')[0] }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `PARTNERS_${(fullName(S.v) || 'car').replace(/\s+/g, '_')}_${S.len}s.${mime.startsWith('video/mp4') ? 'mp4' : 'webm'}`; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60e3); S.rec = null; b.disabled = false; b.textContent = '영상 저장'; $('#vplay', box).disabled = false; toast('영상을 저장했습니다', 'good');
    };
    rec.start(250); play(() => setTimeout(() => rec.stop(), 150));
  };
  // 다른 화면으로 가면 재생을 멈춘다
  addEventListener('hashchange', () => { stop(); if (S.rec?.state === 'recording') S.rec.stop(); }, { once: true });
  pickCar(cars[0].id);
}
