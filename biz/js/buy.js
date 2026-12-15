// 매입관리: 내 차 판매 접수(leads type sell + 고객용 sellQuotes) 목록·상세·견적 제안·매입 완료 → 매물등록 연결.
// 고객에게 가는 값은 sellQuotes의 상태·제안 가격·유효기간·최종 매입가·안내 문구뿐이다. 확인값·상담 기록·매입 원가는 leads·vehicleFinance(관리자 전용)에만 둔다.
import { html, set, $, raw, telHref, num, toast, uid } from '../../js/core/util.js';
import { fs, cached } from '../../js/core/firebase.js';
import { LEAD_STATUS, newVehicle, newPrivate, fullName, isListed } from '../../js/core/model.js';
import { moreRows, PURPOSE, UNKNOWN } from '../../js/core/sellspec.js';
import * as api from '../../admin/js/api.js';
import { listLeads, updateLead, save } from '../../admin/js/data.js';
import { hydrate } from '../../admin/js/ui.js';
import * as chat from '../../js/core/chat.js';
import { bar, ic, ago, empty, sheet, ask, busy } from './ui.js';

const S = LEAD_STATUS.sell;
// 상태 묶음(목록 위 알약). 보류·취소·불성립은 한곳에
export const PILLS = [['new', '신규 접수', ['new']], ['talk', '상담 중', ['talk', 'inspect']], ['offer', '견적 제안', ['offer']], ['done', '매입 완료', ['done']], ['etc', '보류·종료', ['hold', 'lost']]];
const telFmt = p => { const d = String(p || '').replace(/\D/g, ''); return /^01\d{8,9}$/.test(d) ? d.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3') : p; };
const sec = t => t?.seconds ? t.seconds * 1000 : 0;
// 고객용 견적은 최근 것부터 100건만 읽는다(1분 저장본)
const listQuotes = () => cached('list:sellQuotes', async () => {
  const f = await fs(); const s = await f.getDocs(f.query(f.collection(f.db, 'sellQuotes'), f.orderBy('createdAt', 'desc'), f.limit(100)));
  return s.docs.map(d => ({ ...d.data(), id: d.id }));
}, { ttl: 60e3 });
const carText = (c, d = {}) => [c?.model || d.model, (c?.trim || d.trim) !== UNKNOWN && (c?.trim || d.trim), (c?.year || d.year) && `${c?.year || d.year}년`, c?.km ? `${c.km} km` : d.km].filter(Boolean).join(' · ');
const reqNew = (q, l) => sec(q?.reqAt) > Math.max(sec(l?.reqSeen), 0);

export async function list(box, { seg, parts = [] }) {
  const [L, Q] = await Promise.all([listLeads(), listQuotes().catch(() => [])]);
  const QM = new Map(Q.map(q => [q.id, q])), rows = L.filter(l => l.type === 'sell').map(l => ({ l, q: QM.get(l.id) }));
  const st = { f: PILLS.some(p => p[0] === parts[2]) ? parts[2] : rows.some(r => r.l.status === 'new') ? 'new' : 'talk' };
  const inPill = (r, k) => PILLS.find(p => p[0] === k)[2].includes(r.l.status) || (k === 'talk' && !S[r.l.status]);
  const draw = () => {
    const show = rows.filter(r => inPill(r, st.f));
    set(box, html`${bar('상담문의')}<section class="pad">${seg}
      <div class="filters filters--grid">${PILLS.map(([k, t]) => html`<button type="button" data-f="${k}" aria-pressed="${st.f === k}">${t} <small>${rows.filter(r => inPill(r, k)).length}</small></button>`)}</div>
      ${show.length ? html`<ul class="list">${show.map(({ l, q }) => html`<li><a class="row" href="#/talk/b/${l.id}"><span class="tag tag--${l.status === 'new' ? 'red' : l.status === 'offer' ? 'amber' : 'gray'}">${S[l.status] || l.status}</span>
        <span class="row__m"><b>${carText(q?.car, l.detail)}</b><small>${[PURPOSE[q?.purpose] || l.detail?.kind, q ? (q.nMore || q.photos ? `상세 ${q.nMore || 0} · 사진 ${q.photos || 0}` : '간편 접수') : '이전 양식', q?.offer != null && `제안 ${num(q.offer)}만원`].filter(Boolean).join(' · ')}${reqNew(q, l) ? html` <span class="tag tag--red">재견적 요청</span>` : ''}</small></span><small class="muted">${ago(l.createdAt)}</small></a></li>`)}</ul>`
        : empty('해당하는 매입 접수가 없습니다', '고객이 홈페이지 ‘내 차 판매’에서 접수하면 여기로 옵니다.')}
    </section>`);
  };
  box.addEventListener('click', e => { const b = e.target.closest('[data-f]'); if (b) { st.f = b.dataset.f; if (location.hash !== `#/talk/buy/${st.f}`) history.replaceState(null, '', `#/talk/buy/${st.f}`); draw(); } });
  draw();
}

export async function detail(box, { alive }, id) {
  const f = await fs();
  const load = async () => {
    const [L, qs] = await Promise.all([listLeads(), f.getDoc(f.doc(f.db, 'sellQuotes', id)).catch(() => null)]);
    return { l: L.find(x => x.id === id), q: qs?.exists() ? { ...qs.data(), id } : null };
  };
  let { l, q } = await load(); if (!alive()) return;
  // 교체 고객: 희망 모델의 판매 중 차량(최대 3대)
  const want = q?.want?.length ? q.want : l?.detail?.kind === '교체' && l?.detail?.model ? [l.detail.model] : [];
  const stock = want.length ? (await api.listVehicles().catch(() => [])).filter(v => isListed(v) && v.status === 'available' && want.includes(v.model)).slice(0, 3) : [];
  // 재견적 요청을 열어 보면 '본 것'으로 표시한다(관리자 전용 필드)
  if (l && reqNew(q, l)) updateLead(id, { reqSeen: q.reqAt }).catch(() => {});

  const draw = () => {
    if (!l) return set(box, html`${bar('매입 접수', { back: '#/talk/buy' })}<section class="pad">${empty('삭제된 접수입니다')}</section>`);
    const d = l.detail || {}, tel = telHref(l.phone), sms = chat.smsHref(l.phone), more = moreRows(q?.more), ck = l.checked || {};
    const pics = q ? q.photos || 0 : +(d.photos || 0), path = i => q ? `sellQuotes/${id}/${i}.jpg` : `leads/${id}/${i}.jpg`;
    const until = q?.validUntil || new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10);
    set(box, html`${bar('매입 접수', { back: '#/talk/buy', right: html`<button class="bar__btn" type="button" id="bmenu" aria-label="메뉴">${ic('more')}</button>` })}<section class="pad">
      <div class="card lhd"><div class="row"><span class="av">${(l.name || '고')[0]}</span><span class="row__m"><b>${telFmt(l.phone) || '연락처 없음'}</b><small class="muted">${l.verified === 'phone' ? '휴대전화 인증' : '인증 없음(이전 양식)'} · ${ago(l.createdAt)} 접수${l.ad ? ' · 광고 수신 동의' : ''}</small></span>
          ${tel ? html`<a class="rbtn rbtn--main" href="${tel}" aria-label="전화">${ic('call')}</a>` : ''}${sms ? html`<a class="rbtn" href="${sms}" aria-label="문자">${ic('sms')}</a>` : ''}</div>
        <dl class="dl"><dt>차량</dt><dd>${carText(q?.car, d)}</dd><dt>목적</dt><dd>${PURPOSE[q?.purpose] || d.kind || '-'}${q?.timing || d.timing ? ` · ${q?.timing || d.timing}` : ''}</dd>
          ${want.length ? html`<dt>희망 모델</dt><dd>${want.join(', ')}</dd>` : ''}${l.vehicleName ? html`<dt>보던 차량</dt><dd>${l.vehicleName}</dd>` : ''}
          ${q?.more?.want || d.price ? html`<dt>희망가</dt><dd>${num(q?.more?.want || d.price)}만원</dd>` : ''}${q?.member ? html`<dt>MEMBERS</dt><dd>구매 차량에서 불러옴</dd>` : ''}
          ${!q && d.options ? html`<dt>옵션</dt><dd>${d.options}</dd>` : ''}${!q && d.accident ? html`<dt>사고</dt><dd>${d.accident}</dd>` : ''}</dl>
        ${reqNew(q, l) || q?.reqAt ? html`<p class="alert">고객이 재견적을 요청했습니다 · ${ago(q.reqAt.seconds * 1000)}</p>` : ''}</div>
      ${stock.length ? html`<div class="card"><h2 class="h">교체 추천 · 판매 중 ${want.join(', ')}</h2><ul class="list">${stock.map(v => html`<li><a class="row" href="#/car/${v.id}"><span class="row__m"><b>${fullName(v)} ${v.year ? `${v.year}년` : ''}</b><small>${v.price ? `${num(v.price)}만원` : '가격 미정'} · ${v.stockNo || ''}</small></span>${ic('chev')}</a></li>`)}</ul></div>` : ''}
      <div class="card"><h2 class="h">고객 입력 ${more.length ? html`<small class="muted">미확인 · ${q.nMore}개</small>` : html`<small class="muted">간편 접수</small>`}</h2>
        ${more.length ? html`<dl class="dl">${more.map(([g, r]) => html`<dt>${g}</dt><dd>${r.map(([k, v]) => k ? `${k} ${v}` : v).join(' · ')}</dd>`)}</dl>` : html`<p class="muted">기본 정보만 접수했습니다. 통화로 사고·배터리·옵션을 확인하세요.</p>`}
        ${pics ? html`<div class="lpics">${Array.from({ length: pics }, (_, i) => html`<img data-path="${path(i)}" alt="고객 차량 사진 ${i + 1}" loading="lazy">`)}</div>` : ''}</div>
      <form class="card form" id="bq"><h2 class="h">확인값 · 견적</h2>
        <p class="muted">확인값·메모는 관리자만 봅니다. 고객에게는 상태·제안 가격·유효기간·최종 매입가·안내 문구만 보입니다.</p>
        <div class="grid2"><label class="f"><span>확인 주행거리 km</span><input name="ckKm" inputmode="numeric" value="${ck.km ?? ''}"></label><label class="f"><span>확인 SOH %</span><input name="ckSoh" inputmode="numeric" maxlength="3" value="${ck.soh ?? ''}"></label></div>
        <label class="f"><span>확인 사고·상태</span><input name="ckAcc" maxlength="120" value="${ck.acc || ''}" placeholder="예: 앞 범퍼 도색, 휠 기스"></label>
        <div class="grid2"><label class="f"><span>대표 제안 가격 <small>만원</small></span><input name="offer" inputmode="numeric" value="${q?.offer ?? ''}"></label><label class="f"><span>견적 유효기간</span><input type="date" name="validUntil" value="${q?.offer != null ? until : ''}" data-def="${until}"></label></div>
        <label class="f"><span>실제 매입가 <small>실차 확인 후 · 만원</small></span><input name="final" inputmode="numeric" value="${q?.final ?? ''}"></label>
        <label class="f"><span>고객 안내 문구 <small>선택</small></span><input name="msg" maxlength="200" value="${q?.msg || ''}" placeholder="예: 방문 진단 후 최종 가격을 확정합니다"></label>
        <div class="grid2"><label class="f"><span>진행 상태</span><select name="status">${Object.entries(S).map(([k, t]) => html`<option value="${k}" ${k === l.status ? raw('selected') : ''}>${t}</option>`)}</select></label><label class="f"><span>다음 연락일</span><input type="date" name="nextAt" value="${l.nextAt || ''}"></label></div>
        <div class="f" id="lostwhy" ${l.status === 'lost' ? '' : raw('hidden')}><span>종료 사유</span><div class="segs segs--2">${['고객 취소', '거래 불성립'].map(x => html`<label><input type="radio" name="lostWhy" value="${x}" ${l.lostWhy === x ? raw('checked') : ''}><span>${x}</span></label>`)}</div></div>
        <label class="f"><span>상담 기록 추가</span><textarea name="note" rows="2" placeholder="예: 통화함. 토요일 방문 진단"></textarea></label>
        <button class="btn btn--main btn--block" type="submit">저장</button></form>
      ${l.status === 'done' ? html`<div class="card"><h2 class="h">매물등록 연결</h2>${l.boughtVehicleId ? html`<a class="btn btn--block" href="#/car/${l.boughtVehicleId}">등록 중인 매물 열기</a>` : html`<p class="muted">확인값만 차량 정보로 넘깁니다. 고객 입력은 비공개 메모에 ‘미확인’으로 남깁니다.</p><button class="btn btn--main btn--block" type="button" id="toreg">매물등록으로 보내기</button>`}</div>` : ''}
      ${l.log?.length ? html`<div class="card"><h2 class="h">상담 기록</h2><ol class="log">${[...l.log].reverse().map(x => html`<li><small class="muted">${new Date(x.at).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })} · ${x.by}</small><p>${x.text}</p></li>`)}</ol></div>` : ''}
    </section>`);
    hydrate(box);
    const fm = $('#bq', box);
    // 제안 가격을 넣으면 유효기간(7일)과 '견적 제안' 상태를 채워 둔다(저장 전 확인 가능)
    fm.offer.addEventListener('input', () => { fm.offer.value = fm.offer.value.replace(/\D/g, ''); if (fm.offer.value && !fm.validUntil.value) fm.validUntil.value = fm.validUntil.dataset.def; if (fm.offer.value && ['new', 'talk', 'inspect'].includes(fm.status.value)) fm.status.value = 'offer'; });
    for (const n of ['final', 'ckKm', 'ckSoh']) fm[n].addEventListener('input', () => { fm[n].value = fm[n].value.replace(/\D/g, ''); });
    fm.status.addEventListener('change', () => { $('#lostwhy', box).hidden = fm.status.value !== 'lost'; });
    fm.onsubmit = e => {
      e.preventDefault();
      const n = k => fm[k].value === '' ? null : +fm[k].value;
      const status = fm.status.value, offer = n('offer'), final = n('final'), note = fm.note.value.trim();
      if (offer != null && !fm.validUntil.value) return toast('견적 유효기간을 넣어 주세요', 'bad');
      const checked = { km: n('ckKm'), soh: n('ckSoh'), acc: fm.ckAcc.value.trim() };
      const lostWhy = status === 'lost' ? fm.lostWhy?.value || '' : '';
      const pub = { status, offer, validUntil: offer != null ? fm.validUntil.value : '', final, msg: fm.msg.value.trim() };
      const changes = [status !== l.status && `상태: ${S[status]}${lostWhy ? `(${lostWhy})` : ''}`, offer !== (q?.offer ?? null) && `제안 가격: ${offer == null ? '삭제' : `${num(offer)}만원`}`, final !== (q?.final ?? null) && `실제 매입가: ${final == null ? '삭제' : `${num(final)}만원`}`].filter(Boolean);
      busy($('[type=submit]', fm), '저장 중…', async () => {
        try {
          const b = f.writeBatch(f.db), now = f.serverTimestamp();
          const lp = { status, nextAt: fm.nextAt.value || '', checked, lostWhy, updatedAt: now }, log = [note, ...changes].filter(Boolean).join(' · ');
          if (log) lp.log = f.arrayUnion({ at: Date.now(), by: api.currentUser()?.email || '', text: log });
          b.update(f.doc(f.db, 'leads', id), lp);
          // 고객 화면과 같은 값으로 맞춘다(이전 양식 접수는 고객용 문서가 없다)
          if (q) b.update(f.doc(f.db, 'sellQuotes', id), { ...pub, updatedAt: now });
          await b.commit(); toast('저장했습니다'); ({ l, q } = await load()); if (alive()) draw();
        } catch (err) { toast(api.errText(err), 'bad'); }
      });
    };
    $('#toreg', box)?.addEventListener('click', e => busy(e.target, '만드는 중…', async () => {
      try { const vid = await toListing(l, q); toast('매물등록에 차량을 만들었습니다'); location.hash = `#/car/${vid}`; }
      catch (err) { toast(api.errText(err), 'bad'); }
    }));
    $('#bmenu', box).onclick = () => {
      const s = sheet(html`<h2>매입 접수</h2><div class="sheet__list"><button class="btn btn--block btn--bad" type="button" data-del>접수 삭제</button></div><p class="muted">고객 정보·사진·견적이 모두 지워집니다(보유 기간이 지났거나 고객이 삭제를 요청한 경우).</p>`);
      $('[data-del]', s).onclick = async () => {
        s.close(); if (!await ask('접수 삭제', '이 접수의 연락처·차량 정보·사진·견적을 모두 지웁니다. 되돌릴 수 없습니다.', '삭제', true)) return;
        try {
          if (q?.photos) await api.removeSellPhotos(id, q.photos); else if (+d0().photos) await api.removeLeadPhotos(id, +d0().photos);
          const b = f.writeBatch(f.db); if (q) b.delete(f.doc(f.db, 'sellQuotes', id)); b.delete(f.doc(f.db, 'leads', id)); await b.commit();
          toast('삭제했습니다'); location.hash = '#/talk/buy';
        } catch (err) { toast(api.errText(err), 'bad'); }
      };
    };
  };
  const d0 = () => l?.detail || {};
  draw();
}

