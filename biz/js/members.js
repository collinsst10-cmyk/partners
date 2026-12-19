// 회원(MEMBERS) 업무앱: 새 회원 요청 → 인증 대기 승인 → 회원별 케어 기록 1줄 입력, 판매 완료 차량의 구매 고객 초대 문자, 혜택 설정.
// PC 관리자(admin/js/members.js)와 같은 자료(members·memberInvites·memberRequests·memberCatalog)를 쓴다. 쓰기 권한은 firestore.rules(관리자만).
// 초대는 받은 번호로 휴대전화 인증해야만 쓸 수 있다(규칙 samePhone). 확인한 값만 넣는다.
import { html, set, $, toast, uid, toMs, telHref, num, copyText } from '../../js/core/util.js';
import { fullName } from '../../js/core/model.js';
import * as api from '../../admin/js/api.js';
import { list, save, remove, memberCar, today, listLeads } from '../../admin/js/data.js';
import * as M2 from '../../js/core/member.js';
import { smsHref } from '../../js/core/chat.js';
import { CARE, NEXT_M, lowTires, tireAge } from '../../js/core/caresched.js'; // 테슬라 공식 관리 주기(회원 CARE 화면과 같은 기준)
import { bar, ic, ago, empty, sheet, busy } from './ui.js';
import { seg } from './talk.js';
import { referrals, STAGE } from './refer.js'; // 지인 소개 성과(v4.35): 성과판과 같은 계산
import * as SW from './switch.js';
import { fps } from './fps.js';
let photosFixed = false; // 회원 차량 사진 맞춤은 앱을 열 때 한 번
let refmH = null; // 지인 소개 줄(data-refm) 클릭(시트 안 포함). 화면을 다시 열 때 하나만 남긴다

const KIND = { tire: '타이어', care: '차량 관리', battery: '배터리', talk: '전용 상담', value: '차량 가치 상담', sell: '내 차 판매', switch: '교체·재구매', service: '서비스', benefit: '혜택' };
// 다음 예정일 자동 계산(개월). 테슬라 일반 관리 주기 기준의 기본값이며 대표가 날짜를 넣으면 그 값을 쓴다
const addMonths = (d, m) => { const x = new Date(d + 'T00:00:00Z'); x.setUTCMonth(x.getUTCMonth() + m); return x.toISOString().slice(0, 10); };
// 로그인 방식(v4.6): 회원 문서 via(간편 로그인 때 저장) → 없으면 발급 ID·휴대폰으로 판단
const VIA = { 'oidc.kakao': '카카오', 'google.com': '구글', 'twitter.com': 'X', password: 'ID', phone: '휴대폰' };
export const viaOf = m => VIA[m.via] || (m.loginId ? 'ID' : '휴대폰');
const SITE = new URL('../../', import.meta.url).href;
const digits = s => String(s || '').replace(/\D/g, '');
const telFmt = p => { const d = digits(p); return /^01\d{8,9}$/.test(d) ? d.replace(/^(\d{3})(\d{3,4})(\d{4})$/, '$1-$2-$3') : p || ''; };
const safe = (p, d = []) => p.catch(e => { console.error(e); return d; });
const inviteSms = (name, t) => `[PARTNERS] ${name}님, 구매해 주셔서 감사합니다.\n아래 링크에서 휴대전화 인증만 하면 MY TESLA가 열립니다. 관리 일정·혜택을 확인하세요.\n${SITE}club/?invite=${t}`;

// 업무앱 다른 화면(채팅 목록)에서 쓰는 인증 회원 번호 묶음
export async function memberPhones() { return new Set((await safe(list('members'))).filter(m => m.status === 'verified').map(m => digits(m.phone)).filter(Boolean)); }
// 지인 소개 코드(?ref=)로 들어온 문의의 소개 회원
export async function memberByRef(code) { return code ? (await safe(list('members'))).find(m => m.refCode === code) || null : null; }
export async function newRequests() { return (await safe(list('memberRequests'))).filter(r => r.status === 'new').length; }

