// CONTENT STUDIO 영상 편집(v5.2). 대표가 직접 찍은 영상 → 소리 추출·무음 찾기(무료) → 받아 적기(Google Speech-to-Text, 유료·승인액 안)
// → 브라우저가 AI 정리(cs_cut: 자를 곳·자막 다듬기·핵심 문구)를 받아 대표가 확인 → 서버가 잘라 붙이고 자막·문구를 입혀 MP4로 만든다(무료).
// 원칙: 화면 그대로(색·형태 필터, AI 생성 없음). 차량 상태를 말하는 구간(사고·흠집·수리 등)은 자르지 못하게 서버가 막는다.
// 과금이 불확실한 받아 적기(요청 뒤 응답 없음)는 자동으로 다시 부르지 않는다.
import { ledgerOf, LIMITS as VLIM } from './content-visual.js';

export const CUT = { maxSec: 1800, maxBytes: 8 * 1024 ** 3, budgetMs: 380e3, partBase: 120, partMin: 8, partsMax: 400, tries: 2, chunkSec: 55, gap: 0.45, unitChars: 26, unitSec: 4.5, minPiece: 0.25, leaseMs: 9 * 60e3, keepDays: 7 };
// Google Speech-to-Text V2 표준 인식 단가(공식 요금표 확인 2026-12-19, 데이터 로깅 없음, 1분당 USD). 초 단위로 셈
export const STT_USD_MIN = 0.024;
export const sttWon = (sec, fx) => Math.max(1, Math.ceil(sec / 60 * STT_USD_MIN * fx));
// 차량 상태를 말하는 낱말: 이 구간은 '상태 설명'으로 표시하고 자르지 못한다(실제 매물 영상의 상태를 숨기지 않게)
export const PROTECT_RE = /사고|흠집|스크래치|기스|찍힘|긁힘|도색|판금|교환|교체|수리|누유|파손|결함|고장|침수|단점|하자|문제(?:가|는|점)|녹|부식|크랙|금이|이상\s*있/;
export const FILLER_RE = /^(어+|음+|으음|에+|아아+)[.,…]*$/;
export const SRC_RE = /^content\/[A-Za-z0-9_-]{6,40}\/raw\/src\.(mp4|mov|m4v|webm)$/;
export class CutError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

const r2 = v => Math.round(v * 100) / 100;
// '1.230s' → 1.23
export const secOf = v => typeof v === 'number' ? v : +(String(v || '0').replace(/s$/, '')) || 0;

// 받아 적은 낱말 → 자막 한 줄 단위(쉼 0.45초, 22자, 4.5초, 문장 끝에서 나눔). 서버가 만들고 브라우저는 켜고 끄기·글 고치기만 한다
export function unitsOf(words, { gap = CUT.gap, chars = CUT.unitChars, sec = CUT.unitSec } = {}) {
  const out = []; let cur = null;
  const close = () => { if (cur) { cur.t = cur.t.trim(); if (cur.t) out.push({ i: out.length, s: r2(cur.s), e: r2(cur.e), t: cur.t, keep: true, why: '', protect: PROTECT_RE.test(cur.t) }); } cur = null; };
  for (const w of words) {
    const t = String(w.w || '').trim(); if (!t) continue;
    // 군말(어·음…)은 따로 떼어 기본으로 뺀다(대표가 다시 켤 수 있다)
    if (FILLER_RE.test(t)) { close(); out.push({ i: out.length, s: r2(w.s), e: r2(w.e), t, keep: false, why: '군말', protect: false }); continue; }
    if (cur && (w.s - cur.e >= gap || (cur.t + ' ' + t).length > chars || w.e - cur.s > sec)) close();
    if (!cur) cur = { s: w.s, e: w.e, t: '' };
    cur.t += (cur.t ? ' ' : '') + t; cur.e = Math.max(cur.e, w.e);
    if (/[.?!]$/.test(t)) close();
  }
  close(); return out;
}

