// 대표 직접 점검 + 공식 증빙자료 (업무앱). PC 'PARTNERS REPORT'와 같은 저장 구조를 그대로 쓴다
// 점검: vehicles/{id}/report/main (고객 상세 '대표 직접 점검'의 8칸·한 줄 의견·공개)
// 증빙: vehicles/{id}/documents (pub=true만 고객에게 보임. 공개 범위는 올린 뒤 바꿀 수 없음)
import { html, set, $, $$, toast } from '../../js/core/util.js';
import { demo } from '../../js/core/firebase.js';
import { fullName } from '../../js/core/model.js';
import { newReport, fillReport } from '../../js/core/report-view.js';
import * as api from '../../admin/js/api.js';
import * as S from '../../admin/js/suite.js';
import { bar, ic, busy, ask, sheet, dayKey, carHome, fail } from './ui.js';

// 고객 화면 8칸(js/core/cardetail.js CHECK8)과 같은 키·순서
const ITEMS = [['battery', '배터리'], ['charging', '충전'], ['exterior', '외관'], ['interior', '실내'], ['driving', '주행'], ['electronics', '전자장치'], ['tire', '소모품'], ['software', '소프트웨어']];
const ST = [['ok', '양호'], ['fair', '보통'], ['note', '특이사항']];
// 고객 증빙자료 화면의 줄(종류 이름으로 묶는다)과 맞춘 종류
const KINDS = [['성능점검기록부', '성능·상태점검기록부'], ['보험 및 차량 이력', '보험이력 조회 자료'], ['차량 등록 자료', '차량 등록 관련 자료'], ['배터리 진단 자료', '배터리 점검 자료'], ['기타', '기타 자료']];
const PAGES = ['점검', '의견·공개', '증빙자료'];

