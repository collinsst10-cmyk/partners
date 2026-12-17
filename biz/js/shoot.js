// 촬영: 구도 안내에 맞춰 휴대폰 카메라로 찍고, 순서·대표 사진·구도·삭제를 정리한다.
// 새 사진은 PC와 같은 자동 보정(차량 스타일)을 거쳐 저장할 때 올라간다. 원본은 관리자 전용 저장소에 보관된다. 세밀한 보정은 PC의 PHOTO STUDIO에서.
// 사진 문구: 찍을 때 구도·차량 정보로 하단 문구를 자동으로 넣고(끌 수 있음), 사진을 누르면 고치거나 지운다(admin/js/caption.js).
import { plateMask, autoChecked, dhash, near, missingShots, badPhotos } from './review-calc.js';
import { html, set, $, man, toast, uid } from '../../js/core/util.js';
import { demo } from '../../js/core/firebase.js';
import { fullName } from '../../js/core/model.js';
import { SHOTS, SHOT_GROUPS, recommended } from '../../js/core/shots.js';
import * as api from '../../admin/js/api.js';
import { capOld } from '../../admin/js/caption.js';
import { videoSheet, videosOf } from './video.js';
import { bar, ic, chip, empty, coverImg, fillCovers, sheet, ask, regSteps, stepN, carHome } from './ui.js';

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

