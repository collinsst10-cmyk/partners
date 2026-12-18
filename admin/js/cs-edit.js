// CONTENT STUDIO AUTO EDITOR(v4.75 PHASE 08) 순수 계산: 자동 점검, 말로 하는 수정 요청 해석, 부분 수정, 수정 비용, 버전·비교.
// 화면은 cs-editor.js. 여기서는 AI·서버를 부르지 않는다(무료). 점검 결과는 조회수 예측이 아니라 규칙 확인이다.
import { VIDEO, chars, retime } from './cs-board.js';

export const VER_MAX = 6;
const items = b => (VIDEO(b.k) ? b.scenes : b.pages) || [];
const clone = o => JSON.parse(JSON.stringify(o ?? null));

/* ---------- 자동 점검: [{lv: bad|warn|tip, t, fix, bk, i}] ---------- */
export function analyze(P, vid = null) {
  const out = [], add = (lv, t, fix = '', bk = null, i = null) => out.push({ lv, t, fix, bk, i });
  for (const b of P.plan?.boards || []) {
    const L = items(b);
    L.forEach((x, i) => {
      if (x.fact === 'need') add('bad', `${i + 1}번 ${VIDEO(b.k) ? '장면' : '장'}: 사실 확인이 남았어요`, '', b.k, i);
      if (x.asset?.failed) add('warn', `${i + 1}번: AI 이미지를 만들지 못해 그래픽으로 대신했어요`, '', b.k, i);
    });
    if (!VIDEO(b.k)) {
      const c = L[0];
      if (c && chars(c.head) > 22) add('warn', '첫 장 문구가 길어요(22자 넘음)', '첫 장 문구를 짧게', b.k, 0);
      if (L.some(x => !x.head)) add('bad', '핵심 문구가 빈 장이 있어요', '', b.k, L.findIndex(x => !x.head));
      continue;
    }
    if (!L.length) continue;
    const h = L[0], tot = L.reduce((a, x) => a + (+x.dur || 0), 0), last = L[L.length - 1];
    if (!h.sub && !h.say) add('bad', '첫 장면에 글자도 말도 없어요', '첫 장면 다시 쓰기', b.k, 0);
    else {
      if (h.dur > 3 && !h.say) add('warn', `첫 장면이 ${h.dur}초예요. 처음 3초 안에 핵심이 보여야 해요`, '첫 장면을 3초로', b.k, 0);
      if (chars(h.sub) > 16) add('warn', '첫 화면 글자가 길어요(16자 넘음)', '첫 장면 자막 짧게', b.k, 0);
      if (!/[?!？！\d]/.test(`${h.sub || ''}${h.say || ''}`)) add('tip', '첫 문장에 질문이나 숫자가 없어요', '첫 장면을 질문이나 숫자로 시작하게', b.k, 0);
    }
    L.forEach((x, i) => { if (x.say && chars(x.say) > Math.max(1, +x.dur || 1) * 7.5 && !vid?.audio) add('warn', `${i + 1}번 장면: 말이 장면 길이보다 길어요`, `${i + 1}번 장면 말을 짧게`, b.k, i); });
    if (b.k === 'vert' && tot > 90) add('warn', `세로 영상이 ${tot}초예요. Reels 권장 길이(90초)를 넘어요`, '', b.k, null);
    if (!['ending', 'cta'].includes(last.role)) add('tip', '마지막에 마무리 장면이 없어요', '', b.k, L.length - 1);
  }
  if (vid) {
    if (!vid.audio) add('warn', '영상에 음성이 없어요', '');
    if (!vid.music) add('tip', '배경음악 없이 만들었어요(등록된 음악 없음)', '');
    for (const n of vid.qc?.notes || []) add('warn', `자동 검사: ${n}`, '');
  }
  const rank = { bad: 0, warn: 1, tip: 2 };
  return out.sort((a, b) => rank[a.lv] - rank[b.lv]);
}

