// PARTNERS REPORT 관리: 점검 항목, 사용 흔적 위치, 증빙 문서, 시세 비교, 가격 이력
import { $, $$, html, raw, set, man, num, km, toast, dateText } from '../../js/core/util.js';
import { STATUS, fullName } from '../../js/core/model.js';
import { mediaPath, fileUrl } from '../../js/core/firebase.js';
import * as api from './api.js';
import * as S from './suite.js';
import { list, today, dayOf } from './data.js';
import { head, empty, table, act, sec, confirmBox, formBox, busy, modal } from './kit.js';
import { hydrate, opts, guard } from './ui.js';
import { single } from './image.js';
import { RITEMS, RS, VIEWS, MARKS, newReport, fillReport, badge, diagram } from '../../js/core/report-view.js';
import { stats, comparables, MIN_COMPS } from '../../js/core/calc.js';

const DOC_KINDS = ['성능점검기록부', '차량 상태 확인 자료', '배터리 진단 자료', '정비 내역', '보증 관련 자료', '보험 및 차량 이력', '기타'];
export default async function (box, ctx) { return ctx.q.get('id') ? editor(box, ctx) : listing(box, ctx); }

async function listing(box, { label }) {
  const vs = (await api.listVehicles()).filter(v => !v.deletedAt && !v.isTest && v.status !== 'sold'), R = new Map(await Promise.all(vs.map(async v => [v.id, await S.getReport(v.id).catch(() => null)])));
  set(box, html`${head(label, '확인하지 않은 항목은 미확인으로 두세요. 고객 화면에도 미확인으로 표시됩니다.')}<div class="sec">${table(['차량', '판매 상태', '점검일', '확인 완료', '미확인', '공개', ''], vs.map(v => { const r = R.get(v.id), f = r && fillReport(r), c = s => f ? Object.values(f.items).filter(x => x.s === s).length : '-'; return { id: v.id, cells: [html`<a href="#/report?id=${v.id}"><b>${fullName(v)}</b><small>${v.stockNo}</small></a>`, html`<span class="st st--${v.status}">${STATUS[v.status]}</span>`, r?.checkedAt || '-', c('ok'), c('unknown'), r ? (r.published ? html`<span class="good">공개</span>` : '비공개') : html`<span class="muted">작성 전</span>`, html`<a class="btn" href="#/report?id=${v.id}">${r ? '수정' : '작성'}</a>`] }; }), { empty: empty('판매 전 차량이 없습니다') })}</div>`);
}
async function editor(box, { q, alive }) {
  const id = q.get('id'), x = await api.loadVehicle(id); if (!x) return set(box, html`<div class="note note--bad"><b>차량을 찾을 수 없습니다</b><a class="btn" href="#/report">목록으로</a></div>`);
  const v = x.vehicle, media = x.media, R = fillReport(await S.getReport(id) || newReport()); delete R.updatedAt;
  let docs = await S.listDocs(id), val = await S.getValue(id), hist = await S.priceHistory(id), mk = await list('marketListings').catch(() => []), dirty = false, view = 'left', kind = 'ask';
  guard.dirty = () => dirty && alive() && box.isConnected;
  const mark = () => { dirty = true; $('#dirty', box).hidden = false; };
  set(box, html`<div class="ph"><div><a class="backlink" href="#/report">PARTNERS REPORT</a><h1>${fullName(v)}</h1><p class="muted">${v.stockNo}, ${v.year}년, ${km(v.km)}</p></div><div class="ph__btns"><span class="warn" id="dirty" hidden>저장 안 됨</span><label class="sw"><input type="checkbox" id="pub" ${R.published ? raw('checked') : ''}><i></i><span>고객 공개</span></label><button class="btn btn--main" type="button" id="sv">저장</button></div></div>
    ${sec('점검', html`<div class="grid"><label class="f"><span>점검 일자</span><input type="date" data-k="checkedAt" value="${R.checkedAt}"></label><label class="f"><span>확인 주체</span><input data-k="checker" value="${R.checker}" placeholder="예: 담당 딜러, 진단 업체 이름"></label></div><div class="rgrid">${Object.entries(RITEMS).map(([k, l]) => html`<div class="rrow"><b>${l}</b><select data-s="${k}" aria-label="${l} 상태">${opts(RS, R.items[k].s)}</select><input data-n="${k}" value="${R.items[k].note}" placeholder="고객에게 보일 설명" aria-label="${l} 설명"></div>`)}</div>`)}
    ${sec('배터리 진단', html`<p class="muted">건강도 수치와 진단일, 방법은 차량 수정의 ‘상태 및 옵션’에서 입력합니다. 현재 ${v.ev.soh != null ? `${v.ev.soh}% (${v.ev.sohDate || '진단일 없음'})` : '미등록'}. <a class="link" href="#/vehicles/${id}">차량 수정</a></p><div class="grid"><label class="f"><span>측정 조건</span><input data-b="cond" value="${R.battery.cond}" placeholder="예: 완속 충전 후, 외기 15도"></label><label class="f"><span>진단 자료 이름</span><input data-b="doc" value="${R.battery.doc}"></label><label class="f f--w"><span>추가 설명</span><input data-b="note" value="${R.battery.note}"></label></div>`)}
    ${sec('사용 흔적 위치', html`<div class="seg" id="views" role="group" aria-label="방향">${Object.entries(VIEWS).map(([k, l]) => html`<button type="button" data-view="${k}" aria-pressed="${k === view}">${l}</button>`)}</div><div class="cols"><div id="dg" class="dgpick"></div><div id="ml"></div></div>`)}
    ${sec('아쉬운 점과 장점', html`<div class="grid"><label class="f f--w"><span>종합 의견 (고객 상세 ‘대표가 직접 확인했습니다’에 한 줄로 보입니다)</span><textarea data-k="summary" rows="2" maxlength="200">${R.summary}</textarea></label><label class="f f--w"><span>아쉬운 점 요약</span><textarea data-k="cons" rows="3">${R.cons}</textarea></label><label class="f f--w"><span>장점</span><textarea data-k="pros" rows="3">${R.pros}</textarea></label></div><div id="fl"></div>`, html`<button class="btn" type="button" id="addf">사용 흔적 추가</button>`)}
    ${sec('점검·증빙 문서', html`<p class="muted">소유자 이름, 주민번호, 주소, 전화번호가 보이는 문서는 가린 뒤 올려 주세요. 공개 여부는 올린 뒤 바꿀 수 없어 다시 올려야 합니다.</p><div id="dl"></div>`, html`<button class="btn" type="button" id="addd">문서 올리기</button>`)}
    <section class="sec" id="vs"></section>
    ${sec('가격 변경 이력', hist.length ? table(['일자', { t: '이전', n: 1 }, { t: '변경', n: 1 }, { t: '차이', n: 1 }], hist.map(h => [dateText(h.at), man(h.from), man(h.to), `${h.to > h.from ? '+' : ''}${num(h.to - h.from)}만원`])) : empty('변경 이력이 없습니다', '판매 가격을 바꾸면 자동으로 기록됩니다.'))}`);
  const dg = () => {
    set($('#dg', box), html`${diagram(view, R.marks, { hint: '눌러서 위치를 표시하세요' })}`);
    set($('#ml', box), R.marks.length ? html`<ol class="mlist">${R.marks.map((m, i) => html`<li data-mi="${i}"><b>${VIEWS[m.view]}</b><select data-mk="kind" aria-label="종류">${opts(MARKS, m.kind)}</select><input data-mk="note" value="${m.note || ''}" placeholder="설명" aria-label="설명"><select data-mk="mid" aria-label="사진">${opts({ '': '사진 없음', ...Object.fromEntries(media.map((p, n) => [p.id, `${n + 1}. ${p.category}`])) }, m.mid)}</select><button class="icon" type="button" data-mx aria-label="삭제">✕</button></li>`)}</ol>` : html`<p class="muted">표시한 위치가 없습니다. 흔적이 없다는 뜻으로 쓰지 않으며, 외관 점검 상태를 함께 입력해 주세요.</p>`);
  };
  const fl = () => { set($('#fl', box), R.flaws.map ? html`${R.flaws.map((f, i) => html`<div class="flawr" data-fi="${i}"><input data-f="title" value="${f.title}" placeholder="예: 앞 범퍼 하단 생활 흠집" aria-label="제목"><textarea data-f="note" rows="2" placeholder="설명" aria-label="설명">${f.note}</textarea><div class="pickpics">${media.map(m => html`<label><input type="checkbox" data-fm="${m.id}" ${(f.mids || []).includes(m.id) ? raw('checked') : ''}><img data-path="${mediaPath(id, m.id, 's')}" alt="${m.category}"></label>`)}</div><button class="btn btn--bad" type="button" data-fx>삭제</button></div>`)}` : ''); hydrate($('#fl', box)); };
  const dl = () => set($('#dl', box), table(['문서', '종류', '기준일', '공개', ''], docs.map(d => ({ id: d.id, cells: [html`<b>${d.title}</b><small>${d.pdf ? 'PDF' : '이미지'}</small>`, d.kind, d.date || '-', d.pub ? html`<span class="good">고객 공개</span>` : '관리자 전용', html`<span class="ph__btns nw"><button class="btn" type="button" data-do="open">열기</button><button class="btn btn--bad" type="button" data-do="del">삭제</button></span>`] })), { empty: empty('등록한 문서가 없습니다') }));
  const vs = () => {
    const since = dayOf(Date.now() - 180 * 864e5), C = comparables(mk, { model: v.model, trim: v.trim, year: v.year, km: v.km }, { kind, since }), s = stats(C.map(c => c.price));
    set($('#vs', box), html`<div class="sec__h"><h2>시세 비교</h2><div class="ph__btns"><div class="seg" role="group" aria-label="가격 구분">${[['ask', '호가'], ['deal', '실거래']].map(([k, l]) => html`<button type="button" data-kind="${k}" aria-pressed="${kind === k}">${l}</button>`)}</div><a class="btn" href="#/market">시장 자료 입력</a></div></div>
      <p class="muted">같은 모델·등급, 연식 ±1년, 주행거리 ±2만 km, 최근 180일 자료만 비교합니다. ${MIN_COMPS}건 이상일 때만 공개할 수 있습니다.</p>
      ${s.n ? html`<div class="funnel"><div><span>비교 자료</span><b>${s.n}건</b><small>${[...new Set(C.map(c => c.source))].join(', ')}</small></div><div><span>범위</span><b>${num(s.lo)}~${num(s.hi)}</b><small>만원</small></div><div><span>중앙값</span><b>${num(Math.round(s.med))}</b><small>평균 ${num(Math.round(s.avg))}</small></div><div><span>이 차량</span><b>${num(v.price || 0)}</b><small>${s.n >= MIN_COMPS ? `중앙값 대비 ${num(Math.round(v.price - s.med))}만원` : '자료 부족'}</small></div></div>` : empty('비교할 자료가 없습니다')}
      <div class="ph__btns" style="margin-top:12px">${s.n >= MIN_COMPS ? html`<button class="btn btn--main" type="button" id="vpub">이 비교를 고객에게 공개</button>` : ''}${val?.published ? html`<button class="btn" type="button" id="voff">공개 중단</button><span class="good">공개 중 (${val.n}건, ${val.asOf})</span>` : html`<span class="muted">비공개</span>`}</div>`);
    const a = $('#vpub', box); if (a) a.onclick = () => act(async () => { val = { published: true, kind, n: s.n, lo: s.lo, hi: s.hi, med: s.med, avg: s.avg, asOf: today(), sources: [...new Set(C.map(c => c.source))].slice(0, 6).join(', '), cond: `${v.model} ${v.trim}, ${v.year - 1}~${v.year + 1}년, ${km(Math.max(0, v.km - 20000))}~${km(v.km + 20000)}, 최근 180일` }; await S.saveValue(id, val); vs(); }, '공개했습니다');
    const b = $('#voff', box); if (b) b.onclick = () => act(async () => { val = { ...val, published: false }; delete val.updatedAt; await S.saveValue(id, val); vs(); }, '공개를 중단했습니다');
  };
  box.addEventListener('input', e => {
    const d = e.target.dataset, li = e.target.closest('[data-mi]'), fi = e.target.closest('[data-fi]');
    if (d.k) R[d.k] = e.target.value; else if (d.n) R.items[d.n].note = e.target.value; else if (d.s) R.items[d.s].s = e.target.value; else if (d.b) R.battery[d.b] = e.target.value;
    else if (d.mk) { R.marks[li.dataset.mi][d.mk] = e.target.value; } else if (d.f) R.flaws[fi.dataset.fi][d.f] = e.target.value;
    else if (d.fm) { const F = R.flaws[fi.dataset.fi]; F.mids = (F.mids || []).filter(m => m !== d.fm); if (e.target.checked) F.mids.push(d.fm); }
    else if (e.target.id === 'pub') R.published = e.target.checked; else return; mark();
  });
  box.addEventListener('click', async e => {
    const w = e.target.closest('[data-view]'); if (w && w.tagName === 'BUTTON') { view = w.dataset.view; $$('#views button', box).forEach(b => b.setAttribute('aria-pressed', b === w)); return dg(); }
    const sv = e.target.closest('#dg svg'); if (sv) { const r = sv.getBoundingClientRect(); R.marks.push({ view, x: Math.round((e.clientX - r.left) / r.width * 1000) / 10, y: Math.round((e.clientY - r.top) / r.height * 1000) / 10, kind: 'scratch', note: '', mid: '' }); mark(); return dg(); }
    if (e.target.closest('[data-mx]')) { R.marks.splice(+e.target.closest('[data-mi]').dataset.mi, 1); mark(); return dg(); }
    if (e.target.closest('[data-fx]')) { R.flaws.splice(+e.target.closest('[data-fi]').dataset.fi, 1); mark(); return fl(); }
    const k = e.target.closest('[data-kind]'); if (k) { kind = k.dataset.kind; return vs(); }
    const a = e.target.closest('[data-do]'); if (a) {
      const d = docs.find(y => y.id === a.closest('[data-id]').dataset.id);
      if (a.dataset.do === 'open') { const w2 = window.open('about:blank', '_blank'); try { const u = await api.adminUrl(d.path); if (w2) w2.location = u; } catch (x2) { w2?.close(); toast(api.errText(x2), 'bad'); } }
      if (a.dataset.do === 'del' && await confirmBox('문서 삭제', `${d.title}을(를) 영구 삭제합니다.`, '삭제', true) && await act(() => S.removeDoc(id, d), '삭제했습니다')) { docs = await S.listDocs(id); dl(); }
    }
  });
  $('#addf', box).onclick = () => { R.flaws.push({ title: '', note: '', mids: [] }); mark(); fl(); $$('.flawr input[data-f=title]', box).at(-1).focus(); };
  $('#addd', box).onclick = () => {
    const d = modal(html`<form class="modal__in"><h2>문서 올리기</h2><label class="f"><span>파일 (PDF 10MB 이하 또는 이미지)</span><input type="file" name="file" accept="application/pdf,image/*" required></label><label class="f"><span>제목</span><input name="title" maxlength="80" required></label><label class="f"><span>종류</span><select name="kind">${opts(DOC_KINDS)}</select></label><label class="f"><span>기준일</span><input type="date" name="date"></label><label class="f"><span>공개 범위</span><select name="pub"><option value="">관리자 전용</option><option value="1">고객 공개</option></select></label><label class="chk"><input type="checkbox" name="ok"> 고객에게 공개해도 되는 문서이며 개인정보를 가렸습니다</label><p class="err" role="alert"></p><div class="modal__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main">올리기</button></div></form>`, 'modal--sm'), f = $('form', d);
    f.onsubmit = async e => {
      e.preventDefault(); const file = f.file.files[0], err = $('.err', f); if (f.pub.value && !f.ok.checked) { err.textContent = '고객에게 공개하려면 개인정보 확인에 표시해 주세요.'; return; }
      const pdf = file.type === 'application/pdf'; if (pdf && file.size > 10 * 1024 * 1024) { err.textContent = 'PDF는 10MB 이하만 올릴 수 있습니다.'; return; }
      await busy($('.btn--main', f), '올리는 중', async () => { if (await act(async () => { const blob = pdf ? file : await single(file, 2000); await S.addDoc(id, blob, { title: f.title.value.trim(), kind: f.kind.value, date: f.date.value, pub: !!f.pub.value }); docs = await S.listDocs(id); }, '올렸습니다')) { d.close(); dl(); } });
    };
  };
  $('#sv', box).onclick = e => busy(e.currentTarget, '저장 중', async () => {
    if (R.published && !R.checkedAt) return toast('공개하려면 점검 일자를 입력해 주세요', 'bad');
    R.flaws = R.flaws.filter(f => f.title.trim() || f.note.trim());
    await act(async () => { await S.saveReport(id, R); dirty = false; $('#dirty', box).hidden = true; }, R.published ? '저장했습니다. 고객 화면에 반영됩니다' : '비공개로 저장했습니다');
  });
  dg(); fl(); dl(); vs();
  const qb = document.createElement('div'); box.append(qb); import('./askqa.js').then(m => m.qaPanel(qb, v, id)).catch(e => console.error(e));
}
