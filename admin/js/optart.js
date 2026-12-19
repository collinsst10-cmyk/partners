// 주요 옵션 공통 실사 사진: 모델·세대·옵션별 한 장. 매물 옵션에 같은 이름이 있으면 고객 상세에 자동으로 붙는다
// 차량에 직접 찍은 옵션 사진(사진 분류 '주요 옵션', 설명에 옵션 이름)이 있으면 그 사진이 먼저 나온다
// v4.93: 여러 장을 끌어다 놓으면 AI(옵션 사진 분류)가 모델·세대·옵션을 골라 빈 칸에 넣는다. 목록에 없는 옵션은 새 칸('c:이름')을 만든다.
// 확신이 낮거나, 이미 사진이 있는 칸이거나, AI가 꺼져 있으면 '확인 필요'에 남겨 대표가 고른다. 카드 위에 놓으면 그 칸에 바로 넣는다
import { html, set, toast } from '../../js/core/util.js';
import { fileUrl } from '../../js/core/firebase.js';
import { OPT_CATALOG, OPT_MODELS, GENS } from '../../js/core/options.js';
import * as api from './api.js';
import { webp } from './image.js';
import { thumb } from './photo-ai.js';
import { head, act, confirmBox, busy } from './kit.js';

const TIER = ['', '고가 옵션', '차별화 사양', '프리미엄 기능', '주요 편의', '일반', '새로 만든 옵션'];
const SURE = 80; // 이 확신 이상이고 빈 칸이면 바로 넣는다
const CREDIT = 'partners.optCredit';
const genLabel = (m, g) => GENS[m]?.find(x => x[0] === g)?.[1] || '';
let aiP = null;
const aiApi = () => aiP ??= import('./ai-service.js').then(async a => (await a.settings().then(a.ready).catch(() => false)) ? a : null).catch(() => null);