// 남길 구간 계산: 꺼진 단위는 빼고(상태 설명은 빼지 않음), 남은 단위 사이의 긴 쉼은 0.3초로 줄인다. 앞뒤 여유 0.12초
export function rangesOf(units, dur, { pad = 0.12, rest = 0.3, trimRest = true } = {}) {
  const keep = units.filter(u => u.keep !== false || u.protect).sort((a, b) => a.s - b.s);
  if (!keep.length) return [];
  const R = [];
  for (const u of keep) {
    const s = Math.max(0, u.s - pad), e = Math.min(dur, u.e + pad), last = R[R.length - 1];
    if (last && s - last[1] <= (trimRest ? rest : Infinity)) last[1] = Math.max(last[1], e);
    else if (last && !trimRest) last[1] = Math.max(last[1], e);
    else R.push([s, e]);
  }
  // 쉼을 줄인 자리: 뒤 구간을 rest/2만큼 앞에서 더 살려 말이 갑자기 붙지 않게
  return R.map(([s, e], i) => [r2(i ? Math.max(R[i - 1][1], s - rest / 2) : s), r2(e)]).filter(([s, e]) => e - s >= CUT.minPiece);
}
export const lenOf = R => r2(R.reduce((a, [s, e]) => a + e - s, 0));
// 원본 시각 → 편집본 시각(잘린 곳이면 null)
export function mapT(R, t) { let off = 0; for (const [s, e] of R) { if (t >= s && t <= e) return r2(off + t - s); off += e - s; } return null; }
// 원본 기준 [s,e] 글을 편집본 시각으로(구간 경계에서 나뉘면 겹치는 부분만)
export function mapSpan(R, s, e) {
  let off = 0; const out = [];
  for (const [a, b] of R) { const x = Math.max(a, s), y = Math.min(b, e); if (y - x > 0.05) out.push([r2(off + x - a), r2(off + y - a)]); off += b - a; }
  return out.length ? [out[0][0], out[out.length - 1][1]] : null;
}

// 서버 검사: 남길 구간이 원본 안에 있고 순서대로인지, 상태 설명 구간을 90% 이상 남겼는지
export function checkRanges(R, units, dur) {
  if (!Array.isArray(R) || !R.length || R.length > 400) return '남길 구간이 없습니다.';
  let prev = -1;
  for (const r of R) { if (!Array.isArray(r) || !(r[0] >= 0) || !(r[1] > r[0]) || r[1] > dur + 0.5 || r[0] < prev - 0.01) return '구간 정보가 올바르지 않습니다.'; prev = r[1]; }
  for (const u of units.filter(x => x.protect)) {
    const cov = R.reduce((a, [s, e]) => a + Math.max(0, Math.min(e, u.e) - Math.max(s, u.s)), 0);
    if (cov < (u.e - u.s) * 0.9) return `차량 상태를 말하는 구간은 자를 수 없습니다: ${u.t.slice(0, 20)}`;
  }
  return '';
}

// 자막·핵심 문구 → ASS(libass로 한 번에 입힘). 9:16은 플랫폼 버튼·설명을 피해 아래 여백을 크게
const assT = t => { const s = Math.max(0, t), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = (s % 60).toFixed(2).padStart(5, '0'); return `${h}:${String(m).padStart(2, '0')}:${x}`; };
const assEsc = t => String(t || '').replace(/[{}\\]/g, '').replace(/\n/g, '\\N');
export function assOf({ caps = [], texts = [], W, H, style = 'clean' }) {
  const u = Math.min(W, H) / 1080, vert = H > W, bottom = Math.round((vert ? 380 : 70) * u), top = Math.round((vert ? 240 : 60) * u), side = Math.round(70 * u);
  const big = style === 'bold', capSize = Math.round((big ? 74 : 62) * u), keySize = Math.round(76 * u);
  // Style 필드: Name,Fontname,Fontsize,Primary,Secondary,Outline,Back,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding
  return `[Script Info]
ScriptType: v4.00+
PlayResX: ${W}
PlayResY: ${H}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Cap,Pretendard SemiBold,${capSize},&H00FFFFFF,&H00FFFFFF,&H00000000,&H64000000,0,0,0,0,100,100,0,0,1,${Math.max(2, Math.round((big ? 6 : 4) * u))},${big ? 0 : Math.max(1, Math.round(2 * u))},2,${side},${side},${bottom},1
Style: Key,Pretendard ExtraBold,${keySize},&H00FFFFFF,&H00FFFFFF,&H00000000,&H50000000,0,0,0,0,100,100,0,0,3,${Math.round(18 * u)},0,8,${side},${side},${top},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
${caps.map(c => `Dialogue: 0,${assT(c.s)},${assT(c.e)},Cap,,0,0,0,,{\\fad(60,60)}${assEsc(c.t)}`).join('\n')}
${texts.map(c => `Dialogue: 1,${assT(c.s)},${assT(c.e)},Key,,0,0,0,,{\\fad(150,150)}${assEsc(c.t)}`).join('\n')}
`;
}

