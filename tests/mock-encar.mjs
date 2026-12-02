// 테스트 전용 모의 제공업체. 실제 시장 자료가 아니며 테스트 서버(에뮬레이터)에서만 쓴다. 실행: node tests/mock-encar.mjs
import http from 'node:http';
const M = [['모델 Y', 'Long Range AWD', 4700], ['모델 Y', 'RWD', 4100], ['모델 Y', 'Performance AWD', 4900], ['모델 3', 'Long Range AWD', 3900], ['모델 3', 'RWD', 3300], ['모델 3 하이랜드', 'RWD', 4200], ['모델 S', 'Plaid', 9000], ['모델 X', '100D', 6500]];
let gen = 0, mode = 'ok', hits = 0, cut = 0; // cut: 매물번호 4~13의 가격을 그만큼 내린다(가격 이력 시험)
const car = i => { const [m, b, p] = M[i % M.length], y = 2020 + i % 6; return { Id: String(38000000 + i), Manufacturer: '테슬라', Model: m, Badge: b, Price: i % 97 === 0 ? 9999 : p - (2025 - y) * 180 + (i * 37) % 300 - (i >= 4 && i < 14 ? cut : 0), Year: y * 100 + 1 + i % 12, FormYear: String(y), Mileage: (2025 - y) * 14000 + (i * 911) % 15000, FuelType: '전기', SellType: i % 50 === 7 ? '리스' : '일반', OfficeCityState: ['경기', '서울', '부산', '경남', '대구'][i % 5], Photo: '/x_', ...(i % 11 === 0 ? { priceDrop: { previousPrice: p + 200, droppedAt: '2026-11-28' } } : {}) }; };
http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), send = (s, b, h = {}) => { r.writeHead(s, { 'Content-Type': 'application/json', ...h }); r.end(JSON.stringify(b)); };
  if (u.pathname === '/_set') { mode = u.searchParams.get('mode') || mode; gen = +(u.searchParams.get('gen') ?? gen); cut = +(u.searchParams.get('cut') ?? cut); return send(200, { hits }); }
  hits++;
  if (q.headers['x-api-key'] !== 'mock-key-for-test-only') return send(401, { error: 'x' });
  if (mode !== 'ok') return send(+mode, { error: 'x' });
  const total = 1016, page = +u.searchParams.get('page'), count = Math.min(50, +u.searchParams.get('count')), from = page * count + gen * 4; // gen이 바뀌면 앞의 4대가 빠지고 뒤에 4대가 새로 생긴다
  send(200, { total, page, count, results: Array.from({ length: Math.max(0, Math.min(count, total - page * count)) }, (_, i) => car(from + i)) });
}).listen(process.env.PORT || 5599, '127.0.0.1');
