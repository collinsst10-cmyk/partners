// AI 사용 기록 → 차량 1대당 비용·횟수·처리 시간(v4.41). 서버 기록 aiUsageLogs의 vid·ms를 쓴다(브라우저·Node 공용, tests/aiuse.test.mjs)
export function perCar(logs) {
  const by = new Map(); let ms = 0, mn = 0;
  for (const u of logs || []) {
    if (u.ms > 0) { ms += u.ms; mn++; }
    if (!u.vid || u.budget === 'customer') continue;
    const x = by.get(u.vid) || { n: 0, w: 0 }; x.n++; x.w += u.won || 0; by.set(u.vid, x);
  }
  const cars = by.size, n = [...by.values()].reduce((a, x) => a + x.n, 0), w = [...by.values()].reduce((a, x) => a + x.w, 0);
  return cars ? { cars, won: Math.round(w / cars), calls: Math.round(n / cars * 10) / 10, sec: mn ? Math.round(ms / mn / 100) / 10 : null } : { cars: 0, sec: mn ? Math.round(ms / mn / 100) / 10 : null };
}
// 하루 횟수 한도로 하루에 등록할 수 있는 차량 수(실측 평균 횟수 기준). 모르면 null
export const carsPerDay = (dayLimit, calls) => dayLimit > 0 && calls > 0 ? Math.floor(dayLimit / calls) : null;
