// 많이 묻는 질문(업무앱 운영관리). 고객이 남긴 질문을 모아 주제별로 센다. 화면 없이 계산만 한다(테스트: tests/faq.test.mjs)
// 출처: 상담문의(leads)의 ASK 질문 기록(detail.summary 'ASK 질문: 질문 → 답 / 질문'), '[질문] …' 메시지, 상담문의 ASK 메시지, 고객이 직접 쓴 문의 내용
//       + 서버가 모은 ASK 자유 질문(insights/faqAsk-YYYYMM, 고객 AI가 켜져 있을 때만 쌓임)
const ASK = 'ASK 질문: ', CONTACT = /ASK PARTNERS에서 남긴 질문입니다\.?\s*/;
// 화면이 자동으로 만든 문장은 고객 질문이 아니다(구매비용 계산·판매 견적·방문 예약 기본 문구)
const AUTO = /^(현금 구매, 총 예상|선수금 \d|판매 견적을 받고 싶어요|안녕하세요\.?\s*$)/;
export const noTel = s => String(s || '').replace(/0\d{1,2}[-\s.]?\d{3,4}[-\s.]?\d{4}/g, '[번호]').replace(/\d{9,}/g, '[번호]');
export const normQ = s => noTel(s).replace(/\[번호\]/g, '').replace(/\s+/g, ' ').replace(/[?？!.~\s]+$/g, '').trim().slice(0, 160);
const key = q => q.replace(/[\s?？!.,~·]/g, '').toLowerCase();

// 주제: 위에서부터 먼저 맞는 하나. fix = 대표가 손볼 곳(매물 등록 정보·상세 화면)
export const TOPICS = [
  ['battery', '배터리 상태', /배터리|soh|건강도|열화|셀\b|수명/i, '매물 등록의 배터리 건강도·측정일을 채우면 고객이 바로 확인해요'],
  ['range', '완충 주행거리', /주행\s*가능|완충|장거리|한\s*번\s*충전|겨울.*(거리|km)|몇\s*km|실주행|주행거리.*(나와|가능|얼마)/i, '완충 시 주행가능거리를 숫자로 적어 두면 질문이 줄어요'],
  ['loan', '할부·대출', /할부|대출|리스|렌트|금리|월\s*(납|부담|얼마)|선수금|카드\s*결제|현금\s*구매/i, '운영관리 > 할부 금리를 최신으로 맞춰 두세요'],
  ['price', '가격·흥정', /가격|할인|네고|흥정|얼마|최저|시세|비싸|깎/i, '가격 이유(시세 비교·상태)를 소개 글에 짧게 넣어 보세요'],
  ['history', '사고·수리 이력', /사고|침수|수리|교체|보험\s*(처리|이력)|판금|도색|이력|무사고|전손/i, '사고·보험 이력과 출처·확인일을 채우세요'],
  ['options', 'FSD·옵션', /fsd|오토\s*파일럿|autopilot|eap|자율|옵션|hw\s*\d|하드웨어|프리미엄\s*커넥티비티|열선|통풍|휠/i, '옵션과 FSD·EAP 적용 여부를 확인해 표시하세요'],
  ['warranty', '보증·A/S', /보증|a\/?s|에이에스|서비스\s*센터|고장|수리비/i, '남은 보증(배터리·차체)을 매물 정보에 적어 두세요'],
  ['charge', '충전', /충전|완속|급속|슈퍼\s*차저|충전기|월\s*전기/i, '충전 안내(가정·급속)를 사후관리 글로 연결해 보세요'],
  ['condition', '외관·실내 상태', /상태|스크래치|흠집|찍힘|실내|냄새|타이어|흡연|오염|하자/i, '흠집·타이어 사진과 설명을 더 올려 보세요'],
  ['visit', '방문·시승', /방문|시승|위치|영업\s*시간|주차|보러|직접\s*보|주말|몇\s*시/i, '방문 예약 시간과 오시는 길을 확인하세요'],
  ['deal', '계약·탁송·명의', /계약|계약금|탁송|배송|출고|명의|이전|서류|등록|인수|언제\s*받/i, '계약·탁송 절차를 안내 글로 정리해 두면 좋아요'],
  ['trade', '내 차 판매·대차', /매입|내\s*차|대차|팔고|팔려|중고로\s*넘|보상\s*판매/i, '내 차 판매 접수(매입 탭)를 확인하세요'],
  ['spec', '모델·트림 차이', /차이|비교|롱\s*레인지|퍼포먼스|스탠다드|주니퍼|하이랜드|트림|사륜|후륜|연식/i, '모델·트림 차이를 사후관리 글이나 소개 글에 넣어 보세요'],
];
export const OTHER = ['other', '기타', null, ''];
export const topicOf = q => (TOPICS.find(t => t[2].test(q)) || OTHER)[0];
export const topicName = id => (TOPICS.find(t => t[0] === id) || OTHER)[1];
export const topicFix = id => (TOPICS.find(t => t[0] === id) || OTHER)[3];

