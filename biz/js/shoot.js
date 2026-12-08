// 촬영: 구도 안내에 맞춰 휴대폰 카메라로 찍고, 순서·대표 사진·구도·삭제를 정리한다.
// 새 사진은 PC와 같은 자동 보정(차량 스타일)을 거쳐 저장할 때 올라간다. 원본은 관리자 전용 저장소에 보관된다. 세밀한 보정은 PC의 PHOTO STUDIO에서.
// 사진 문구: 찍을 때 구도·차량 정보로 하단 문구를 자동으로 넣고(끌 수 있음), 사진을 누르면 고치거나 지운다(admin/js/caption.js).
import { html, set, $, man, toast, uid } from '../../js/core/util.js';
import { fullName } from '../../js/core/model.js';
import { SHOTS, SHOT_GROUPS } from '../../js/core/shots.js';
import * as api from '../../admin/js/api.js';
import { bar, ic, chip, empty, coverImg, fillCovers, sheet, ask } from './ui.js';

/* ---------- 차량 고르기 ---------- */
export default async function (box) {
  const vs = (await api.listVehicles()).filter(v => !v.isTest && !v.deletedAt && v.status !== 'sold')
    .sort((a, b) => (a.photoCount || 0) - (b.photoCount || 0));
  set(box, html`${bar('촬영')}<section class="pad">
    <p class="muted">사진을 찍을 차량을 고르세요. 사진이 적은 차량부터 보입니다.</p>
    ${vs.length ? html`<ul class="list">${vs.map(v => html`<li><a class="row row--car" href="#/car/${v.id}/photos"><span class="thumb">${coverImg(v)}</span><span class="row__m"><b>${fullName(v)}</b><small>${v.stockNo} · ${man(v.price)}</small><span class="warns">${chip(v.status)}<em class="${(v.photoCount || 0) < 8 ? '' : 'ok'}">사진 ${v.photoCount || 0}장</em></span></span>${ic('chev')}</a></li>`)}</ul>` : empty('사진을 찍을 차량이 없습니다', '먼저 차량을 등록해 주세요.')}
    <a class="btn btn--main btn--block" href="#/new">${ic('plus')} 새 차량 등록하고 찍기</a></section>`);
  fillCovers(box, vs);
}

/* ---------- 사진 정리 ---------- */
// 휴대폰으로 찍기 좋은 기본 구도(판매에 필요한 순서)
const GUIDE = ['f45', 'front', 'left', 'right', 'r45', 'rear', 'wheel', 'dash', 'steer', 'display', 'battery', 'seatf', 'seatr', 'roof', 'trunk', 'frunk', 'charge'];
const KEY = ['f45', 'front', 'left', 'rear', 'dash', 'display', 'battery', 'seatr'];

