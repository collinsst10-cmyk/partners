// 희망 매물 ↔ 판매 중 차량 자동 매칭(v4.6). 고객이 남긴 조건(모델·등급·예산·연식·주행거리)과 공개 판매 중 차량을 비교한다.
// 안내 문자는 대표 휴대폰 문자 앱에 내용을 채워 연다(자동 발송 아님). 보낸 차량은 leads.matched 에 남겨 같은 안내를 다시 띄우지 않는다
import { fullName } from '../../js/core/model.js';
import { num, html, telHref, toast } from '../../js/core/util.js';
import { smsHref } from '../../js/core/chat.js';
import { updateLead } from '../../admin/js/data.js';
import * as api from '../../admin/js/api.js';
import { ic } from './ui.js';

const OPEN = ['new', 'talk', 'match'];
const n = s => +String(s || '').replace(/[^\d]/g, '') || 0;
// '5,000만원 이하' → 5000, '1억원 이하' → 10000, '상관없음'·빈 값 → 0(조건 없음)
export const budgetOf = s => /억/.test(s || '') ? n(s) * 1e4 : n(s);
export const wantOpen = l => l.type === 'want' && OPEN.includes(l.status) && !l.isTest;
const onSale = v => !v.isTest && !v.deletedAt && v.status === 'available' && v.published === true;
export function fits(l, v) {
  const d = l.detail || {};
  if (!onSale(v)) return false;
  if (d.model && d.model !== v.model) return false;
  if (d.trim && v.trim && d.trim !== v.trim) return false;
  const b = budgetOf(d.budget); if (b && !(v.price > 0 && v.price <= b)) return false;
  const y = n(d.year); if (y && !(+v.year >= y)) return false;
  const k = /만 ?km/.test(d.km || '') ? n(d.km) * 1e4 : 0; if (k && !(v.km >= 0 && v.km <= k)) return false;
  return true;
}
export const carsFor = (l, vs) => wantOpen(l) ? vs.filter(v => fits(l, v)) : [];
export const leadsFor = (v, leads) => leads.filter(l => wantOpen(l) && fits(l, v));
export const sent = (l, v) => (l.matched || []).includes(v.id);
// 아직 안내하지 않은 (고객, 차량) 짝
export const pending = (leads, vs) => leads.filter(wantOpen).flatMap(l => vs.filter(v => fits(l, v) && !sent(l, v)).map(v => ({ l, v })));
export const want = l => { const d = l.detail || {}; return [d.model, d.trim, d.budget, d.year, d.km].filter(x => x && x !== '상관없음').join(' · ') || '조건 없음'; };
const carUrl = id => new URL(`../car/?id=${encodeURIComponent(id)}`, location.href).href;
export const smsText = (l, v) => [`[PARTNERS] ${l.name ? `${l.name}님, ` : ''}찾으시던 조건에 맞는 테슬라가 들어왔어요.`,
  [fullName(v), v.year && `${v.year}년식`, v.km >= 0 && v.km != null && `${num(v.km)}km`, v.price > 0 && `${num(v.price)}만원`].filter(Boolean).join(' · '),
  carUrl(v.id), '궁금한 점은 이 번호로 편하게 연락 주세요.'].join('\n');

// 목록 한 줄: 왼쪽은 고객(차량 화면) 또는 차량(문의 화면), 오른쪽 문자 버튼. 보낸 짝은 '안내함'
export const rows = (pairs, by) => html`<ul class="list mt">${pairs.map(({ l, v }) => { const done = sent(l, v), sms = smsHref(l.phone, smsText(l, v));
  return html`<li class="lrow"><a class="row" href="${by === 'car' ? `#/talk/l/${l.id}` : `#/car/${v.id}`}"><span class="row__m"><b>${by === 'car' ? l.name || '고객' : fullName(v)}${done ? html` <span class="tag tag--gray">안내함</span>` : ''}</b><small class="muted">${by === 'car' ? want(l) : [v.year && `${v.year}년식`, v.km != null && `${num(v.km)}km`, v.price > 0 && `${num(v.price)}만원`].filter(Boolean).join(' · ')}</small></span></a>
    ${by === 'car' && telHref(l.phone) ? html`<a class="rbtn" href="${telHref(l.phone)}" aria-label="전화">${ic('call')}</a>` : ''}${sms ? html`<a class="rbtn ${done ? '' : 'rbtn--main'}" href="${sms}" data-ms="${l.id}|${v.id}" aria-label="안내 문자">${ic('sms')}</a>` : ''}</li>`; })}</ul>`;
// 문자 버튼을 누르면 문자 앱이 열리고, 그 고객 문의는 '매물 안내'로 바뀌며 기록이 남는다(대표가 따로 누를 일 없음)
export function bind(box, pairs, after) {
  box.addEventListener('click', async e => {
    const a = e.target.closest('[data-ms]'); if (!a) return;
    const [lid, vid] = a.dataset.ms.split('|'), p = pairs().find(x => x.l.id === lid && x.v.id === vid); if (!p || sent(p.l, p.v)) return;
    const patch = { matched: [...(p.l.matched || []), vid].slice(-30) }; if (['new', 'talk'].includes(p.l.status)) patch.status = 'match';
    try { await updateLead(lid, patch, `매물 안내 문자: ${fullName(p.v)}`); Object.assign(p.l, patch); after?.(); } catch (err) { toast(api.errText(err), 'bad'); }
  });
}