export default async function (box, { label }) {
  let model = OPT_MODELS[0], gen = '1', items = { ...((await api.getOptionArt())?.items || {}) }, todo = [], work = '', seq = 0, fresh = new Set();
  let credit = localStorage.getItem(CREDIT) || '직접 촬영';
  const slot = (m, g, k) => `${m}|${g}|${k}`;
  // 새로 만든 옵션: 사진이 있는 'c:이름' 칸. 사진을 지우면 칸도 없어진다
  const customs = (m, g) => Object.keys(items).filter(x => x.startsWith(`${m}|${g}|c:`)).map(x => [x.split('|')[2], x.split('|')[2].slice(2), 6]);
  const catalog = (m, g) => [...OPT_CATALOG, ...customs(m, g)];
  const nameOf = k => k?.startsWith('c:') ? k.slice(2) : OPT_CATALOG.find(o => o[0] === k)?.[1] || '';
  const cleanName = s => String(s || '').replace(/[|/\\.#$[\]]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 12);

  const rowSel = t => html`<div class="oadrop__sel">
      <select data-f="model" aria-label="모델">${OPT_MODELS.map(m => html`<option value="${m}" ${m === t.model ? 'selected' : ''}>${m}</option>`)}</select>
      <select data-f="gen" aria-label="세대">${t.gen ? '' : html`<option value="" selected>세대 고르기</option>`}${(GENS[t.model] || []).map(([g, l]) => html`<option value="${g}" ${g === t.gen ? 'selected' : ''}>${l}</option>`)}</select>
      <select data-f="k" aria-label="옵션"><option value="" ${!t.k ? 'selected' : ''}>옵션 고르기</option>${catalog(t.model, t.gen).map(([k, n]) => html`<option value="${k}" ${k === t.k ? 'selected' : ''}>${n}${items[slot(t.model, t.gen, k)] ? ' · 사진 있음' : ''}</option>`)}<option value="new" ${t.k === 'new' ? 'selected' : ''}>+ 새 옵션 만들기</option></select>
      ${t.k === 'new' ? html`<input data-f="name" value="${t.name || ''}" maxlength="12" placeholder="새 옵션 이름" aria-label="새 옵션 이름">` : ''}</div>`;
  const why = t => !t.k || (t.k === 'new' && !cleanName(t.name)) ? '옵션을 골라 주세요' : !t.model || !t.gen ? '모델·세대를 골라 주세요'
    : items[slot(t.model, t.gen, t.k === 'new' ? 'c:' + cleanName(t.name) : t.k)] ? '이미 사진이 있어요 · 넣으면 바뀝니다' : t.sure != null && t.sure < SURE ? 'AI가 확실하지 않아요' : '';

  const draw = () => set(box, html`${head(label, '같은 모델·같은 세대에만 붙습니다. 사용 권한이 있는 사진만 올려 주세요. 고객 화면에는 ‘참고 사진’으로 표시됩니다.')}
    <div class="sec oatop"><div class="oatop__pick"><div class="seg" role="group" aria-label="모델">${OPT_MODELS.map(m => html`<button type="button" data-m="${m}" aria-pressed="${m === model}">${m}</button>`)}</div>
      <div class="seg" role="group" aria-label="세대">${GENS[model].map(([g, l]) => html`<button type="button" data-g="${g}" aria-pressed="${g === gen}">${l}</button>`)}</div></div>
      <div class="oadrop" data-drop><i class="oadrop__ic" aria-hidden="true">↑</i><div class="oadrop__tx"><b>${work || '사진을 여기로 끌어다 놓으세요'}</b><small>${work ? '잠시만 기다려 주세요' : '여러 장 한 번에 · AI가 모델·세대·옵션을 골라 넣고, 없는 옵션은 새로 만듭니다'}</small></div>
        <span class="oadrop__cr">출처 <input data-credit value="${credit}" maxlength="40" aria-label="사진 출처"></span>
        <label class="btn btn--main">사진 고르기<input type="file" accept="image/*" multiple class="sr" data-many></label></div></div>
    ${todo.length ? html`<section class="sec"><div class="sec__h"><h2>확인 필요 ${todo.length}장</h2><span class="ph__btns"><button class="btn btn--main" type="button" data-all>모두 넣기</button><button class="btn" type="button" data-skipall>모두 빼기</button></span></div>
      <ul class="oarev">${todo.map(t => html`<li data-t="${t.id}"><img src="${t.url}" alt=""><div>${rowSel(t)}<div class="oarev__ft"><small class="${why(t) ? 'warn' : ''}">${why(t) || '넣을 수 있어요'}${t.sure != null ? ` · AI 확신 ${t.sure}` : ''}</small>
        <span class="ph__btns"><button class="btn btn--main" type="button" data-put>넣기</button><button class="btn" type="button" data-skip>빼기</button></span></div></div></li>`)}</ul></section>` : ''}
    <div class="sec"><ul class="oart">${catalog(model, gen).map(([k, n, t]) => { const x = items[slot(model, gen, k)]; return html`<li data-slot="${k}" class="${fresh.has(slot(model, gen, k)) ? 'is-new' : ''}"><figure>${x?.path ? html`<img src="${fileUrl(x.path)}" alt="" loading="lazy">` : html`<span class="muted">사진 없음</span>`}</figure><b>${n}</b><small>${TIER[t]}${x?.credit ? ` · ${x.credit}` : ''}</small>
      <span class="ph__btns"><label class="btn">${x?.path ? '교체' : '올리기'}<input type="file" accept="image/*" class="sr" data-up="${k}"></label>${x?.path ? html`<button class="btn btn--bad" type="button" data-del="${k}">삭제</button>` : ''}</span></li>`; })}</ul></div>
    <style>.oatop{display:grid;gap:12px}.oatop__pick{display:flex;gap:10px;flex-wrap:wrap}.oadrop{display:flex;align-items:center;gap:14px;padding:12px 14px 12px 18px;border:1.5px dashed #c8c8c8;border-radius:16px;background:#fafafa}.oadrop__ic{flex:none;width:36px;height:36px;border-radius:50%;background:#111;color:#fff;display:grid;place-items:center;font-style:normal;font-weight:700}.oadrop__tx{flex:1;min-width:0;display:grid;gap:2px}.oadrop small{color:#6b7280}.oadrop__cr{font-size:13px;color:#6b7280;display:flex;gap:6px;align-items:center}.oadrop__cr input{width:120px;min-height:32px}
    .oart li.is-new figure{outline:2px solid #111;outline-offset:2px}.view.is-drag .oadrop,.oart li.is-drag figure{outline:2px solid #111;outline-offset:2px;background:#f0f0f0}
    .oarev{display:grid;grid-template-columns:repeat(auto-fill,minmax(600px,1fr));gap:16px;list-style:none;padding:0;margin:0}.oarev li{display:grid;grid-template-columns:120px 1fr;gap:12px;align-items:start}.oarev img{width:120px;aspect-ratio:4/3;object-fit:cover;border-radius:10px;background:#eee}.oadrop__sel{display:flex;gap:6px}.oarev__ft{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:10px}.oadrop__sel select,.oadrop__sel input{min-height:34px;width:auto;max-width:100%;flex:0 1 auto}.oadrop__sel [data-f=k]{min-width:150px}.oarev small{color:#6b7280}.oarev small.warn{color:#b45309}
    .oart{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:14px;list-style:none;padding:0}.oart figure{margin:0;aspect-ratio:4/3;border-radius:8px;overflow:hidden;background:#eef1f5;display:grid;place-items:center}.oart img{width:100%;height:100%;object-fit:cover}.oart b{display:block;margin-top:6px}.oart small{display:block;color:#6b7280;margin-bottom:6px}</style>`);

  // 사진 넣기: 같은 칸이 겹치면 나중 것만. 바뀐 칸의 예전 파일은 지운다
  async function place(list) {
    if (!list.length) return true;
    fresh = new Set();
    const old = [];
    const ok = await act(async () => {
      for (const t of list) {
        const k = t.k === 'new' ? 'c:' + cleanName(t.name) : t.k, s = slot(t.model, t.gen, k), prev = items[s]?.path;
        if (prev) old.push(prev);
        fresh.add(s);
        items[s] = { path: await api.uploadSite(`opt_${/^\w+$/.test(k) ? k : 'c'}`, t.blob), credit: t.credit || credit };
      }
      await api.saveOptionArt(items, old);
    });
    return ok;
  }
  const drop = t => { URL.revokeObjectURL(t.url); todo = todo.filter(x => x !== t); };

  // 여러 장 → AI 분류(8장씩) → 확실하고 빈 칸이면 바로 넣고, 나머지는 '확인 필요'
  async function many(files) {
    files = [...files].filter(f => f.type.startsWith('image/')); if (!files.length) return toast('사진 파일만 올릴 수 있어요', 'bad');
    if (!credit.trim()) return toast('출처를 적어야 올릴 수 있습니다', 'bad');
    work = `사진 ${files.length}장 준비 중`; draw();
    const list = [];
    for (const f of files) { try { const blob = await webp(f, 960), url = URL.createObjectURL(blob); list.push({ id: ++seq, blob, url, model, gen, k: '', name: '', credit }); } catch (e) { console.error(e); } }
    const a = await aiApi(); let failed = !a;
    if (a) {
      // AI에 줄 옵션 목록: 공통 목록 + 지금까지 새로 만든 옵션(모든 모델·세대, 이름 중복 없이)
      const extra = [...new Set(Object.keys(items).filter(x => x.split('|')[2]?.startsWith('c:')).map(x => x.split('|')[2].slice(2)))];
      const opts = [...OPT_CATALOG.map(o => [o[0], o[1]]), ...extra.map((n, i) => [`c${i}`, n])];
      for (let i = 0; i < list.length; i += 8) {
        const part = list.slice(i, i + 8); work = `AI가 사진을 보는 중 ${i}/${list.length}`; draw();
        try {
          const images = await Promise.all(part.map(t => thumb(t.url)));
          const r = await a.call('run', { task: 'optart', data: { count: part.length, opts }, images });
          for (const x of r.text?.items || []) {
            const t = part[x.i]; if (!t) continue;
            t.sure = x.sure; if (x.model) t.model = x.model; t.gen = x.model ? x.gen : t.gen;
            if (/^c\d+$/.test(x.k)) t.k = 'c:' + extra[+x.k.slice(1)]; else if (x.k === 'new') { t.k = 'new'; t.name = cleanName(x.name); } else t.k = x.k;
            // 새 옵션 이름이 이미 만든 옵션과 같으면 그 칸으로
            if (t.k === 'new' && extra.includes(t.name)) t.k = 'c:' + t.name;
            if (!(GENS[t.model] || []).some(g => g[0] === t.gen)) t.gen = '';
          }
        } catch (e) { console.error('옵션 사진 AI 분류 실패', e); failed = true; break; }
      }
    }
    // 바로 넣을 것: 확실하고, 빈 칸이고, 이번 묶음 안에서도 칸이 겹치지 않는 사진
    const taken = new Set(), now = [];
    for (const t of list) {
      const k = t.k === 'new' ? 'c:' + cleanName(t.name) : t.k, s = slot(t.model, t.gen, k);
      if (!why(t) && t.sure >= SURE && !taken.has(s)) { taken.add(s); now.push(t); } else todo.push(t);
    }
    work = now.length ? `${now.length}장 넣는 중` : ''; draw();
    const ok = await place(now); work = '';
    if (ok) now.forEach(t => URL.revokeObjectURL(t.url)); else todo.push(...now);
    // 방금 넣은 칸이 보이게: 넣은 사진이 모두 한 모델·세대면 그 화면으로
    const first = now[0]; if (ok && first && now.every(t => t.model === first.model && t.gen === first.gen)) { model = first.model; gen = first.gen; }
    draw(); if (ok && now.length) box.querySelector('.oart li.is-new')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    const left = list.length - (ok ? now.length : 0);
    toast(failed && !now.length ? (a ? 'AI가 사진을 읽지 못했어요 · 아래에서 골라 주세요' : 'AI가 꺼져 있어요 · 아래에서 옵션을 골라 주세요') : `${ok ? now.length : 0}장 넣었어요${left ? ` · ${left}장 확인 필요` : ''}`, failed || left ? '' : 'good');
  }

  draw();
  box.onclick = async e => {
    const m = e.target.closest('[data-m]'), g = e.target.closest('[data-g]'), d = e.target.closest('[data-del]'), li = e.target.closest('[data-t]'), t = li && todo.find(x => x.id === +li.dataset.t);
    if (m) { model = m.dataset.m; gen = '1'; return draw(); }
    if (g) { gen = g.dataset.g; return draw(); }
    if (d && await confirmBox('이 사진을 지울까요?', d.dataset.del.startsWith('c:') ? '새로 만든 옵션은 칸도 함께 없어집니다.' : '고객 상세의 옵션 칸은 이름만 남습니다.')) { const k = slot(model, gen, d.dataset.del), old = items[k]; delete items[k]; if (await act(() => api.saveOptionArt(items, old?.path), '지웠습니다')) draw(); return; }
    if (t && e.target.closest('[data-skip]')) { drop(t); return draw(); }
    if (t && e.target.closest('[data-put]')) { const w = why(t); if (w && !w.startsWith('이미') && !w.startsWith('AI')) return toast(w, 'bad'); await busy(e.target, '넣는 중', async () => { if (await place([t])) { model = t.model; gen = t.gen; drop(t); toast('넣었어요', 'good'); } }); return draw(); }
    if (e.target.closest('[data-skipall]')) { todo.slice().forEach(drop); return draw(); }
    if (e.target.closest('[data-all]')) {
      const ready = todo.filter(x => { const w = why(x); return !w || w.startsWith('이미') || w.startsWith('AI'); });
      if (!ready.length) return toast('옵션을 먼저 골라 주세요', 'bad');
      await busy(e.target, '넣는 중', async () => { if (await place(ready)) { ready.forEach(drop); toast(`${ready.length}장 넣었어요${todo.length ? ` · ${todo.length}장 남음` : ''}`, 'good'); } });
      return draw();
    }
  };
  box.oninput = e => { if (e.target.matches('[data-credit]')) { credit = e.target.value.trim().slice(0, 40); try { localStorage.setItem(CREDIT, credit); } catch {} } };
  box.onchange = async e => {
    const li = e.target.closest('[data-t]'), t = li && todo.find(x => x.id === +li.dataset.t);
    if (t && e.target.dataset.f) { const f = e.target.dataset.f; t[f] = e.target.value; if (f === 'model') t.gen = GENS[t.model][0][0]; return draw(); }
    if (e.target.matches('[data-many]')) { const fs = [...e.target.files]; e.target.value = ''; return many(fs); }
    const i = e.target.closest('[data-up]'); if (!i?.files[0]) return;
    await one(i.dataset.up, i.files[0]);
  };
  // 카드 한 칸에 바로 넣기(지금 보는 모델·세대)
  async function one(k, file) {
    if (!credit.trim()) return toast('출처를 적어야 올릴 수 있습니다', 'bad');
    const blob = await webp(file, 960);
    if (await place([{ model, gen, k, blob, credit }])) { toast('올렸습니다', 'good'); draw(); }
  }

  // 끌어다 놓기: 화면 어디든(AI 분류), 옵션 카드 위면 그 칸
  let depth = 0;
  const files = e => [...(e.dataTransfer?.files || [])];
  const mark = e => { box.querySelectorAll('.oart li.is-drag').forEach(x => x.classList.remove('is-drag')); e?.target.closest?.('.oart li')?.classList.add('is-drag'); };
  box.ondragenter = e => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); depth++; box.classList.add('is-drag'); };
  box.ondragover = e => { if (![...(e.dataTransfer?.types || [])].includes('Files')) return; e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; mark(e); };
  box.ondragleave = () => { if (--depth <= 0) { depth = 0; box.classList.remove('is-drag'); mark(); } };
  box.ondrop = e => {
    const list = files(e); if (!list.length) return; e.preventDefault(); depth = 0; box.classList.remove('is-drag'); mark();
    if (work) return toast('앞의 사진을 처리하는 중이에요', 'bad');
    const card = e.target.closest('.oart li[data-slot]');
    if (card && list.length === 1) return one(card.dataset.slot, list[0]);
    many(list);
  };
}
