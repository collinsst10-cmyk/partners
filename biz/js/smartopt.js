// 스마트 옵션 등록: 모델·세대별 기본 사양 추천을 한 번에 확인하고, 차마다 다른 사양만 있음/없음으로 답한다
// 확인 상태는 비공개 문서(P.optCheck = { 키: { s: 'yes'|'no', src: 'ai'|'rec'|'own' } })에, 고객에게는 '있음'만 condition.options 줄로 나간다
// AI는 1단계에서 올린 차량 화면 사진을 읽을 때만 쓴다(snap.js). 추천·설명은 마스터(js/core/options.js) 그대로
import { $, $$, html, set } from '../../js/core/util.js';
import { fullName, HW, AP, confirmedOptions } from '../../js/core/model.js';
import { OPT_MANAGED, OPT_DESC, OPT_HL, optName, optArt, suggestOptions, mergeOptionLines, checkFromLines, rankOptions, splitHighlights } from '../../js/core/options.js';
import { sheet } from './ui.js';

const KEY = id => `biz.opt.${id || 'new'}`;
// 처음 열 때: 저장된 확인 상태 > 기기에 임시 저장한 것 > 이미 적혀 있는 옵션 줄
export function loadCheck(F, P, id) {
  // PC에서 옵션 줄에 새로 적은 것은 '있음'으로 받아들인다
  if (P.optCheck) return Object.assign(P.optCheck, Object.fromEntries(Object.entries(checkFromLines(F.condition.options)).filter(([k]) => P.optCheck[k]?.s !== 'yes')));
  let d = null; try { d = JSON.parse(localStorage.getItem(KEY(id)) || 'null'); } catch {}
  return P.optCheck = d || checkFromLines(F.condition.options);
}
export const keepCheck = (P, id) => { try { localStorage.setItem(KEY(id), JSON.stringify(P.optCheck || null)); } catch {} };
export const forgetCheck = id => { try { localStorage.setItem(KEY(id), 'null'); } catch {} };
// 저장 직전: 확인 상태를 고객용 옵션 줄에 반영
export const syncOptions = (F, P) => { if (P.optCheck) F.condition.options = mergeOptionLines(F.condition.options, P.optCheck); };
export const countYes = P => OPT_MANAGED.filter(k => P.optCheck?.[k]?.s === 'yes').length;

// 핵심 옵션(고객 차량 상세 HIGHLIGHTS) 후보: 지금 '있음'인 옵션 중 핵심 후보표(OPT_HL)에 있는 것. 고르지 않으면 고객 화면에서 자동 선정
function topPick(F, O) {
  const v = { ...F, condition: { ...F.condition, options: mergeOptionLines(F.condition.options, O) } };
  const list = rankOptions(confirmedOptions(v)).map(o => ({ ...o, img: optArt(o.key) }));
  const a = splitHighlights({ ...v, condition: { ...v.condition, optTop: [] } }, list), b = splitHighlights(v, list);
  return { cand: [...a.top, ...a.rest].filter(o => OPT_HL[o.key]), auto: a.top, now: b.top };
}

