// 지인 소개 성과(v4.35): 회원 소개 링크(?ref=회원 코드)로 들어온 문의를 소개한 회원별로 묶는다.
// 업무앱 회원 관리·회원 상세와 고객 순환 성과판이 같은 숫자를 쓰도록 계산을 여기 한곳에 둔다. 화면·서버 호출 없음(순수 함수).
// 단계: 구매(상담 상태 계약·완료, 또는 소개받은 분이 구매 인증 회원이 됨) > 방문(방문 예약) > 상담. 같은 분(번호)은 한 번만 센다.
const digits = s => String(s || '').replace(/\D/g, '');
const ms = t => t?.toMillis ? t.toMillis() : t?.seconds ? t.seconds * 1000 : +new Date(t || 0) || 0;
export const STAGE = { buy: '구매', visit: '방문', ask: '상담' };
const RANK = { ask: 0, visit: 1, buy: 2 };
export const refOf = l => l?.src?.source === 'referral' && l.src.medium === 'member' && l.src.content ? String(l.src.content) : '';

export function referrals(leads = [], members = []) {
  const owners = new Set(members.filter(m => m.status === 'verified').map(m => digits(m.phone)).filter(Boolean));
  const byCode = new Map(members.filter(m => m.refCode).map(m => [m.refCode, m]));
  const G = new Map();
  for (const l of leads) {
    const code = refOf(l); if (!code || l.isTest) continue;
    const mem = byCode.get(code) || null, ph = digits(l.phone);
    if (mem && ph && ph === digits(mem.phone)) continue; // 본인이 자기 링크로 문의한 것은 소개가 아니다
    const g = G.get(code) || G.set(code, { code, member: mem, people: new Map() }).get(code);
    const key = ph || l.id, stage = ['contract', 'done'].includes(l.status) || (ph && owners.has(ph)) ? 'buy' : l.type === 'visit' ? 'visit' : 'ask';
    const p = g.people.get(key);
    if (!p) g.people.set(key, { name: l.name || '', phone: l.phone || '', stage, paid: l.referPaid || 0, at: ms(l.createdAt), leads: [l] });
    else { p.leads.push(l); if (RANK[stage] > RANK[p.stage]) p.stage = stage; p.paid ||= l.referPaid || 0; p.at = Math.max(p.at, ms(l.createdAt)); p.name ||= l.name || ''; }
  }
  return [...G.values()].map(g => {
    const people = [...g.people.values()].sort((a, b) => RANK[b.stage] - RANK[a.stage] || b.at - a.at);
    return { code: g.code, member: g.member, people, n: people.length, bought: people.filter(p => p.stage === 'buy').length, paid: people.filter(p => p.paid).length, last: Math.max(0, ...people.map(p => p.at)) };
  }).sort((a, b) => b.bought - a.bought || b.n - a.n || b.last - a.last);
}

// 성과판용 합계: 소개한 회원 수, 소개받은 분, 그중 구매, 보상 지급(기간 from 이후 접수만 셀 때 from=ms)
export function referStats(leads = [], members = [], from = 0) {
  const g = referrals(from ? leads.filter(l => ms(l.createdAt) >= from) : leads, members);
  return { members: g.filter(x => x.member).length, people: g.reduce((s, x) => s + x.n, 0), bought: g.reduce((s, x) => s + x.bought, 0), paid: g.reduce((s, x) => s + x.paid, 0) };
}