/* ---------- 말로 하는 수정 요청 → 작업 목록(무료 규칙). 규칙으로 못 푸는 요청은 AI 재작성(k:'ai', 유료) ---------- */
const KNUM = { 첫: 1, 처음: 1, 두: 2, 둘: 2, 세: 3, 셋: 3, 네: 4, 넷: 4, 다섯: 5 };
function target(t, n, cur) {
  let m = t.match(/(\d+)\s*번/); if (m) return Math.min(n, Math.max(1, +m[1])) - 1;
  m = t.match(/(첫|처음|두|둘|세|셋|네|넷|다섯)\s*(?:번째|째)?\s*(?:장면|장|화면|문장)/); if (m) return Math.min(n, KNUM[m[1]]) - 1;
  if (/마지막|끝\s*장면|엔딩/.test(t)) return n - 1;
  if (/훅|hook|도입|오프닝|시작/i.test(t)) return 0;
  return cur;
}
export function parseEdit(text, { b, cur = 0 } = {}) {
  const ops = [], L = b ? items(b) : [], n = L.length, vid = !!b && VIDEO(b.k);
  for (const raw of String(text || '').split(/[\n.]|,\s|그리고|하고\s/).map(s => s.trim()).filter(Boolean)) {
    const t = raw, i = Math.max(0, target(t, n, cur < 0 ? 0 : cur));
    let m;
    if ((m = t.match(/['"“‘]([^'"”’]+)['"”’]\s*(?:을|를|은|는)?\s*(?:→|->|에서)?\s*['"“‘]([^'"”’]*)['"”’]\s*(?:으로|로)?/))) { ops.push({ k: 'text', from: m[1], to: m[2], all: !/\d+\s*번|장면/.test(t), i }); continue; }
    if (/음악|bgm|배경음/i.test(t)) {
      if (/빼|없|끄|삭제|제거/.test(t)) ops.push({ k: 'audio', patch: { music: 'none' }, why: '배경음악 빼기' });
      else if (/크게|키워|올려/.test(t)) ops.push({ k: 'audio', patch: { vol: 1.6 }, why: '음악 크게' });
      else if (/작게|줄여|낮춰|내려/.test(t)) ops.push({ k: 'audio', patch: { vol: 0.5 }, why: '음악 작게' });
      else if (/자체|합성|분위기/.test(t)) ops.push({ k: 'audio', patch: { music: 'bed' }, why: '자체 배경음 넣기' });
      else ops.push({ k: 'audio', patch: { music: 'auto' }, why: '배경음악 자동' });
      continue;
    }
    if (/효과음/.test(t)) { ops.push({ k: 'audio', patch: { sfx: !/빼|없|끄|삭제|제거/.test(t) }, why: /빼|없|끄|삭제|제거/.test(t) ? '효과음 빼기' : '효과음 넣기' }); continue; }
    if (/자막/.test(t) && /빼|없|끄|삭제|제거|크게|뉴스|다큐|기본|숫자|움직/.test(t) && !/짧게|줄여|바꿔\s*줘$/.test(t)) {
      const cap = /빼|없|끄|삭제|제거/.test(t) ? 'none' : /크게/.test(t) ? 'VIRAL' : /뉴스/.test(t) ? 'NEWS' : /다큐/.test(t) ? 'DOCUMENTARY' : /숫자/.test(t) ? 'NUMBER' : /움직/.test(t) ? 'KINETIC' : 'STANDARD';
      ops.push({ k: 'audio', patch: { cap }, why: cap === 'none' ? '자막 빼기' : '자막 모양 바꾸기' }); continue;
    }
    if (/목소리|음성|내레이션|나레이션/.test(t) && /빼|없|끄|제거|바꿔|다른|여자|남자/.test(t) && !/짧게|길게|쉽게/.test(t)) {
      if (/빼|없|끄|제거/.test(t)) ops.push({ k: 'audio', patch: { voice: 'none' }, why: '음성 빼기' });
      else ops.push({ k: 'audio', patch: { voice: 'next' }, why: '다른 목소리로', tts: true });
      continue;
    }
    if (!n) continue;
    if (/삭제|빼\s*줘|없애|지워/.test(t) && /장면|장\b|번/.test(t)) { if (n > 1) ops.push({ k: 'del', i }); continue; }
    if (vid && (m = t.match(/(\d+)\s*초/))) { ops.push({ k: 'dur', i, dur: Math.max(1, Math.min(60, +m[1])) }); continue; }
    if (/그래픽으로|글자\s*화면으로/.test(t)) { ops.push({ k: 'graphic', i }); continue; }
    ops.push({ k: 'ai', i, note: t.slice(0, 300) }); // 문장을 새로 써야 하는 요청
  }
  return ops;
}