export function open(F, P, { id, aiOk, snap, onChange }) {
  const O = loadCheck(F, P, id), sug = suggestOptions(F), rest = OPT_MANAGED.filter(k => !sug.std.includes(k) && !sug.ask.includes(k));
  // 기본 사양 추천: 처음에는 모두 고른 상태(없음으로 답한 것만 빼고). '확인 후 일괄 적용'을 눌러야 확인으로 바뀐다
  let pick = new Set(sug.std.filter(k => O[k]?.s !== 'no')), stdDone = sug.std.length > 0 && sug.std.every(k => O[k]), open1 = false, peek = false, editQ = '', more = false;
  const d = sheet(html`<div id="so"></div>`); d.classList.add('sheet--tall');
  const B = $('#so', d), save = () => { keepCheck(P, id); onChange?.(); };
  const t = F.tesla, ai = [t.ap && t.ap !== 'unknown' ? AP[t.ap] : '', t.hw && t.hw !== 'unknown' ? HW[t.hw] : '', ...['ryzen', 'atom', 'tegra'].filter(k => O[k]?.s === 'yes').map(optName)].filter(Boolean);
  const draw = () => {
    const next = editQ || sug.ask.find(k => !O[k]) || '', yes = OPT_MANAGED.filter(k => O[k]?.s === 'yes');
    set(B, html`<p class="so__k">SMART OPTIONS</p><h2 class="so__t">스마트 옵션 등록</h2>
      <p class="so__car">${F.model ? html`<b>${fullName(F)}</b>${F.year ? ` · ${F.year}` : ''}` : '차량 단계에서 모델을 먼저 고르면 그 차에 맞는 사양을 추천합니다'}</p>
      ${aiOk ? html`<button class="btn btn--block btn--ai" type="button" id="soSnap"><i class="ai__tag">AI</i>차량 화면 사진으로 자동생성</button>` : ''}
      ${ai.length ? html`<p class="so__ai">${ai.join(' · ')}</p>` : ''}
      ${sug.std.length ? html`<section class="so__sec">${stdDone ? html`<h3>기본 사양 <small>${sug.std.filter(k => O[k]?.s === 'yes').length}개 확인</small><button class="so__edit" type="button" id="soRedo">수정</button></h3>`
        : open1 ? html`<h3>기본 사양 <small>없는 것만 눌러서 빼세요</small></h3>
          <div class="so__grid">${sug.std.map(k => html`<button type="button" data-std="${k}" aria-pressed="${pick.has(k)}">${optName(k)}</button>`)}</div>
          <button class="btn btn--main btn--block" type="button" id="soAll">확인</button>`
        : html`<div class="so__one"><p class="so__one__k">${F.model} ${F.year || ''} 기본 사양</p>
          <div class="so__one__q"><b>${sug.std.length}개 모두 있나요?</b><button class="so__peek" type="button" id="soPeek" aria-expanded="${peek}">${peek ? '접기' : `${sug.std.length}개 보기`}<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></div>
          ${peek ? html`<ul class="so__list">${sug.std.map(k => html`<li>${optName(k)}</li>`)}</ul>` : ''}
          <div class="so__yn so__yn--main"><button type="button" id="soYes">맞아요</button><button type="button" id="soDiff">다른 게 있어요</button></div></div>`}</section>` : ''}
      ${sug.ask.length ? html`<section class="so__sec"><h3>추가 확인 <small>${sug.ask.filter(k => O[k]).length} / ${sug.ask.length}</small></h3>
        ${sug.ask.map(k => k === next ? html`<div class="so__q"><b>${optName(k)}</b>${OPT_DESC[k] ? html`<small>${OPT_DESC[k]}</small>` : ''}
            <div class="so__yn"><button type="button" data-yn="yes" data-k="${k}" aria-pressed="${O[k]?.s === 'yes'}">있음</button><button type="button" data-yn="no" data-k="${k}" aria-pressed="${O[k]?.s === 'no'}">없음</button></div></div>`
          : O[k] ? html`<button class="so__row" type="button" data-edit="${k}"><span>${optName(k)}</span><b class="${O[k].s === 'yes' ? 'on' : ''}">${O[k].s === 'yes' ? '있음' : '없음'}</b></button>`
          : html`<p class="so__row so__row--wait"><span>${optName(k)}</span></p>`)}</section>` : ''}
      <section class="so__sec"><button class="so__more" type="button" id="soMore" aria-expanded="${more}">전체 옵션 ${rest.filter(k => O[k]?.s === 'yes').length ? html`<small>${rest.filter(k => O[k]?.s === 'yes').length}개 선택</small>` : ''}<i>${more ? '접기' : '열기'}</i></button>
        ${more ? html`<div class="so__grid">${rest.map(k => html`<button type="button" data-one="${k}" aria-pressed="${O[k]?.s === 'yes'}">${optName(k)}</button>`)}</div>` : ''}</section>
      ${(() => { const { cand, auto, now } = topPick(F, O), sel = (F.condition.optTop || []).filter(k => cand.some(o => o.key === k));
        return cand.length ? html`<section class="so__sec"><h3>핵심 옵션 <small>고객 화면에 크게 · 최대 2개</small></h3>
          <div class="so__grid so__grid--top">${cand.map(o => html`<button type="button" data-top="${o.key}" aria-pressed="${sel.includes(o.key)}">${o.name}</button>`)}</div>
          <p class="so__hint">${sel.length ? html`고객 화면: <b>${now.map(o => o.name).join(' · ')}</b>${sel.length < 2 && now.length > 1 ? ' (한 자리는 자동)' : ''}` : html`고르지 않으면 자동: <b>${auto.map(o => o.name).join(' · ')}</b>`}</p></section>` : ''; })()}
      <div class="so__done"><button class="btn btn--main btn--block" type="button" data-close>옵션 등록 완료 <small>${yes.length}개</small></button></div>`);
  };
  d.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || !B.contains(b)) return;
    if (b.dataset.std) { pick.has(b.dataset.std) ? pick.delete(b.dataset.std) : pick.add(b.dataset.std); return draw(); }
    if (b.id === 'soYes') { for (const k of sug.std) O[k] = { s: 'yes', src: O[k]?.src === 'ai' ? 'ai' : 'rec' }; stdDone = true; save(); return draw(); }
    if (b.id === 'soPeek') { peek = !peek; return draw(); }
    if (b.id === 'soDiff') { open1 = true; return draw(); }
    if (b.id === 'soAll') { for (const k of sug.std) O[k] = { s: pick.has(k) ? 'yes' : 'no', src: O[k]?.src === 'ai' && pick.has(k) ? 'ai' : 'rec' }; stdDone = true; save(); return draw(); }
    if (b.id === 'soRedo') { stdDone = false; open1 = true; pick = new Set(sug.std.filter(k => O[k]?.s !== 'no')); return draw(); }
    if (b.dataset.yn) { O[b.dataset.k] = { s: b.dataset.yn, src: 'own' }; editQ = ''; save(); return draw(); }
    if (b.dataset.edit) { editQ = b.dataset.edit; return draw(); }
    if (b.id === 'soMore') { more = !more; return draw(); }
    if (b.dataset.one) { const k = b.dataset.one; if (O[k]?.s === 'yes') delete O[k]; else O[k] = { s: 'yes', src: 'own' }; save(); return draw(); }
    if (b.dataset.top) { const k = b.dataset.top, t = (F.condition.optTop || []).filter(x => x !== k);
      if (t.length === (F.condition.optTop || []).length) { t.push(k); if (t.length > 2) t.shift(); }
      F.condition.optTop = t; save(); return draw(); }
    if (b.id === 'soSnap') { d.close(); snap(); }
  });
  draw();
  return d;
}
