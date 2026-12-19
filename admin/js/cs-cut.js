// CONTENT STUDIO 영상 편집(v5.2). 하위 메뉴 '영상 편집'(#/cs/cut)의 한 화면: 영상 올리기 → AI가 받아 적고 편집안 제안 → 대표가 확인 → 편집본 만들기.
// 유료는 받아 적기(Google Speech-to-Text)와 AI 편집안(Claude) 두 번뿐이고 실행 전에 금액을 확인한다. 자르기·자막 입히기는 무료(서버 FFmpeg).
// 화면은 원본 그대로(색·형태 보정 없음). 차량 상태를 말하는 구간은 '상태 설명'으로 잠겨 뺄 수 없다(서버도 막는다).
import { SDK, getApp, demo, emulator } from '../../js/core/firebase.js';
import { $, $$, html, set, num, toast } from '../../js/core/util.js';
import { confirmBox, busy } from './ui.js';
import * as api from './api.js';
import * as D from './cs-data.js';
import * as AI from './ai-service.js';
import { waitBar } from './cs-prog.js';
import { rangesOf, lenOf, applyAi, payload, mmss } from './cs-cutcalc.js';

const MAX_SEC = 1800, MAX_BYTES = 8 * 1024 ** 3, AI_BATCH = 150, STT_USD_MIN = 0.024; // 서버 content-cut.js와 같은 값
const won = n => `${num(Math.round(n))}원`;
const sttWon = (sec, fx) => Math.max(1, Math.ceil(sec / 60 * STT_USD_MIN * fx));
if (!document.querySelector('link[data-cscut]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = new URL('../cs-cut.css?v=516', import.meta.url).href; l.dataset.cscut = '1'; document.head.append(l); }

let fnP, stP;
async function call(data) {
  if (demo) throw new Error('예시 미리보기에서는 실제 영상을 편집하지 않아요');
  fnP ??= (async () => { const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-functions.js'), api.auth()]); const fn = m.getFunctions(a, 'asia-northeast3'); if (emulator) m.connectFunctionsEmulator(fn, '127.0.0.1', 5001); return m.httpsCallable(fn, 'contentCut', { timeout: 60000 }); })().catch(e => { fnP = null; throw e; });
  try { return (await (await fnP)(data)).data; } catch (e) { throw new Error(e?.message && e.code !== 'functions/internal' ? e.message : '영상 편집을 처리하지 못했습니다'); }
}
const storage = () => stP ??= (async () => { const [a, m] = await Promise.all([getApp(), import(SDK + 'firebase-storage.js'), api.auth()]); const st = m.getStorage(a); if (emulator) m.connectStorageEmulator(st, '127.0.0.1', 9199); return { ...m, st }; })().catch(e => { stP = null; throw e; });
// 올리기 전 길이·크기 확인(브라우저가 읽을 수 있는 영상만)
const meta = file => new Promise((ok, no) => { const v = document.createElement('video'), u = URL.createObjectURL(file); v.preload = 'metadata'; v.onloadedmetadata = () => { ok({ dur: v.duration, w: v.videoWidth, h: v.videoHeight, url: u }); }; v.onerror = () => { URL.revokeObjectURL(u); no(new Error('이 영상을 읽지 못했어요. 휴대폰 기본 카메라로 찍은 MP4·MOV 파일을 올려 주세요.')); }; v.src = u; });
const carFacts = v => v ? [[v.year && `${v.year}년식`, v.model, v.trim].filter(Boolean).join(' '), v.km && `주행 ${num(v.km)}km`, v.price && `판매가 ${num(v.price)}만원`, v.ev?.soh && `배터리 건강도 ${v.ev.soh}%`, v.ev?.range && `완충 주행가능거리 ${v.ev.range}km`].filter(Boolean).join(', ') : '';
// 예시 미리보기용 받아 적기(실제 호출 없음)
const DEMO_UNITS = [['안녕하세요 파트너스입니다.', 0.4, 2.6], ['어', 3.4, 3.7, '군말'], ['오늘은 모델 Y 롱레인지를', 4.1, 6.3], ['오늘은 모델 Y 롱레인지를 보여 드릴게요.', 7.6, 10.4], ['주행거리는 4만 2천 km입니다.', 11.2, 13.9], ['앞 범퍼 아래에 작은 흠집이 하나 있어요.', 14.8, 18.1], ['배터리 건강도는 96%로 확인했습니다.', 19.0, 22.2], ['궁금하신 점은 상담으로 물어봐 주세요.', 23.0, 26.0]]
  .map(([t, s, e, why], i) => ({ i, t, s, e, keep: !why && i !== 2, why: why || (i === 2 ? '반복' : ''), protect: /흠집/.test(t) }));

export async function cutScreen(box, ctx, { nav, P = null, recent = [] }) {
  const info = await D.aiInfo().catch(() => null), fx = info?.fx || 1450;
  const cars = P ? [] : (await api.listVehicles().catch(() => [])).filter(v => !v.deletedAt && !v.isTest);
  box.classList.remove('fit');
  if (!P) return upload();
  let J = demo ? null : await D.job(`c_${P.id}`).catch(() => null);
  if (P.cut?.gone) return set(box, html`${nav('cut')}<section class="cc-up"><h1>${P.title}</h1><p class="muted">서버에 있던 영상 파일은 지웠어요. 완성본은 PC에 저장한 파일을 쓰면 돼요. 다시 편집하려면 영상을 다시 올려 주세요.</p><div class="cc-go"><a class="btn btn--main" href="#/cs/cut">새 영상 올리기</a></div></section>`);
  if (P.cut?.units?.length) return editor();
  if (!J || ['failed'].includes(J.status) || (J.status === 'heard' || J.status === 'done')) return J?.units?.length ? adopt() : ready();
  return hearing();

  /* 1. 올리기 */
  function upload() {
    set(box, html`${nav('cut')}<section class="cc-up"><h1>영상 편집</h1>
      <p class="muted cc-lead">직접 찍은 영상을 올리면 AI가 말소리를 받아 적어 자막을 만들고,<br>말이 끊긴 곳·다시 말한 곳을 찾아 줄여요.<br>화면 색과 차량 모습은 그대로 둬요.</p>
      <label class="cc-drop" id="ccdrop"><input type="file" id="ccfile" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm" hidden>
        <b>영상 파일을 끌어다 놓거나 눌러서 고르기</b><small>MP4·MOV · ${MAX_SEC / 60}분까지 · ${MAX_BYTES / 1024 ** 3}GB까지 · 4K·60프레임 그대로 · 말소리가 있는 영상</small></label>
      ${cars.length ? html`<label class="cc-car"><span>어느 매물 영상인가요 (선택)</span><select id="cccar"><option value="">매물 영상이 아님</option>${cars.map(v => html`<option value="${v.id}">${[v.year && `${v.year}년식`, v.model, v.trim].filter(Boolean).join(' ')}${v.plate ? ` · ${v.plate}` : ''}</option>`)}</select><small>고르면 그 차의 확인된 값(연식·주행거리·가격)만 화면 문구에 쓸 수 있어요.</small></label>` : ''}
      <p class="muted small">완성한 영상은 PC에 저장해요. 서버에 올린 파일은 3일 뒤 자동으로 지워져요.</p><p class="cc-msg" id="ccmsg" role="status"></p><div id="ccbar" hidden></div>
      ${recent.length ? html`<ul class="cc-recent" aria-label="최근 편집">${recent.map(p => html`<li><a href="#/cs/cut?id=${p.id}"><b>${p.title}</b><small>${mmss(p.cut?.dur || 0)} · ${p.cut?.gone ? 'PC 저장 완료' : p.stage === 'review' ? '편집본 완성 · PC에 저장해 주세요' : p.cut?.units?.length ? '편집 중' : '준비 중'}</small></a></li>`)}</ul>` : ''}</section>`);
    const drop = $('#ccdrop', box), msg = t => { $('#ccmsg', box).textContent = t; };
    const pick = async file => {
      if (!file) return; msg('');
      if (file.size > MAX_BYTES) return msg(`파일이 너무 커요(${(file.size / 1024 ** 3).toFixed(1)}GB). ${MAX_BYTES / 1024 ** 3}GB까지 올릴 수 있어요. 나눠서 올려 주세요.`);
      let m; try { m = await meta(file); } catch (e) { return msg(e.message); }
      if (!(m.dur > 1)) return msg('영상 길이를 읽지 못했어요.');
      if (m.dur > MAX_SEC) return msg(`영상이 ${mmss(m.dur)}이에요. ${MAX_SEC / 60}분까지 편집할 수 있어요. 나눠서 올려 주세요.`);
      const ext = (/\.(mp4|mov|m4v|webm)$/i.exec(file.name)?.[1] || 'mp4').toLowerCase(), v = cars.find(c => c.id === $('#cccar', box)?.value);
      const data = { kind: 'cut', title: file.name.replace(/\.[^.]+$/, '').slice(0, 60) || '촬영 영상', type: 'own', stage: 'producing', auto: false, vid: v?.id || null, ...(v ? { car: { name: carFacts(v).split(',')[0], facts: carFacts(v) } } : {}) };
      drop.classList.add('is-busy'); const bar = $('#ccbar', box); bar.hidden = false; bar.innerHTML = '<span class="cc-pct"><b>올리는 중</b><em>0%</em></span><span class="cswb-bar"><i style="width:0"></i></span>';
      try {
        if (demo) { const id = await D.create({ ...data, cut: { src: '', name: file.name, size: file.size, dur: m.dur, w: m.w, h: m.h, units: DEMO_UNITS.filter(u => u.e < m.dur + 30), texts: [{ i: 4, t: '주행 4만 2천 km' }], opt: {} } }); LOCAL.set(id, m.url); return go(id); }
        const id = await D.create(data), path = `content/${id}/raw/src.${ext}`, s = await storage();
        await new Promise((ok, no) => { const t = s.uploadBytesResumable(s.ref(s.st, path), file, { contentType: file.type || (ext === 'mov' ? 'video/quicktime' : `video/${ext}`), cacheControl: 'private,max-age=0' }); t.on('state_changed', x => { const p = Math.round(x.bytesTransferred / x.totalBytes * 100); $('em', bar).textContent = `${p}% · ${Math.round(x.bytesTransferred / 1048576)}/${Math.round(x.totalBytes / 1048576)}MB`; $('i', bar).style.width = `${p}%`; }, no, ok); });
        await D.save(id, { cut: { src: path, name: file.name, size: file.size, dur: Math.round(m.dur * 10) / 10, w: m.w, h: m.h } });
        LOCAL.set(id, m.url); go(id);
      } catch (e) { drop.classList.remove('is-busy'); bar.hidden = true; msg(e?.code === 'storage/unauthorized' ? '올릴 권한이 없어요. 관리자 계정인지 확인해 주세요.' : `올리지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.`); }
    };
    $('#ccfile', box).onchange = e => pick(e.target.files[0]);
    drop.ondragover = e => { e.preventDefault(); drop.classList.add('is-over'); }; drop.ondragleave = () => drop.classList.remove('is-over');
    drop.ondrop = e => { e.preventDefault(); drop.classList.remove('is-over'); pick(e.dataTransfer.files[0]); };
  }
  function go(id) { location.hash = `#/cs/cut?id=${id}`; }
  const reopen = async () => { P = await D.get(P.id); return cutScreen(box, ctx, { nav, P }); };

  /* 2. 비용 확인 → 받아 적기 */
  function ready() {
    const c = P.cut || {}, est = sttWon(c.dur || 0, fx), nb = Math.max(1, Math.ceil((c.dur || 0) / 2.8 / AI_BATCH)), aiEst = info?.est ? nb * info.est(Math.round((c.dur || 0) * 9 / nb) + 1500, 5000) : null; // 긴 영상은 AI 편집안을 150줄씩 나눠 받는다
    set(box, html`${nav('cut')}<section class="cc-up"><h1>${P.title}</h1><p class="muted">${mmss(c.dur || 0)} · ${Math.round((c.size || 0) / 1048576)}MB${P.car ? ` · ${P.car.name}` : ''}</p>
      ${J?.status === 'failed' ? html`<p class="cc-msg">${J.err || '처리하지 못했어요.'}</p>` : ''}
      <div class="cc-cost"><span><small>말소리 받아 적기</small><b>약 ${won(est)}</b></span><span><small>AI 편집안</small><b>${aiEst == null ? 'AI 설정 필요' : `최대 ${won(aiEst)}`}</b></span><span><small>자르기·자막 입히기</small><b>추가 비용 없음</b></span></div>
      <div class="cc-go"><button class="btn btn--main" type="button" id="ccstart" ${J?.unknown ? 'disabled' : ''}>AI 편집 시작</button><a class="btn btn--text" href="#/cs/library">나중에</a></div>
      ${J?.unknown ? html`<p class="muted small">비용이 이미 났을 수 있어 자동으로 다시 하지 않았어요. 사용 기록을 확인한 뒤 새로 올려 주세요.</p>` : ''}</section>`);
    $('#ccstart', box).onclick = async e => {
      if (!c.src) return toast('원본 영상을 다시 올려 주세요');
      if (!await confirmBox('AI 편집을 시작할까요?', `말소리 받아 적기 약 ${won(est)}(제작 한도에서 차감)${aiEst == null ? '' : ` + AI 편집안 최대 ${won(aiEst)}(관리자 AI 예산에서 차감)`}. 자르기와 자막 입히기에는 따로 비용을 받지 않아요. 화면 색과 차량 모습은 바꾸지 않아요.`, '시작')) return;
      busy(e.target, '시작하는 중', async () => { try { await call({ action: 'start', pid: P.id, approvedWon: est }); J = { status: 'queued' }; hearing(); } catch (x) { toast(x.message); } });
    };
  }
  async function hearing() {
    set(box, html`${nav('cut')}<section class="cc-up"><h1>${P.title}</h1><p class="muted">창을 닫아도 계속 진행돼요. 다시 열면 이어서 보여요.</p><div id="ccwait"></div><p class="muted small cc-sub"></p></section>`);
    const W = waitBar($('#ccwait', box), [['소리 꺼내기', 15], ['말소리 받아 적기', 80], ['AI 편집안', 100]], Math.max(40, (P.cut?.dur || 60) * 0.5));
    const alive = () => box.isConnected && location.hash.includes(P.id);
    while (alive()) {
      await new Promise(r => setTimeout(r, 3000));
      J = await D.job(`c_${P.id}`).catch(() => J); if (!J) continue;
      if (J.step === 'stt') { W.step(1); const n = J.chunks?.length || 0; if (n > 1) $('.cc-sub', box).textContent = `받아 적기 ${J.sttDone || 0}/${n} 조각`; }
      if (J.status === 'failed') { W.done(); return ready(); }
      if (J.status === 'heard') { W.step(2); await adopt(W); return; }
    }
    W.done();
  }
  // 받아 적은 결과 + AI 편집안을 프로젝트에 저장(대표가 고치는 건 프로젝트 쪽)
  async function adopt(W) {
    let units = (J.units || []).map(u => ({ ...u })), texts = [], title = '', aiErr = '', aiWon = 0;
    if (!units.length) { W?.done(); await D.save(P.id, { cut: { ...P.cut, units: [], empty: true } }); set(box, html`${nav('cut')}<section class="cc-up"><h1>${P.title}</h1><p class="cc-msg">말소리를 찾지 못했어요. 말소리가 있는 영상을 올려 주세요.</p><p class="csq-more"><a href="#/cs/cut">다른 영상 올리기</a></p></section>`); return; }
    try { // 150줄씩 나눠 받는다(한 번에 너무 길면 답이 끊긴다). 번호는 묶음 안 순서 → 전체 번호로 되돌린다
      const all = { drops: [], caps: [], texts: [], title: '' };
      for (let k = 0; k < units.length; k += AI_BATCH) {
        const part = units.slice(k, k + AI_BATCH), r = await AI.call('run', { task: 'cs_cut', data: { units: part.map(u => ({ t: u.t, s: u.s, e: u.e, lock: u.protect })), car: P.car?.facts || '' } }), back = a => (a || []).filter(x => part[x.i]).map(x => ({ ...x, i: part[x.i].i }));
        all.drops.push(...back(r.text.drops)); all.caps.push(...back(r.text.caps)); all.texts.push(...back(r.text.texts)); all.title ||= r.text.title; aiWon += r.cached ? 0 : r.cost || 0;
        const sub = $('.cc-sub', box); if (sub && units.length > AI_BATCH) sub.textContent = `AI 편집안 ${Math.min(units.length, k + AI_BATCH)}/${units.length}줄`;
      }
      all.texts = all.texts.slice(0, 8); ({ units, texts, title } = applyAi(units, all));
    } catch (e) { aiErr = e?.message || 'AI 편집안을 받지 못했어요'; }
    W?.done();
    await D.save(P.id, { ...(title && !P.titleSet ? { title } : {}), cut: { ...P.cut, dur: J.dur || P.cut.dur, units, texts, opt: { cap: true, rest: true, style: 'clean' }, aiErr, aiWon, sttWon: J.spentWon || 0, ratio: !!J.ratio } });
    return reopen();
  }

  /* 3. 확인·고치기 → 편집본 만들기 */
  async function editor() {
    const c = P.cut, dur = c.dur; let U = c.units.map(u => ({ ...u })), T = (c.texts || []).map(t => ({ ...t })), opt = { cap: true, rest: true, style: 'clean', ...(c.opt || {}) }, timer = 0, R = [];
    const srcUrl = LOCAL.get(P.id) || (c.src ? await D.fileUrl(c.src).catch(() => '') : ''), out = J?.status === 'done' ? J.out : null, outUrl = out?.path ? await D.fileUrl(out.path).catch(() => '') : '';
    set(box, html`${nav('cut')}<div class="cc-ed fit__main">
      <section class="cc-play"><div class="cc-vid ${c.h >= c.w ? 'is-vert' : ''}"><video id="ccv" src="${srcUrl}" playsinline preload="metadata"></video><p class="cc-key" id="cckey" hidden></p><p class="cc-cap" id="cccap" hidden></p></div>
        <div class="cc-ctl"><button class="btn" type="button" id="ccplay">편집본 미리 보기</button><span id="ccsum"></span></div>
        <p class="muted small">미리 보기는 원본을 건너뛰며 보여 주는 것이라 실제 편집본과 조금 다를 수 있어요.${c.ratio ? ' 자막 시각은 어림값이에요.' : ''}</p></section>
      <section class="cc-side"><header><input id="cctitle" value="${P.title || ''}" maxlength="60" aria-label="제목"><span class="cc-opts"><label><input type="checkbox" id="ccocap" ${opt.cap ? 'checked' : ''}>자막</label><label><input type="checkbox" id="ccobold" ${opt.style === 'bold' ? 'checked' : ''}>굵게</label><label><input type="checkbox" id="ccorest" ${opt.rest ? 'checked' : ''}>긴 쉼 줄이기</label></span></header>
        ${c.aiErr ? html`<p class="cc-msg">AI 편집안을 받지 못해 말이 끊긴 곳만 줄였어요(${c.aiErr}). 아래에서 직접 고를 수 있어요.</p>` : ''}
        <ol class="cc-list" id="cclist"></ol>
        <footer><span class="cc-keys" id="cckeys"></span><span class="cc-end"><span id="ccstate" role="status"></span>${outUrl ? html`<button class="btn" type="button" id="ccdel" hidden>서버 파일 지우기</button><a class="btn" id="ccsave" href="${outUrl}">PC에 저장</a>` : ''}<button class="btn btn--main" type="button" id="ccmake">${out ? '다시 만들기' : '편집본 만들기'}</button></span></footer></section></div>`);
    box.classList.add('fit');
    const v = $('#ccv', box), list = $('#cclist', box);
    const save = () => { clearTimeout(timer); timer = setTimeout(() => D.save(P.id, { title: $('#cctitle', box).value.trim() || P.title, titleSet: true, cut: { ...c, units: U, texts: T, opt } }).catch(() => toast('저장하지 못했어요')), 700); };
    const calc = () => { R = rangesOf(U, dur, { trimRest: opt.rest }); const n = U.filter(u => u.keep === false && !u.protect).length; $('#ccsum', box).innerHTML = `원본 <b>${mmss(dur)}</b> → 편집본 <b>${mmss(lenOf(R))}</b> · 뺀 곳 ${n}`; };
    const row = u => { const off = u.keep === false && !u.protect, key = T.find(t => t.i === u.i);
      return html`<li class="${off ? 'is-off' : ''}" data-i="${u.i}"><button type="button" class="cc-t" data-seek="${u.s}">${mmss(u.s)}</button><input value="${u.cap ?? u.t}" maxlength="60" aria-label="자막" ${off ? 'disabled' : ''}>
        ${u.protect ? html`<span class="cc-lock" title="차량 상태를 말하는 구간은 뺄 수 없어요">상태 설명</span>` : html`<button type="button" class="cc-tog" data-tog aria-pressed="${!off}">${off ? `뺌${u.why ? ` · ${u.why}` : ''}` : '남김'}</button>`}
        <button type="button" class="cc-add ${key ? 'is-on' : ''}" data-key title="이 순간 화면 위에 띄울 핵심 문구" ${off ? 'disabled' : ''}>문구</button></li>`; };
    const keys = () => set($('#cckeys', box), T.length ? html`<small>핵심 문구</small>${T.map((t, n) => html`<span class="cc-chip"><input value="${t.t}" maxlength="20" data-kt="${n}" aria-label="핵심 문구"><button type="button" data-kx="${n}" aria-label="문구 지우기">×</button></span>`)}` : html`<small>핵심 문구 없음 · 줄 오른쪽 '문구'로 추가</small>`);
    const draw = () => { set(list, html`${U.map(row)}`); keys(); calc(); };
    draw();
    list.onclick = e => {
      const li = e.target.closest('li'); if (!li) return; const u = U.find(x => x.i === +li.dataset.i);
      if (e.target.dataset.seek != null) { v.currentTime = u.s; return; }
      if (e.target.closest('[data-tog]')) { u.keep = u.keep === false; u.touched = true; if (u.keep) u.why = ''; else T = T.filter(t => t.i !== u.i); draw(); save(); }
      if (e.target.closest('[data-key]')) { const k = T.findIndex(t => t.i === u.i); if (k >= 0) T.splice(k, 1); else if (T.length >= 12) return toast('핵심 문구는 12개까지예요'); else T.push({ i: u.i, t: (u.cap ?? u.t).slice(0, 14) }); T.sort((a, b) => a.i - b.i); draw(); save(); }
    };
    list.oninput = e => { const li = e.target.closest('li'); if (!li || e.target.tagName !== 'INPUT') return; const u = U.find(x => x.i === +li.dataset.i); u.cap = e.target.value; u.touched = true; save(); };
    $('#cckeys', box).oninput = e => { const n = e.target.dataset.kt; if (n != null) { T[+n].t = e.target.value; save(); } };
    $('#cckeys', box).onclick = e => { const n = e.target.dataset.kx; if (n != null) { T.splice(+n, 1); draw(); save(); } };
    $('#cctitle', box).oninput = save;
    $('#ccocap', box).onchange = e => { opt.cap = e.target.checked; save(); }; $('#ccobold', box).onchange = e => { opt.style = e.target.checked ? 'bold' : 'clean'; $('#cccap', box).classList.toggle('is-bold', e.target.checked); save(); }; $('#ccorest', box).onchange = e => { opt.rest = e.target.checked; calc(); save(); };
    // 미리 보기: 뺀 구간을 건너뛰고, 지금 시각의 자막·문구를 영상 위에 보여 준다
    let preview = false;
    $('#ccplay', box).onclick = () => { if (!srcUrl) return toast('원본 영상을 불러오지 못했어요'); if (v.paused) { preview = true; if (!R.some(([s, e]) => v.currentTime >= s && v.currentTime < e)) v.currentTime = R[0]?.[0] || 0; v.play().catch(() => toast('이 브라우저에서 원본을 재생하지 못해요. 편집본 만들기는 그대로 돼요.')); } else v.pause(); };
    v.onplay = () => { $('#ccplay', box).textContent = '멈춤'; }; v.onpause = () => { $('#ccplay', box).textContent = '편집본 미리 보기'; };
    v.ontimeupdate = () => {
      const t = v.currentTime;
      if (preview && !v.paused && !R.some(([s, e]) => t >= s && t < e)) { const nx = R.find(([s]) => s > t); if (nx) v.currentTime = nx[0]; else { v.pause(); preview = false; } }
      const u = U.find(x => t >= x.s && t <= x.e && (x.keep !== false || x.protect)), cap = $('#cccap', box), key = $('#cckey', box), k = u && T.find(x => { const z = U.find(y => y.i === x.i); return z && t >= z.s && t <= z.s + 2.6; });
      cap.hidden = !(u && opt.cap); if (u) cap.textContent = u.cap ?? u.t; key.hidden = !k; if (k) key.textContent = k.t;
      const li = u && list.querySelector(`li[data-i="${u.i}"]`); if (li && !li.classList.contains('is-now')) { $$('.is-now', list).forEach(x => x.classList.remove('is-now')); li.classList.add('is-now'); li.scrollIntoView({ block: 'nearest' }); }
    };
    const state = t => { $('#ccstate', box).textContent = t; };
    // 완성본은 PC에 저장하고 서버에는 쌓아 두지 않는다: 저장을 누르면 '서버 파일 지우기'가 나타나고, 안 지워도 3일 뒤 자동으로 지워진다
    if (outUrl) {
      $('#ccsave', box).onclick = () => { $('#ccdel', box).hidden = false; state('내려받기가 끝나면 서버 파일을 지워 주세요. 안 지워도 3일 뒤 자동으로 지워져요.'); };
      $('#ccdel', box).onclick = async e => { if (!await confirmBox('서버 파일을 지울까요?', 'PC에 저장이 끝났는지 먼저 확인해 주세요. 서버에 있는 원본과 편집본을 지워서 보관 요금이 나오지 않게 해요. 다시 편집하려면 영상을 다시 올려야 해요.', '지우기', true)) return; busy(e.target, '지우는 중', async () => { try { await call({ action: 'clean', pid: P.id }); LOCAL.delete(P.id); toast('서버 파일을 지웠어요', 'good'); reopen(); } catch (x) { toast(x.message); } }); };
    }
    const watch = async () => { const t0 = Date.now();
      while (box.isConnected && location.hash.includes(P.id)) {
        await new Promise(r => setTimeout(r, 3000)); J = await D.job(`c_${P.id}`).catch(() => J);
        const pst = Object.values(J?.pst || {}), dn = pst.filter(x => x === 'done').length;
        state(`편집본 만드는 중 · ${J?.step === 'join' ? '합치는 중' : pst.length ? `${dn}/${pst.length} 조각` : '준비'} · ${Math.round((Date.now() - t0) / 1000)}초 (창을 닫아도 계속돼요)`);
        if (J?.leaseAt && Date.now() - J.leaseAt > 10 * 60e3) return state('서버 작업이 멈춘 것 같아요. 다시 만들기를 눌러 주세요.');
        if (J?.status === 'done') return reopen();
        if (J?.status === 'failed') return state(J.err || '만들지 못했어요');
      } };
    if (J?.step === 'render' && ['queued', 'running'].includes(J.status)) busy($('#ccmake', box), '만드는 중', watch);
    else if (J?.step === 'render' && J.status === 'failed') state(J.err || '만들지 못했어요');
    else if (out) state(`편집본 ${mmss(out.dur)} · ${out.w}×${out.h}${out.fps ? ` ${out.fps}프레임` : ''} 완성 · 받아 적기 ${won(c.sttWon || 0)} + AI ${won(c.aiWon || 0)}`);
    $('#ccmake', box).onclick = async e => {
      const pl = payload(U, T, dur, opt); if (!pl.ranges.length) return toast('남길 구간이 없어요');
      if (demo) return toast('예시 미리보기에서는 실제 편집본을 만들지 않아요');
      clearTimeout(timer); await D.save(P.id, { title: $('#cctitle', box).value.trim() || P.title, cut: { ...c, units: U, texts: T, opt } }).catch(() => {});
      busy(e.target, '만드는 중', async () => { try { await call({ action: 'render', pid: P.id, ...pl }); } catch (x) { return toast(x.message); } await watch(); });
    };
  }
}
const LOCAL = new Map(); // 방금 올린 파일은 이 탭에서 바로 미리 본다(다시 내려받지 않음)