const ms = t => !t ? 0 : typeof t === 'number' ? t : t.toMillis ? t.toMillis() : t.seconds ? t.seconds * 1000 : Date.parse(t) || 0;

// 문의 하나에서 고객 질문 문장을 꺼낸다. src: ask(차량 상세 ASK) | msg(문의 내용)
export function leadQuestions(l) {
  const out = [], push = (q, src) => { q = normQ(q); if (q.length >= 4) out.push({ q, src }); };
  const sum = String(l?.detail?.summary || ''), i = sum.indexOf(ASK);
  if (i >= 0) for (const part of sum.slice(i + ASK.length).split(' / ')) push(part.split(' → ')[0], 'ask');
  const m = String(l?.message || '').trim();
  if (m.startsWith('[질문]')) { const q = normQ(m.slice(4)); if (!out.some(x => x.q === q)) push(q, 'ask'); }
  else if (CONTACT.test(m)) push(m.replace(/^[\s\S]*?ASK PARTNERS에서 남긴 질문입니다\.?\s*/, ''), 'ask');
  else if (m && !AUTO.test(m)) push(m, 'msg');
  return out;
}

// leads + 서버 ASK 기록(asks: [{q, n, car, at}])을 기간 안에서 모아 주제별로 센다
export function collect(leads = [], asks = [], { days = 90, now = Date.now(), cars = {} } = {}) {
  const from = days ? now - days * 86400e3 : 0, Q = new Map();
  const add = (q, src, n, car, at) => {
    const k = key(q); if (!k) return;
    const x = Q.get(k) || { q, n: 0, src: new Set(), cars: new Map(), at: 0, topic: topicOf(q) };
    x.n += n; x.src.add(src); if (car) x.cars.set(car, (x.cars.get(car) || 0) + n); x.at = Math.max(x.at, at); Q.set(k, x);
  };
  let nLead = 0;
  for (const l of leads) {
    const at = ms(l.createdAt); if (at && at < from) continue;
    const qs = leadQuestions(l); if (qs.length) nLead++;
    for (const { q, src } of qs) add(q, src, 1, l.vehicleId || '', at);
  }
  let nAsk = 0;
  for (const a of asks) { const at = ms(a.at); if (at && at < from) continue; const q = normQ(a.q); if (q.length < 4) continue; nAsk += +a.n || 1; add(q, 'ai', +a.n || 1, a.car || '', at); }
  const qs = [...Q.values()].sort((a, b) => b.n - a.n || b.at - a.at);
  const T = new Map();
  for (const x of qs) {
    const t = T.get(x.topic) || { id: x.topic, name: topicName(x.topic), fix: topicFix(x.topic), n: 0, qs: [], cars: new Map() };
    t.n += x.n; t.qs.push(x); for (const [c, n] of x.cars) t.cars.set(c, (t.cars.get(c) || 0) + n); T.set(x.topic, t);
  }
  const topics = [...T.values()].sort((a, b) => (a.id === 'other') - (b.id === 'other') || b.n - a.n)
    .map(t => ({ ...t, cars: [...t.cars].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([id, n]) => ({ id, n, name: cars[id] || '' })) }));
  const total = qs.reduce((a, x) => a + x.n, 0);
  return { total, unique: qs.length, nLead, nAsk, topics, qs };
}

// AI 묶기 결과를 지금 질문 목록에 맞춘다. 같은 질문이 있으면 그 횟수로 센다
export function applyGroups(groups = [], qs = []) {
  const by = new Map(qs.map(x => [key(x.q), x]));
  return groups.map(g => { const items = (g.qs || []).map(q => by.get(key(q))).filter(Boolean); return { t: g.t, fix: g.fix || '', n: items.reduce((a, x) => a + x.n, 0), qs: items }; })
    .filter(g => g.n > 0).sort((a, b) => b.n - a.n);
}
// AI에 보낼 질문(많이 물은 순서, 최대 80개). 같은 질문 목록이면 같은 서명 → 저장한 결과를 다시 쓴다
export const aiInput = qs => qs.slice(0, 80).map(x => ({ q: x.q.slice(0, 120), n: x.n }));
export const sigOf = list => { let h = 0; for (const c of JSON.stringify(list.map(x => x.q).sort())) h = (h * 31 + c.charCodeAt(0)) | 0; return `${list.length}:${(h >>> 0).toString(36)}`; };