export default async function (box, { alive }, id) {
  let v, R, docs, dealer;
  try { const [x, r, d, dl] = await Promise.all([api.loadVehicle(id), S.getReport(id), S.listDocs(id), api.getDealer?.().catch(() => null)]); v = x?.vehicle; R = fillReport(r || newReport()); docs = d; dealer = dl; }
  catch (e) { console.error(e); return set(box, html`${bar('점검·증빙자료', { back: carHome(id) })}${fail(e)}`); }
  if (!alive()) return;
  if (!v) return set(box, html`${bar('점검·증빙자료', { back: carHome(id) })}<p class="pad muted">차량을 찾을 수 없습니다.</p>`);
  delete R.updatedAt;
  if (!R.checkedAt) R.checkedAt = dayKey(Date.now());
  let cur = 0, dirty = false, aiOk = false, sumTried = false;
  if (!demo) import('../../admin/js/ai-service.js').then(async m => { aiOk = !!m.ready(await m.settings()); if (aiOk && alive()) { read?.(); draw(); } }).catch(() => {});
  let read = null;
  const draw = () => {
    const done = ITEMS.filter(([k]) => R.items[k]?.s && R.items[k].s !== 'unknown').length;
    set(box, html`${bar('점검·증빙자료', { back: carHome(id), right: html`<span class="bar__n">${cur + 1} / ${PAGES.length}</span>` })}
      <p class="ck__car muted">${fullName(v)} · ${v.stockNo || ''}</p>
      <nav class="steps steps--3" aria-label="점검·증빙 단계">${PAGES.map((p, i) => html`<a href="#" data-go="${i}" aria-current="${i === cur}">${p}</a>`)}</nav>
      <form id="cf" class="pager" autocomplete="off">
        <section class="page" data-p="check">
          <div class="hrow"><b>점검일</b><input name="checkedAt" type="date" value="${R.checkedAt}" aria-label="점검일"></div>
          <p class="pg__h ck__h"><span>항목별 상태 <small>확인한 항목만 누르세요 · ${done}/8</small></span>${aiOk ? html`<button type="button" class="ck__say" id="say">${ic('mic')}말로 채우기</button>` : ''}</p>
          ${ITEMS.map(([k, n]) => { const it = R.items[k] || { s: 'unknown', note: '' }; return html`<div class="hrow"><b>${n}</b><div class="segs segs--3 segs--sm">${ST.map(([s, l]) => html`<label><input type="radio" name="i_${k}" value="${s}" ${it.s === s || (s === 'note' && it.s === 'check') ? 'checked' : ''}><span>${l}</span></label>`)}</div></div>
            ${['note', 'check'].includes(it.s) ? html`<input name="n_${k}" value="${it.note || ''}" maxlength="60" placeholder="${n} 특이사항 (고객에게 보여요)" class="mt8">` : ''}`; })}
        </section>
        <section class="page" data-p="pub">
          <div class="f"><span class="f__row"><span>종합 의견</span><small class="muted">고객 화면에 보여요</small>${aiOk ? html`<button class="btn btn--sm btn--aiw" type="button" id="aiSum"><i class="ai__tag">AI</i>초안</button>` : ''}</span><textarea name="summary" aria-label="종합 의견" rows="3" maxlength="200" placeholder="예: 배터리·하부 모두 깨끗하고, 타이어는 올해 새로 바꿨어요">${R.summary}</textarea></div>
          <label class="f"><span>점검한 사람</span><input name="checker" maxlength="30" value="${R.checker}" placeholder="${dealer?.name || '비우면 대표 이름'}"></label>
          <label class="sw"><input type="checkbox" name="published" ${R.published ? 'checked' : ''}><span><b>고객 화면에 공개</b><small class="muted">끄면 상세 화면에 '대표 직접 점검'이 나오지 않아요</small></span></label>
          ${done ? '' : html`<p class="note note--bad small">확인한 항목이 없어요. 공개하면 8칸 모두 미확인으로 보여요.</p>`}
        </section>
        <section class="page" data-p="docs">
          <p class="note small">이름·주민번호·주소·전화번호는 가린 뒤 올려 주세요.${aiOk ? ' 기록부·보험이력 사진은 AI가 읽어 매물 정보 빈 칸을 채워요.' : ''}</p>
          <ul class="dlist">${KINDS.map(([k, label]) => { const mine = docs.filter(d => d.kind === k || (k === '기타' && !KINDS.some(x => x[0] === d.kind))); return html`<li><div class="dlist__h"><b>${label}</b><label class="btn btn--sm">${ic('plus')}올리기<input type="file" accept="image/*,application/pdf" data-up="${k}" hidden></label></div>
            ${mine.length ? html`<ul>${mine.map(d => html`<li><span>${d.title || label}<small class="muted">${[d.date, d.pdf ? 'PDF' : '이미지'].filter(Boolean).join(' · ')}</small></span><em class="${d.pub ? 'ok' : 'muted'}">${d.pub ? '고객 공개' : '관리자만'}</em><button type="button" class="bar__btn" data-del="${d.id}" aria-label="${d.title || label} 삭제">${ic('x')}</button></li>`)}</ul>` : html`<p class="muted small">아직 없어요</p>`}</li>`; })}</ul>
        </section>
      </form>
      <div class="savebar savebar--pg"><button class="btn btn--icon" type="button" id="prev" aria-label="이전 화면" ${cur ? '' : 'disabled'}>${ic('back')}</button><span id="pgi">${cur + 1} / ${PAGES.length}</span>
        <button class="btn btn--main" type="button" id="next">${cur === 0 ? '다음' : cur === 1 ? '저장' : '완료'}</button></div>`);
    const f = $('#cf', box), pg = () => f.clientWidth || 1;
    f.scrollLeft = cur * pg();
    const val = n => f.elements[n]?.value ?? '';
    read = () => {
      R.checkedAt = val('checkedAt'); R.summary = val('summary').trim(); R.checker = val('checker').trim(); R.published = f.published.checked;
      for (const [k] of ITEMS) { const s = f.querySelector(`[name="i_${k}"]:checked`)?.value; const it = R.items[k] ||= { s: 'unknown', note: '' }; if (s) it.s = it.s === 'check' && s === 'note' ? 'check' : s; if (f.elements[`n_${k}`]) it.note = val(`n_${k}`).trim(); else if (!['note', 'check'].includes(it.s)) it.note = ''; }
    };
    // 의견 화면에 오면 의견이 비어 있고 확인한 항목이 있을 때 AI가 바로 초안을 써 둔다(한 번만)
    const autoSum = () => { const b = $('#aiSum', box); if (cur !== 1 || !b || sumTried || f.summary.value.trim()) return; read(); if (!ITEMS.some(([k]) => R.items[k]?.s && R.items[k].s !== 'unknown')) return; sumTried = true; b.click(); };
    const mark = () => { $$('[data-go]', box).forEach((a, i) => a.setAttribute('aria-current', i === cur)); $('#pgi', box).textContent = $('.bar__n', box).textContent = `${cur + 1} / ${PAGES.length}`; $('#prev', box).disabled = !cur; $('#next', box).textContent = cur === 0 ? '다음' : cur === 1 ? '저장' : '완료'; };
    const go = i => { cur = Math.max(0, Math.min(PAGES.length - 1, i)); document.activeElement?.blur?.(); f.scrollTo({ left: cur * pg(), behavior: 'smooth' }); mark(); autoSum(); };
    let st; f.addEventListener('scroll', () => { clearTimeout(st); st = setTimeout(() => { const i = Math.round(f.scrollLeft / pg()); if (i !== cur) { cur = i; mark(); autoSum(); } }, 80); }, { passive: true });
    $$('[data-go]', box).forEach(a => a.onclick = ev => { ev.preventDefault(); go(+a.dataset.go); });
    $('#prev', box).onclick = () => go(cur - 1);
    f.addEventListener('input', () => { dirty = true; });
    // AI 초안: 확인한 항목·메모만 보내 종합 의견 문장을 받아 칸에 넣는다(저장·공개는 대표가)
    $('#aiSum', box)?.addEventListener('click', e => { read(); const items = ITEMS.filter(([k]) => R.items[k]?.s && R.items[k].s !== 'unknown').map(([k, n]) => ({ n, s: (ST.find(x => x[0] === R.items[k].s) || ST[2])[1], note: R.items[k].note || '' }));
      if (!items.length) return toast('점검 화면에서 확인한 항목을 먼저 눌러 주세요', 'bad');
      busy(e.currentTarget, '작성 중', async () => { try { const m = await import('../../admin/js/ai-service.js'); const t = await m.ask({ vid: id, task: 'checksum', data: { car: fullName(v), items: items.map(x => ({ ...x, note: m.scrub(x.note) })) } }); f.summary.value = t.replace(/!/g, '.').replace(/추천/g, '').trim().slice(0, 200); dirty = true; } catch (err) { toast(err.message || 'AI 초안을 만들지 못했습니다', 'bad'); } }); });
    $('#say', box)?.addEventListener('click', () => { read(); saySheet(); });
    f.addEventListener('change', ev => { const x = ev.target; if (x.type === 'file') return; dirty = true; read(); if (x.type === 'radio') draw(); });
    const save = async () => {
      read();
      if (R.published && !R.checkedAt) { toast('공개하려면 점검일을 넣어 주세요', 'bad'); go(0); return false; }
      try { await S.saveReport(id, R); delete R.updatedAt; dirty = false; toast(R.published ? '저장했어요. 고객 화면에 반영됩니다' : '비공개로 저장했어요', 'good'); return true; }
      catch (e) { console.error(e); toast('저장하지 못했습니다. 다시 시도해 주세요', 'bad'); return false; }
    };
    $('#next', box).onclick = e => {
      if (cur === 0) return go(1);
      if (cur === 1) return busy(e.currentTarget, '저장 중', async () => { if (await save()) go(2); });
      return busy(e.currentTarget, '저장 중', async () => { if (!dirty || await save()) location.hash = carHome(id); });
    };
    // 증빙 올리기: 파일 고르기 → 공개 범위·기준일 확인 → 올리기
    $$('[data-up]', box).forEach(inp => inp.onchange = () => { const file = inp.files[0]; inp.value = ''; if (file) upload(inp.dataset.up, file); });
    $$('[data-del]', box).forEach(b => b.onclick = async () => {
      const d = docs.find(x => x.id === b.dataset.del); if (!d || !await ask('자료 삭제', `${d.title || d.kind}을(를) 삭제할까요? 되돌릴 수 없어요.`, '삭제', true)) return;
      try { read(); await S.removeDoc(id, d); docs = docs.filter(x => x.id !== d.id); toast('삭제했어요', 'good'); draw(); } catch (e) { console.error(e); toast('삭제하지 못했습니다', 'bad'); }
    });
  };
  // 말로 채우기(v4.43): 점검하며 말하거나 적은 메모를 AI가 8칸(상태·특이사항)으로 정리해 바로 넣는다. 메모는 저장하지 않는다
  const saySheet = () => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    const d = sheet(html`<h2>말로 채우기</h2><p class="muted small">점검하면서 본 것을 편하게 말하거나 적어 주세요. 말한 항목만 채워요.</p>
      <textarea class="say__tx" id="memo" rows="5" maxlength="800" placeholder="예: 배터리 92% 좋고, 앞 타이어 두 개는 교체가 필요해요. 실내 깨끗하고 소프트웨어 최신이에요."></textarea>
      ${SR ? html`<button class="btn btn--block say__mic" type="button" id="mic" aria-pressed="false">${ic('mic')}<span>눌러서 말하기</span></button>` : html`<p class="muted small">휴대폰 키보드의 마이크 버튼으로 말해도 돼요.</p>`}
      <div class="sheet__btns"><button class="btn" type="button" data-close>닫기</button><button class="btn btn--main" type="button" id="parse">8칸에 넣기</button></div>`);
    const tx = $('#memo', d); let rec = null, base = '';
    const stop = () => { try { rec?.stop(); } catch {} rec = null; const b = $('#mic', d); if (b) { b.setAttribute('aria-pressed', 'false'); $('span', b).textContent = '눌러서 말하기'; } };
    d.addEventListener('close', stop);
    $('#mic', d)?.addEventListener('click', e => {
      if (rec) return stop();
      rec = new SR(); rec.lang = 'ko-KR'; rec.continuous = true; rec.interimResults = true; base = tx.value ? tx.value.trimEnd() + ' ' : '';
      rec.onresult = ev => { let t = ''; for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript; tx.value = (base + t).slice(0, 800); };
      rec.onerror = ev => { if (ev.error !== 'aborted') toast(ev.error === 'not-allowed' ? '마이크 사용을 허용해 주세요' : '음성을 듣지 못했어요. 적어서 넣어도 돼요', 'bad'); stop(); };
      rec.onend = () => { if (rec) stop(); };
      try { rec.start(); e.currentTarget.setAttribute('aria-pressed', 'true'); $('span', e.currentTarget).textContent = '듣는 중 · 눌러서 멈추기'; } catch { stop(); }
    });
    $('#parse', d).onclick = e => { stop(); const memo = tx.value.trim(); if (memo.length < 4) return toast('점검한 내용을 말하거나 적어 주세요', 'bad');
      busy(e.currentTarget, '정리하는 중', async () => {
        try {
          const m = await import('../../admin/js/ai-service.js'), r = await m.call('run', { vid: id, task: 'checkparse', data: { memo: m.scrub(memo) } }), items = r.text?.items || [];
          if (!items.length) return toast('말한 내용에서 점검 항목을 찾지 못했어요', 'bad');
          for (const x of items) R.items[x.k] = { s: x.s, note: x.s === 'note' ? x.note || '' : '' };
          dirty = true; d.close(); draw(); toast(`${items.length}칸을 채웠어요. 확인하고 저장해 주세요`, 'good');
        } catch (err) { toast(err.message || '정리하지 못했어요', 'bad'); }
      }); };
  };
  const readable = (kind, masked) => kind === '성능점검기록부' || kind === '보험 및 차량 이력' || (kind === '차량 등록 자료' && masked);
  const autoDoc = async (kind, blob, did) => {
    try {
      const m = await import('./snap.js'), k = m.DOC_READ[kind], items = await m.readDoc(id, blob, k);
      const got = items.length ? await m.applyRead(id, k, items, did) : [];
      toast(got.length ? `AI가 ${label(kind)}에서 ${got.length}칸을 채웠어요` : items.length ? `AI가 ${label(kind)}를 읽었어요. 새로 채울 칸은 없어요` : `AI가 ${label(kind)}에서 읽은 값이 없어요`, got.length ? 'good' : '');
    } catch (e) { console.warn('서류 읽기 실패', e); toast(`서류를 읽지 못했어요: ${e.message || ''}`.trim(), 'bad'); }
  };
  const label = kind => KINDS.find(x => x[0] === kind)?.[1] || kind;
  const upload = (kind, file) => {
    const pdf = file.type === 'application/pdf', label = KINDS.find(x => x[0] === kind)?.[1] || kind;
    if (pdf && file.size > 10 * 1024 * 1024) return toast('PDF는 10MB 이하만 올릴 수 있어요', 'bad');
    const d = sheet(html`<form id="upf"><h2>${label}</h2><p class="muted small">${file.name}</p>
      ${kind === '기타' ? html`<label class="f"><span>자료 이름</span><input name="title" maxlength="80" required placeholder="예: 정비 내역서"></label>` : ''}
      <label class="f"><span>기준일</span><input name="date" type="date" value="${dayKey(Date.now())}"></label>
      <fieldset class="f"><legend>공개 범위 <small class="muted">올린 뒤에는 바꿀 수 없어요</small></legend><div class="segs segs--2"><label><input type="radio" name="pub" value="1" checked><span>고객 공개</span></label><label><input type="radio" name="pub" value=""><span>관리자만</span></label></div></fieldset>
      <label class="chk"><input type="checkbox" name="ok"> 개인정보를 가렸고 공개해도 되는 자료예요</label>
      <p class="err small" role="alert"></p>
      <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="submit">올리기</button></div></form>`);
    const f = $('#upf', d);
    f.onsubmit = ev => {
      ev.preventDefault(); const pub = !!f.querySelector('[name=pub]:checked')?.value;
      if (pub && !f.ok.checked) { $('.err', f).textContent = '고객에게 공개하려면 개인정보 확인에 표시해 주세요.'; return; }
      busy($('[type=submit]', f), '올리는 중', async () => {
        try {
          const blob = pdf ? file : await (await import('../../admin/js/image.js')).single(file, 2000);
          const did = await S.addDoc(id, blob, { title: kind === '기타' ? f.title.value.trim() : label, kind, date: f.date.value, pub });
          docs = await S.listDocs(id); d.close(); toast('올렸어요', 'good'); if (alive()) { cur = 2; draw(); }
          // 서류 한 번 올리기(v4.39): 기록부는 늘, 등록 자료는 개인정보를 가렸다고 표시했을 때만 AI가 읽어 빈 칸을 채운다
          if (aiOk && !pdf && readable(kind, f.ok.checked)) autoDoc(kind, blob, did);
        } catch (e) { console.error(e); $('.err', f).textContent = '올리지 못했습니다. 다시 시도해 주세요.'; }
      });
    };
  };
  draw();
}
