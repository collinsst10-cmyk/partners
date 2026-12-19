// CONTENT STUDIO 2.0 MULTI AI ROUTER(v5.70). 장면마다 '할 수 있는 모델' 중에서 고른다.
// 순서: ① 작업·입력 지원(해상도·비율·길이·참고 이미지·시작 프레임·소리) ② 제작 모드의 품질 바닥(그 아래로는 절대 내려가지 않음)
// ③ 실제 기록이 있는 모델(평가 3회 이상)은 채택률 → 생성 성공률 순 ④ 기록이 없는 모델은 '미검증'으로 뒤에(절약 모드는 비용 순, 그 밖은 최대 해상도 → 비용 순).
// 근거 없는 점수·순위를 만들지 않는다: 이유 문장에 실제 기준만 적는다.
import { capabilities, validateInput, estimateCost } from './adapters.js';

export const RES = { '480p': 1, '720p': 2, '1080p': 3, '4k': 4 };
// pool: 예산 묶음(standard = 기존 콘텐츠 예산 하루 3,000·월 30,000 / premium = 프리미엄 영상 예산, 기본 꺼짐). lowVoice: Google 기본 음성 허용
export const MODES = {
  AUTO: { label: 'AI가 알아서', hint: '콘텐츠 종류에 맞춰 아래 모드 중 하나를 고름' },
  ECO: { label: '절약', hint: '720p 이상, 비용 낮은 순', res: '720p', pool: 'standard', sort: 'cost', lowVoice: true },
  STANDARD: { label: '기본', hint: '1080p 이상, 실제 기록 좋은 순', res: '1080p', pool: 'standard', sort: 'evidence', lowVoice: false },
  CINEMATIC: { label: '시네마틱', hint: '1080p 이상 + 차량 모습 고정(참고 이미지) 필수', res: '1080p', pool: 'premium', sort: 'evidence', refs: true, lowVoice: false },
  SIGNATURE: { label: '시그니처', hint: '4K 가능 모델 우선, 최소 1080p', res: '1080p', want: '4k', pool: 'premium', sort: 'evidence', refs: true, lowVoice: false },
  CUSTOM: { label: '직접 지정', hint: '관리자가 작업별 모델을 정함', pool: 'premium', sort: 'fixed', lowVoice: false },
};
// AUTO가 고르는 모드(콘텐츠 종류 기준, 규칙)
export const autoMode = kind => ['battle', 'brand'].includes(kind) ? 'CINEMATIC' : 'STANDARD';
export const modeOf = (mode, kind) => mode === 'AUTO' || !MODES[mode] ? autoMode(kind) : mode;
const maxRes = m => Math.max(0, ...(m.res || []).map(r => RES[r] || 0));
const stat = (m, type) => m.stats?.[type] || m.stats?.all || null;
export const evidence = (m, type) => { const s = stat(m, type); return s && s.n >= 3 ? s : null; };

// need: { kind, res, ratio, secs, refs(장), start(시작 프레임 필요), audio, type(장면 유형), text, voice }
// models: registry view 목록(usable·stats·key). fixed: CUSTOM 지정 { [kind]: key }
export function recommend(need, models, { mode = 'STANDARD', kind = 'guide', fixed = {}, fx = 1450 } = {}) {
  const md = MODES[modeOf(mode, kind)], M = modeOf(mode, kind), out = { mode: M, pool: md.pool, pick: null, alts: [], excluded: [], reason: '' };
  const want = { ...need, res: need.kind === 'video' ? (md.want && need.res !== '720p' ? need.res : need.res) : need.res };
  for (const m of models) {
    if (!(m.tasks || []).includes(need.kind)) continue;
    const why = [];
    if (!m.usable) why.push(m.why);
    if (need.kind === 'video') {
      if (maxRes(m) < RES[md.res || '720p']) why.push(`${md.res} 미만만 지원(품질 바닥)`);
      const r = (m.res || []).includes(want.res) ? want.res : (m.res || []).filter(x => RES[x] >= RES[md.res || '720p']).sort((a, b) => RES[a] - RES[b])[0];
      const bad = validateInput(m, { prompt: 'x', res: r, ratio: want.ratio, secs: want.secs, refs: new Array(Math.min(+want.refs || 0, 99)).fill({}), start: want.start ? {} : null });
      if (bad.length) why.push(...bad);
      if (md.refs && (+want.refs || 0) > 0 && !capabilities(m).refs) why.push('참고 이미지 미지원(차량 모습 고정 불가)');
    }
    if (need.kind === 'voice' && m.lowQuality && !md.lowVoice) why.push('이 모드에서는 Google 기본 음성 사용 안 함');
    if (why.length) { out.excluded.push({ key: m.key, label: m.label, why: why.join(' · ') }); continue; }
    const res = need.kind === 'video' ? ((m.res || []).includes(want.res) ? want.res : (m.res || []).filter(x => RES[x] >= RES[md.res]).sort((a, b) => RES[a] - RES[b])[0]) : undefined;
    const cost = estimateCost(m, { ...want, res }, fx);
    out.alts.push({ key: m.key, label: m.label, res, cost, ev: evidence(m, need.type), verified: !!m.verified });
  }
  if (md.sort === 'fixed') {
    const k = fixed[need.kind], hit = out.alts.find(a => a.key === k);
    out.alts = hit ? [hit] : []; out.pick = hit?.key || null; out.reason = hit ? '관리자가 지정한 모델' : k ? '지정 모델을 이 장면에 쓸 수 없음' : '이 작업에 지정된 모델 없음';
    return out;
  }
  const withEv = out.alts.filter(a => a.ev), noEv = out.alts.filter(a => !a.ev), rate = (a, k) => a.ev[k] / a.ev.n;
  withEv.sort((a, b) => rate(b, 'adopt') - rate(a, 'adopt') || (b.ev.ok / Math.max(1, b.ev.ok + b.ev.fail)) - (a.ev.ok / Math.max(1, a.ev.ok + a.ev.fail)));
  const c = a => a.cost?.won ?? Infinity;
  noEv.sort(md.sort === 'cost' ? (a, b) => c(a) - c(b) : (a, b) => (md.want ? (RES[b.res] || 0) - (RES[a.res] || 0) : 0) || c(a) - c(b));
  if (md.sort === 'cost') withEv.sort((a, b) => c(a) - c(b));
  out.alts = [...withEv, ...noEv].map(a => ({ ...a, unverified: !a.ev }));
  const top = out.alts[0];
  out.pick = top?.key || null;
  out.reason = !top ? '조건에 맞는 사용 가능한 모델이 없음(아래 제외 이유 확인)'
    : top.ev ? `실제 평가 ${top.ev.n}회 · 채택 ${Math.round(rate(top, 'adopt') * 100)}%`
      : `검증 자료 없음(미검증) · ${md.sort === 'cost' ? '예상 비용이 가장 낮음' : md.want ? '지원 해상도가 가장 높고 비용 순' : '조건을 지원하는 모델 중 비용 순'}`;
  return out;
}
// 대체(유료 재시도) 후보: 같은 품질 바닥 안의 다음 모델만. 승인 예산 안에서만 쓰는지는 budget.js가 본다
export const fallbackOf = (rec, failedKey) => rec.alts.find(a => a.key !== failedKey) || null;