export default async function (box, ctx) {
  let [, kind, id] = ctx.parts;
  let M = [], R = [], INV = [], V = [], F = [], C = [], CAT = [], ACC = [], L = [];
  const load = async () => { [M, R, INV, V, F, C, CAT, ACC, L] = await Promise.all([list('members'), safe(list('memberRequests')), safe(list('memberInvites')), api.listVehicles(), safe(list('vehicleFinance')), safe(list('customers')), safe(list('memberCatalog')), safe(list('shopAccess')), safe(listLeads())]); };
  await load();
  fixPhotos().catch(e => console.warn(e));
  // 이미 인증된 회원 차량에 큰 사진·AI 구도(ft·fb)가 없거나 대표 사진이 바뀌었으면 한 번 맞춘다(MY TESLA 첫 화면 배치용). 바뀐 차만 쓴다
  async function fixPhotos() {
    if (photosFixed) return; photosFixed = true;
    for (const m of M.filter(x => x.status === 'verified' && x.cars?.length)) {
      let ch = false; const cars = [];
      for (const c of m.cars) {
        const v = V.find(x => x.id === c.id);
        if (!v?.cover || (c.imgMid === v.cover.mid && c.ft >= 0)) { cars.push(c); continue; }
        const ph = await api.coverPhoto(v).catch(() => ({}));
        if (!ph.img || (c.imgMid === ph.mid && !(ph.ft >= 0))) { cars.push(c); continue; }
        const n = { ...c, img: ph.img, imgMid: ph.mid }; if (ph.ft >= 0) { n.ft = ph.ft; n.fb = ph.fb; } else { delete n.ft; delete n.fb; }
        cars.push(n); ch = true;
      }
      if (ch) await save('members', m.id, { cars }).then(() => { m.cars = cars; }).catch(e => console.warn('회원 차량 사진 맞춤 실패', m.id, e));
    }
    // 스튜디오 사진(v4.27): 대표 사진마다 한 번만 AI로 배경을 어두운 스튜디오로 바꾼다. 실패하면 원래 사진을 쓰고 하루 뒤에 다시 시도한다
    const want = c => c.imgMid && c.studioMid !== c.imgMid && !(c.studioTry === c.imgMid && Date.now() - (c.studioAt || 0) < 864e5);
    for (const m of M.filter(x => x.status === 'verified' && x.cars?.some(want))) {
      const cars = [];
      for (const c of m.cars) {
        if (!want(c)) { cars.push(c); continue; }
        try { cars.push({ ...c, studio: await api.studioPhoto(c.id, c.imgMid), studioMid: c.imgMid }); }
        catch (e) { console.warn('스튜디오 사진 실패', c.id, e); cars.push({ ...c, studioTry: c.imgMid, studioAt: Date.now() }); }
      }
      await save('members', m.id, { cars }).then(() => { m.cars = cars; }).catch(e => console.warn('회원 차량 사진 저장 실패', m.id, e));
    }
  }
  // 회원 번호는 구매 고객(OC-)만 센다. 개발자·직원 ID(DEV-)는 번호를 차지하지 않는다
  const isOC = x => /^OC-/.test(x.memberNo || '');
  const nextNo = () => `OC-${String(M.filter(isOC).length + INV.filter(i => !i.used && isOC(i)).length + 1).padStart(4, '0')}`;
  const refCode = () => uid(6).toUpperCase();
  const sold = () => V.filter(v => !v.isTest && !v.deletedAt && v.status === 'sold').sort((a, b) => (b.updatedAt?.seconds || 0) - (a.updatedAt?.seconds || 0));
  const snap = async vid => { const v = V.find(x => x.id === vid); if (!v) return null; let img = ''; try { img = await api.coverPhoto(v); } catch { /* 사진 없이 */ } return memberCar(v, F.find(x => x.id === vid) || {}, img, fullName(v)); };
  // 판매 기록에 연결된 고객(이름·연락처)을 초대 칸에 먼저 채운다
  const buyer = vid => C.find(c => c.id === F.find(f => f.id === vid)?.customerId) || {};
  const opt = (v, sel) => html`<option value="${v.id}" ${v.id === sel ? 'selected' : ''}>${fullName(v)}${v.stockNo ? ` · ${v.stockNo}` : ''}</option>`;
  // 승인할 때만: 판매 기록이 없는 직원·개발자 본인 번호도 MY TESLA를 확인할 수 있게 판매 전 차량을 따로 묶어 보인다(관리자가 직접 고를 때만)
  const carSel = (sel = '', staff = false) => { const rest = staff ? V.filter(v => !v.isTest && !v.deletedAt && v.status !== 'sold') : [];
    return html`<select name="vid" required><option value="">선택</option>${sold().map(v => opt(v, sel))}${rest.length ? html`<optgroup label="직원·테스트 확인용 (판매 전 차량)">${rest.map(v => opt(v, sel))}</optgroup>` : ''}</select>`; };
  const redraw = async () => { await load(); draw(); };
  const draw = () => kind === 'm' && id ? detail(M.find(m => m.id === id)) : home();

  /* 목록: 새 요청(맨 위) → 인증 대기 → 회원 */
  function home() {
    const reqs = R.filter(r => r.status === 'new' || r.status === 'doing' || (r.status === 'booked' && (r.date || '') >= today())).sort((a, b) => toMs(b.at) - toMs(a.at));
    const wait = M.filter(m => m.status === 'pending'), mem = M.filter(m => m.status === 'verified').sort((a, b) => toMs(b.verifiedAt) - toMs(a.verifiedAt));
    const invs = INV.filter(i => !i.used && toMs(i.exp) > Date.now());
    // 일반 회원(v4.10): 누구나 가입. 담을 때 가격보다 지금 가격이 내린 관심차 수(down)로 연락 순서를 정한다
    const price = new Map(V.filter(v => !v.deletedAt && ['available', 'contract'].includes(v.status)).map(v => [v.id, v.price]));
    const gen = M.filter(m => m.status === 'member').map(m => ({ ...m, down: (m.wish || []).filter(w => w.p > 0 && price.get(w.i) < w.p).length }))
      .sort((a, b) => b.down - a.down || toMs(b.createdAt) - toMs(a.createdAt));
    const name = r => M.find(m => m.id === r.uid)?.name || r.name || '회원';
    // 화면 단위 넘김(v4.52): 회원 요청 → 교체·재구매 연락 → 오너 회원 → 일반 회원 → 회원 설정. 긴 목록은 그 화면 안에서 내려간다
    const scr = (t, body) => html`<section data-t="${t}"><div class="fps__sc pad">${body}</div></section>`;
    set(box, html`${bar('상담문의')}<div class="pad mem-top">${seg('members', ctx.me?.owner)}</div><div class="fps mem-fps"><div class="fps__tr">${scr('요청', html`
      <button class="btn btn--main btn--block" type="button" data-inv>${ic('userplus')} 구매 고객 초대 문자</button>
      <h2 class="ops-h">회원 요청${reqs.length ? ` ${reqs.length}` : ''}</h2>
      ${reqs.length ? html`<ul class="list">${reqs.map(r => html`<li><button class="row" type="button" data-req="${r.id}"><span class="av">${name(r)[0]}</span><span class="row__m"><b>${name(r)} <span class="tag tag--amber">${KIND[r.kind] || '요청'}</span></b><small class="muted">${[r.shopName && `${r.shopName} ${when(r)}`, r.carName, r.itemName, r.note].filter(Boolean).join(' · ').slice(0, 70)}</small></span><small class="muted">${r.shopState === 'change' ? '시간 변경 제안' : r.status === 'booked' ? '매장 확정' : r.status === 'doing' ? '진행 중' : ago(r.at)}</small></button></li>`)}</ul>`
        : html`<p class="muted small">새 요청이 없습니다.</p>`}
`)}${(x => String(x).trim() ? scr('교체 연락', x) : '')(swRows())}${scr('오너 회원', html`
      ${wait.length ? html`<h2 class="ops-h">인증 대기 ${wait.length}</h2><ul class="list">${wait.map(m => html`<li><button class="row" type="button" data-ok="${m.id}"><span class="av">${(m.name || '고')[0]}</span><span class="row__m"><b>${m.name}</b><small class="muted">${telFmt(m.phone)}${m.note ? ` · ${m.note}` : ''}</small></span><span class="tag">승인</span></button></li>`)}</ul>` : ''}
      <h2 class="ops-h">오너 회원 ${mem.length}</h2>
      ${mem.length ? html`<ul class="list">${mem.map(m => html`<li><a class="row" href="#/members/m/${m.id}"><span class="av">${(m.name || '고')[0]}</span><span class="row__m"><b>${m.name} <span class="tag tag--line">${viaOf(m)}</span></b><small class="muted">${(m.cars || []).map(c => c.name).join(', ')}${m.memberNo ? ` · ${m.memberNo}` : ''}</small></span>${ic('chev')}</a></li>`)}</ul>`
        : empty('아직 회원이 없습니다', '판매 완료 후 초대 문자를 보내면 고객이 휴대전화 인증만으로 회원이 됩니다.')}`)}
      ${gen.length ? scr('일반 회원', html`<h2 class="ops-h">일반 회원 ${gen.length}</h2><p class="muted small">가격이 내린 차를 담은 회원이 위에 나옵니다. 연락해 볼 회원이에요.</p>
        <ul class="list">${gen.map(g => html`<li><div class="row"><span class="av">${viaOf(g)[0]}</span><span class="row__m"><b>${telFmt(g.phone)}${g.down ? html` <span class="tag tag--amber">가격↓ ${g.down}</span>` : ''}</b>
          <small class="muted">${[viaOf(g), `관심 ${(g.wish || []).length}대`, (g.want || []).length ? `입고 ${g.want.join('·')}` : '', ago(g.createdAt)].filter(Boolean).join(' · ')}</small></span>
          ${telHref(g.phone) ? html`<a class="btn btn--sm" href="${telHref(g.phone)}" aria-label="전화">${ic('phone')}</a>` : ''}${smsHref(g.phone) ? html`<a class="btn btn--sm" href="${smsHref(g.phone)}" aria-label="문자">${ic('msg')}</a>` : ''}</div></li>`)}</ul>`) : ''}${scr('회원 설정', html`
      ${invs.length ? html`<p class="muted small">보낸 초대 ${invs.length}건 대기 중 (14일 안에 사용)</p>` : ''}
      <ul class="dh-list">${ctx.me?.owner ? html`<li><button type="button" data-crew>${ic('userplus')}<span>직원 관리<small>직원 ID 만들기 · 메뉴별 권한</small></span>${ic('chev')}</button></li>` : ''}<li><button type="button" data-shops>${ic('check')}<span>제휴 매장 ${shopsAll().length}곳<small>${shopSub()}</small></span>${ic('chev')}</button></li>${(r => html`<li><button type="button" data-refer>${ic('userplus')}<span>지인 소개 ${r.reduce((n, g) => n + g.n, 0)}명<small>${r.length ? `소개한 회원 ${r.length}명 · 구매 ${r.reduce((n, g) => n + g.bought, 0)}명` : cfg().referOn ? '아직 소개로 들어온 문의가 없습니다' : '꺼짐 · 회원 혜택 설정에서 켜기'}</small></span>${ic('chev')}</button></li>`)(referrals(L, M))}<li><button type="button" data-ben>${ic('check')}<span>회원 혜택 설정<small>${benefitSub()}</small></span>${ic('chev')}</button></li></ul>
    `)}</div><nav class="fps__dots" aria-label="화면 이동"></nav></div>`);
    fps($('.mem-fps', box));
    if (kind === 'invite') { kind = ''; invite(id); }
  }
  /* 교체·재구매 연락(v4.37): 보증 종료·보유 기간·주행거리·관심 활동으로 고른 오너. 전화·문자를 누르면 연락한 날이 남고 90일 동안 빠진다 */
  let SWL = [];
  function swRows() {
    SWL = SW.due(M, V); if (!SWL.length) return '';
    return html`<h2 class="ops-h" id="sw">교체·재구매 연락 ${SWL.length}</h2><p class="muted small">지금 연락하면 좋은 오너예요. 연락하면 90일 동안 목록에서 빠져요.</p>
      <ul class="list">${SWL.map(x => { const tel = telHref(x.m.phone), sms = smsHref(x.m.phone, SW.smsText(x));
        return html`<li><div class="row"><a class="row__m" href="#/members/m/${x.m.id}"><b>${x.m.name || '회원'}${x.c?.model ? html` <small class="muted">${x.c.model}</small>` : ''}</b><small class="muted sw-why">${SW.line(x)}</small></a>
          ${tel ? html`<a class="btn btn--sm" href="${tel}" data-sw="${x.m.id}|call" aria-label="전화">${ic('phone')}</a>` : ''}${sms ? html`<a class="btn btn--sm" href="${sms}" data-sw="${x.m.id}|sms" aria-label="교체 안내 문자">${ic('msg')}</a>` : ''}</div></li>`; })}</ul>`;
  }
  // 누른 순간 기록(문자 앱이 열린 뒤 돌아오면 목록에서 빠져 있다). 실패해도 전화·문자는 그대로 열린다
  async function swLog(a) {
    const [mid, how] = a.dataset.sw.split('|'), x = SWL.find(y => y.m.id === mid); if (!x) return;
    const patch = SW.logPatch(x, how);
    try { await save('members', mid, patch); Object.assign(x.m, patch); setTimeout(draw, 400); } catch (e) { toast(api.errText(e), 'bad'); }
  }
  const cfg = () => CAT.find(c => c.id === 'config') || {};
  const benefitSub = () => { const c = cfg(); return [c.sellText ? '매입 우대 표시' : '매입 우대 없음', c.referOn ? '지인 소개 켜짐' : '지인 소개 꺼짐'].join(' · '); };

  // 회원이 테슬라 화면을 찍어 올린 최신 값(서버가 AI로 읽고 회원이 확인한 값). 공기압이 낮은 바퀴·오래된 타이어는 먼저 보인다
  const scanLine = s0 => { if (!s0?.at) return ''; const low = lowTires(s0), age = tireAge(s0.dot), W = { fl: '앞 왼쪽', fr: '앞 오른쪽', rl: '뒤 왼쪽', rr: '뒤 오른쪽' };
    const bits = [s0.odo && `${num(s0.odo)}km`, s0.pct != null && s0.range && `배터리 ${s0.pct}% · ${num(s0.range)}km`, (s0.brand || s0.size) && [s0.brand, s0.size].filter(Boolean).join(' '), age && `타이어 ${age.label} 제조`, s0.sw && `SW ${s0.sw}`].filter(Boolean);
    return html`<div class="card"><small class="muted">회원 촬영 · ${new Date(s0.at).toLocaleDateString('ko-KR')}</small><p class="small">${bits.join(' · ')}</p>${low.length ? html`<p class="small" style="color:var(--warn,#B7791F)">공기압 낮음: ${low.map(k => `${W[k]} ${s0[k]}${s0.unit || ''}`).join(', ')} → 연락해 보세요</p>` : ''}${age && age.years >= 5.5 ? html`<p class="small" style="color:var(--warn,#B7791F)">타이어 ${Math.floor(age.years)}년 차 → 교체 안내</p>` : ''}</div>`; };
  /* 회원 상세: 연락 → 차량별 다음 일정 → 케어 기록 1줄 입력 */
  async function detail(m) {
    if (!m) { set(box, html`${bar('회원', { back: '#/members' })}${empty('회원을 찾지 못했습니다')}`); return; }
    const recs = await safe(list(`members/${m.id}/care`));
    recs.sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));
    const tel = telHref(m.phone), sms = smsHref(m.phone);
    set(box, html`${bar(m.name || '회원', { back: '#/members' })}<section class="pad">
      <div class="card"><div class="row"><span class="av">${(m.name || '고')[0]}</span><span class="row__m"><b>${m.name}</b><small>${telFmt(m.phone)}</small><small class="muted">${[m.memberNo, `${viaOf(m)} 로그인`, m.notify && '알림 동의', m.sw?.at && `교체 연락 ${new Date(m.sw.at).toLocaleDateString('ko-KR')}`].filter(Boolean).join(' · ')}</small></span>
        ${tel ? html`<a class="rbtn" href="${tel}" aria-label="전화">${ic('phone')}</a>` : ''}${sms ? html`<a class="rbtn" href="${sms}" aria-label="문자">${ic('msg')}</a>` : ''}</div></div>
      ${referBlock(referrals(L, M).find(g => g.code === m.refCode))}
      ${(m.cars || []).map(c => html`<h2 class="ops-h">${c.name}</h2>${scanLine(m.scan?.[c.id])}
        ${(c.next || []).length ? html`<ul class="list">${c.next.map(n => html`<li><div class="row"><span class="row__m"><b>${n.t}</b><small class="muted">다음 예정 ${n.due}</small></span></div></li>`)}</ul>` : html`<p class="muted small">다음 관리 일정 없음</p>`}
        <form class="card" data-care="${c.id}"><div class="grid2"><label class="f"><span>항목</span><select name="kind">${Object.entries(CARE).map(([k, t]) => html`<option value="${k}">${t}</option>`)}</select></label><label class="f"><span>날짜</span><input type="date" name="date" value="${today()}" required></label></div>
          <label class="f"><span>메모 <small>회원에게 보임</small></span><input name="note" maxlength="120" placeholder="예: 앞 타이어 2개 교체, 공기압 점검"></label>
          <div class="grid2"><label class="f"><span>주행거리 <small>km · 위치 교환 계산</small></span><input name="km" inputmode="numeric" maxlength="7" placeholder="${(m.odo?.[c.id]?.km && num(m.odo[c.id].km)) || ''}"></label><label class="f"><span>배터리 SOH <small>진단 시 %</small></span><input name="soh" inputmode="numeric" maxlength="3"></label></div>
          <label class="f"><span>다음 예정일 <small>비우면 테슬라 주기로 자동</small></span><input type="date" name="due"></label>
          <button class="btn btn--main btn--block">케어 기록 저장</button></form>`)}
      <h2 class="ops-h">관리 기록</h2>
      ${recs.length ? html`<ul class="list">${recs.slice(0, 20).map(r => html`<li><div class="row"><span class="row__m"><b>${r.title || CARE[r.kind] || '관리'}</b><small class="muted">${r.date}${r.soh ? ` · SOH ${r.soh}%` : ''}${r.note ? ` · ${r.note}` : ''}</small></span></div></li>`)}</ul>` : html`<p class="muted small">기록이 없습니다.</p>`}
    </section>`);
    box.onsubmit = async e => {
      const f = e.target.closest('[data-care]'); if (!f) return; e.preventDefault();
      const cid = f.dataset.care, c = m.cars.find(x => x.id === cid), o = Object.fromEntries(new FormData(f)), soh = +o.soh || 0;
      if (!o.date) return toast('날짜를 넣어 주세요', 'bad');
      if (soh && (soh < 50 || soh > 100)) return toast('SOH를 확인해 주세요', 'bad');
      const kmv = Math.round(+String(o.km || '').replace(/\D/g, '')) || 0;
      const r = { carId: cid, kind: o.kind, date: o.date, ...(o.note ? { note: o.note.trim() } : {}), ...(soh ? { soh } : {}), ...(kmv ? { km: kmv } : {}) };
      const nm = NEXT_M[o.kind], t = CARE[nm?.t || o.kind], due = o.due || (nm ? addMonths(o.date, nm.m) : ''), patch = {};
      if (due) patch.next = [...(c.next || []).filter(n => n.t !== t), { t, due, from: o.date }];
      if (o.kind === 'battery' && soh) patch.battery = { soh, at: o.date, method: '' };
      await busy(f.querySelector('button'), '저장 중', async () => {
        try {
          await save(`members/${m.id}/care`, null, r);
          if (Object.keys(patch).length) await save('members', m.id, { cars: m.cars.map(x => x.id === cid ? { ...x, ...patch } : x) });
          toast('기록했습니다'); await redraw();
        } catch (x) { toast(api.errText(x), 'bad'); }
      });
    };
  }

  /* 지인 소개(v4.35): 소개받은 분 한 줄 = 이름·단계·보상. 누르면 그 문의로(보상 지급 버튼은 문의 상세에 있음) */
  const PILL = { buy: 'tag--gold', visit: '', ask: 'tag--gray' };
  const personRow = p => html`<li><a class="row" href="#/talk/l/${p.leads[0].id}" data-close><span class="row__m"><b>${p.name || '이름 없음'} <span class="tag ${PILL[p.stage]}">${STAGE[p.stage]}</span>${p.paid ? html` <span class="tag tag--line">보상 지급</span>` : ''}</b><small class="muted">${[String(p.leads.find(l => l.vehicleName)?.vehicleName || '').replace(/\s*\(.*\)$/, ''), ago(p.at)].filter(Boolean).join(' · ')}</small></span>${ic('chev')}</a></li>`;
  const stageSum = g => ['buy', 'visit', 'ask'].map(k => [k, g.people.filter(p => p.stage === k).length]).filter(x => x[1]).map(([k, n]) => `${STAGE[k]} ${n}`).join(' · ');
  // 회원 상세: 한 줄 요약만(화면을 늘리지 않음) → 누르면 소개받은 분 시트
  const referBlock = g => g ? html`<ul class="list"><li><button class="row" type="button" data-refm="${g.code}"><span class="row__m"><b>지인 소개 ${g.n}명</b><small class="muted">${stageSum(g)}${g.paid ? ` · 보상 지급 ${g.paid}` : ''}</small></span>${ic('chev')}</button></li></ul>` : '';
  const peopleSheet = g => sheet(html`<h2>${g.member?.name || `코드 ${g.code}`} · 지인 소개 ${g.n}명</h2><p class="muted">${stageSum(g)}. 이름을 누르면 문의로 가서 보상 지급을 남길 수 있어요.</p><ul class="list">${g.people.map(personRow)}</ul>`);
  // 전체: 소개한 회원 한 줄씩(한 화면에 보이게). 누르면 그 회원이 소개한 분
  function referSheet() {
    const G = referrals(L, M), sum = k => G.reduce((n, g) => n + g[k], 0);
    sheet(html`<h2>지인 소개 ${sum('n')}명</h2><p class="muted">구매 ${sum('bought')}명 · 보상 지급 ${sum('paid')}명<br>구매 = 계약·완료된 문의 또는 구매 인증 회원이 된 분</p>
      ${G.length ? html`<ul class="list">${G.map(g => html`<li><button class="row" type="button" data-refm="${g.code}"><span class="av">${(g.member?.name || '?')[0]}</span><span class="row__m"><b>${g.member?.name || `코드 ${g.code}`}${g.bought ? html` <span class="tag tag--gold">구매 ${g.bought}</span>` : ''}</b><small class="muted">소개 ${g.n}명 · ${stageSum(g)}</small></span>${ic('chev')}</button></li>`)}</ul>`
        : html`<p class="muted small">${cfg().referOn ? '아직 소개로 들어온 문의가 없습니다.' : '지인 소개가 꺼져 있습니다. 회원 혜택 설정에서 켜면 회원 BENEFITS에 소개 링크가 보입니다.'}</p>`}`);
  }
  // 시트 안의 버튼도 잡도록 문서에서 듣는다(시트는 body에 붙는다)
  if (refmH) document.removeEventListener('click', refmH);
  refmH = e => { const c = e.target.closest?.('[data-refm]')?.dataset.refm; if (!c) return; e.target.closest('dialog')?.close(); const g = referrals(L, M).find(x => x.code === c); if (g) peopleSheet(g); };
  document.addEventListener('click', refmH);

  /* 구매 고객 초대: 차량 → 이름·번호(판매 기록에서 채움) → 문자 앱으로 링크 보내기 */
  function invite(vid = '') {
    const b = buyer(vid);
    const s = sheet(html`<h2>구매 고객 초대</h2><p class="muted">고객이 받은 링크에서 이 번호로 휴대전화 인증하면 바로 회원이 됩니다. 14일 동안, 한 번만 쓸 수 있습니다.</p>
      <form class="inv"><label class="f"><span>구매 차량</span>${carSel(vid)}</label>
        <div class="grid2"><label class="f"><span>구매자 이름</span><input name="name" maxlength="40" value="${b.name || ''}" required></label><label class="f"><span>휴대전화</span><input name="phone" type="tel" inputmode="numeric" maxlength="13" value="${telFmt(b.phone)}" placeholder="010-0000-0000" required></label></div>
        <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main">초대 문자 보내기</button></div></form>`);
    const f = $('form', s);
    f.vid.onchange = () => { const x = buyer(f.vid.value); if (x.name && !f.name.value) f.name.value = x.name; if (x.phone && !f.phone.value) f.phone.value = telFmt(x.phone); };
    f.onsubmit = async e => {
      e.preventDefault(); const name = f.name.value.trim(), ph = digits(f.phone.value);
      if (!f.vid.value) return toast('차량을 골라 주세요', 'bad');
      if (!name) return toast('이름을 넣어 주세요', 'bad');
      if (!/^01\d{8,9}$/.test(ph)) return toast('휴대전화 번호를 확인해 주세요', 'bad');
      await busy(f.querySelector('.btn--main'), '만드는 중', async () => {
        try {
          const car = await snap(f.vid.value), t = uid(24), cu = C.find(c => digits(c.phone) === ph);
          const d = { name, phone: ph, cars: [car], memberNo: nextNo(), refCode: refCode(), used: false, exp: new Date(Date.now() + 14 * 864e5) }; if (cu) d.customerId = cu.id;
          await save('memberInvites', t, d);
          s.close(); location.href = smsHref(ph, inviteSms(name, t)); toast('초대를 만들었습니다. 문자 앱에서 보내 주세요'); redraw();
        } catch (x) { toast(api.errText(x), 'bad'); }
      });
    };
  }

  /* 개발자·직원 ID: 업무앱에서 ID·비밀번호를 만들면 직원 전용 주소(club/#id)에서 바로 쓴다(고객 로그인 화면에는 링크 없음, v4.38)(DEV- 번호, 회원 번호를 쓰지 않음).
     계정은 이 탭의 별도 로그인 앱에서 만들고 곧바로 로그아웃한다(대표 로그인은 그대로). 비밀번호는 어디에도 저장하지 않는다 */
  const pwGen = api.pwGen;
  // 계정만 만들어지고 회원 정보 저장이 실패했던 ID(목록에 없음)는 같은 비밀번호면 그 계정을 이어 쓴다
  const makeAccount = (id, pw) => api.createIdAccount(id, pw, !M.some(m => m.loginId === id));
  const idErr = x => x?.code === 'auth/email-already-in-use' ? '이미 있는 ID입니다. 다른 ID를 넣거나, 처음 만들 때 쓴 비밀번호를 넣어 주세요.'
    : ['auth/operation-not-allowed', 'auth/admin-restricted-operation'].includes(x?.code) ? 'Firebase 콘솔에서 이메일/비밀번호 로그인과 가입 허용을 켜야 합니다.'
    : x?.code === 'auth/weak-password' ? '비밀번호는 8자 이상으로 넣어 주세요.' : api.errText(x);
  function staff() {
    const all = V.filter(v => !v.isTest && !v.deletedAt), ids = M.filter(m => m.loginId);
    const s = sheet(html`<h2>개발자·직원 ID 발급</h2><p class="muted">고객 화면에는 ID 로그인이 보이지 않아요. 아래 안내 문자에 담긴 직원 전용 주소(${SITE}club/#id)로 들어갑니다.</p>
      <form><div class="grid2"><label class="f"><span>이름</span><input name="name" maxlength="40" value="${ctx.me?.owner ? '대표' : '개발자'}" required></label><label class="f"><span>ID <small>영문 소문자·숫자 4~20자</small></span><input name="id" maxlength="20" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="예: dev01" required></label></div>
        <div class="grid2"><label class="f"><span>비밀번호 <small>8자 이상</small></span><input name="pw" maxlength="40" value="${pwGen()}" autocomplete="off" required></label><label class="f"><span>확인용 차량</span><select name="vid" required>${all.map((v, i) => html`<option value="${v.id}" ${i === 0 ? 'selected' : ''}>${fullName(v)}${v.stockNo ? ` · ${v.stockNo}` : ''}</option>`)}</select></label></div>
        <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main">ID 만들기</button></div></form>
      ${ids.length ? html`<h3 class="ops-h">발급한 ID ${ids.length}</h3><ul class="list">${ids.map(m => html`<li><div class="row"><span class="row__m"><b>${m.loginId}</b><small class="muted">${m.name} · ${m.memberNo || ''}</small></span><button class="btn btn--sm" type="button" data-stop="${m.id}">사용 중지</button></div></li>`)}</ul>` : ''}`);
    const f = $('form', s);
    s.addEventListener('click', async ev => {
      const b = ev.target.closest('[data-stop]'); if (!b) return;
      const m = M.find(x => x.id === b.dataset.stop); if (!m || !confirm(`${m.loginId} ID를 사용 중지할까요? 이 ID로는 MY TESLA가 열리지 않습니다.`)) return;
      try { await remove('members', m.id); s.close(); toast('사용을 중지했습니다'); redraw(); } catch (x) { toast(api.errText(x), 'bad'); }
    });
    f.onsubmit = async e => {
      e.preventDefault(); const name = f.name.value.trim(), id = f.id.value.trim().toLowerCase(), pw = f.pw.value;
      if (!name) return toast('이름을 넣어 주세요', 'bad');
      if (!M2.ID_RE.test(id)) return toast('ID는 영문 소문자로 시작하는 4~20자(영문·숫자)로 넣어 주세요', 'bad');
      if (pw.length < 8) return toast('비밀번호는 8자 이상으로 넣어 주세요', 'bad');
      if (!f.vid.value) return toast('차량을 골라 주세요', 'bad');
      await busy(f.querySelector('.btn--main'), '만드는 중', async () => {
        try {
          const car = await snap(f.vid.value), u = await makeAccount(id, pw);
          await save('members', u, { name, phone: '', note: '', loginId: id, email: M2.idEmail(id), status: 'verified', cars: [car], memberNo: `DEV-${uid(4).toUpperCase()}`, refCode: refCode(), verifiedAt: Date.now(), verifiedBy: api.currentUser()?.email || '' });
          s.close(); redraw();
          const text = `[PARTNERS] MEMBERS 직원·개발자 ID\nID: ${id}\n비밀번호: ${pw}\n${SITE}club/#id`;
          const r = sheet(html`<h2>ID를 만들었습니다</h2><p class="muted">이 창을 닫으면 비밀번호를 다시 볼 수 없습니다. 지금 복사해 두세요.</p>
            <ul class="list"><li><div class="row"><span class="row__m"><small class="muted">ID</small><b>${id}</b></span></div></li><li><div class="row"><span class="row__m"><small class="muted">비밀번호</small><b>${pw}</b></span></div></li></ul>
            <div class="sheet__btns"><button class="btn" type="button" data-close>닫기</button><button class="btn btn--main" type="button" data-cp>ID·비밀번호 복사</button></div>`);
          r.addEventListener('click', async ev => { if (ev.target.closest('[data-cp]')) { await copyText(text); toast('복사했습니다'); } });
        } catch (x) { console.error(x); toast(idErr(x), 'bad'); }
      });
    };
  }

  /* 인증 대기 승인: 연락처가 같은 고객의 판매 차량을 먼저 고른다 */
  function approve(m) {
    const cu = C.find(c => digits(c.phone) && digits(c.phone) === digits(m.phone)), guess = cu && F.find(f => f.customerId === cu.id)?.id || '';
    const s = sheet(html`<h2>${m.name} 승인</h2><p class="muted">${telFmt(m.phone)}${m.note ? ` · ${m.note}` : ''}. 판매 기록과 이름·번호가 맞는지 확인하세요.</p>
      <form><label class="f"><span>구매 차량</span>${carSel(guess, true)}</label><div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main">승인</button></div></form>`);
    const f = $('form', s);
    f.onsubmit = async e => {
      e.preventDefault(); if (!f.vid.value) return toast('차량을 골라 주세요', 'bad');
      await busy(f.querySelector('.btn--main'), '저장 중', async () => {
        try {
          const car = await snap(f.vid.value), patch = { cars: [...(m.cars || []).filter(c => c.id !== car.id), car], status: 'verified', verifiedAt: Date.now(), verifiedBy: api.currentUser()?.email || '' };
          if (!m.memberNo) patch.memberNo = nextNo(); if (!m.refCode) patch.refCode = refCode(); if (cu) patch.customerId = cu.id;
          await save('members', m.id, patch); s.close(); toast('승인했습니다'); redraw();
        } catch (x) { toast(api.errText(x), 'bad'); }
      });
    };
  }

  /* 회원 요청: 바로 연락 + 상태 한 번에 */
  function request(r) {
    const m = M.find(x => x.id === r.uid) || {}, ph = m.phone || r.phone, tel = telHref(ph), sms = smsHref(ph);
    const s = sheet(html`<h2>${m.name || r.name || '회원'} · ${KIND[r.kind] || '요청'}</h2><p class="muted">${[r.carName, r.itemName].filter(Boolean).join(' · ')}</p>${r.shopName ? html`<p><b>${r.shopName}</b> · ${when(r)} · ${r.status === 'booked' ? '매장 확정' : r.shopState === 'change' ? `매장 제안: ${r.shopReply}` : '매장 확인 대기'}</p>` : ''}${r.note ? html`<p>${r.note}</p>` : ''}
      <div class="sheet__list">${tel ? html`<a class="btn btn--block" href="${tel}">${ic('phone')} 전화</a>` : ''}${sms ? html`<a class="btn btn--block" href="${sms}">${ic('msg')} 문자</a>` : ''}</div>
      <div class="sheet__btns">${r.status === 'new' ? html`<button class="btn" type="button" data-st="doing">진행 중</button>` : ''}<button class="btn btn--main" type="button" data-st="done">처리 완료</button></div>`);
    s.addEventListener('click', async e => {
      const st = e.target.closest('[data-st]')?.dataset.st; if (!st) return;
      try { await save('memberRequests', r.id, { status: st }); s.close(); toast('바꿨습니다'); redraw(); } catch (x) { toast(api.errText(x), 'bad'); }
    });
  }

  /* 제휴 매장(v4.29): 회원 CARE 예약에서 고르는 매장. 대표는 이름·지역·전화·가능 작업만 넣고, 전용 링크(key)는 저장할 때 자동으로 만든다.
     매장은 문자로 받은 링크를 한 번 열어 '알림 켜기'만 하면 이후 예약이 매장 휴대폰으로 간다(서버 함수 notifyMemberReq·shop). 실제 매장 정보만 넣는다 */
  const shopsAll = () => CAT.filter(c => c.kind === 'shop');
  const shopSub = () => { const l = shopsAll(); return l.length ? `알림 켠 매장 ${l.filter(x => ACC.find(a => a.id === x.id)?.token).length}곳 · 회원 CARE 예약에 보입니다` : '등록하면 회원이 매장·시간을 골라 바로 예약해요'; };
  const shopLink = id => { const k = ACC.find(a => a.id === id)?.key; return k ? `${SITE}shop/?k=${k}` : ''; };
  const shopSms = (sh, link) => `[PARTNERS] ${sh.name} 담당자님, PARTNERS 회원 예약을 받는 전용 링크입니다.\n열어서 '알림 켜기'를 눌러 두시면 새 예약이 휴대폰으로 바로 옵니다.\n${link}`;
  const WORKS = { tire: '타이어 교체·위치 교환', care: '점검·정비' }, WD = '일월화수목금토';
  function shops() {
    const l = shopsAll();
    const s = sheet(html`<h2>제휴 매장</h2><p class="muted">회원이 CARE에서 매장과 시간을 골라 예약합니다. 매장에는 전용 링크를 한 번 보내 주세요.</p>
      ${l.length ? html`<ul class="list">${l.map(x => { const a = ACC.find(y => y.id === x.id); return html`<li><div class="row"><span class="row__m"><b>${x.name} ${x.on ? '' : html`<span class="tag">숨김</span>`}</b><small class="muted">${[x.area, (x.works?.length ? x.works : Object.keys(WORKS)).map(k => ({ tire: '타이어', care: '점검·정비' })[k]).join('·'), a?.token ? '알림 켜짐' : '링크 미확인'].filter(Boolean).join(' · ')}</small></span>
        ${smsHref(x.phone) && shopLink(x.id) ? html`<a class="btn btn--sm" href="${smsHref(x.phone, shopSms(x, shopLink(x.id)))}" aria-label="링크 문자 보내기">${ic('msg')}</a>` : shopLink(x.id) ? html`<button class="btn btn--sm" type="button" data-copy="${shopLink(x.id)}">링크 복사</button>` : ''}<button class="btn btn--sm" type="button" data-shop="${x.id}">수정</button></div></li>`; })}</ul>` : html`<p class="muted small">아직 없습니다. 실제 거래하는 매장만 등록해 주세요.</p>`}
      <div class="sheet__btns"><button class="btn" type="button" data-close>닫기</button><button class="btn btn--main" type="button" data-shop="">매장 추가</button></div>`);
    s.addEventListener('click', e => { const cp = e.target.closest('[data-copy]'); if (cp) return copyText(cp.dataset.copy).then(() => toast('링크를 복사했습니다'));
      const b = e.target.closest('[data-shop]'); if (b) { s.close(); shopEdit(shopsAll().find(x => x.id === b.dataset.shop)); } });
  }
  function shopEdit(x = {}) {
    const w = x.works?.length ? x.works : Object.keys(WORKS), cl = new Set((x.closed || []).map(Number));
    const hrs = Array.from({ length: 15 }, (_, i) => `${String(i + 7).padStart(2, '0')}:00`), sel = (n, v) => html`<select name="${n}">${hrs.map(h => html`<option ${h === v ? 'selected' : ''}>${h}</option>`)}</select>`;
    const s = sheet(html`<h2>${x.id ? '매장 수정' : '매장 추가'}</h2>
      <form><label class="f"><span>매장 이름</span><input name="name" maxlength="40" required value="${x.name || ''}"></label>
        <div class="grid2"><label class="f"><span>지역</span><input name="area" maxlength="30" value="${x.area || ''}" placeholder="예: 성남 분당"></label><label class="f"><span>휴대폰 (예약 알림)</span><input name="phone" type="tel" inputmode="tel" maxlength="13" value="${telFmt(x.phone)}" placeholder="010-0000-0000"></label></div>
        <p class="f"><span>가능한 작업</span></p><div class="ckg ckg--2">${Object.entries(WORKS).map(([k, t]) => html`<label><input type="checkbox" name="w_${k}" ${w.includes(k) ? 'checked' : ''}><span>${t}</span></label>`)}</div>
        <p class="f"><span>쉬는 요일</span></p><div class="ckg ckg--7">${[...WD].map((d, i) => html`<label><input type="checkbox" name="c_${i}" ${cl.has(i) ? 'checked' : ''}><span>${d}</span></label>`)}</div>
        <div class="grid2"><label class="f"><span>예약 시작</span>${sel('from', x.from || '10:00')}</label><label class="f"><span>예약 마감</span>${sel('to', x.to || '18:00')}</label></div>
        <label class="sw"><input type="checkbox" name="on" ${x.id ? (x.on ? 'checked' : '') : 'checked'}><span><b>회원에게 보이기</b><small class="muted">끄면 예약 목록에서 빠집니다</small></span></label>
        <div class="sheet__btns">${x.id ? html`<button class="btn btn--bad" type="button" data-del>삭제</button>` : html`<button class="btn" type="button" data-close>취소</button>`}<button class="btn btn--main">저장</button></div></form>`);
    const f = $('form', s);
    $('[data-del]', s)?.addEventListener('click', async () => {
      try { await remove('memberCatalog', x.id); await remove('shopAccess', x.id).catch(() => {}); s.close(); toast('지웠습니다'); await redraw(); shops(); } catch (e) { toast(api.errText(e), 'bad'); }
    });
    f.onsubmit = async e => {
      e.preventDefault();
      const works = Object.keys(WORKS).filter(k => f[`w_${k}`].checked), closed = [...WD].map((_, i) => i).filter(i => f[`c_${i}`].checked), ph = digits(f.phone.value);
      if (!works.length) return toast('가능한 작업을 하나 이상 골라 주세요', 'bad');
      if (ph && !/^01\d{8,9}$/.test(ph)) return toast('휴대폰 번호를 확인해 주세요', 'bad');
      if (f.from.value >= f.to.value) return toast('예약 시간을 확인해 주세요', 'bad');
      try {
        const id = await save('memberCatalog', x.id || null, { kind: 'shop', name: f.name.value.trim(), area: f.area.value.trim(), phone: ph, works, closed, from: f.from.value, to: f.to.value, on: f.on.checked });
        if (!ACC.find(a => a.id === id)?.key) await save('shopAccess', id, { key: uid(24) });
        s.close(); toast('저장했습니다'); await redraw(); shops();
      } catch (x2) { toast(api.errText(x2), 'bad'); }
    };
  }
  const when = r => r.date ? `${Number(r.date.slice(5, 7))}/${Number(r.date.slice(8))}(${WD[new Date(r.date + 'T00:00:00Z').getUTCDay()]}) ${r.time || ''}` : '';

  /* 혜택 설정: 회원 BENEFITS에 그대로 보인다. 확정된 조건만 */
  function benefits() {
    const c = cfg();
    const s = sheet(html`<h2>회원 혜택 설정</h2><p class="muted">회원 화면에 그대로 보입니다. 확정된 조건만 넣어 주세요.</p>
      <form><label class="f"><span>내 차 매입 우대 <small>비우면 안 보임</small></span><input name="sellText" maxlength="80" value="${c.sellText || ''}" placeholder="예: 회원 차량 매입 시 시세보다 50만원 더"></label>
        <label class="sw"><input type="checkbox" name="referOn" ${c.referOn ? 'checked' : ''}><span><b>지인 소개 켜기</b><small class="muted">회원에게 소개 링크가 보입니다</small></span></label>
        <label class="f"><span>지인 소개 보상</span><input name="referText" maxlength="120" value="${c.referText || ''}" placeholder="예: 소개한 분이 계약하면 30만원 상품권"></label>
        <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main">저장</button></div></form>`);
    const f = $('form', s);
    f.onsubmit = async e => {
      e.preventDefault();
      try { await save('memberCatalog', 'config', { ...c, sellText: f.sellText.value.trim(), referOn: f.referOn.checked, referText: f.referText.value.trim() }); s.close(); toast('저장했습니다'); redraw(); }
      catch (x) { toast(api.errText(x), 'bad'); }
    };
  }

  /* 업무앱 직원(v4.64, 대표만): 고객 MEMBERS와 같은 계정(구글·카카오·휴대폰)을 골라 업무앱 권한을 켜고 끈다.
     권한 = users/{uid} role admin + active(보안 규칙이 대표만 허용, 대표 계정·자기 자신은 못 바꿈). 비밀번호·UID 복사가 필요 없다 */
  async function crew() {
    let U = []; try { U = await api.listUsers(); } catch (x) { return toast(api.errText(x), 'bad'); }
    const me = api.currentUser()?.uid, on = new Map(U.filter(u => u.role === 'admin').map(u => [u.id, u]));
    const who = m => m.name || telFmt(m.phone) || m.email || '회원';
    const how = u => u.loginId ? `ID ${u.loginId}` : M.find(x => x.id === u.id) ? viaOf(M.find(x => x.id === u.id)) : '이메일';
    const rows = U.filter(u => u.role === 'admin' && u.owner !== true && u.id !== me);
    const cand = M.filter(m => !m.loginId && !m.isTest && !on.get(m.id)?.active).sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
    const d = sheet(html`<h2>직원 관리</h2><p class="muted">직원을 누르면 볼 수 있는 메뉴를 켜고 끕니다.</p>
      ${rows.length ? html`<ul class="list">${rows.map(u => html`<li><button type="button" class="row" data-crew-open="${u.id}"><span class="row__m"><b>${u.name || '이름 없음'}</b><small class="muted">${[api.roleOf(u), how(u), u.active ? '사용 중' : '중지'].join(' · ')}</small></span>${ic('chev')}</button></li>`)}</ul>` : html`<p class="muted small">아직 직원이 없습니다.</p>`}
      <div class="sheet__btns"><button class="btn" type="button" data-crew-mem>회원에서 지정</button><button class="btn btn--main" type="button" data-crew-new>새 직원 ID</button></div>
      <button class="btn btn--text" type="button" data-staff>MEMBERS 화면 확인용 ID(개발자용)</button>`);
    d.addEventListener('click', e => {
      const o = e.target.closest('[data-crew-open]'); if (o) { d.close(); return crewOne(U.find(u => u.id === o.dataset.crewOpen)); }
      if (e.target.closest('[data-crew-new]')) { d.close(); return crewNew(U); }
      if (e.target.closest('[data-staff]')) { d.close(); return staff(); }
      if (!e.target.closest('[data-crew-mem]')) return;
      d.close();
      const p = sheet(html`<h2>회원에서 지정</h2><p class="muted">직원이 먼저 고객 화면 MEMBERS에 가입하면 아래에 보여요. 지정하면 업무앱에서 같은 방법(구글·카카오 등)으로 로그인해요.</p>
        ${cand.length ? html`<ul class="list">${cand.slice(0, 50).map(m => html`<li><div class="row"><span class="row__m"><b>${who(m)}</b><small class="muted">${[viaOf(m), m.status === 'verified' ? '오너' : '일반', ago(m.createdAt)].filter(Boolean).join(' · ')}</small></span><button class="btn btn--sm" type="button" data-crew-set="${m.id}">직원으로</button></div></li>`)}</ul>` : html`<p class="muted small">지정할 회원이 없습니다.</p>`}`);
      p.addEventListener('click', async ev => {
        const b = ev.target.closest('[data-crew-set]'); if (!b) return; const m = M.find(x => x.id === b.dataset.crewSet);
        if (!confirm(`${who(m)}을(를) 직원으로 지정할까요? 처음에는 매물관리·상담문의만 보입니다.`)) return;
        await busy(b, '저장 중', async () => { try { await api.setStaff(m.id, true, m.name || ''); toast('직원으로 지정했어요'); p.close(); crew(); } catch (x) { toast(api.errText(x), 'bad'); } });
      });
    });
  }
  /* 직원 한 명: 구분·메뉴 권한·사용 중지(v4.100). 바꾸면 바로 저장 */
  function crewOne(u) {
    const P = api.permOf(u), staffK = u.kind === 'staff';
    const d = sheet(html`<h2>${u.name || '직원'}</h2><p class="muted">${api.roleOf(u)}${u.loginId ? ` · ID ${u.loginId}` : ''} · ${u.active ? '사용 중' : '중지'}</p>
      ${staffK ? html`<div class="perm">${api.PERMS.map(([k, t, x]) => html`<label class="sw"><span><b>${t}</b><small class="muted">${x}</small></span><input type="checkbox" data-perm="${k}" ${P[k] ? 'checked' : ''}></label>`)}
        <p class="muted small">매출·대표 채팅·직원 관리는 대표 전용이에요.</p></div>`
        : html`<p class="muted small">개발자 계정이에요${api.DEV_FULL ? '. 개발 기간에는 대표와 같은 권한입니다' : ''}. 메뉴를 고르려면 직원으로 바꿔 주세요.</p>`}
      <div class="sheet__btns"><button class="btn" type="button" data-kind>${staffK ? '개발자로 바꾸기' : '직원으로 바꾸기'}</button><button class="btn ${u.active ? '' : 'btn--main'}" type="button" data-act>${u.active ? '사용 중지' : '다시 사용'}</button></div>`);
    d.addEventListener('change', async e => {
      const c = e.target.closest('[data-perm]'); if (!c) return; const next = { ...api.permOf(u), [c.dataset.perm]: c.checked };
      try { await api.saveStaff(u.id, { perm: next }); u.perm = next; toast(c.checked ? '켰어요' : '껐어요'); } catch (x) { c.checked = !c.checked; toast(api.errText(x), 'bad'); }
    });
    d.addEventListener('click', async e => {
      const k = e.target.closest('[data-kind]'), a = e.target.closest('[data-act]'); if (!k && !a) return;
      if (a && u.active && !confirm('이 직원의 업무앱 권한을 중지할까요?')) return;
      if (k && staffK && !confirm(api.DEV_FULL ? '개발자는 개발 기간에 매출·대표 채팅까지 대표와 같은 권한을 받아요. 바꿀까요?' : '개발자로 바꿀까요?')) return;
      const patch = a ? { active: !u.active } : staffK ? { kind: 'dev' } : { kind: 'staff', perm: api.permOf(u) };
      await busy(k || a, '저장 중', async () => { try { await api.saveStaff(u.id, patch); Object.assign(u, patch); toast('저장했어요'); d.close(); crewOne(u); } catch (x) { toast(api.errText(x), 'bad'); } });
    });
  }
  /* 새 직원 ID: 업무앱·PC 관리자 로그인용(v4.100). 비밀번호는 저장하지 않고 이 창에서만 보여 준다 */
  function crewNew(U) {
    const s = sheet(html`<h2>새 직원 ID</h2><p class="muted">업무앱 로그인 화면의 '이메일로 로그인' 칸에 ID를 그대로 넣으면 돼요. 처음에는 매물관리·상담문의만 보여요.</p>
      <form><div class="grid2"><label class="f"><span>이름</span><input name="name" maxlength="20" required></label><label class="f"><span>ID <small>영문 소문자·숫자 4~20자</small></span><input name="id" maxlength="20" autocapitalize="none" autocorrect="off" spellcheck="false" placeholder="예: staff01" required></label></div>
        <label class="f"><span>비밀번호 <small>8자 이상</small></span><input name="pw" maxlength="40" value="${api.pwGen()}" autocomplete="off" required></label>
        <div class="sheet__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main">ID 만들기</button></div></form>`);
    const f = $('form', s);
    f.onsubmit = async e => {
      e.preventDefault(); const name = f.name.value.trim(), id = f.id.value.trim().toLowerCase(), pw = f.pw.value;
      if (!api.ID_RE.test(id)) return toast('ID는 영문 소문자로 시작하는 4~20자(영문·숫자)로 넣어 주세요', 'bad');
      if (U.some(u => u.loginId === id)) return toast('이미 있는 ID입니다', 'bad');
      if (pw.length < 8) return toast('비밀번호는 8자 이상으로 넣어 주세요', 'bad');
      await busy(f.querySelector('.btn--main'), '만드는 중', async () => {
        try {
          const u = await api.createIdAccount(id, pw); await api.setStaff(u, true, name, { loginId: id }); s.close();
          const text = `[PARTNERS] 업무앱 직원 ID\n${name}님\nID: ${id}\n비밀번호: ${pw}\n${SITE}biz/\n(이메일로 로그인 칸에 ID를 그대로 넣어 주세요)`;
          const r = sheet(html`<h2>직원 ID를 만들었어요</h2><p class="muted">이 창을 닫으면 비밀번호를 다시 볼 수 없어요. 지금 복사해서 보내 주세요.</p>
            <ul class="list"><li><div class="row"><span class="row__m"><small class="muted">ID</small><b>${id}</b></span></div></li><li><div class="row"><span class="row__m"><small class="muted">비밀번호</small><b>${pw}</b></span></div></li></ul>
            <div class="sheet__btns"><button class="btn" type="button" data-close>닫기</button><button class="btn btn--main" type="button" data-cp>ID·비밀번호 복사</button></div>`);
          r.addEventListener('click', async ev => { if (ev.target.closest('[data-cp]')) { await copyText(text); toast('복사했습니다'); } });
        } catch (x) { console.error(x); toast(api.idErr(x), 'bad'); }
      });
    };
  }

  box.addEventListener('click', e => {
    const t = e.target;
    const sw = t.closest('[data-sw]'); if (sw) return void swLog(sw);
    if (t.closest('[data-inv]')) return invite();
    if (t.closest('[data-crew]')) return crew();
    if (t.closest('[data-staff]')) return staff();
    if (t.closest('[data-ben]')) return benefits();
    if (t.closest('[data-refer]')) return referSheet();
    if (t.closest('[data-shops]')) return shops();
    const ok = t.closest('[data-ok]')?.dataset.ok; if (ok) return approve(M.find(m => m.id === ok));
    const rq = t.closest('[data-req]')?.dataset.req; if (rq) return request(R.find(r => r.id === rq));
  });
  draw();
}
