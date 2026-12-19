// CONTENT STUDIO 2.0 QUALITY CONTROL(v5.70). 기술 검수(ffmpeg 측정값)·AI 평가·대표 평가를 따로 적는다.
// 측정하지 않은 항목은 '수동 검토 필요'(manual). 점수는 실제로 검사한 항목만으로 계산하고 검사 비율(coverage)을 함께 보인다(검사 없이 100점 금지).
// 대표 최종 승인 전에는 게시 불가(approved=false).

// ffmpeg 출력 읽기(로그 문자열 → 구간). freezedetect·blackdetect·silencedetect·ebur128
const num = s => +s;
export function parseFreeze(log) { const out = [], re = /freeze_start: ([\d.]+)[\s\S]*?freeze_end: ([\d.]+)/g; let m; while ((m = re.exec(log))) out.push({ s: num(m[1]), e: num(m[2]) }); return out; }
export function parseBlack(log) { const out = [], re = /black_start:([\d.]+) black_end:([\d.]+)/g; let m; while ((m = re.exec(log))) out.push({ s: num(m[1]), e: num(m[2]) }); return out; }
export function parseSilence(log) { const out = [], re = /silence_start: ([\d.]+)[\s\S]*?silence_end: ([\d.]+)/g; let m; while ((m = re.exec(log))) out.push({ s: num(m[1]), e: num(m[2]) }); return out; }
export function parseLoud(log) { const I = log.match(/Integrated loudness:\s*I:\s*(-?[\d.]+) LUFS/), P = log.match(/True peak:\s*Peak:\s*(-?[\d.]+) dBFS/); return { lufs: I ? num(I[1]) : null, peak: P ? num(P[1]) : null }; }
// ffmpeg 측정 명령(서버에서 run(args) → stderr 문자열)
export const PROBE_ARGS = f => ['-hide_banner', '-nostats', '-i', f, '-vf', 'freezedetect=n=0.003:d=2,blackdetect=d=0.4:pix_th=0.1', '-af', 'silencedetect=n=-45dB:d=1.5,ebur128=peak=true', '-f', 'null', '-'];
export async function probe(file, run) { const log = await run(PROBE_ARGS(file)); return { freeze: parseFreeze(log), black: parseBlack(log), silence: parseSilence(log), ...parseLoud(log) }; }

