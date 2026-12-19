// CONTENT STUDIO 3.0 MODEL RADAR(v5.140, PHASE 02). 레지스트리(코드에 적힌 공식 확인 값)를 지난 기록(studioRadar/_snap)과 비교해
// 새 모델·버전·단가 변경·목록에서 사라짐을 찾는다. 공식 목록 API가 있는 공급자(지금은 ElevenLabs)는 기존 radar가 따로 확인한다.
// 원칙: 알림·기록만 한다. 새 모델 자동 켜기·자동 유료 테스트·새 버전 자동 교체는 없다. 운영 반영은 테스트 → 대표 승인.

// 모델 한 개의 비교용 지문(가격·API ID·버전·지원 범위)
export const fp = m => ({ api: m.api || '', version: m.version || '', price: m.price ? JSON.stringify(m.price.usd) : '', res: (m.res || []).join(','), secs: m.secs ? `${m.secs.min}-${m.secs.max}` : '', checked: m.checked || '', src: m.priceSrc || '' });
export const snapOf = list => Object.fromEntries(list.filter(m => !m.mock).map(m => [m.key, fp(m)]));
// 이전 지문(prev) ↔ 지금(cur) → 바뀐 것. 처음(prev 없음)이면 기준만 저장하고 알림은 만들지 않는다
export function diff(prev, cur) {
  if (!prev || !Object.keys(prev).length) return [];
  const out = [];
  for (const [k, c] of Object.entries(cur)) {
    const p = prev[k];
    if (!p) { out.push({ key: k, kind: 'new', after: c }); continue; }
    const ch = ['api', 'version', 'price', 'res', 'secs'].filter(f => p[f] !== c[f]);
    if (ch.length) out.push({ key: k, kind: ch.includes('price') ? 'price' : 'version', fields: ch, before: Object.fromEntries(ch.map(f => [f, p[f]])), after: Object.fromEntries(ch.map(f => [f, c[f]])) });
  }
  for (const k of Object.keys(prev)) if (!cur[k]) out.push({ key: k, kind: 'gone', before: prev[k] });
  return out;
}
// 수동 등록(목록 API가 없는 공급자의 새 모델·가격 변경). 공식 출처(https) 필수, 단가는 선택. 등록해도 실행 목록에 들어가지 않는다(코드 연결 + 배포 필요)
export function manualOf(x = {}) {
  const s = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
  const o = { provider: s(x.provider, 20).toLowerCase(), api: s(x.api, 120), name: s(x.name, 60), src: s(x.src, 300), note: s(x.note, 200), usd: x.usd === '' || x.usd == null ? null : +x.usd, res: s(x.res, 20), kind: ['new', 'price', 'gone'].includes(x.kind) ? x.kind : 'new' };
  const err = [];
  if (!/^[a-z][a-z0-9-]{1,19}$/.test(o.provider)) err.push('공급자 이름');
  if (!o.name) err.push('모델 이름');
  if (!/^https:\/\/[^\s]+$/.test(o.src)) err.push('공식 출처 주소(https)');
  if (o.usd != null && !(o.usd > 0 && o.usd < 100)) err.push('단가(USD/초)');
  return { o, err };
}
// 모델 운영 상태 흐름: 비활성 → 테스트(대표) → 활성(대표 승인, 실제 성공 기록이 있어야. 없으면 force로 대표가 직접 확인) / 지원 종료 → 대체 모델 표시
export function approveCheck(m, over = {}, { force = false } = {}) {
  if (!m) return '모델이 없습니다.';
  if (m.noAdapter || m.candidate) return '연결 코드가 없는 모델은 켤 수 없습니다.';
  if (!m.price) return '단가를 확인하지 못한 모델은 켤 수 없습니다(자동 결제 금지).';
  const verified = !!over.okAt && (!over.errAt || over.okAt > over.errAt);
  if (!verified && !force) return '테스트 생성으로 먼저 확인해 주세요. 검증 없이 켜려면 대표가 한 번 더 확인해야 합니다.';
  return '';
}
// 지원 종료 모델의 대체 후보: 같은 family 또는 같은 생성 방식·종류 중 실행 가능한 것
export const replacementsOf = (m, list) => list.filter(x => x.key !== m.key && x.kind === m.kind && !x.noAdapter && !x.candidate && (x.family === m.family || (m.gen && x.gen === m.gen))).map(x => ({ key: x.key, label: x.label, usable: !!x.usable }));