// 매입 완료 → 매물등록 초안. 관리자 확인값만 차량 정보로, 고객 입력은 비공개 메모(미확인)로. 같은 접수에서 두 번 만들지 않는다
async function toListing(l, q) {
  if (l.boughtVehicleId) return l.boughtVehicleId;
  const c = q?.car || l.detail || {}, ck = l.checked || {}, vid = uid();
  const data = { ...newVehicle(), status: 'preparing', published: false, model: c.model || '', trim: c.trim && c.trim !== UNKNOWN ? c.trim : '', year: +c.year || null };
  if (ck.km != null) data.km = ck.km;
  if (ck.soh != null) data.ev = { ...data.ev, soh: ck.soh };
  const memo = [`매입 접수 ${id8(l.id)}에서 연결`, ck.acc && `확인 상태: ${ck.acc}`, moreRows(q?.more).length && `고객 입력(미확인): ${moreRows(q.more).map(([g, r]) => `${g} ${r.map(([k, v]) => k ? `${k} ${v}` : v).join(', ')}`).join(' / ')}`].filter(Boolean).join('\n');
  await api.saveVehicle({ id: vid, isNew: true, data, priv: { ...newPrivate(), memo }, media: [], look: null, removed: [], baseRev: 0 });
  const today = new Date().toISOString().slice(0, 10);
  await save('vehicleFinance', vid, { purchaseDate: today, purchaseFrom: '개인 고객', sellerLeadId: l.id, name: fullName(data), ...(q?.final != null ? { purchasePrice: q.final } : {}) });
  await updateLead(l.id, { boughtVehicleId: vid }, `매물등록 연결: ${fullName(data)}`);
  return vid;
}
const id8 = s => String(s).slice(-6).toUpperCase();
