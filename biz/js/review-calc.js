// 공개 전 확인(v4.40): AI가 읽은 값·입력값·사진을 규칙으로 대조한다(AI 호출 없음). 브라우저·Node 공용(tests/review.test.mjs)
import { toField, vinInfo } from '../../admin/js/docmap.js';

export const SRC = { soft: '소프트웨어 화면', charge: '충전 화면', car: '번호판 사진', insp: '점검기록부', reg: '등록 자료', hist: '보험이력 자료', paper: '서류 사진' };
const NAME = { model: '모델', trim: '세부 등급', year: '연식', km: '주행거리', 'P.plate': '차량번호', firstReg: '최초 등록일', extColor: '외장 색상', 'legal.inspectionNo': '점검기록부 번호',
  'condition.accident.v': '사고 이력', 'condition.flood.v': '침수 이력', 'ev.soh': '배터리 SOH', 'ev.range': '완충 주행거리', 'tesla.hw': '하드웨어', 'tesla.ap': 'AP',
  'legal.insCount': '보험처리 건수', 'legal.insAmount': '보험처리 금액', 'legal.owners': '소유자 수', 'condition.total.v': '전손 이력', 'condition.usage.v': '용도 이력' };
// 출처끼리·입력값과 대조할 항목(주행거리는 따로: 서류가 예전 값일 수 있다)
const SAME = ['model', 'year', 'P.plate', 'firstReg', 'legal.inspectionNo', 'condition.accident.v', 'condition.flood.v'];
const PAGE = { model: 'car', trim: 'car', year: 'car', km: 'bat', 'ev.soh': 'bat', 'ev.range': 'bat', extColor: 'bat', firstReg: 'hist', 'condition.accident.v': 'hist', 'condition.flood.v': 'hist', 'P.plate': 'legal', 'legal.inspectionNo': 'legal' };
const get = (F, P, k) => k === 'P.plate' ? P?.plate : k.split('.').reduce((o, x) => o?.[x], F);
const blank = v => v == null || v === '' || v === 'unknown';
const norm = v => String(v ?? '').replace(/[\s,]/g, '').toLowerCase();
export const nameOf = k => NAME[k] || k;
export const show = (k, v) => k.startsWith('condition.') ? (v === 'yes' ? '있음' : v === 'none' ? '없음' : '미확인') : k === 'km' || k === 'ev.range' ? `${Number(v).toLocaleString('ko-KR')}km` : k === 'ev.soh' ? `${v}%` : k === 'legal.insAmount' ? `${Number(v).toLocaleString('ko-KR')}만원` : k === 'legal.insCount' ? `${v}건` : k === 'legal.owners' ? `${v}명` : String(v);

// 비공개 문서 aiRead → 출처별 읽은 값 [{ key, value, src }]. 차대번호는 모델만 대조에 쓴다(연식은 모델 연도라 등록 연식과 1년 다를 수 있다)
export function readVals(aiRead) {
  const out = [], has = (src, key) => out.some(o => o.src === src && o.key === key);
  for (const [src, x] of Object.entries(aiRead || {})) {
    let vin = '';
    for (const it of x?.items || []) {
      const t = toField(it.field, it.value); if (!t) continue;
      if (t[0] === 'X.vin') vin = t[1]; else if (!t[0].startsWith('X.') && !has(src, t[0])) out.push({ key: t[0], value: t[1], src });
    }
    const vi = vinInfo(vin); if (vi?.model && !has(src, 'model')) out.push({ key: 'model', value: vi.model, src, vin: true });
  }
  return out;
}
// 꼭 있어야 하는 사진 구도(하나라도 있으면 됨)
const MUST = [['전면', ['f45', 'front']], ['후면', ['r45', 'rear']], ['측면', ['left', 'right']], ['운전석', ['dash', 'seatf', 'steer']], ['뒷좌석', ['seatr']], ['화면', ['display', 'battery']]];
export const missingShots = media => (media || []).length ? MUST.filter(([, ks]) => !media.some(m => ks.includes(m.shot))).map(([n]) => n) : [];
const BAD_Q = { blur: '흔들림', under: '너무 어두움', over: '밝은 부분 날아감' };
export const badPhotos = media => (media || []).filter(m => (m.ed?.q || []).some(k => BAD_Q[k]));

// need: 공개 전에 확인할 것(값 불일치·사고 내용·서류에만 있는 사고), warn: 있으면 좋은 것, filled: AI가 넣은 값(지금 값과 같은 것)
export function review(F, P, media) {
  const need = [], warn = [], vals = readVals(P?.aiRead);
  for (const key of SAME) {
    const rs = vals.filter(x => x.key === key), cur = get(F, P, key);
    if (!rs.length) continue;
    const all = [...(blank(cur) ? [] : [{ src: '', value: cur }]), ...rs.filter(x => !blank(x.value))];
    if (new Set(all.map(x => norm(x.value))).size < 2) continue;
    need.push({ key, t: `${nameOf(key)} 값이 서로 달라요`, d: all.map(x => `${x.src ? SRC[x.src] || x.src : '입력'} ${show(key, x.value)}`).join(' · '), go: PAGE[key] });
  }
  // 주행거리: 서류·화면에서 읽은 값보다 입력이 적으면 이상(계기판은 줄지 않는다)
  const kms = vals.filter(x => x.key === 'km').map(x => x.value), top = kms.length ? Math.max(...kms) : null;
  if (F?.km != null && top != null && top > F.km + 100) need.push({ key: 'km', t: '주행거리가 서류·화면보다 적어요', d: `입력 ${show('km', F.km)} · 읽은 값 ${show('km', top)}`, go: 'bat' });
  for (const k of ['accident', 'flood']) { const c = F?.condition?.[k]; if (c?.v === 'yes' && !String(c.note || '').trim()) need.push({ key: `condition.${k}.v`, t: `${nameOf(`condition.${k}.v`)} '있음': 내용을 적어 주세요`, d: '고객 화면에 부위·내용이 함께 보여요', go: 'hist' }); }
  if (F?.ev && F.ev.soh == null) warn.push({ key: 'ev.soh', t: '배터리 SOH 미확인', d: '고객이 가장 먼저 묻는 정보예요', go: 'bat' });
  if (F?.ev && F.ev.range == null) warn.push({ key: 'ev.range', t: '완충 주행거리 미확인', d: '충전 화면을 80% 이상에서 찍으면 자동으로 채워져요', go: 'bat' });
  const miss = missingShots(media); if (miss.length) warn.push({ key: 'shots', t: `빠진 사진: ${miss.join(', ')}`, d: '고객이 많이 보는 구도예요', go: 'photos' });
  const bad = badPhotos(media); if (bad.length) warn.push({ key: 'quality', t: `다시 찍으면 좋은 사진 ${bad.length}장`, d: [...new Set(bad.flatMap(m => m.ed.q.filter(k => BAD_Q[k]).map(k => BAD_Q[k])))].join(', '), go: 'photos' });
  const filled = [], seen = new Set();
  for (const x of vals) { if (seen.has(x.key)) continue; const cur = get(F, P, x.key); if (!blank(cur) && norm(cur) === norm(x.value)) { seen.add(x.key); filled.push({ key: x.key, name: nameOf(x.key), value: show(x.key, x.value), src: SRC[x.src] || x.src }); } }
  return { need, warn, filled };
}
