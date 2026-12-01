// 고객 맞춤 추천: 차량을 골라 고객에게 보낼 전용 주소를 만든다
import { $, $$, html, raw, set, man, km, copyText, toast, dateText, toMs } from '../../js/core/util.js';
import { STATUS, fullName, isListed } from '../../js/core/model.js';
import { mediaPath } from '../../js/core/firebase.js';
import * as api from './api.js';
import * as S from './suite.js';
import { list } from './data.js';
import { head, empty, table, act, confirmBox, modal, busy, go } from './kit.js';
import { hydrate, sortable, guard, opts } from './ui.js';

const IDEAS = ['출퇴근에 알맞은 전기차', '가족을 위한 선택', '장거리 주행을 고려한 선택', '예산 안에서 상태가 좋은 차', '고성능을 원하실 때'];
export const proposalLink = id => new URL(`../for/?p=${id}`, location.href.split('#')[0]).href;
const day = t => { const m = toMs(t); return m ? new Date(m + 9 * 36e5).toISOString().slice(0, 10) : ''; };

export default async function (box, ctx) { return ctx.q.get('id') || ctx.q.get('new') ? editor(box, ctx) : listing(box, ctx); }

async function listing(box, { label, alive }) {
  let P, vs, cs;
  const load = async () => { [P, vs, cs] = await Promise.all([S.listProposals(), api.listVehicles(), list('customers').catch(() => [])]); };
  await load();
  const name = id => { const v = vs.find(x => x.id === id); return v ? `${fullName(v)}${v.status === 'sold' ? ' (판매 완료)' : v.published ? '' : ' (비공개)'}` : '삭제된 차량'; };
  const st = p => p.active !== true ? '공개 중단' : p.expiresAt && toMs(p.expiresAt) < Date.now() ? '기간 만료' : '공개 중';
  const draw = () => set(box, html`${head(label, '고객 이름과 연락처는 추천 페이지에 담기지 않습니다. 가격과 판매 상태는 고객이 열 때마다 현재 값으로 표시됩니다.', html`<a class="btn btn--main" href="#/proposals?new=1">추천 페이지 만들기</a>`)}
    <div class="sec">${table(['제목', '고객', '차량', '상태', '만든 날', '전달', ''], P.map(p => ({ id: p.id, cells: [html`<a href="#/proposals?id=${p.id}"><b>${p.title || '제목 없음'}</b></a>`, cs.find(c => c.id === p.note.customerId)?.name || p.note.memo?.slice(0, 20) || '-', html`${(p.items || []).map(i => html`<span class="nb">${name(i.vid)}</span>`)}`, html`<span class="tag ${st(p) === '공개 중' ? 'tag--own' : ''}">${st(p)}</span>`, dateText(p.createdAt), p.note.sentAt ? new Date(p.note.sentAt).toLocaleDateString('ko-KR') : '-',
      html`<span class="ph__btns nw"><button class="btn" type="button" data-a="share">공유</button><button class="btn" type="button" data-a="copy">복제</button><button class="btn" type="button" data-a="toggle">${p.active ? '중단' : '다시 공개'}</button></span>`] })), { empty: empty('만든 추천 페이지가 없습니다', '공개 중인 차량을 골라 고객에게 보낼 주소를 만듭니다.') })}</div>`);
  box.addEventListener('click', async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; const p = P.find(x => x.id === e.target.closest('[data-id]').dataset.id);
    if (a === 'share') return shareBox(p, reload);
    if (a === 'toggle' && await confirmBox(p.active ? '공개 중단' : '다시 공개', p.active ? '이미 보낸 주소에서도 열리지 않습니다.' : '이미 보낸 주소가 다시 열립니다.', p.active ? '중단' : '공개') && await act(() => S.setProposal(p.id, { active: !p.active }), '변경했습니다')) reload();
    if (a === 'copy') { const r = await act(async () => { const x = await S.saveProposal(null, { ...p, createdAt: null, title: `${p.title} 사본` }, { memo: p.note.memo || '' }); location.hash = `#/proposals?id=${x.id}`; }, '복제했습니다. 새 주소가 만들어졌습니다'); return r; }
  });
  const reload = async () => { await load(); if (alive()) draw(); };
  draw();
}
export function shareBox(p, done) {
  const link = proposalLink(p.id), text = `${p.title ? p.title + '\n' : ''}${link}`;
  const d = modal(html`<div class="modal__in"><h2>고객에게 공유</h2><p class="muted">${p.active ? '주소를 아는 사람은 누구나 볼 수 있습니다.' : '공개가 중단된 페이지입니다. 다시 공개해야 열립니다.'}</p><label class="f"><span>주소</span><input readonly value="${link}"></label>
    <div class="menu"><button type="button" data-s="link">주소 복사</button><button type="button" data-s="text">제목과 주소 복사 (카카오톡에 붙여넣기)</button><a href="sms:?&body=${encodeURIComponent(text)}" data-s="sms">문자 앱 열기</a>${navigator.share ? html`<button type="button" data-s="os">다른 앱으로 공유</button>` : ''}<button type="button" data-s="sent">전달함으로 기록</button></div>
    <p class="muted">이 화면에서 자동으로 보내지는 메시지는 없습니다.</p><div class="modal__btns"><button class="btn" data-close type="button">닫기</button></div></div>`, 'modal--sm');
  d.addEventListener('click', async e => {
    const s = e.target.closest('[data-s]')?.dataset.s; if (!s) return;
    if (s === 'link' || s === 'text') toast(await copyText(s === 'link' ? link : text) ? '복사했습니다' : link, 'good');
    if (s === 'os') try { await navigator.share({ title: p.title, url: link }); } catch {}
    if (s === 'sent' && await act(() => S.noteProposal(p.id, { sentAt: Date.now() }), '전달한 것으로 기록했습니다')) { d.close(); done?.(); }
  });
}
async function editor(box, { q, alive }) {
  const id = q.get('id'), [vsAll, cs, P] = await Promise.all([api.listVehicles(), list('customers').catch(() => []), id ? S.listProposals() : []]);
  const vs = vsAll.filter(v => !v.isTest && !v.deletedAt), cur = id ? P.find(p => p.id === id) : null;
  if (id && !cur) return set(box, html`<div class="note note--bad"><b>추천 페이지를 찾을 수 없습니다</b><a class="btn" href="#/proposals">목록으로</a></div>`);
  const F = cur ? { ...cur, items: cur.items.map(i => ({ ...i })) } : { title: '', message: '', items: [], mainId: '', active: true, expiresAt: null, note: { customerId: q.get('customer') || '', memo: '' } };
  if (!cur && q.get('v')) q.get('v').split(',').forEach(x => vs.some(v => v.id === x && isListed(v)) && F.items.push({ vid: x, reason: '' }));
  let dirty = !cur && F.items.length > 0; guard.dirty = () => dirty && alive() && box.isConnected;
  const mark = () => { dirty = true; $('#dirty', box).hidden = false; }, V = x => vs.find(v => v.id === x);
  set(box, html`<div class="ph"><div><a class="backlink" href="#/proposals">고객 맞춤 추천</a><h1>${cur ? '추천 페이지 수정' : '추천 페이지 만들기'}</h1></div><div class="ph__btns"><span class="warn" id="dirty" hidden>저장 안 됨</span><button class="btn" type="button" id="pv">모바일 미리보기</button>${cur ? html`<button class="btn" type="button" id="sh">공유</button><button class="btn btn--bad" type="button" id="rm">삭제</button>` : ''}<button class="btn btn--main" type="button" id="sv">저장</button></div></div>
    <datalist id="pideas">${IDEAS.map(i => html`<option value="${i}">`)}</datalist>
    <div class="cols cols--2-1"><section class="sec"><div class="sec__h"><h2>추천 차량</h2><button class="btn" type="button" id="add">차량 추가</button></div><div class="flist" id="pl"></div></section>
    <section class="sec"><div class="sec__h"><h2>고객에게 보이는 내용</h2></div><div class="grid grid--1"><label class="f"><span>제목</span><input data-k="title" maxlength="60" value="${F.title}" placeholder="예: 가족용 Model Y 추천"></label><label class="f"><span>메시지</span><textarea data-k="message" rows="5" maxlength="800" placeholder="고객의 이름이나 연락처는 적지 마세요. 주소를 전달받은 다른 사람도 볼 수 있습니다.">${F.message}</textarea></label><label class="f"><span>공개 종료일</span><input type="date" data-k="exp" value="${day(F.expiresAt)}"><small class="hint">비워 두면 중단할 때까지 공개됩니다.</small></label><label class="sw"><input type="checkbox" data-k="active" ${F.active !== false ? raw('checked') : ''}><i></i><span>공개</span></label></div>
      <div class="sec__h" style="margin-top:20px"><h2>관리자 전용</h2></div><div class="grid grid--1"><label class="f"><span>고객</span><select data-n="customerId">${opts({ '': '연결 안 함', ...Object.fromEntries(cs.map(c => [c.id, `${c.name} (${String(c.phone || '').slice(-4) || '번호 없음'})`])) }, F.note.customerId)}</select></label><label class="f"><span>메모</span><textarea data-n="memo" rows="3">${F.note.memo || ''}</textarea></label></div></section></div>`);
  const draw = () => {
    set($('#pl', box), F.items.length ? html`${F.items.map((r, i) => { const v = V(r.vid); return html`<article class="fr" data-id="${r.vid}"><button type="button" class="fr__drag" aria-label="끌어서 순서 변경">⠿</button>${v?.cover ? html`<img data-path="${mediaPath(v.id, v.cover.mid, 's')}" alt="">` : html`<i class="noimg"></i>`}<div class="fr__m"><p><b>${v ? fullName(v) : '삭제된 차량'}</b> ${v ? html`<span class="st st--${v.status}">${STATUS[v.status]}</span>` : ''}</p><p class="muted">${v ? html`${v.stockNo}, ${v.year}년, ${km(v.km)}, ${man(v.price)}${isListed(v) ? '' : html` <span class="warn">고객에게 보이지 않음</span>`}` : ''}</p><label class="f"><span>추천 이유</span><input data-r="${i}" list="pideas" maxlength="300" value="${r.reason || ''}"></label></div>
      <div class="fr__b"><label class="chk"><input type="radio" name="main" data-main="${r.vid}" ${(F.mainId || F.items[0].vid) === r.vid ? raw('checked') : ''}> 대표 추천</label><div><button type="button" class="icon" data-mv="-1" aria-label="위로" ${i ? '' : raw('disabled')}>▲</button><button type="button" class="icon" data-mv="1" aria-label="아래로" ${i < F.items.length - 1 ? '' : raw('disabled')}>▼</button><button type="button" class="btn btn--bad" data-rm>제외</button></div></div></article>`; })}` : empty('추천할 차량을 추가하세요'));
    hydrate($('#pl', box));
  };
  sortable($('#pl', box), '.fr', '.fr__drag', ids => { F.items = ids.map(x => F.items.find(r => r.vid === x)); mark(); draw(); });
  box.addEventListener('input', e => { const d = e.target.dataset; if (d.k) { if (d.k === 'exp') F.expiresAt = e.target.value ? new Date(e.target.value + 'T23:59:59+09:00') : null; else F[d.k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; mark(); } if (d.n) { F.note[d.n] = e.target.value; mark(); } if (d.r) { F.items[d.r].reason = e.target.value; mark(); } if (d.main) { F.mainId = d.main; mark(); } });
  box.addEventListener('click', e => {
    const it = e.target.closest('[data-id]'), i = it ? F.items.findIndex(r => r.vid === it.dataset.id) : -1, mv = e.target.closest('[data-mv]');
    if (mv) { const j = i + +mv.dataset.mv; [F.items[i], F.items[j]] = [F.items[j], F.items[i]]; mark(); draw(); }
    if (e.target.closest('[data-rm]')) { F.items.splice(i, 1); if (F.mainId === it.dataset.id) F.mainId = ''; mark(); draw(); }
  });
  $('#add', box).onclick = () => {
    if (F.items.length >= 12) return toast('추천 차량은 12대까지 담을 수 있습니다', 'bad');
    const can = vs.filter(v => isListed(v) && !F.items.some(r => r.vid === v.id));
    const d = modal(html`<div class="modal__in"><h2>차량 추가</h2><input id="pq" type="search" placeholder="모델, 등급, 연식, 색상, 관리번호" aria-label="차량 검색"><ul class="lines lines--pick" id="pp"></ul><div class="modal__btns"><button class="btn" data-close type="button">닫기</button></div></div>`);
    const L = () => { const w = $('#pq', d).value.toLowerCase(), l = can.filter(v => !F.items.some(r => r.vid === v.id) && `${fullName(v)} ${v.stockNo} ${v.year} ${v.extColor} ${v.price}`.toLowerCase().includes(w)); set($('#pp', d), l.length ? html`${l.map(v => html`<li><button type="button" data-p="${v.id}">${v.cover ? html`<img data-path="${mediaPath(v.id, v.cover.mid, 's')}" alt="">` : ''}<span><b>${fullName(v)}</b><small>${v.stockNo}, ${v.year}년, ${km(v.km)}</small></span><em>${man(v.price)}</em></button></li>`)}` : html`<li class="muted">${can.length ? '검색 결과가 없습니다.' : '공개 중인 차량이 없습니다.'}</li>`); hydrate(d); };
    $('#pq', d).oninput = L; L();
    d.addEventListener('click', e => { const b = e.target.closest('[data-p]'); if (!b) return; F.items.push({ vid: b.dataset.p, reason: '' }); mark(); draw(); L(); if (F.items.length >= 12) d.close(); });
  };
  $('#sv', box).onclick = e => busy(e.currentTarget, '저장 중', async () => {
    if (!F.items.length) return toast('차량을 한 대 이상 추가해 주세요', 'bad');
    if (/01[016789][-\s]?\d{3,4}[-\s]?\d{4}/.test(F.title + F.message + F.items.map(i => i.reason).join(' ')) && !await confirmBox('전화번호가 들어 있습니다', '고객 화면에 전화번호로 보이는 내용이 있습니다. 주소를 받은 누구나 볼 수 있습니다.', '그대로 저장')) return;
    await act(async () => { const r = await S.saveProposal(cur?.id, F, { customerId: F.note.customerId || '', memo: F.note.memo || '' }); dirty = false; if (F.note.customerId && r.isNew) await S.saveCustomer(F.note.customerId, {}, { text: `맞춤 추천 생성: ${F.title || '제목 없음'} (${F.items.length}대)` }); if (r.isNew) location.hash = `#/proposals?id=${r.id}`; else $('#dirty', box).hidden = true; }, '저장했습니다');
  });
  if (cur) { $('#sh', box).onclick = () => shareBox({ ...F, id: cur.id }); $('#rm', box).onclick = async () => { if (await confirmBox('추천 페이지 삭제', '보낸 주소가 더 이상 열리지 않습니다. 되돌릴 수 없습니다.', '삭제', true) && await act(() => S.removeProposal(cur.id), '삭제했습니다')) { dirty = false; location.hash = '#/proposals'; } }; }
  $('#pv', box).onclick = async () => {
    const data = (async () => { const [dealer, home] = await Promise.all([api.dealerWithUrl(), api.getHome()]), cars = await Promise.all(F.items.map(i => V(i.vid)).filter(v => v && v.published && v.status !== 'preparing').map(async v => ({ ...v, createdAt: null, updatedAt: null, statusAt: null, deletedAt: null, _pic: v.cover ? await api.adminUrl(mediaPath(v.id, v.cover.mid, 'm')).catch(() => '') : '' }))); return { dealer, home, cars }; })();
    const d = modal(html`<div class="pvx"><div class="pvx__t"><b>고객 화면 미리보기</b><button class="icon" type="button" data-close aria-label="닫기">✕</button></div><iframe title="고객 화면 미리보기" src="../for/?preview=1"></iframe></div>`, 'modal--pv'), fr = $('iframe', d), on = async e => { if (!fr.isConnected) return removeEventListener('message', on); if (e.source === fr.contentWindow && e.origin === location.origin && e.data?.type === 'for-ready') { const x = await data.catch(() => null); if (!x) return toast('미리보기를 불러오지 못했습니다', 'bad'); fr.contentWindow?.postMessage({ type: 'for-preview', ...JSON.parse(JSON.stringify({ p: { title: F.title, message: F.message, items: F.items, mainId: F.mainId }, ...x })) }, location.origin); } };
    addEventListener('message', on);
  };
  draw(); if (dirty) $('#dirty', box).hidden = false;
}