const VOICE_ORDER = ['ko-KR-Neural2-A', 'ko-KR-Neural2-B', 'ko-KR-Neural2-C'];
// 무료 작업을 계획 사본에 적용한다. AI 작업은 화면이 서버 결과를 받아 applyAi로 넣는다
export function applyOps(P, bk, ops) {
  const plan = clone(P.plan), b = plan.boards.find(z => z.k === bk), L = b ? items(b) : [], changed = new Set(); let audio = { ...(P.audio || {}) }, audioChanged = false;
  const rep = (x, from, to) => { let hit = false; for (const f of ['say', 'sub', 'head']) if (typeof x[f] === 'string' && x[f].includes(from)) { x[f] = x[f].split(from).join(to); hit = true; } if (hit) { x.edited = true; changed.add(x.id); } return hit; };
  for (const o of [...ops].sort((a, z) => (a.k === 'del') - (z.k === 'del') || (z.i ?? 0) - (a.i ?? 0))) {
    if (o.k === 'audio') { const p = { ...o.patch }; if (p.voice === 'next') p.voice = VOICE_ORDER[(VOICE_ORDER.indexOf(audio.voice) + 1) % VOICE_ORDER.length]; audio = { ...audio, ...p }; audioChanged = true; continue; }
    const x = L[o.i]; if (!x) continue;
    if (o.k === 'text') { if (o.all) plan.boards.forEach(z => items(z).forEach(y => rep(y, o.from, o.to))); else rep(x, o.from, o.to); }
    else if (o.k === 'dur') { x.dur = o.dur; x.hold = true; x.edited = true; changed.add(x.id); } // hold: 내레이션이 있어도 대표가 정한 길이를 지킨다(서버 timeline)
    else if (o.k === 'graphic') { x.asset = { src: 'graphic' }; x.vis = 'typo'; changed.add(x.id); }
    else if (o.k === 'del') { changed.add(x.id); L.splice(o.i, 1); }
  }
  if (b && VIDEO(b.k)) retime(b);
  return { plan, audio, audioChanged, changed: [...changed], ai: ops.filter(o => o.k === 'ai') };
}
export function applyAi(plan, bk, i, n) {
  const b = plan.boards.find(z => z.k === bk), L = b ? items(b) : [], x = L[i]; if (!x || !n) return null;
  const keep = { id: x.id, asset: x.asset, refs: x.refs, fact: x.fact === 'ok' ? 'need' : x.fact };
  L[i] = VIDEO(bk) ? { ...x, say: n.say ?? x.say, sub: n.sub ?? x.sub, shot: n.shot || x.shot, dur: n.dur || x.dur, ...keep, edited: false } : { ...x, head: n.head ?? x.head, sub: n.sub ?? x.sub, ...keep, edited: false };
  if (VIDEO(bk)) retime(b);
  return x.id;
}

// 수정 비용(원): AI 재작성 + (영상이면) 바뀐 음성 + 다시 렌더. 같은 문장 음성·안 바뀐 장면은 서버가 다시 쓰므로 상한이다
export function editCost(ops, { sceneWon = 0, ttsWon = 0, renderWon = 0, video = false } = {}) {
  const ai = ops.filter(o => o.k === 'ai').length * sceneWon, any = ops.length > 0;
  const voice = ops.some(o => o.k === 'ai' || o.k === 'text' || o.tts), tts = video && voice ? ttsWon : 0, render = video && any ? renderWon : 0;
  return { ai, tts, render, total: ai + tts + render };
}
export const opLabel = (o, vid = true) => o.k === 'audio' ? o.why : o.k === 'text' ? `'${o.from}' → '${o.to}'${o.all ? ' (전체)' : ''}` : `${o.i + 1}번 ${vid ? '장면' : '장'}: ${o.k === 'del' ? '삭제' : o.k === 'dur' ? `${o.dur}초로` : o.k === 'graphic' ? '그래픽 화면으로' : `AI가 다시 쓰기 (${o.note})`}`;

/* ---------- 버전: 프로젝트 문서의 vers[](최근 VER_MAX개). 수정·되돌리기 직전 상태를 남긴다 ---------- */
export const snap = (P, note, now = Date.now()) => ({ id: now.toString(36), at: now, note: String(note || '').slice(0, 80), plan: clone(P.plan), audio: P.audio || null, style: P.style || '' });
export const withVer = (P, note, now) => [...(P.vers || []), snap(P, note, now)].slice(-VER_MAX);
// 두 계획의 차이를 사람이 읽는 줄로
export function diff(a, b) {
  const out = [], cut = s => { s = String(s || ''); return s.length > 34 ? `${s.slice(0, 34)}…` : s || '(없음)'; };
  for (const nb of b?.boards || []) {
    const ob = (a?.boards || []).find(z => z.k === nb.k), vid = VIDEO(nb.k), N = items(nb), O = ob ? items(ob) : [], unit = vid ? '장면' : '장';
    const oid = new Map(O.map((x, i) => [x.id, [x, i]]));
    N.forEach((x, i) => {
      const o = oid.get(x.id)?.[0]; if (!o) return out.push(`${i + 1}번 ${unit} 추가`);
      for (const [f, name] of [['say', '말'], ['sub', vid ? '자막' : '설명'], ['head', '문구'], ['dur', '길이']]) if ((o[f] ?? '') !== (x[f] ?? '') && (f !== 'head' || !vid)) out.push(`${i + 1}번 ${unit} ${name}: ${cut(o[f])} → ${cut(x[f])}`);
      if ((o.asset?.path || o.asset?.url || o.asset?.src || '') !== (x.asset?.path || x.asset?.url || x.asset?.src || '')) out.push(`${i + 1}번 ${unit} 이미지 바뀜`);
    });
    const nid = new Set(N.map(x => x.id)); O.forEach((x, i) => { if (!nid.has(x.id)) out.push(`이전 ${i + 1}번 ${unit} 삭제`); });
  }
  return out;
}
export const audioDiff = (a, b) => ['voice', 'cap', 'music', 'vol', 'sfx'].filter(k => (a?.[k] ?? null) !== (b?.[k] ?? null)).map(k => ({ voice: '목소리', cap: '자막 모양', music: '배경음악', vol: '음악 음량', sfx: '효과음' })[k]);