const sum = a => a.reduce((x, r) => x + (r.e - r.s), 0);
// m: probe 결과 + { dur(실제 길이), plan(계획 길이), caps: [{ t, s, e }], maxCap(줄 글자 상한), scenes: [{ id, hash, voiceSec, secs }], disclosure(필수 고지 포함), aiGen(AI 생성 장면 있음), facts: [{ t, ok }] }
// ai: AI 평가 { look, motion } (없으면 미실시), owner: 대표 평가 { ok, note }
export function inspect(m = {}, { ai = null, owner = null } = {}) {
  const I = [], push = (k, label, by, state, note = '') => I.push({ k, label, by, state, note });
  const dur = +m.dur || 0;
  if (m.freeze) { const f = sum(m.freeze); push('freeze', '정지 화면 과다', 'tech', dur && f / dur > 0.25 ? 'fail' : f > 4 ? 'warn' : 'pass', `${f.toFixed(1)}초 정지`); } else push('freeze', '정지 화면 과다', 'tech', 'manual', '측정 전');
  if (m.black) { const b = sum(m.black); push('black', '검은 화면', 'tech', b > 1 ? 'fail' : b > 0 ? 'warn' : 'pass', `${b.toFixed(1)}초`); } else push('black', '검은 화면', 'tech', 'manual', '측정 전');
  if (m.lufs != null) push('loud', '음량', 'tech', Math.abs(m.lufs + 14) > 3 ? 'warn' : 'pass', `${m.lufs} LUFS(목표 -14)`); else push('loud', '음량', 'tech', 'manual', '측정 전');
  if (m.peak != null) push('clip', '클리핑', 'tech', m.peak > -0.5 ? 'fail' : m.peak > -1.5 ? 'warn' : 'pass', `최대 ${m.peak} dBFS`); else push('clip', '클리핑', 'tech', 'manual', '측정 전');
  if (m.silence) { const s = sum(m.silence); push('silence', '무음 구간', 'tech', s > 3 ? 'warn' : 'pass', `${s.toFixed(1)}초`); } else push('silence', '무음 구간', 'tech', 'manual', '측정 전');
  if (dur && m.plan) { const r = dur / m.plan; push('length', '계획 대비 길이', 'tech', r > 1.15 || r < 0.85 ? 'warn' : 'pass', `${dur.toFixed(1)}초 / 계획 ${m.plan}초`); } else push('length', '계획 대비 길이', 'tech', 'manual', '측정 전');
  if (m.caps) { const over = m.caps.filter(c => [...String(c.t)].length > (m.maxCap || 18)); push('capcut', '자막 잘림', 'tech', over.length ? 'warn' : 'pass', over.length ? `${over.length}줄이 너무 김` : ''); } else push('capcut', '자막 잘림', 'tech', 'manual', '자막 없음·측정 전');
  push('typo', '자막 오탈자', 'owner', owner?.typo === true ? 'pass' : 'manual', '자동 판정 불가');
  if (m.scenes) {
    const h = m.scenes.map(s => s.hash).filter(Boolean), dupN = h.length - new Set(h).size;
    push('dup', '중복 장면', 'tech', dupN ? 'warn' : 'pass', dupN ? `${dupN}개 같은 장면` : '');
    const off = m.scenes.filter(s => s.voiceSec && s.secs && s.voiceSec > s.secs);
    push('sync', '음성·영상 싱크(장면 길이)', 'tech', off.length ? 'fail' : 'pass', off.length ? `${off.length}개 장면에서 말이 장면보다 김` : '입 모양 싱크는 수동 확인');
  } else { push('dup', '중복 장면', 'tech', 'manual', '측정 전'); push('sync', '음성·영상 싱크', 'tech', 'manual', '측정 전'); }
  push('look', '차량 외형 변형·일관성', ai?.look != null ? 'ai' : 'owner', ai?.look != null ? (ai.look >= 4 ? 'pass' : ai.look >= 3 ? 'warn' : 'fail') : owner?.look === true ? 'pass' : 'manual', ai?.look != null ? `AI 평가 ${ai.look}/5` : '대표 확인 필요');
  push('motion', '비정상 움직임', ai?.motion != null ? 'ai' : 'owner', ai?.motion != null ? (ai.motion >= 4 ? 'pass' : ai.motion >= 3 ? 'warn' : 'fail') : owner?.motion === true ? 'pass' : 'manual', ai?.motion != null ? `AI 평가 ${ai.motion}/5` : '대표 확인 필요');
  if (m.facts) { const bad = m.facts.filter(f => !f.ok); push('facts', '사실 정보', 'tech', bad.length ? 'fail' : 'pass', bad.length ? `근거 없는 수치 ${bad.length}개` : '수치가 자료와 일치'); } else push('facts', '사실 정보', 'owner', 'manual', '대표 확인 필요');
  push('disclose', '필수 고지(AI 생성 연출 표시)', 'tech', m.aiGen == null ? 'manual' : !m.aiGen ? 'pass' : m.disclosure ? 'pass' : 'fail', m.aiGen == null ? '측정 전' : m.aiGen ? (m.disclosure ? '표시됨' : 'AI 생성 장면이 있는데 표시 없음') : 'AI 생성 장면 없음');
  const checked = I.filter(x => x.state !== 'manual'), pts = { pass: 1, warn: 0.5, fail: 0 };
  return { items: I, checked: checked.length, total: I.length, coverage: Math.round(checked.length / I.length * 100), score: checked.length ? Math.round(checked.reduce((a, x) => a + pts[x.state], 0) / checked.length * 100) : null,
    fails: I.filter(x => x.state === 'fail').length, manual: I.filter(x => x.state === 'manual').length, approved: owner?.ok === true, publishable: owner?.ok === true && !I.some(x => x.state === 'fail') };
}