// 소리를 55초 안팎 조각으로 나눈다(동기 인식 한도 1분). 가능한 한 무음 한가운데서 자른다
export function chunksOf(dur, silences = [], max = CUT.chunkSec) {
  const out = []; let s = 0;
  while (dur - s > max) {
    const lo = s + max * 0.6, hi = s + max, cand = silences.filter(([a, b]) => (a + b) / 2 > lo && (a + b) / 2 < hi).pop();
    const cut = cand ? r2((cand[0] + cand[1]) / 2) : r2(hi); out.push([r2(s), cut]); s = cut;
  }
  out.push([r2(s), r2(dur)]); return out.filter(([a, b]) => b - a > 0.2);
}

// Google Speech-to-Text V2 동기 인식(조각마다). recognize({bytes(FLAC 16kHz mono)}) → [{w,s,e}] (조각 안 시각)
// 모델 chirp_2(us-central1)의 한국어 낱말 시각은 공식 문서로 확인 필요(이 세션에서 문서 사이트 접근 불가) → 배포 후 첫 실제 호출로 확인
export function googleStt({ fetch = globalThis.fetch, project = '', model = 'chirp_2', loc = 'us-central1' } = {}) {
  return {
    id: `google-stt:${model}`,
    async recognize({ bytes }) {
      const t = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', { headers: { 'Metadata-Flavor': 'Google' } });
      if (!t.ok) throw Object.assign(new Error(`token ${t.status}`), { free: true });
      const r = await fetch(`https://${loc}-speech.googleapis.com/v2/projects/${project}/locations/${loc}/recognizers/_:recognize`, { method: 'POST', signal: AbortSignal.timeout(110e3),
        headers: { Authorization: `Bearer ${(await t.json()).access_token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: { autoDecodingConfig: {}, languageCodes: ['ko-KR'], model, features: { enableWordTimeOffsets: true, enableAutomaticPunctuation: true } }, content: Buffer.from(bytes).toString('base64') }) });
      if (!r.ok) throw Object.assign(new Error(`stt ${r.status} ${(await r.text().catch(() => '')).slice(0, 160)}`), { free: r.status >= 400 && r.status < 500 });
      const j = await r.json(), words = [];
      for (const x of j.results || []) for (const w of x.alternatives?.[0]?.words || []) words.push({ w: w.word, s: secOf(w.startOffset), e: secOf(w.endOffset) });
      // 낱말 시각이 없으면(모델이 지원하지 않는 경우) 문장 끝 시각으로 비율 배분
      if (!words.length) { let s0 = 0; for (const x of j.results || []) { const tx = x.alternatives?.[0]?.transcript || '', e0 = secOf(x.resultEndOffset); const ws = tx.split(/\s+/).filter(Boolean), n = ws.join('').length || 1; let a = s0; for (const w of ws) { const d = (e0 - s0) * w.length / n; words.push({ w, s: r2(a), e: r2(a + d), ratio: true }); a += d; } s0 = e0; } }
      return words;
    },
  };
}

// 편집본을 조각으로 나눈다. 한 조각이 서버 제한(540초) 안에 끝나게, 화면이 크고 프레임이 많을수록 짧게(1080p30 기준 120초, 4K30 30초, HDR은 1/3)
export function partSecOf({ w, h }, fps, hdr) { return Math.max(CUT.partMin, Math.min(CUT.partBase, Math.floor(CUT.partBase * (1920 * 1080 * 30) / (w * h * fps) / (hdr ? 3 : 1)))); }
export function partsOf(ranges, fps, sec) {
  const P = []; let cur = null, off = 0;
  const push = () => { if (cur) { cur.frames = Math.max(1, Math.round(cur.len * fps)); P.push(cur); } cur = null; };
  for (let [a, b] of ranges) {
    while (b - a > 0.001) {
      if (!cur) cur = { i: P.length, off: r2(off), len: 0, ranges: [] };
      const take = Math.min(b - a, sec - cur.len); cur.ranges.push([r2(a), r2(a + take)]); cur.len = r2(cur.len + take); off += take; a += take;
      if (cur.len >= sec - 0.001) push();
    }
  }
  push(); return P;
}

// db: Firestore(admin). store: { url(path) → 파일 경로 또는 {url,headers}, get(path,file), put(path,file,mime), del?(path) }. ff: cut-render.js. stt(): 어댑터. fx(): 원/달러
export function createCut({ db, FieldValue, store, ff, stt, fx = async () => 1450, tmp, now = Date.now }) {
  const { reserve, settle } = ledgerOf({ db, FieldValue, now });
  const J = pid => db.doc(`contentJobs/c_${pid}`), P = pid => db.doc(`contentProjects/${pid}`);
  const conf = async () => (await db.doc('appSettings/contentStudio').get()).data() || {};
  const caps = s => ({ day: s.dayWon > 0 ? s.dayWon : VLIM.dayWon, month: s.monthWon > 0 ? s.monthWon : VLIM.monthWon });
  const okPid = pid => typeof pid === 'string' && /^[A-Za-z0-9_-]{6,40}$/.test(pid);
  let seq = 0;
  const kick = (pid, op, extra = {}) => db.doc(`contentJobs/c_${pid}/cuts/${op}${extra.i ?? ''}_${now()}_${seq++}`).set({ op, ...extra, at: new Date(now()) });
  const busy = j => j && ['queued', 'running'].includes(j.status) && now() - (j.leaseAt || 0) < CUT.leaseMs;

  // 시작: 올린 원본 확인 → 승인액이 받아 적기 예상액 이상인지 → 작업 문서 + 트리거
  async function start({ pid, approvedWon, by }) {
    if (!okPid(pid)) throw new CutError('bad-request', '프로젝트가 올바르지 않습니다.');
    const p = (await P(pid).get()).data(); if (!p || p.kind !== 'cut') throw new CutError('bad-request', '촬영 영상 편집 프로젝트가 아닙니다.');
    const src = p.cut?.src, dur = +p.cut?.dur || 0;
    if (!SRC_RE.test(src || '') || !src.startsWith(`content/${pid}/`)) throw new CutError('bad-request', '원본 영상을 먼저 올려 주세요.');
    if (!(dur > 0.5) || dur > CUT.maxSec + 1) throw new CutError('bad-request', `영상 길이는 ${CUT.maxSec / 60}분까지 편집할 수 있어요.`);
    const j = (await J(pid).get()).data();
    if (busy(j)) throw new CutError('busy', '이미 처리 중입니다.');
    const est = sttWon(dur, await fx());
    if (!(+approvedWon >= est)) throw new CutError('bad-request', `받아 적기 예상 비용(${est}원)을 승인해 주세요.`);
    await J(pid).set({ kind: 'cut', pid, status: 'queued', leaseAt: now(), step: 'audio', approvedWon: +approvedWon, est, by, at: new Date(now()), err: '' }, { merge: true });
    await kick(pid, 'hear'); return { ok: true, est };
  }
  // 편집본 만들기(받아 적기·AI 비용 없음): 브라우저가 보낸 남길 구간·자막·문구를 서버가 다시 검사
  async function render({ pid, ranges, caps: cs, texts, style, by }) {
    if (!okPid(pid)) throw new CutError('bad-request', '프로젝트가 올바르지 않습니다.');
    const [p, j] = await Promise.all([P(pid).get(), J(pid).get()]).then(x => x.map(d => d.data())); if (!p || p.kind !== 'cut' || !j) throw new CutError('bad-request', '받아 적기를 먼저 마쳐 주세요.');
    if (busy(j)) throw new CutError('busy', '이미 처리 중입니다.');
    const err = checkRanges(ranges, j.units || [], +j.dur || +p.cut?.dur || 0); if (err) throw new CutError('bad-request', err);
    const clean = (a, n, k) => (Array.isArray(a) ? a : []).slice(0, n).map(c => ({ s: r2(+c.s || 0), e: r2(+c.e || 0), t: String(c.t || '').replace(/\s+/g, ' ').trim().slice(0, k) })).filter(c => c.t && c.e > c.s);
    await J(pid).set({ status: 'queued', leaseAt: now(), step: 'render', err: '', edit: { ranges: ranges.flatMap(r => [r2(r[0]), r2(r[1])]), caps: clean(cs, 3000, 60), texts: clean(texts, 30, 24), style: style === 'bold' ? 'bold' : 'clean', by, at: new Date(now()) } }, { merge: true });
    await kick(pid, 'render'); return { ok: true };
  }
  const status = async ({ pid }) => { if (!okPid(pid)) throw new CutError('bad-request', '프로젝트가 올바르지 않습니다.'); return (await J(pid).get()).data() || null; };

  // 트리거 작업(서버). hear 소리 추출·무음·받아 적기(길면 이어서) / render 조각 계획 / part 조각 하나 / join 잇기 + 소리
  async function work(pid, task) {
    const op = task.op, ref = J(pid), j = (await ref.get()).data(); if (!j || !['queued', 'running'].includes(j.status)) return 'skip';
    const t0 = now(); await ref.set({ status: 'running', leaseAt: t0 }, { merge: true });
    const set = o => ref.set({ ...o, leaseAt: now() }, { merge: true });
    const p = (await P(pid).get()).data() || {};
    try {
      const src = await store.url(p.cut.src);
      if (op === 'part') return await partWork(pid, j, task, src, set);
      if (op === 'join') return await joinWork(pid, j, task, src, set, p);
      const info = await ff.probe(src);
      if (!info.ok) return await set({ status: 'failed', err: '영상을 읽지 못했어요. 휴대폰 기본 카메라 MP4·MOV로 올려 주세요.' });
      if (info.dur > CUT.maxSec + 1) return await set({ status: 'failed', err: `영상 길이는 ${CUT.maxSec / 60}분까지예요.` });
      if (op === 'render') {
        const e = { ...j.edit, ranges: pair(j.edit.ranges) }, size = ff.fit(info), fps = ff.fpsOf(info.fps), rid = String(t0);
        const caps = [], texts = [];
        for (const c of e.caps) { const m = mapSpan(e.ranges, c.s, c.e); if (m) caps.push({ s: m[0], e: m[1], t: c.t }); }
        for (const c of e.texts) { const m = mapSpan(e.ranges, c.s, c.e); if (m) texts.push({ s: m[0], e: Math.max(m[1], m[0] + 2), t: c.t }); }
        const parts = partsOf(e.ranges, fps, partSecOf(size, fps, info.hdr));
        if (parts.length > CUT.partsMax) return await set({ status: 'failed', err: '영상이 너무 길거나 커서 나눠 처리할 수 없어요. 더 짧게 나눠 올려 주세요.' });
        await set({ step: 'render', joining: false, out: null, render: { id: rid, size, fps, hdr: !!info.hdr, rate: ff.rateOf(size, fps), hasAudio: !!info.acodec, n: parts.length, caps, texts, style: e.style, parts: parts.map(x => ({ i: x.i, off: x.off, len: x.len, frames: x.frames, ranges: x.ranges.flat() })), at: t0 }, pst: Object.fromEntries(parts.map(x => [x.i, 'todo'])) });
        for (const x of parts) await kick(pid, 'part', { i: x.i, rid, n: 0 });
        return 'planned';
      }
      // hear: 소리 → FLAC 16kHz mono(Storage에 보관, 이어 할 때 다시 뽑지 않음) → 무음 → 조각별 받아 적기
      if (!info.acodec) return await set({ status: 'failed', err: '소리가 없는 영상이에요. 자막·자르기는 말소리로 정해요.' });
      const wav = tmp('a.flac'), flac = `content/${pid}/cut/audio.flac`;
      let sil = j.silences, chunks = j.chunks;
      if (j.flac === flac && Array.isArray(chunks) && chunks.length) await store.get(flac, wav);
      else {
        await set({ step: 'audio', dur: info.dur, w: info.w, h: info.h, unknown: false });
        await ff.audio(src, wav); await store.put(flac, wav, 'audio/flac');
        sil = (await ff.silences(wav)).slice(0, 1500);
        chunks = chunksOf(info.dur, sil).map(([a, b]) => ({ a, b, st: 'todo', words: [] }));
        await set({ step: 'stt', flac, silences: sil.flat(), chunks });
      }
      const rate = await fx(), S = await conf(), engine = stt();
      let spent = chunks.reduce((a, c) => a + (c.won || 0), 0);
      for (let i = 0; i < chunks.length; i++) {
        const c = chunks[i]; if (c.st === 'done') continue;
        if (c.st === 'calling') { await set({ status: 'failed', step: 'stt', err: '받아 적기 응답을 받지 못한 조각이 있어요. 비용이 이미 났을 수 있어 자동으로 다시 하지 않았어요.', unknown: true }); return 'unknown'; }
        if (now() - t0 > CUT.budgetMs) { await set({ status: 'queued', chunks }); await kick(pid, 'hear'); return 'more'; } // 긴 영상: 서버 제한 전에 끊고 이어서
        const won = sttWon(c.b - c.a, rate);
        if (spent + won > (j.approvedWon || 0) + chunks.length) { await set({ status: 'failed', err: '승인한 금액을 넘어 멈췄어요.' }); return 'cap'; }
        if ((await reserve(won, caps(S), 'stt', 'google')) !== 'ok') { await set({ status: 'failed', err: '오늘 또는 이번 달 제작 한도에 닿았어요. 설정에서 한도를 확인해 주세요.' }); return 'limit'; }
        c.st = 'calling'; await set({ chunks });
        const piece = tmp(`c${i}.flac`); await ff.slice(wav, piece, c.a, c.b);
        try {
          const ws = await engine.recognize({ bytes: await ff.read(piece) });
          c.words = ws.map(w => ({ w: w.w, s: r2(c.a + w.s), e: r2(c.a + w.e) })); c.ratio = ws.some(w => w.ratio); c.st = 'done'; c.won = won; spent += won;
          await set({ chunks, spentWon: FieldValue.increment(won), sttDone: chunks.filter(x => x.st === 'done').length });
          await P(pid).set({ cost: { actualWon: FieldValue.increment(won) } }, { merge: true });
        } catch (e) {
          if (e.free) { await settle(-won, 'stt', 'google'); c.st = 'todo'; await set({ chunks, status: 'failed', err: `받아 적기를 하지 못했어요(${String(e.message).slice(0, 60)}).` }); return 'failed'; }
          await set({ chunks, status: 'failed', err: '받아 적기 응답을 받지 못했어요. 비용이 났을 수 있어 자동으로 다시 하지 않았어요.', unknown: true }); return 'unknown';
        }
      }
      const units = unitsOf(chunks.flatMap(c => c.words));
      await set({ status: 'heard', step: 'ai', units, engine: engine.id, ratio: chunks.some(c => c.ratio) });
      return 'heard';
    } catch (e) {
      if (op === 'part') throw e;
      await set({ status: 'failed', err: '처리 중 문제가 생겼어요. 다시 시도해 주세요.', detail: String(e?.message || '').slice(0, 200) }); throw e;
    }
  }
  const pair = a => { const o = []; for (let i = 0; i < a.length; i += 2) o.push([a[i], a[i + 1]]); return o; };
  const partPath = (pid, rid, i) => `content/${pid}/cut/p/${rid}-${String(i).padStart(3, '0')}.mp4`;
  async function partWork(pid, j, { i, rid, n = 0 }, src, set) {
    const R = j.render; if (!R || R.id !== rid || j.pst?.[i] === 'done') return 'stale';
    const x = R.parts.find(z => z.i === i), ranges = pair(x.ranges), ss = Math.max(0, ranges[0][0] - 1), out = tmp(`p${i}.mp4`);
    const win = c => c.e > x.off && c.s < x.off + x.len, rel = c => ({ s: Math.max(0, c.s - x.off), e: Math.min(x.len, c.e - x.off), t: c.t });
    try {
      await ff.part({ src, out, ss, to: ranges[ranges.length - 1][1] + 1, ranges, frames: x.frames, size: R.size, fps: R.fps, hdr: R.hdr, rate: R.rate, tmp, tag: i,
        ass: assOf({ caps: R.caps.filter(win).map(rel), texts: R.texts.filter(win).map(rel), W: R.size.w, H: R.size.h, style: R.style }) });
      await store.put(partPath(pid, rid, i), out, 'video/mp4');
    } catch (e) {
      if (n + 1 < CUT.tries) { await set({}); await kick(pid, 'part', { i, rid, n: n + 1 }); return 'retry'; }
      await set({ status: 'failed', err: '편집본을 만들지 못했어요. 다시 시도해 주세요.', detail: `part ${i}: ${String(e?.message || '').slice(0, 160)}` }); return 'failed';
    }
    await set({ pst: { [i]: 'done' } });
    // 모든 조각이 끝났으면 한 번만 잇기를 낸다
    const go = await db.runTransaction(async t => { const d = (await t.get(J(pid))).data(); if (d.render?.id !== rid || d.joining || d.status !== 'running' || !Object.values(d.pst || {}).every(v => v === 'done')) return false; t.set(J(pid), { joining: true, step: 'join', leaseAt: now() }, { merge: true }); return true; });
    if (go) await kick(pid, 'join', { rid });
    return 'part';
  }
  async function joinWork(pid, j, { rid }, src, set, p = {}) {
    const R = j.render; if (!R || R.id !== rid) return 'stale';
    const files = [];
    for (const x of R.parts) { const f = tmp(`j${x.i}.mp4`); await store.get(partPath(pid, rid, x.i), f); files.push(f); await set({}); }
    let a = null; if (R.hasAudio) { a = tmp('a.m4a'); await ff.audioCut({ src, out: a, ranges: pair(j.edit.ranges), tmp }); await set({}); }
    const out = tmp('final.mp4'); await ff.join({ parts: files, audio: a, out, tmp });
    const q = await ff.probe(out), name = `content/${pid}/cut/final-${rid}.mp4`;
    if (!q.ok) return await set({ status: 'failed', err: '편집본을 만들지 못했어요. 다시 시도해 주세요.' });
    await store.put(name, out, 'video/mp4', `${String(p.title || 'partners').replace(/[\\/:*?"<>|\r\n]/g, '').slice(0, 60) || 'partners'}.mp4`); // 내려받을 때 파일 이름(PC에 저장)
    const tb = tmp('t.jpg'), th = `content/${pid}/cut/thumb-${rid}.jpg`; await ff.thumb(out, tb, Math.min(1, q.dur / 2)).then(() => store.put(th, tb, 'image/jpeg')).catch(() => {});
    // 완성본은 대표 PC에 저장하고 서버에는 쌓아 두지 않는다(보관함 자산으로 등록하지 않음, keepDays 뒤 자동 삭제)
    await set({ status: 'done', step: 'render', out: { path: name, thumb: th, dur: q.dur, w: q.w, h: q.h, fps: R.fps, at: new Date(now()) } });
    await P(pid).set({ stage: 'review', updatedAt: new Date(now()) }, { merge: true });
    if (store.del) await Promise.all(R.parts.map(x => store.del(partPath(pid, rid, x.i)).catch(() => {})));
    return 'rendered';
  }
  // 서버 파일 지우기: 원본·소리·조각·편집본을 모두 지운다(자막·편집 기록은 프로젝트에 남는다). PC에 저장한 뒤 대표가 누르거나 sweep이 부른다
  async function clean({ pid }) {
    if (!okPid(pid)) throw new CutError('bad-request', '프로젝트가 올바르지 않습니다.');
    const [p, j] = await Promise.all([P(pid).get(), J(pid).get()]).then(x => x.map(d => d.data())); if (!p || p.kind !== 'cut') throw new CutError('bad-request', '촬영 영상 편집 프로젝트가 아닙니다.');
    if (busy(j)) throw new CutError('busy', '처리 중에는 지울 수 없어요.');
    await store.delPrefix(`content/${pid}/raw/`); await store.delPrefix(`content/${pid}/cut/`);
    if (j) await J(pid).set({ status: 'cleaned', out: null, flac: '', cleanedAt: new Date(now()) }, { merge: true });
    await P(pid).set({ cut: { src: '', gone: true }, updatedAt: new Date(now()) }, { merge: true });
    return { ok: true };
  }
  // 하루 한 번: 마지막 작업 뒤 keepDays가 지난 영상 파일을 지운다(서버에 쌓이지 않게)
  async function sweep() {
    const ms = t => t?.toMillis ? t.toMillis() : t instanceof Date ? t.getTime() : +t || 0, out = [];
    const L = await db.collection('contentProjects').where('kind', '==', 'cut').limit(300).get();
    for (const d of L.docs) {
      const p = d.data(); if (!p.cut?.src || p.cut.gone) continue;
      const j = (await J(d.id).get()).data(), last = Math.max(ms(p.updatedAt), ms(p.createdAt), j?.leaseAt || 0);
      if (now() - last > CUT.keepDays * 86400e3 && !busy(j)) { await clean({ pid: d.id }).then(() => out.push(d.id)).catch(() => {}); }
    }
    return out;
  }
  return { start, render, status, work, clean, sweep };
}