export async function photos(box, { alive }, vid) {
  let r = await api.loadVehicle(vid); if (!alive()) return;
  if (!r) return set(box, html`${bar('사진', { back: '#/shoot' })}<section class="pad">${empty('삭제된 차량입니다')}</section>`);
  const S = { media: await api.mediaWithUrls(vid, r.media), removed: [], dirty: false, adding: 0, saving: false };
  if (!alive()) return;
  let studio = null, styleP = null, mk = null, onKit = null;
  const kit = () => studio ??= Promise.all([import('../../admin/js/studio-media.js'), import('../../admin/js/image.js'), import('../../admin/js/caption.js'), import('../../admin/js/studio-text.js')]).then(([s, i, c, t]) => {
    styleP ??= s.loadStyles().then(st => s.vehicleStyle(st, r.look)).catch(() => null);
    // 문구를 고친 사진은 원본에서 다시 만든다(PC PHOTO STUDIO와 같은 처리)
    mk = s.mediaKit({ vid, S, vars: () => t.varsOf(r.vehicle), onChange: st => { if (!st.busy && alive()) { draw(); onKit?.(); } } });
    return { s, i, c, t };
  });
  // AI 문구: 사진을 보고 핵심 장면을 한 줄로(예: 자동 주차 가능). 관리자 AI 설정이 끝났을 때만, 한 장씩 차례로.
  // 외관(번호판이 보임)·차량 상태(설명이 있음) 사진은 보내지 않고 규칙 문구를 쓴다. 실패·한도 초과면 규칙 문구가 그대로 남는다
  let aiP = null, aiQ = Promise.resolve();
  const aiApi = () => aiP ??= import('../../admin/js/ai-service.js').then(async a => (await a.settings().then(a.ready).catch(() => false)) ? a : null).catch(() => null);
  const byKey = k => S.media.find(x => x.k === k);
  const toUrl = b => new Promise((ok, no) => { const f = new FileReader(); f.onload = () => ok(f.result); f.onerror = no; f.readAsDataURL(b); });
  async function aiCap(m0, force = false) {
    const g = SHOTS[m0.shot]?.g ?? ''; if (!force && (g === 'ext' || g === 'cond')) return '';
    const a = await aiApi(); if (!a) return force ? 'AI 설정이 필요합니다. PC 관리자 화면의 AI 설정에서 켜 주세요.' : '';
    const { c, i } = await kit(), k = mk.key(m0); S.adding++; if (alive()) draw();
    try {
      const src = m0.file || (await mk.sourceBlob(m0)).blob, url = await toUrl(await i.single(src, 1024));
      const r = (await a.call('run', { task: 'caption', data: { id: vid, shot: m0.shot || '', label: SHOTS[m0.shot]?.label || '기타 사진' }, images: [url] }))?.text;
      const m = byKey(k); if (!m) return '';
      if (!r?.title) return '사진에서 따로 알릴 기능을 찾지 못해 지금 문구를 그대로 둡니다.';
      const cap = c.capOf(m.ed); if (!force && cap.has && !cap.auto) return ''; // 직접 고친 문구는 건드리지 않는다
      await c.capFonts(r.title + r.sub); c.setCaption(mk.edit(m), [r.title, r.sub].filter(Boolean).join('\n'), 'ai'); S.dirty = true; mk.queue(m); return '';
    } catch (e) { console.error(e); return force ? (e.message || 'AI 문구를 만들지 못했습니다.') : ''; }
    finally { S.adding--; if (alive()) draw(); }
  }
  // 새 사진에 문구 자동 넣기(이 기기 설정)
  const CAPK = 'partners.biz.autoCaption'; let capOn = localStorage.getItem(CAPK) !== '0';
  const mark = () => { S.dirty = true; draw(); };
  const has = k => S.media.some(m => m.shot === k);

  const draw = () => {
    const v = r.vehicle, done = KEY.filter(has).length, newN = S.media.filter(m => m.blobs).length;
    set(box, html`${bar('사진', { back: `#/car/${vid}` })}<section class="pad">
      <p class="sub"><b>${fullName(v)}</b> <span class="muted">${v.stockNo}</span></p>
      <div class="meter"><span style="width:${Math.round(done / KEY.length * 100)}%"></span></div>
      <p class="muted small">필수 구도 ${done}/${KEY.length} · 전체 ${S.media.length}장${S.adding ? ` · 사진 준비 중 ${S.adding}장` : ''}</p>
      <h2 class="h">구도 안내대로 찍기</h2>
      ${Object.entries(SHOT_GROUPS).filter(([g]) => g !== 'cond').map(([g, gl]) => html`<p class="gl">${gl}</p><div class="shots">${GUIDE.filter(k => SHOTS[k].g === g).map(k => html`<label class="shot ${has(k) ? 'is-done' : ''} ${KEY.includes(k) ? 'is-key' : ''}"><input type="file" accept="image/*" capture="environment" data-shot="${k}" hidden><span>${SHOTS[k].label}</span>${has(k) ? html`<i>✓</i>` : ''}</label>`)}</div>`)}
      <p class="gl">흠집·상태</p><div class="shots">${['scratch', 'dent', 'wheeldmg', 'intdmg', 'flawetc'].map(k => html`<label class="shot"><input type="file" accept="image/*" capture="environment" data-shot="${k}" hidden><span>${SHOTS[k].label}</span></label>`)}</div>
      <label class="sw"><input type="checkbox" id="capon" ${capOn ? 'checked' : ''}><span><b>사진 문구 자동 넣기</b><small class="muted">구도와 차량 정보로 아래에 한두 줄. 사진을 눌러 고칠 수 있음</small></span></label>
      <label class="btn btn--block">${ic('plus')} 앨범에서 여러 장 추가<input type="file" accept="image/*" multiple data-shot="" hidden></label>
      <h2 class="h">사진 ${S.media.length}장 <small class="muted">누르면 대표·순서·구도·삭제</small></h2>
      ${S.media.length ? html`<ol class="grid">${S.media.map((m, i) => html`<li><button type="button" data-m="${i}"><img src="${m.s || m.local?.s || ''}" alt="${SHOTS[m.shot]?.label || m.category}" loading="lazy">${i === 0 ? html`<b class="badge">대표</b>` : ''}${m.blobs ? html`<b class="badge badge--new">새 사진</b>` : !m.checked ? html`<b class="badge badge--warn">확인 필요</b>` : ''}<small>${SHOTS[m.shot]?.label || m.category || ''}</small></button></li>`)}</ol>` : empty('아직 사진이 없습니다', '전면 45도부터 찍어 보세요. 첫 사진이 대표 사진이 됩니다.')}
      <p class="muted small">밝기·색 보정은 자동으로 적용됩니다. 세밀한 보정·글자 디자인은 PC의 PHOTO STUDIO에서 합니다.</p>
    </section>
    ${S.dirty ? html`<div class="savebar"><span id="prog">${newN ? `새 사진 ${newN}장` : '순서·삭제 변경'} 저장 전</span><button class="btn btn--main" type="button" id="save" ${S.adding || S.saving ? 'disabled' : ''}>저장</button></div>` : ''}`);
  };

  async function add(files, shot) {
    const list = [...files].filter(f => f.type.startsWith('image/')); if (!list.length) return;
    S.adding += list.length; draw();
    const { s, i, c, t } = await kit(), style = await styleP;
    for (const file of list) {
      try {
        const hash = await i.fileHash(file);
        if (hash && S.media.some(m => m.hash === hash)) toast('이미 있는 사진은 제외했습니다');
        else {
          const cap = capOn ? c.autoCaption({ shot, category: SHOTS[shot]?.cat || '기타' }, r.vehicle) : ''; if (cap) await c.capFonts(cap);
          const x = await s.freshPhoto(file, style, shot, cap ? ed => c.setCaption(ed, cap, true) : null, t.varsOf(r.vehicle));
          const nm = { id: uid(), category: SHOTS[shot]?.cat || '기타', shot: shot || '', note: '', actual: true, checked: false, w: x.w, h: x.h, hash, orig: uid(), file, blobs: x.blobs, local: i.localUrls(x.blobs), ed: x.ed };
          S.media.push(nm); if (capOn) aiQ = aiQ.then(() => aiCap(nm));
          S.dirty = true;
        }
      } catch (e) { console.error(e); toast('사진을 열지 못했습니다', 'bad'); }
      S.adding--; if (alive()) draw();
    }
  }

  async function edit(i) {
    let m = S.media[i];
    const { c } = await kit(), k = mk.key(m), cur = () => S.media.find(x => x.k === k) || m;
    const img = x => x.m || x.local?.m || x.s || x.local?.s || '';
    const d = sheet(html`<img class="sheet__img" id="pimg" src="${img(m)}" alt="">
      <label class="f"><span>사진 문구 <small class="muted">두 줄까지 · 비우면 문구 없음</small></span><textarea id="cap" rows="2" maxlength="100" placeholder="예: FSD 적용 차량">${c.capOf(m.ed).text}</textarea></label>
      <div class="caprow"><button class="btn" type="button" data-c="ai">AI 문구</button><button class="btn" type="button" data-c="auto">자동 문구</button><button class="btn" type="button" data-c="clear">지우기</button><button class="btn btn--main" type="button" data-c="apply">사진에 적용</button><span class="muted small" id="capst"></span></div>
      <label class="f"><span>구도</span><select id="shot"><option value="">기타 사진</option>${Object.entries(SHOTS).filter(([k]) => k !== 'misc').map(([k, x]) => html`<option value="${k}" ${m.shot === k ? 'selected' : ''}>${SHOT_GROUPS[x.g] || ''} · ${x.label}</option>`)}</select></label>
      <label class="sw"><input type="checkbox" id="chk" ${m.checked ? 'checked' : ''}><span><b>개인정보 확인</b><small class="muted">번호판·사람 얼굴이 보이지 않음</small></span></label>
      <div class="sheet__grid"><button class="btn" type="button" data-a="cover" ${i === 0 ? 'disabled' : ''}>대표 사진으로</button><button class="btn" type="button" data-a="up" ${i === 0 ? 'disabled' : ''}>앞으로</button><button class="btn" type="button" data-a="down" ${i === S.media.length - 1 ? 'disabled' : ''}>뒤로</button><button class="btn btn--bad" type="button" data-a="del">삭제</button></div>
      <button class="btn btn--block" type="button" data-close>닫기</button>`);
    // 문구 적용: 원본에서 다시 만든다. 다 되면 큰 사진을 바꾼다
    const ta = $('#cap', d), st = $('#capst', d);
    const apply = async (text, auto) => {
      m = cur(); const cap = c.capOf(m.ed); text = text.trim();
      if (text === cap.text && !!auto === cap.auto) return;
      await c.capFonts(text); c.setCaption(mk.edit(m), text, auto); ta.value = text;
      st.textContent = '사진에 적용 중…'; S.dirty = true; mk.queue(m);
    };
    onKit = () => { const x = cur(); if (!d.open) return; $('#pimg', d).src = img(x); $('#chk', d).checked = !!x.checked; st.textContent = x.devErr ? '적용하지 못했습니다. 다시 눌러 주세요' : ''; };
    d.addEventListener('close', () => { onKit = null; });
    ta.onchange = () => apply(ta.value, ta.value.trim() === c.autoCaption(cur(), r.vehicle));
    $('#chk', d).onchange = e => { cur().checked = e.target.checked; S.dirty = true; };
    d.addEventListener('close', () => { if (S.dirty) draw(); });
    $('#shot', d).onchange = e => {
      const k = e.target.value; m = cur(); m.shot = k; m.category = SHOTS[k]?.cat || '기타'; S.dirty = true;
      // 자동 문구였거나(또는 문구 없이 자동 넣기가 켜져 있으면) 새 구도에 맞춰 다시 만든다
      const cap = c.capOf(m.ed); if (cap.has ? cap.auto && !cap.ai : capOn) apply(c.autoCaption(m, r.vehicle), true);
    };
    d.addEventListener('click', async e => {
      const ca = e.target.closest('[data-c]')?.dataset.c;
      if (ca === 'auto') { const t = c.autoCaption(cur(), r.vehicle); if (!t) { st.textContent = '기타 사진은 자동 문구가 없습니다. 직접 입력해 주세요'; return; } return apply(t, true); }
      if (ca === 'clear') return apply('', false);
      if (ca === 'ai') { st.textContent = 'AI가 사진을 보는 중…'; const msg = await (aiQ = aiQ.then(() => aiCap(cur(), true))); if (d.open) { ta.value = c.capOf(cur().ed).text; st.textContent = msg || '사진에 적용 중…'; } return; }
      if (ca === 'apply') return ta.onchange();
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
      m = cur(); i = S.media.indexOf(m);
      const L = S.media;
      if (a === 'cover') { L.splice(i, 1); L.unshift(m); }
      if (a === 'up') [L[i - 1], L[i]] = [L[i], L[i - 1]];
      if (a === 'down') [L[i + 1], L[i]] = [L[i], L[i + 1]];
      if (a === 'del') { d.close(); if (!await ask('사진 삭제', '저장하면 서버에서도 지워집니다.', '삭제', true)) return; L.splice(i, 1); if (!m.blobs) S.removed.push({ id: m.id, orig: m.orig || '' }); }
      d.close(); mark();
    });
  }

  async function save() {
    S.saving = true; draw(); const prog = () => $('#prog', box);
    try {
      const v = r.vehicle;
      await api.saveVehicle({ id: vid, isNew: false, data: v, media: S.media, look: r.look, removed: S.removed, baseRev: v.rev },
        (done, total) => { const p = prog(); if (p) p.textContent = total ? `사진 올리는 중 ${done}/${total}` : '저장 중…'; });
      toast('사진을 저장했습니다');
      r = await api.loadVehicle(vid); S.media = await api.mediaWithUrls(vid, r.media); S.removed = []; S.dirty = false;
    } catch (e) {
      console.error(e);
      // 공개 중인 차량은 모든 사진의 개인정보(번호판·얼굴) 확인이 필요하다(PC와 같은 규칙)
      const unchecked = S.media.filter(m => !m.checked);
      if (e instanceof api.PublishError && unchecked.length && e.problems.length === 1 && /개인정보/.test(e.problems[0].label)) {
        S.saving = false; draw();
        if (await ask('사진 개인정보 확인', `확인하지 않은 사진 ${unchecked.length}장에 번호판이나 사람 얼굴이 보이지 않나요? 공개 중인 차량이라 확인해야 저장됩니다. 가려야 하면 PC의 PHOTO STUDIO에서 가려 주세요.`, '모두 확인했어요')) { unchecked.forEach(m => { m.checked = true; }); return save(); }
        return;
      }
      if (e instanceof api.PublishError) toast(`공개 중인 차량에 필요한 사진 조건이 부족합니다: ${e.problems.map(p => p.label).join(', ')}`, 'bad');
      else toast(e instanceof api.UploadError ? e.message : api.errText(e), 'bad');
    }
    S.saving = false; if (alive()) draw();
  }

  box.addEventListener('change', e => { if (e.target.id === 'capon') { capOn = e.target.checked; localStorage.setItem(CAPK, capOn ? '1' : '0'); return; } const f = e.target.closest('input[type=file]'); if (f?.files?.length) { add(f.files, f.dataset.shot || ''); f.value = ''; } });
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-m]'); if (b) return edit(+b.dataset.m);
    if (e.target.closest('#save')) return save();
  });
  // 저장 전 사진이 있으면 다른 화면(아래 메뉴 포함)으로 가기 전에 묻는다
  const leave = e => { const a = e.target.closest?.('a[href^="#"]'); if (a && S.dirty && !confirm('저장하지 않은 사진 변경이 있습니다. 나갈까요?')) e.preventDefault(); };
  const warn = e => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } };
  addEventListener('beforeunload', warn); document.addEventListener('click', leave, true);
  draw();
  return () => { removeEventListener('beforeunload', warn); document.removeEventListener('click', leave, true); };
}
