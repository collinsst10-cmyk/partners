// 원·달러 환율 자동 갱신(설정 fxAuto). 키 없는 공개 환율(ExchangeRate-API open access, 하루 1회 갱신)을 12시간마다 받아 aiCache/fx-usdkrw에 둔다
// 받아 오지 못하면 마지막 값을 쓰고, 그것도 없으면 관리자가 넣은 환율을 쓴다. src는 환율 자료 기준 시각, at은 받아 온 시각
export const FX_URL = 'https://open.er-api.com/v6/latest/USD', FX_TTL = 12 * 36e5, FX_OLD = 3 * 864e5, FX_KEY = 'fx-usdkrw';
export async function usdKrw({ store, fetch, now }) {
  const c = await store.cache(FX_KEY);
  if (c && now() - c.at < FX_TTL) return c;
  try {
    const r = await fetch(FX_URL, { redirect: 'error', signal: AbortSignal.timeout(5000) }), j = r.ok ? await r.json() : null, v = +j?.rates?.KRW;
    if (j?.result === 'success' && v > 500 && v < 5000) { const x = { rate: v, at: now(), src: (+j.time_last_update_unix || 0) * 1000 || now() }; await store.saveCache(FX_KEY, x); return x; }
  } catch { /* 마지막 값 사용 */ }
  return c;
}
// 화면 표시용: 기준 시각이 3일 넘게 지났으면 old
export const fxView = (x, now) => x ? { rate: x.rate, src: x.src, at: x.at, old: now - x.src > FX_OLD } : null;