// 차량 등록 첫 화면에서 고른 사진을 사진 화면으로 넘긴다(같은 화면 안 이동이라 파일이 그대로 남는다)
let pend = null;
export const stash = (vid, files) => { pend = { vid, files }; };
export async function photos(box, { alive }, vid) {
  let r = await api.loadVehicle(vid); if (!alive()) return;
  if (!r) return set(box, html`${bar('사진', { back: '#/shoot' })}<section class="pad">${empty('삭제된 차량입니다')}</section>`);
  const S = { media: await api.mediaWithUrls(vid, r.media), removed: [], dirty: false, adding: 0, saving: false, sorting: '', tab: 'list', grp: '', sel: null, ai: { mask: 0, person: 0, ok: 0 } };
  let aiOk = false;
  if (!demo) try { const m = await import('../../admin/js/ai-service.js'); aiOk = m.ready(await m.settings()); } catch {}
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
      const r = (await a.call('run', { vid, task: 'caption', data: { id: vid, shot: m0.shot || '', label: SHOTS[m0.shot]?.label || '기타 사진' }, images: [url] }))?.text;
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
    // 사진 정리: 구역(외관·실내·수납·기능·차량 상태·기타)별로 묶어 3열 작은 목록으로. 알약을 고르면 그 구역만 보인다
    const GL = { ...SHOT_GROUPS, etc: '기타' }, grpOf = m => SHOTS[m.shot]?.g || 'etc';
    const groups = Object.keys(GL).map(g => { const list = S.media.map((m, i) => [m, i]).filter(([m]) => grpOf(m) === g); return [g, GL[g], list.length, list]; }).filter(x => x[2]);
    if (S.grp && !groups.some(([g]) => g === S.grp)) S.grp = '';
    const shown = groups.filter(([g]) => !S.grp || S.grp === g);
    if (S.sel) for (const m of [...S.sel]) if (!S.media.includes(m)) S.sel.delete(m);
    const tab = S.tab, capTxt = m => (m.ed?.tx || []).filter(l => l.g === 'cap' && l.kind !== 'box').map(l => l.text).join(' · ');
    set(box, html`${bar('사진', { back: carHome(vid), right: stepN(1) })}${regSteps(vid)}
    <nav class="subtabs" aria-label="사진 단계"><a href="#" data-tab="list" aria-current="${tab === 'list'}">사진 정리 ${S.media.length}</a><a href="#" data-tab="shoot" aria-current="${tab === 'shoot'}">구도별 촬영 ${done}/${KEY.length}</a></nav>
    <section class="pad">
      <p class="sub phsub"><span><b>${fullName(v)}</b> <span class="muted">${v.stockNo}</span>${S.adding ? html` <span class="muted small">· 사진 준비 중 ${S.adding}장</span>` : ''}</span><button type="button" class="phvid" data-video><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5l11 6.5-11 6.5z"/></svg>영상 ${videosOf(v).length}</button></p>
      ${tab === 'list' ? html`
      <div class="phtop"><label class="btn btn--main"><input type="file" accept="image/*" multiple data-shot="" data-bulk="1" hidden>${ic('plus')} 한 번에 올리기</label><label class="phsw"><input type="checkbox" id="capon" ${capOn ? 'checked' : ''}><i></i>문구 넣기</label></div>
      ${S.sorting ? html`<p class="note small"><span class="spin spin--sm" aria-hidden="true"></span> ${S.sorting}</p>` : phCheck()}
      ${S.media.length ? html`${S.sel ? html`<div class="phrow phrow--sel"><b>${S.sel.size}장 선택</b><button type="button" class="phsel" data-sel="all">전체 선택</button><button type="button" class="phsel" data-sel="off">취소</button></div>`
        : html`<div class="phrow"><nav class="phpills" aria-label="사진 구역">${[['', '전체', S.media.length], ...groups.map(([g, gl, n]) => [g, gl, n])].map(([g, gl, n]) => html`<button type="button" data-g="${g}" aria-pressed="${S.grp === g}">${gl} <em>${n}</em></button>`)}</nav><button type="button" class="phsel" data-sel="on">선택</button></div>`}
      <div class="${S.sel ? 'is-selecting' : ''}">${shown.map(([g, gl, n, list]) => html`${S.grp ? '' : html`<p class="gl">${gl} <span class="muted">${n}</span></p>`}<ol class="grid grid--3">${list.map(([m, i]) => html`<li><button type="button" data-m="${i}" ${S.sel ? html`aria-pressed="${S.sel.has(m)}"` : ''} aria-label="${SHOTS[m.shot]?.label || m.category || '기타'}"><span class="grid__img"><img src="${m.local?.s || m.s || m.local?.m || m.m || ''}" alt="" loading="lazy">${i === 0 ? html`<b class="badge">대표</b>` : ''}${S.sel ? html`<i class="phck">${ic('check')}</i>` : ''}${m.blobs ? html`<b class="phdot phdot--new" title="새 사진"></b>` : !m.checked ? html`<b class="phdot phdot--warn" title="확인 필요"></b>` : ''}${(m.ed?.q || []).some(k => ['blur', 'under', 'over'].includes(k)) || m.near ? html`<b class="phq" title="${m.near ? '비슷한 사진' : '흔들림·어두움'}">${m.near ? '비슷함' : '흐림'}</b>` : ''}</span><small>${SHOTS[m.shot]?.label || m.category || '기타'}</small></button></li>`)}</ol>`)}</div>
      ${S.media.some(m => !m.blobs && !m.checked) ? html`<p class="muted small phkey"><b class="phdot phdot--warn"></b> 개인정보 확인 필요</p>` : ''}`
      : empty('아직 사진이 없습니다', '사진을 한 번에 올리거나, 구도별 촬영에서 찍어 주세요.')}`
      : html`
      <div class="meter"><span style="width:${Math.round(done / KEY.length * 100)}%"></span></div>
      <p class="muted small">점선은 꼭 필요한 구도입니다. 누르면 카메라가 열립니다.</p>
      ${Object.entries(SHOT_GROUPS).filter(([g]) => g !== 'cond').map(([g, gl]) => html`<p class="gl">${gl}</p><div class="shots">${GUIDE.filter(k => SHOTS[k].g === g).map(k => html`<label class="shot ${has(k) ? 'is-done' : ''} ${KEY.includes(k) ? 'is-key' : ''}"><input type="file" accept="image/*" capture="environment" data-shot="${k}" hidden><span>${SHOTS[k].label}</span>${has(k) ? html`<i>✓</i>` : ''}</label>`)}</div>`)}
      <p class="gl">흠집·상태</p><div class="shots">${['scratch', 'dent', 'wheeldmg', 'intdmg', 'flawetc'].map(k => html`<label class="shot"><input type="file" accept="image/*" capture="environment" data-shot="${k}" hidden><span>${SHOTS[k].label}</span></label>`)}</div>`}
    </section>
    ${S.sel && tab === 'list' ? html`<div class="savebar savebar--sel"><button class="btn" type="button" data-sel="edit" ${S.sel.size ? '' : 'disabled'}>수정</button><button class="btn btn--bad" type="button" data-sel="del" ${S.sel.size ? '' : 'disabled'}>삭제</button></div>` : S.dirty ? html`<div class="savebar"><span id="prog">${newN ? `새 사진 ${newN}장` : '순서·삭제 변경'} 저장 전</span><button class="btn btn--main" type="button" id="save" ${S.adding || S.saving || S.sorting ? 'disabled' : ''}>저장</button></div>` : ''}`);
  };

  async function add(files, shot, bulk = false) {
    const list = [...files].filter(f => f.type.startsWith('image/')), added = []; if (!list.length) return added;
    S.adding += list.length; draw();
    const { s, i, c, t } = await kit(), style = await styleP;
    for (const file of list) {
      try {
        const hash = await i.fileHash(file);
        if (hash && S.media.some(m => m.hash === hash)) toast('이미 있는 사진은 제외했습니다');
        else {
          const cap = capOn && !bulk ? c.autoCaption({ shot, category: SHOTS[shot]?.cat || '기타' }, r.vehicle, !S.media.length) : ''; if (cap) await c.capFonts(cap);
          const x = await s.freshPhoto(file, style, shot, cap ? ed => c.setCaption(ed, cap, true) : null, t.varsOf(r.vehicle));
          const nm = { id: uid(), category: SHOTS[shot]?.cat || '기타', shot: shot || '', note: '', actual: true, checked: false, w: x.w, h: x.h, hash, orig: uid(), file, blobs: x.blobs, local: i.localUrls(x.blobs), ed: x.ed };
          S.media.push(nm); added.push(nm); nearOf(nm); if (capOn && !bulk) aiQ = aiQ.then(() => aiCap(nm));
          S.dirty = true;
        }
      } catch (e) { console.error(e); toast('사진을 열지 못했습니다', 'bad'); }
      S.adding--; if (alive()) draw();
    }
    return added;
  }

  // 번호판 자동 가림·개인정보 확인(v4.42): AI가 찾은 번호판 상자를 모자이크로 가리고(원본은 그대로), 사람이 없고 번호판을 가렸거나 번호판이 없는 구도면 확인으로 표시한다
  // 회전·자르기를 한 사진은 상자 위치가 달라 손대지 않는다. 사람이 보이면 대표가 직접 확인한다
  function privacy(m, x) {
    let masked = !!m.ed?.masks?.length;
    if (x.p && !masked && !m.ed?.crop && !m.ed?.rot && !m.ed?.tilt) { const e = mk.edit(m); e.masks = [plateMask(x.p)]; masked = true; S.ai.mask++; S.dirty = true; mk.queue(m); }
    if (x.person) S.ai.person++;
    if (!m.checked && autoChecked(m.shot || x.shot, masked, x.person)) { m.checked = true; S.ai.ok++; S.dirty = true; }
  }
  // 비슷한 사진(v4.42): 새로 올린 사진만 작은 사진으로 비교한다(같은 장면을 여러 번 찍은 것)
  const nearOf = m => new Promise(ok => { const src = m.local?.s; if (!src) return ok(); const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = 9; c.height = 8; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(im, 0, 0, 9, 8); const d = x.getImageData(0, 0, 9, 8).data, g = []; for (let i = 0; i < d.length; i += 4) g.push(d[i] * .3 + d[i + 1] * .59 + d[i + 2] * .11); m.dh = dhash(g); const o = S.media.find(o => o !== m && near(o.dh, m.dh)); if (o) { m.near = o.near = true; if (alive()) draw(); } ok(); }; im.onerror = ok; im.src = src; });
  // 사진 상태 한 줄: AI가 한 일과 다시 볼 사진
  const phCheck = () => { const bad = badPhotos(S.media).length, dup = S.media.filter(m => m.near).length, miss = missingShots(S.media), a = S.ai;
    const t = [a.mask && `AI가 번호판 ${a.mask}장 가림`, a.person && `사람이 보이는 사진 ${a.person}장은 직접 확인`, bad && `흔들림·어두움 ${bad}장`, dup && `비슷한 사진 ${dup}장`, miss.length && `빠진 구도: ${miss.join('·')}`].filter(Boolean);
    return t.length ? html`<p class="note small phchk">${t.join(' · ')}</p>` : ''; };
  // 일괄 올리기 AI 분류: 작은 사진(긴 변 512px)을 8장씩 보내 구도만 받는다. 틀리면 사진을 눌러 고친다
  const thumb = src => new Promise((ok, no) => { const im = new Image(); im.onload = () => { const k = Math.min(1, 512 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', .7)); }; im.onerror = no; im.src = src; });
  // 분류가 끝나기 전에 저장하면 구도가 비어 저장돼 다음 단계 AI 자동 읽기가 사진을 못 찾는다. 저장은 분류를 기다린다
  let sortP = Promise.resolve();
  const classify = (items, only) => (sortP = sortP.then(() => classify0(items, only)));
  // only: 구도(촬영 위치)를 이미 고른 사진. 고객 화면에서 잘리지 않을 영역(ft·fb)만 받는다
  async function classify0(items, only) {
    if (!items.length || only && !aiOk) return;
    if (!aiOk) { if (capOn) { const { c } = await kit(); for (const m of items) { const cap = c.autoCaption({ shot: '', category: m.category }, r.vehicle, S.media[0] === m); if (cap) { await c.capFonts(cap); c.setCaption(mk.edit(m), cap, true); mk.queue(m); } } } return; }
    const { call } = await import('../../admin/js/ai-service.js'); let n = 0, done = 0;
    for (let k = 0; k < items.length; k += 8) {
      const part = items.slice(k, k + 8); S.sorting = `AI가 사진 구도를 ${only ? '맞추는' : '분류하는'} 중 ${k}/${items.length}`; if (alive()) draw();
      try {
        const images = await Promise.all(part.map(m => thumb(m.local?.s || m.local?.m)));
        const r = await call('run', { vid, task: 'photos', data: { count: part.length }, images });
        for (const x of r.text?.items || []) { const m = part[x.i]; if (m && x.t != null) { m.ft = x.t; m.fb = x.b; } if (!only && m && x.shot !== 'misc' && SHOTS[x.shot] && !m.shot) { m.shot = x.shot; m.category = SHOTS[x.shot].cat; n++; } if (m) privacy(m, x); }
        done += part.length;
      } catch (e) { console.error(e); if (!only) toast(`AI 분류를 하지 못했습니다: ${api.errText(e)}`, 'bad'); break; }
    }
    S.sorting = '';
    if (only) { if (alive()) draw(); return; }
    // 분류가 끝난 뒤 문구: 구도에 맞는 자동 문구를 넣고, 실내·기능 사진은 AI 문구로 바꾼다(촬영할 때와 같은 규칙)
    if (capOn) { const { c } = await kit(); for (const m of items) { if (!S.media.includes(m)) continue; const cap = c.autoCaption({ shot: m.shot, category: m.category }, r.vehicle, S.media[0] === m); if (cap) { await c.capFonts(cap); c.setCaption(mk.edit(m), cap, true); mk.queue(m); } aiQ = aiQ.then(() => aiCap(m)); } }
    if (n) { const cover = S.media.find(m => m.shot === 'f45'); if (cover && S.media[0] !== cover && items.includes(S.media[0])) { S.media.splice(S.media.indexOf(cover), 1); S.media.unshift(cover); } S.media = recommended(S.media); toast(`AI가 ${n}장을 분류하고 순서를 맞췄습니다. 사진을 눌러 고칠 수 있습니다`); }
    else if (done) toast('AI가 구도를 정하지 못했습니다. 사진을 눌러 골라 주세요');
    if (alive()) draw();
  }

  async function edit(i) {
    let m = S.media[i];
    const { c } = await kit(), k = mk.key(m), cur = () => S.media.find(x => x.k === k) || m;
    const img = x => x.local?.l || x.local?.m || x.l || x.m || x.local?.s || x.s || '';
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
    ta.onchange = () => apply(ta.value, ta.value.trim() === c.autoCaption(cur(), r.vehicle, S.media[0] === cur()));
    $('#chk', d).onchange = e => { cur().checked = e.target.checked; S.dirty = true; };
    d.addEventListener('close', () => { if (S.dirty) draw(); });
    $('#shot', d).onchange = e => {
      const k = e.target.value; m = cur(); m.shot = k; m.category = SHOTS[k]?.cat || '기타'; S.dirty = true;
      // 자동 문구였거나(또는 문구 없이 자동 넣기가 켜져 있으면) 새 구도에 맞춰 다시 만든다
      const cap = c.capOf(m.ed); if (cap.has ? cap.auto && !cap.ai : capOn) apply(c.autoCaption(m, r.vehicle, S.media[0] === m), true);
    };
    d.addEventListener('click', async e => {
      const ca = e.target.closest('[data-c]')?.dataset.c;
      if (ca === 'auto') { const t = c.autoCaption(cur(), r.vehicle, S.media[0] === cur()); if (!t) { st.textContent = '기타 사진은 자동 문구가 없습니다. 직접 입력해 주세요'; return; } return apply(t, true); }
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

  // 선택 모드: 여러 장을 골라 한 번에 삭제·수정. 전체 선택은 지금 보이는 구역 기준
  async function selAct(a) {
    if (a === 'on') { S.sel = new Set(); return draw(); }
    if (a === 'off') { S.sel = null; return draw(); }
    const view = S.media.filter(m => !S.grp || (SHOTS[m.shot]?.g || 'etc') === S.grp), pick = S.media.filter(m => S.sel.has(m));
    if (a === 'all') { view.every(m => S.sel.has(m)) ? view.forEach(m => S.sel.delete(m)) : view.forEach(m => S.sel.add(m)); return draw(); }
    if (!pick.length) return;
    if (a === 'del') {
      if (!await ask(`사진 ${pick.length}장 삭제`, '저장하면 서버에서도 지워집니다.', '삭제', true)) return;
      for (const m of pick) { S.media.splice(S.media.indexOf(m), 1); if (!m.blobs) S.removed.push({ id: m.id, orig: m.orig || '' }); }
      S.sel = null; return mark();
    }
    if (a === 'edit') {
      if (pick.length === 1) { S.sel = null; draw(); return edit(S.media.indexOf(pick[0])); }
      const d = sheet(html`<h2>사진 ${pick.length}장 수정</h2>
        <label class="f"><span>구도</span><select id="bshot"><option value="-">바꾸지 않음</option><option value="">기타 사진</option>${Object.entries(SHOTS).filter(([k]) => k !== 'misc').map(([k, x]) => html`<option value="${k}">${SHOT_GROUPS[x.g] || ''} · ${x.label}</option>`)}</select></label>
        <label class="sw"><input type="checkbox" id="bchk"><span><b>개인정보 확인</b><small class="muted">번호판·사람 얼굴이 보이지 않음</small></span></label>
        <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="button" id="bok">적용</button></div>`);
      $('#bok', d).onclick = () => {
        const k = $('#bshot', d).value, chk = $('#bchk', d).checked;
        for (const m of pick) { if (k !== '-') { m.shot = k; m.category = SHOTS[k]?.cat || '기타'; } if (chk) m.checked = true; }
        d.close(); S.sel = null; mark(); toast(`${pick.length}장을 고쳤습니다`);
      };
    }
  }

  async function save() {
    S.saving = true; draw(); const prog = () => $('#prog', box);
    if (S.sorting) { const p = prog(); if (p) p.textContent = 'AI가 사진 구도를 분류하는 중…'; }
    await sortP.catch(() => {});
    try {
      const v = r.vehicle;
      await api.saveVehicle({ id: vid, isNew: false, data: v, media: S.media, look: r.look, removed: S.removed, baseRev: v.rev },
        (done, total) => { const p = prog(); if (p) p.textContent = total ? `사진 올리는 중 ${done}/${total}` : '저장 중…'; });
      toast('사진을 저장했습니다');
      r = await api.loadVehicle(vid); S.media = await api.mediaWithUrls(vid, r.media); S.removed = []; S.dirty = false; S.sel = null;
      // 사진부터 올린 새 차량은 저장하면 다음 단계(차량 정보)로 넘어간다
      if (!r.vehicle.model && alive()) { S.saving = false; location.hash = `#/car/${vid}/edit`; return; }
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

  box.addEventListener('change', async e => { if (e.target.id === 'capon') { capOn = e.target.checked; localStorage.setItem(CAPK, capOn ? '1' : '0'); return; } const f = e.target.closest('input[type=file]'); if (!f?.files?.length) return; const files = [...f.files], bulk = !!f.dataset.bulk; f.value = ''; const added = await add(files, f.dataset.shot || '', bulk); classify(added, !bulk); });
  box.addEventListener('click', e => {
    const t = e.target.closest('[data-tab]'); if (t) { e.preventDefault(); S.tab = t.dataset.tab; draw(); return scrollTo(0, 0); }
    if (e.target.closest('[data-video]')) { return videoSheet(vid, r.vehicle, () => alive() && draw()); }
    const g = e.target.closest('[data-g]'); if (g) { S.grp = g.dataset.g; return draw(); }
    const sb = e.target.closest('[data-sel]'); if (sb) return selAct(sb.dataset.sel);
    const b = e.target.closest('[data-m]'); if (b) { if (!S.sel) return edit(+b.dataset.m); const m = S.media[+b.dataset.m]; S.sel.has(m) ? S.sel.delete(m) : S.sel.add(m); return draw(); }
    if (e.target.closest('#save')) return save();
  });
  // 저장 전 사진이 있으면 다른 화면(아래 메뉴 포함)으로 가기 전에 묻는다
  const leave = e => { const a = e.target.closest?.('a[href^="#"]'); if (a && S.dirty && !confirm('저장하지 않은 사진 변경이 있습니다. 나갈까요?')) e.preventDefault(); };
  const warn = e => { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } };
  addEventListener('beforeunload', warn); document.addEventListener('click', leave, true);
  draw();
  if (pend?.vid === vid) { const f = pend.files; pend = null; add(f, '', true).then(classify); } else pend = null;
  // 예전 작은 글자로 넣은 문구는 지금 크기로 다시 만든다(저장하면 반영)
  if (S.media.some(m => m.ed && capOld(m.ed))) kit().then(async ({ c }) => { for (const m of S.media) { if (!m.ed || !c.capOld(m.ed)) continue; const cap = c.capOf(m.ed); await c.capFonts(cap.text); c.setCaption(mk.edit(m), cap.text, cap.ai ? 'ai' : cap.auto); mk.queue(m); S.dirty = true; } if (alive()) { draw(); toast('사진 문구를 더 크게 바꿨습니다. 저장하면 반영됩니다'); } });
  return () => { removeEventListener('beforeunload', warn); document.removeEventListener('click', leave, true); };
}
