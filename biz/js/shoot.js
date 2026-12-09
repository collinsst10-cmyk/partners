// 촬영: 구도 안내에 맞춰 휴대폰 카메라로 찍고, 순서·대표 사진·구도·삭제를 정리한다.
// 새 사진은 PC와 같은 자동 보정(차량 스타일)을 거쳐 저장할 때 올라간다. 원본은 관리자 전용 저장소에 보관된다. 세밀한 보정은 PC의 PHOTO STUDIO에서.
import { html, set, $, man, toast, uid } from '../../js/core/util.js';
import { demo } from '../../js/core/firebase.js';
import { fullName } from '../../js/core/model.js';
import { SHOTS, SHOT_GROUPS, recommended } from '../../js/core/shots.js';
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
  const S = { media: await api.mediaWithUrls(vid, r.media), removed: [], dirty: false, adding: 0, saving: false, sorting: '' };
  let aiOk = false;
  if (!demo) try { const m = await import('../../admin/js/ai-service.js'); aiOk = m.ready(await m.settings()); } catch {}
  if (!alive()) return;
  let studio = null, styleP = null;
  const kit = () => studio ??= Promise.all([import('../../admin/js/studio-media.js'), import('../../admin/js/image.js')]).then(([s, i]) => { styleP ??= s.loadStyles().then(st => s.vehicleStyle(st, r.look)).catch(() => null); return { s, i }; });
  const mark = () => { S.dirty = true; draw(); };
  const has = k => S.media.some(m => m.shot === k);

  const draw = () => {
    const v = r.vehicle, done = KEY.filter(has).length, newN = S.media.filter(m => m.blobs).length;
    set(box, html`${bar('사진', { back: `#/car/${vid}`, right: html`<a class="bar__btn bar__txt" href="#/car/${vid}/edit">정보 채우기</a>` })}<section class="pad">
      <p class="sub"><b>${fullName(v)}</b> <span class="muted">${v.stockNo}</span></p>
      <label class="bulk"><input type="file" accept="image/*" multiple data-shot="" data-bulk="1" hidden>${ic('plus')}<span><b>찍어 둔 사진 한 번에 올리기</b><small>${aiOk ? 'AI가 구도별로 자동 분류하고 순서를 맞춥니다' : '올린 뒤 사진을 눌러 구도를 고릅니다(AI 설정 시 자동 분류)'}</small></span></label>
      ${S.sorting ? html`<p class="note small"><span class="spin spin--sm" aria-hidden="true"></span> ${S.sorting}</p>` : ''}
      <div class="meter"><span style="width:${Math.round(done / KEY.length * 100)}%"></span></div>
      <p class="muted small">필수 구도 ${done}/${KEY.length} · 전체 ${S.media.length}장${S.adding ? ` · 사진 준비 중 ${S.adding}장` : ''}</p>
      <h2 class="h">구도 안내대로 찍기</h2>
      ${Object.entries(SHOT_GROUPS).filter(([g]) => g !== 'cond').map(([g, gl]) => html`<p class="gl">${gl}</p><div class="shots">${GUIDE.filter(k => SHOTS[k].g === g).map(k => html`<label class="shot ${has(k) ? 'is-done' : ''} ${KEY.includes(k) ? 'is-key' : ''}"><input type="file" accept="image/*" capture="environment" data-shot="${k}" hidden><span>${SHOTS[k].label}</span>${has(k) ? html`<i>✓</i>` : ''}</label>`)}</div>`)}
      <p class="gl">흠집·상태</p><div class="shots">${['scratch', 'dent', 'wheeldmg', 'intdmg', 'flawetc'].map(k => html`<label class="shot"><input type="file" accept="image/*" capture="environment" data-shot="${k}" hidden><span>${SHOTS[k].label}</span></label>`)}</div>
      <h2 class="h">사진 ${S.media.length}장 <small class="muted">누르면 대표·순서·구도·삭제</small></h2>
      ${S.media.length ? html`<ol class="grid">${S.media.map((m, i) => html`<li><button type="button" data-m="${i}"><img src="${m.s || m.local?.s || ''}" alt="${SHOTS[m.shot]?.label || m.category}" loading="lazy">${i === 0 ? html`<b class="badge">대표</b>` : ''}${m.blobs ? html`<b class="badge badge--new">새 사진</b>` : !m.checked ? html`<b class="badge badge--warn">확인 필요</b>` : ''}<small>${SHOTS[m.shot]?.label || m.category || ''}</small></button></li>`)}</ol>` : empty('아직 사진이 없습니다', '전면 45도부터 찍어 보세요. 첫 사진이 대표 사진이 됩니다.')}
      <p class="muted small">밝기·색 보정은 자동으로 적용됩니다. 세밀한 보정·글자 넣기는 PC의 PHOTO STUDIO에서 합니다.</p>
    </section>
    ${S.dirty ? html`<div class="savebar"><span id="prog">${newN ? `새 사진 ${newN}장` : '순서·삭제 변경'} 저장 전</span><button class="btn btn--main" type="button" id="save" ${S.adding || S.saving || S.sorting ? 'disabled' : ''}>저장</button></div>` : ''}`);
  };

  async function add(files, shot) {
    const list = [...files].filter(f => f.type.startsWith('image/')), added = []; if (!list.length) return added;
    S.adding += list.length; draw();
    const { s, i } = await kit(), style = await styleP;
    for (const file of list) {
      try {
        const hash = await i.fileHash(file);
        if (hash && S.media.some(m => m.hash === hash)) toast('이미 있는 사진은 제외했습니다');
        else {
          const x = await s.freshPhoto(file, style, shot);
          const item = { id: uid(), category: SHOTS[shot]?.cat || '기타', shot: shot || '', note: '', actual: true, checked: false, w: x.w, h: x.h, hash, orig: uid(), file, blobs: x.blobs, local: i.localUrls(x.blobs), ed: x.ed };
          S.media.push(item); added.push(item); S.dirty = true;
        }
      } catch (e) { console.error(e); toast('사진을 열지 못했습니다', 'bad'); }
      S.adding--; if (alive()) draw();
    }
    return added;
  }

  // 일괄 올리기 AI 분류: 작은 사진(긴 변 512px)을 8장씩 보내 구도만 받는다. 틀리면 사진을 눌러 고친다
  const thumb = src => new Promise((ok, no) => { const im = new Image(); im.onload = () => { const k = Math.min(1, 512 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', .7)); }; im.onerror = no; im.src = src; });
  async function classify(items) {
    if (!aiOk || !items.length) return;
    const { call } = await import('../../admin/js/ai-service.js'); let n = 0, done = 0;
    for (let k = 0; k < items.length; k += 8) {
      const part = items.slice(k, k + 8); S.sorting = `AI가 사진 구도를 분류하는 중 ${k}/${items.length}`; if (alive()) draw();
      try {
        const images = await Promise.all(part.map(m => thumb(m.local?.s || m.local?.m)));
        const r = await call('run', { task: 'photos', data: { count: part.length }, images });
        for (const x of r.text?.items || []) { const m = part[x.i]; if (m && x.shot !== 'misc' && SHOTS[x.shot] && !m.shot) { m.shot = x.shot; m.category = SHOTS[x.shot].cat; n++; } }
        done += part.length;
      } catch (e) { console.error(e); toast(`AI 분류를 하지 못했습니다: ${api.errText(e)}`, 'bad'); break; }
    }
    S.sorting = '';
    if (n) { const cover = S.media.find(m => m.shot === 'f45'); if (cover && S.media[0] !== cover && items.includes(S.media[0])) { S.media.splice(S.media.indexOf(cover), 1); S.media.unshift(cover); } S.media = recommended(S.media); toast(`AI가 ${n}장을 분류하고 순서를 맞췄습니다. 사진을 눌러 고칠 수 있습니다`); }
    else if (done) toast('AI가 구도를 정하지 못했습니다. 사진을 눌러 골라 주세요');
    if (alive()) draw();
  }

  function edit(i) {
    const m = S.media[i];
    const d = sheet(html`<img class="sheet__img" src="${m.m || m.local?.m || m.s || m.local?.s || ''}" alt="">
      <label class="f"><span>구도</span><select id="shot"><option value="">기타 사진</option>${Object.entries(SHOTS).filter(([k]) => k !== 'misc').map(([k, x]) => html`<option value="${k}" ${m.shot === k ? 'selected' : ''}>${SHOT_GROUPS[x.g] || ''} · ${x.label}</option>`)}</select></label>
      <label class="sw"><input type="checkbox" id="chk" ${m.checked ? 'checked' : ''}><span><b>개인정보 확인</b><small class="muted">번호판·사람 얼굴이 보이지 않음</small></span></label>
      <div class="sheet__grid"><button class="btn" type="button" data-a="cover" ${i === 0 ? 'disabled' : ''}>대표 사진으로</button><button class="btn" type="button" data-a="up" ${i === 0 ? 'disabled' : ''}>앞으로</button><button class="btn" type="button" data-a="down" ${i === S.media.length - 1 ? 'disabled' : ''}>뒤로</button><button class="btn btn--bad" type="button" data-a="del">삭제</button></div>
      <button class="btn btn--block" type="button" data-close>닫기</button>`);
    $('#chk', d).onchange = e => { m.checked = e.target.checked; S.dirty = true; };
    d.addEventListener('close', () => { if (S.dirty) draw(); });
    $('#shot', d).onchange = e => { const k = e.target.value; m.shot = k; m.category = SHOTS[k]?.cat || '기타'; mark(); };
    d.addEventListener('click', async e => {
      const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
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

  box.addEventListener('change', async e => { const f = e.target.closest('input[type=file]'); if (!f?.files?.length) return; const files = [...f.files], bulk = f.dataset.bulk; f.value = ''; const added = await add(files, f.dataset.shot || ''); if (bulk) classify(added); });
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
