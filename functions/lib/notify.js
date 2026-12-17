// 고객 알림(입고·가격 인하)과 업무앱 푸시 알림. 서버에서만 보낸다.
// 문자·알림톡은 솔라피(SOLAPI) API. 키는 Secret Manager(notify-solapi-key, JSON {key, secret})에만 둔다.
// 설정 appSettings/notify: on(발송 켜기), from(등록된 발신번호), pfId·tpl(알림톡 채널·템플릿, 없으면 문자)
// 발송 기록 notifyLogs(관리자 읽기 전용): 꺼져 있거나 키가 없으면 status 'skipped'로 남겨 무엇이 나갈 뻔했는지 보이게 한다
import { createHmac, randomBytes } from 'node:crypto';
import { listed } from './share.js';

export const PHONE_RE = /^01[0-9]{8,9}$/;
const num = n => Math.round(n).toLocaleString('ko-KR');
const carName = v => [v.model, v.trim].filter(Boolean).join(' ');
const DAY = 864e5;

/* ---------- 입고 알림: 희망 매물(leads type want)의 모델과 새로 공개된 차량이 같으면 한 번 보낸다 ---------- */
// 공개 판매 중이 아니던 차가 판매 가능으로 공개될 때만
export const becameListed = (b, a) => !listed(b) && listed(a) && a.status === 'available';
const OPEN = ['new', 'talk', 'match'];
export function stockTargets(v, id, leads, now = Date.now()) {
  return leads.filter(l => l.type === 'want' && OPEN.includes(l.status) && l.consent === true && PHONE_RE.test(l.phone || '')
    && String(l.detail?.model || '') === v.model && !(l.alerted || []).includes(id)
    && now - (l.createdAt?.toMillis?.() ?? l.createdAt ?? 0) < 180 * DAY);
}
// 카카오 알림톡 템플릿(솔라피·카카오에 이 문구 그대로 등록한다). 문자로 대신 보낼 때도 같은 문구를 쓴다
export const TEMPLATES = {
  stock: '[#{브랜드}] 기다리시던 #{모델} 입고 안내\n\n#{차량}\n#{조건}\n\n아래 링크에서 사진과 상태를 확인해 주세요.\n#{링크}\n\n※ 희망 차량 입고 알림을 신청하신 분께 보내는 안내입니다.',
  price: '[#{브랜드}] 관심차량 가격 인하 안내\n\n#{차량}\n#{이전가격} → #{가격}\n\n아래 링크에서 확인해 주세요.\n#{링크}\n\n※ 관심차량 가격 알림을 신청하신 분께 보내는 안내입니다.',
};
export const fill = (kind, vars) => TEMPLATES[kind].replace(/#\{[^}]+\}/g, k => vars[k] ?? '');
export const stockVars = (v, link, brand) => ({ '#{브랜드}': brand, '#{모델}': v.model, '#{차량}': `${carName(v)}${v.year ? ` ${v.year}년식` : ''}`,
  '#{조건}': [v.km >= 0 && `${num(v.km)}km`, v.price > 0 && `${num(v.price)}만원`].filter(Boolean).join(' · ') || '상세 정보는 링크에서 확인', '#{링크}': link });
export const stockText = (v, link, brand) => fill('stock', stockVars(v, link, brand));

/* ---------- 가격 인하 알림: 관심차량에서 신청(priceAlerts). 내려갈 때마다, 희망 가격이 있으면 닿았을 때 ---------- */
export const priceDropped = (b, a) => listed(a) && b.price > 0 && a.price > 0 && a.price < b.price;
const MAX_SENDS = 3;
export function priceTargets(v, subs) {
  return subs.filter(s => s.active !== false && PHONE_RE.test(s.phone || '') && s.consent === true && (s.sent || 0) < MAX_SENDS
    && !(s.lastPrice > 0 && v.price >= s.lastPrice) && !(s.want > 0 && v.price > s.want));
}
export const priceVars = (v, before, link, brand, want) => ({ '#{브랜드}': brand, '#{차량}': carName(v), '#{이전가격}': `${num(before)}만원`,
  '#{가격}': `${num(v.price)}만원${want > 0 && v.price <= want ? '(희망 가격 도달)' : ''}`, '#{링크}': link });
// 고객 푸시(무료): 같은 판정, 연락처 대신 기기 토큰
export const pushPriceTargets = (v, subs) => subs.filter(s => s.kind === 'price' && typeof s.token === 'string' && s.active !== false && (s.sent || 0) < MAX_SENDS
  && !(s.lastPrice > 0 && v.price >= s.lastPrice) && !(s.want > 0 && v.price > s.want));
export const pushStockMsg = (v, link) => ({ title: `${v.model} 입고 안내`, body: `${carName(v)}${v.year ? ` ${v.year}년식` : ''}${v.price > 0 ? ` · ${num(v.price)}만원` : ''}`, link });
export const pushPriceMsg = (v, before, link, want) => ({ title: '관심차량 가격 인하', body: `${carName(v)} ${num(before)}만원 → ${num(v.price)}만원${want > 0 && v.price <= want ? ' (희망 가격 도달)' : ''}`, link });
export const priceText = (v, before, link, brand, want) => fill('price', priceVars(v, before, link, brand, want));

/* ---------- 솔라피 발송 ---------- */
// 인증: HMAC-SHA256(date + salt, secret). 문서: https://developers.solapi.com
export function solapiAuth({ key, secret }, date = new Date().toISOString(), salt = randomBytes(16).toString('hex')) {
  const sig = createHmac('sha256', secret).update(date + salt).digest('hex');
  return `HMAC-SHA256 apiKey=${key}, date=${date}, salt=${salt}, signature=${sig}`;
}
// 알림톡 템플릿이 등록돼 있으면 알림톡(발신번호가 있으면 실패 시 같은 문구를 문자로), 없으면 문자(LMS)
export const canSend = (cfg, kind) => cfg.on === true && (!!(cfg.pfId && cfg.tpl?.[kind]) || /^0\d{8,10}$/.test(cfg.from || ''));
export function solapiMessage(cfg, kind, to, text, vars = {}) {
  const tpl = cfg.pfId && cfg.tpl?.[kind], m = { to, text };
  if (cfg.from) m.from = cfg.from;
  if (tpl) m.kakaoOptions = { pfId: cfg.pfId, templateId: tpl, variables: vars, disableSms: !cfg.from };
  else m.type = 'LMS', m.subject = kind === 'stock' ? '입고 안내' : kind === 'price' ? '가격 인하 안내' : '안내';
  return m;
}
export async function solapiSend(fetch, creds, messages) {
  const r = await fetch('https://api.solapi.com/messages/v4/send-many/detail', {
    method: 'POST', headers: { Authorization: solapiAuth(creds), 'Content-Type': 'application/json' }, body: JSON.stringify({ messages }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(j.errorMessage || `발송 실패(${r.status})`), { code: j.errorCode || String(r.status) });
  return j;
}

/* ---------- 업무앱 푸시: 새 문의·상담 ---------- */
const LEAD = { buy: '구매 상담', sell: '내 차 판매', visit: '방문 예약', want: '희망 매물' };
// 잠금 화면에 보이므로 이름·연락처는 넣지 않는다
export function pushFor(kind, d, id = '') {
  // 차량 상세 '바로구매'(detail.kind '구매 의사')는 '구매 신청'으로 구분한다
  if (kind === 'lead') return { title: `새 ${d.type === 'buy' && d.detail?.kind === '구매 의사' ? '구매 신청' : LEAD[d.type] || '문의'}`, body: [d.vehicleName || d.detail?.model, d.type === 'visit' && [d.detail?.visitDate, d.detail?.visitTime].filter(Boolean).join(' ')].filter(Boolean).join(' · ') || '업무앱에서 확인해 주세요', path: id ? `#/talk/l/${id}` : '#/talk/leads' };
  if (kind === 'consult') return { title: d.topic === 'wish' ? '새 관심차량 문의' : '새 대표 상담', body: d.vehicleName || '고객이 상담을 시작했습니다', path: id ? `#/talk/c/${id}` : '#/talk/c' };
  // 회원 CARE 요청(v4.29): 제휴 매장 예약이면 매장·일정까지
  if (kind === 'mreq') return { title: d.shopId ? `새 매장 예약 · ${d.shopName || '제휴 매장'}` : '새 회원 요청', body: [d.name, d.carName, d.date && d.time && `${d.date.slice(5).replace('-', '/')} ${d.time}`].filter(Boolean).join(' · ') || '업무앱에서 확인해 주세요', path: '#/members' };
  if (kind === 'msg') return { title: '고객 새 메시지', body: d.vehicleName || '상담 대화에 새 글이 있습니다', path: id ? `#/talk/c/${id}` : '#/talk/c' };
  return null;
}
// 업무앱 알림 종류(기기마다 끌 수 있다: pushTokens.off). 대표 상담·관심차량 문의·이어진 메시지는 한 종류
export const PUSH_KINDS = ['consult', 'buy', 'visit', 'sell'];
export const pushKind = (kind, d) => kind === 'consult' || kind === 'msg' ? 'consult' : d.type === 'want' ? 'buy' : d.type;
// 고객이 대표가 읽은(또는 답한) 뒤 처음 보낸 글만 알린다(연달아 보낸 글마다 울리지 않게)
export const freshMsg = (b, a) => !!a && !!b && a.status === 'open' && a.lastFrom === 'c' && a.ownerNew === true && b.ownerNew !== true;
// 고객 답장 알림(v4.46): 고객이 알림을 켠 대화에서, 고객이 읽은 뒤 대표가 처음 보낸 답장만(연달아 보낸 답장마다 울리지 않게)
export const freshReply = (b, a) => !!a && !!b && a.status === 'open' && a.lastFrom === 'o' && a.custNew === true && b.custNew !== true
  && typeof a.pushToken === 'string' && a.pushToken.length >= 20;
export const replyMsg = (d, brand, link) => ({ title: `${brand} 대표 답장`, body: String(d.lastText || '새 답장이 도착했어요').replace(/\s+/g, ' ').slice(0, 80), link });

/* ---------- 회원 관리 일정 알림(무료 푸시): 알림에 동의한 인증 회원의 차량별 다음 예정일(cars[].next.due) 7일 전·하루 전 ---------- */
export const CARE_DAYS = [7, 1];
// 한국 날짜(YYYY-MM-DD) 사이의 일수
const dnum = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY : NaN; };
export const kstDay = (now = Date.now()) => new Date(now + 9 * 36e5).toISOString().slice(0, 10);
// members: [{ id, status, notify, pushToken, cars: [{ name, next: [{ t, due }] }] }] → 회원마다 한 건(같은 날 여러 일정이면 묶는다)
export function careTargets(members, today) {
  const t0 = dnum(today), out = [];
  for (const m of members) {
    if (m.status !== 'verified' || m.notify !== true || typeof m.pushToken !== 'string' || m.pushToken.length < 20) continue;
    const items = [];
    for (const c of m.cars || []) for (const n of c.next || []) {
      const d = dnum(n.due) - t0;
      if (n.t && CARE_DAYS.includes(d)) items.push({ car: c.name || c.model || '', t: n.t, due: n.due, d });
    }
    if (items.length) out.push({ id: m.id, token: m.pushToken, items: items.sort((a, b) => a.d - b.d) });
  }
  return out;
}
// 잠금 화면에 보이므로 차량·항목·날짜만(이름·연락처 없음)
export function careMsg(items, link) {
  const f = items[0], [, mo, da] = f.due.split('-').map(Number);
  return { title: f.d === 1 ? '내일 관리 일정이 있어요' : `관리 일정 ${f.d}일 전이에요`,
    body: `${[f.car, f.t].filter(Boolean).join(' · ')} ${mo}/${da}${items.length > 1 ? ` 외 ${items.length - 1}건` : ''}`, link };
}
