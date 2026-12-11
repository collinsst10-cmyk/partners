// 시장분석 자료 → 고객 차량 상세 '가격 경쟁력'(vehicles/{id}/report/value) 자동 반영.
// 대표가 시장분석에서 자료를 불러오면(또는 저장된 새 자료를 처음 열면) 판매 중인 차량 전부를 한 번에 계산한다. 외부 API는 부르지 않는다.
// 비교: 같은 모델·트림, 연식 ±1년, 주행거리 ±2만 km. 3대 미만이면 같은 모델·연식 ±1년(트림 무관)으로 넓히고 scope='model'로 표시한다.
// 직접 입력한 시세(auto 없음)를 공개 중인 차량은 자동 자료가 3대 이상일 때만 바꾼다. 3대가 안 되면 자동으로 공개했던 것만 내린다.
import { listVehicles } from './api.js';
import * as S from './suite.js';
import { valueCompare as compare } from './mkcalc.js';
import { dayOf } from './data.js';

const VER = 2;
const onSale = v => v.published === true && !v.deletedAt && v.isTest !== true && ['available', 'contract'].includes(v.status);
// r: 시장분석 서버 응답(get/refresh). 같은 자료로는 한 번만 계산한다(appSettings/market.valueAt)
export async function syncValues(r) {
  if (!r?.items?.length || !r.complete) return null;
  const conf = await S.read('appSettings', 'market').catch(() => null);
  // VER: 저장 모양이 바뀌면(비교표 매물 추가 등) 같은 자료로도 한 번 다시 계산한다
  if ((conf?.valueAt || 0) >= r.at && conf?.valueVer === VER) return null;
  const items = r.items.filter(x => x.active !== false), asOf = dayOf(r.at), cars = (await listVehicles()).filter(onSale);
  let on = 0, off = 0;
  for (const v of cars) {
    const cur = await S.getValue(v.id).catch(() => null), c = compare(items, v);
    if (c) { if (cur?.published && !cur.auto && (cur.asOf || '') > asOf) continue; await S.saveValue(v.id, { published: true, auto: true, kind: 'ask', ...c, asOf, sources: `엔카 매물 ${c.n}대` }); on++; }
    else if (cur?.published && cur.auto) { const { updatedAt, ...x } = cur; await S.saveValue(v.id, { ...x, published: false }); off++; }
  }
  const { updatedAt, ...keep } = conf || {};
  await S.write(['appSettings', 'market'], { ...keep, valueAt: r.at, valueVer: VER });
  return { on, off, cars: cars.length };
}
