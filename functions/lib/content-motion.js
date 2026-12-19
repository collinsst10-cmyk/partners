// CONTENT STUDIO MOTION ENGINE(v4.73 PHASE 06). PHASE 04 스토리보드 + PHASE 05 시각 자료 → 장면별 영상 방식 자동 결정 → 서버 비동기 렌더 → 하나의 MP4.
// 우선순위: 1 같은 조건 영상 재사용 → 2 모션 그래픽 → 3 사진 영상화 → 4 AI 영상(꼭 필요한 장면만, 설정·예산 안, 실제 매물 콘텐츠 금지를 서버가 강제).
// 작업은 브라우저와 무관하게 Firestore 트리거로 장면마다 따로 돈다(앱을 닫아도 계속, 다시 열면 상태 복원, 실패 장면만 다시).
// 과금이 불확실한 AI 영상(요청 뒤 응답을 못 받음)은 자동으로 다시 부르지 않는다: 저장된 외부 작업 ID로 상태만 다시 조회한다.
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { ledgerOf, LIMITS as VLIM } from './content-visual.js';
import { tcWon, tcVoiceOk, tcText, TYPECAST } from './content-audio.js';
import { voiceOf, capOf, segments, ssmlOf, ttsKey, ttsWon, timing, sceneDur, captionTrack, sfxPlan, pickMusic, regroup, srt, vtt, spoken, SOUND, MIX, MOODS, TTS_VOICES } from './content-audio.js';

// AI 영상 모델(Vertex AI Veo 3.1, 공식 요금표 확인 2026-12-18, 생성 1초당 USD, 오디오 없이). 교체 가능 — 같은 start/poll 모양의 어댑터만 더하면 된다
export const VID_MODELS = {
  'veo-3.1-lite-generate-001': { label: 'Veo 3.1 Lite', usd: { '720p': 0.03, '1080p': 0.05 } },
  'veo-3.1-fast-generate-001': { label: 'Veo 3.1 Fast', usd: { '720p': 0.08, '1080p': 0.10 } },
  'veo-3.1-generate-001': { label: 'Veo 3.1', usd: { '720p': 0.20, '1080p': 0.20 } },
};
export const VID_DEFAULT = 'veo-3.1-lite-generate-001';
export const VID_SECS = [4, 6, 8]; // Veo 3.1 생성 길이(초)
export const FPS = 30;
export const SIZE = { vert: { w: 1080, h: 1920, ratio: '9:16' }, long: { w: 1920, h: 1080, ratio: '16:9' } };
export const MLIM = { scenes: 40, maxSec: 600, tries: 2, leaseMs: 9 * 60e3, pollMs: 8e3, pollMax: 60, vidPer: { guide: 1, care: 1, brand: 3, battle: 8 } };
// 애니메이션 제작(v4.98, 차 배틀 등): 모든 장면을 최상위 AI 영상 모델로 만들고, 캐릭터 기준 그림(cast)을 참조 이미지로 넣어 모습을 고정한다.
// 기본 꺼짐. 대표가 설정에서 켜고 콘텐츠 1개 한도(capWon)를 직접 정해야만 돈다(하루·월 한도도 그대로 적용)
export const ANIME = { types: ['battle'], model: 'veo-3.1-generate-001', res: '1080p', refs: 3, style: 'High-end 2D anime action style, cel shading, dynamic camera, speed lines, dramatic lighting. Original car characters only: no real brand logos, emblems, badges or license plates.' };
export const isAnime = P => ANIME.types.includes(P?.type);
export const animeOn = s => s?.anime?.on === true && +s.anime.capWon > 0;
// 렌더 컴퓨팅 비용(추정값, 2vCPU·2GiB 실행 1초당 USD. 실제 단가는 미확인 → 청구서로 확인)
const RENDER_USD_PER_SEC = 0.000053;
const LISTING_TYPES = ['listing_new', 'price_drop', 'long_stock', 'review'];
export class MotionError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

// 스타일별 모션 프리셋: 확대 폭, 글자 등장 시간·거리, 전환 종류·길이, 강조색, 그래픽 배경, 사진 그림자
const base = { zoom: 0.08, inSec: 0.55, rise: 40, trans: { kind: ['fade'], sec: 0.4 }, accent: '#FFFFFF', bg: ['#0E0E10', '#1C1D21'], shade: 0.6, words: false };
export const PRESETS = {
  cinematic: { ...base, zoom: 0.1, inSec: 0.9, rise: 24, trans: { kind: ['fade', 'fadeblack'], sec: 0.7 }, accent: '#E9DCC4', bg: ['#0B0B0D', '#2B2620', '#5E4C38'], shade: 0.7 },
  documentary: { ...base, zoom: 0.06, trans: { kind: ['fade'], sec: 0.5 }, accent: '#F2F2EE', bg: ['#1D1F22', '#3B3F44'] },
  viral: { ...base, zoom: 0.12, inSec: 0.25, rise: 60, trans: { kind: ['slideleft', 'wipeleft'], sec: 0.25 }, accent: '#FF3B3B', bg: ['#111111', '#2B2B2B', '#C8102E'], words: true },
  news: { ...base, inSec: 0.4, trans: { kind: ['wipeleft'], sec: 0.35 }, accent: '#FF4D3D', bg: ['#0F1A2B', '#1D2C45'] },
  infographic: { ...base, zoom: 0.05, inSec: 0.45, trans: { kind: ['slideleft'], sec: 0.35 }, accent: '#7FD1FF', bg: ['#121417', '#22262C'] },
  magazine: { ...base, zoom: 0.07, inSec: 0.8, rise: 20, trans: { kind: ['fade', 'circleopen'], sec: 0.6 }, accent: '#F1E7D8', bg: ['#2A2723', '#4A443C'] },
  story: { ...base, inSec: 0.7, trans: { kind: ['fade'], sec: 0.6 }, accent: '#FFD9A8', bg: ['#2A1F18', '#5A4332'] },
  humor: { ...base, zoom: 0.12, inSec: 0.25, rise: 70, trans: { kind: ['slideup', 'slideleft'], sec: 0.25 }, accent: '#FFE14D', bg: ['#1B1B1B', '#3A3A1A'], words: true },
  minimal: { ...base, zoom: 0.05, inSec: 0.8, rise: 16, trans: { kind: ['fade'], sec: 0.6 }, accent: '#FFFFFF', bg: ['#0E0E0E', '#1E1E1E'] },
  ceo: { ...base, trans: { kind: ['fade'], sec: 0.4 }, accent: '#FFFFFF', bg: ['#16181A', '#303437'] },
};
export const presetOf = s => PRESETS[s] || PRESETS.minimal;
export const isListing = P => !!P?.vid || LISTING_TYPES.includes(P?.type);
export const keyOf = o => createHash('sha256').update(JSON.stringify(o)).digest('hex').slice(0, 32);
const won = (usd, fx) => Math.ceil(usd * fx);

// 장면 글에서 셀 숫자 찾기(카운트업). 예: '20만 km', 'SOH 97%', '1,200만원'
export function numOf(t) {
  const m = /(\d{1,3}(?:,\d{3})+|\d+(?:\.\d+)?)\s*(만\s*km|km|%|만원|원|년|kWh|분|초|배)/.exec(String(t || ''));
  if (!m) return null; const to = +m[1].replace(/,/g, ''); if (!isFinite(to) || to <= 0) return null;
  return { from: 0, to, suf: m[2].replace(/\s/g, ''), pre: '' };
}
// 'A vs B', 'A 대비 B' 같은 비교(숫자 둘)
export function cmpOf(t) {
  const s = String(t || ''); if (!/vs|대비|비교|→/i.test(s)) return null;
  const n = [...s.matchAll(/(?:([가-힣A-Za-z]{1,8})\s*)?(\d[\d,.]*\s*(?:%|km|만원|원|년|kWh)?)/g)].map(z => ({ l: z[1] || '', v: z[2].trim() })).slice(0, 2);
  return n.length === 2 ? n.map((z, i) => ({ l: z.l || (i ? '이후' : '이전'), v: z.v })) : null;
}

// 장면별 영상 방식 결정(서버가 최종 판단). photo = 이미 준비된 실제·보관함·AI 이미지가 있는 장면
export function decide(P, x, { aiVideo = false, vidLeft = 0 } = {}) {
  const a = x.asset || {}, hasImg = !!(a.url || a.path) && ['listing', 'asset', 'ai'].includes(a.src);
  if (isAnime(P) && aiVideo && vidLeft > 0 && !isListing(P)) return 'ai_video'; // 애니메이션: 모든 장면이 AI 영상
  if (x.vis === 'ai_vid' && aiVideo && vidLeft > 0 && !isListing(P)) return 'ai_video';
  if (hasImg && !['typo', 'motion'].includes(x.vis)) return 'photo';
  if (hasImg && isListing(P)) return 'photo';
  return 'graphic';
}

// 스토리보드 → 장면 렌더 목록. 길이는 스토리보드 그대로(1초 이상 정수), 전체 길이 상한 600초
// 화면 글 정리(v4.83): 기획 메모 같은 표현(괄호 주석, ≈, '기준' 안내)을 시청자용 글에서 뺀다
export const screenText = t => String(t || '').replace(/\s*[（(][^)）]{0,40}(기준|표기|참고|출처|확인)[^)）]{0,20}[)）]/g, '').replace(/[※*][^/]*$/, '').replace(/≈\s*/g, '약 ').replace(/\s{2,}/g, ' ').trim();
// 'A / B / C', 'A → B → C' 처럼 3개 이상 나열이면 단계 화면으로
export function stepsOf(t) { const m = screenText(t).split(/\s*(?:\/|→|->|▶|·|,)\s*/).map(s => s.trim()).filter(Boolean); return m.length >= 3 && m.length <= 6 && m.every(s => s.length <= 16) ? m : null; }
export function timeline(P, b, opt = {}) {
  const sz = SIZE[b.k]; if (!sz) throw new MotionError('bad-request', '영상 단위(세로·가로)만 만들 수 있습니다.');
  const pre = presetOf(P.style), L = (b.scenes || []).slice(0, MLIM.scenes), type = P.type || '';
  let vidLeft = opt.aiVideo ? (MLIM.vidPer[type] || 0) : 0, t = 0;
  const car = P.car || {}, listing = isListing(P), ctaRaw = String(P.plan?.cta || '').trim(), cta = (ctaRaw.length > 24 ? ctaRaw.slice(0, 25).replace(/\s+\S*$/, '') : ctaRaw) || (listing ? 'PARTNERS에서 확인하기' : ''); // 버튼 글은 낱말 중간에서 자르지 않는다
  return L.map((x, i) => {
    const nv = opt.narr?.[String(x.id)], plan = Math.max(1, Math.min(60, Math.round(+x.dur || 1))), dur = nv?.dur ? Math.max(sceneDur(nv.dur, 0), x.hold === true ? plan : 0) : plan; t += dur; // 내레이션 장면은 말 길이에 맞추되, 대표가 길이를 직접 정했으면(hold) 그보다 짧게 하지 않는다
    const engine = decide(P, x, { aiVideo: opt.aiVideo, vidLeft }); if (engine === 'ai_video') vidLeft--;
    const role = x.role || '', last = i === L.length - 1, text = `${x.sub || ''} ${x.say || ''}`;
    let kind = engine === 'graphic' ? 'kinetic' : 'photo';
    const o = { id: String(x.id || `s${i}`).replace(/[^\w-]/g, '').slice(0, 40) || `s${i}`, i, n: L.length, dur, engine, ...sz, preset: pre, style: P.style || 'minimal', head: '', sub: screenText(x.sub).slice(0, 80), brand: i === 0 ? 'intro' : '', move: ['in', 'out', 'left', 'right', 'up', 'down'].includes(x.cam) ? x.cam : ['in', 'left', 'out', 'right', 'up'][i % 5], look: String(P.plan?.look || '').slice(0, 20), kicker: String(x.kick || '').slice(0, 14) };
    if (last && ['ending', 'cta'].includes(role)) { kind = 'cta'; o.cta = cta; }
    else if (type === 'price_drop' && car.priceWas && car.price && (i === 0 || role === 'hook' || role === 'offer')) { kind = 'price'; o.price = { was: +car.priceWas, now: +car.price }; }
    else if (listing && car.facts?.length && ['proof', 'body', 'info'].includes(role) && !L.slice(0, i).some(z => z._specs)) { kind = 'specs'; o.facts = car.facts.slice(0, 5); x._specs = 1; }
    else if (Array.isArray(x.data) && x.data.length >= 2) { kind = 'chart'; o.data = x.data.slice(0, 8).map(d => ({ l: String(d.l || ''), v: +d.v || 0, t: d.t })); }
    else if (cmpOf(text)) { kind = 'compare'; o.cmp = cmpOf(text); }
    else if (engine === 'graphic' && stepsOf(x.sub)) { kind = 'steps'; o.steps = stepsOf(x.sub); o.sub = o.kicker || ''; o.kicker = ''; }
    else if (engine === 'graphic' && (i === 0 || role === 'hook')) { kind = 'kinetic'; o.head = o.sub; o.sub = ''; } // 첫 1~3초는 큰 글자로 시선을 잡는다
    else if (engine === 'graphic' && numOf(x.sub)) { kind = 'count'; o.num = numOf(x.sub); }
    o.kind = kind; o.say = String(x.say || '').slice(0, 400);
    o.capStyle = opt.capStyle || null; if (nv?.caps?.length && o.capStyle && o.capStyle !== 'none') { o.caps = nv.caps; o.lead = MIX.lead; }
    if (engine === 'photo') o.bg = { src: x.asset.src, path: x.asset.path || null, url: x.asset.url || null, ai: x.asset.src === 'ai' };
    if (engine === 'ai_video') o.vid = { prompt: `${String(x.vidP || x.imgP || x.shot || '').slice(0, 600)}${isAnime(P) ? ` ${ANIME.style}` : ''}`, secs: VID_SECS.find(s => s >= dur) || 8, ...(isAnime(P) ? { cast: (P.cast || []).filter(c => c?.path).slice(0, ANIME.refs).map(c => String(c.path)) } : {}) };
    // 화면 출처 표시(오인 방지): 실제 매물 사진 / AI 생성
    if (o.bg?.ai || engine === 'ai_video') o.tag = 'AI 생성 장면'; else if (o.bg?.src === 'listing') o.tag = '';
    o.key = keyOf(['c2', o.steps, i, L.length, o.look, o.kicker, engine, kind, o.style, o.w, o.h, dur, o.head, o.sub, o.cta, o.price, o.facts, o.data, o.cmp, o.num, o.bg?.path || o.bg?.url, o.move, o.brand, o.vid?.prompt, o.vid?.cast, o.caps, o.capStyle]);
    return o;
  });
}

// 예상 비용: AI 영상(생성 초 × 단가) + 렌더(컴퓨팅, 따로). 원 단위 올림
export function estimate(tl, { model = VID_DEFAULT, res = '720p', fx = 1450, tc = false } = {}) {
  const m = VID_MODELS[model] || VID_MODELS[VID_DEFAULT], vSecs = tl.filter(s => s.engine === 'ai_video').reduce((a, s) => a + s.vid.secs, 0);
  const frames = tl.reduce((a, s) => a + (s.dur + 1) * FPS, 0);
  const sayChars = tl.reduce((a, s) => a + String(s.say || '').replace(/\s/g, '').length, 0);
  return { ttsWon: sayChars ? Math.ceil(sayChars * 1.6 * (tc ? TYPECAST.usd : 16) / 1e6 * fx) + tl.filter(s => s.say).length : 0, sayChars, vidWon: won(vSecs * (m.usd[res] || m.usd['720p']), fx), vidSecs: vSecs, renderWon: Math.max(1, won(frames * 0.03 * RENDER_USD_PER_SEC * 1.5, fx)), frames };
}

/* ---------- 작업 관리 ----------
  contentJobs/m_{pid}: { status queued|running|assembling|done|failed|canceled, runId, board, w,h,ratio,fps, order[], scenes{sid:{…state…}}, final{}, est{}, approvedWon, spentWon, audio:'none' }
  contentJobs/m_{pid}/scenes/{tid}: 트리거 문서({sid}|{final}) — 만들 때마다 장면 하나를 서버가 처리한다(클라이언트 접근 없음) */
export function createMotion({ db, FieldValue, store, render, veo, tts, tcast = null, secrets = null, fx = async () => 1450, now = Date.now, newId = () => randomUUID().replace(/-/g, '').slice(0, 20), tmp }) {
  const { reserve, settle } = ledgerOf({ db, FieldValue, now });
  const conf = async () => (await db.doc('appSettings/contentStudio').get()).data() || {};
  const jref = pid => db.doc(`contentJobs/m_${pid}`);
  const kick = (pid, body) => db.collection(`contentJobs/m_${pid}/scenes`).doc(`${body.sid || 'final'}_${newId().slice(0, 8)}`).set({ ...body, at: new Date(now()) });
  const caps = s => ({ day: +s.dayWon > 0 ? +s.dayWon : VLIM.dayWon, month: +s.monthWon > 0 ? +s.monthWon : VLIM.monthWon });

  async function project(pid) {
    if (!/^[\w-]{6,40}$/.test(pid || '')) throw new MotionError('bad-request', '프로젝트가 없습니다.');
    const p = await db.doc(`contentProjects/${pid}`).get(); if (!p.exists) throw new MotionError('bad-request', '프로젝트가 없습니다.');
    return { id: pid, ...p.data() };
  }

  // 시작: 계획을 장면 목록으로 바꾸고, 비용을 계산해 승인액 안이면 장면 작업을 낸다
  async function start({ pid, board = 'vert', approvedWon = 0, by = '' }) {
    const P = await project(pid), b = (P.plan?.boards || []).find(z => z.k === board);
    if (!b?.scenes?.length) throw new MotionError('bad-request', '영상 스토리보드가 없습니다.');
    const s = await conf(), rate = await fx(), anime = isAnime(P);
    if (anime && !animeOn(s)) throw new MotionError('bad-request', '애니메이션 제작은 설정에서 켜고 한도를 정한 뒤에 만들 수 있습니다.');
    if (anime && !(P.cast || []).some(c => c?.path)) throw new MotionError('bad-request', '캐릭터 기준 그림을 먼저 만들어 주세요.');
    const aiVideo = (anime || s.aiVideo === true) && !isListing(P);
    const model = anime ? ANIME.model : VID_MODELS[s.vidModel] ? s.vidModel : VID_DEFAULT, res = anime ? ANIME.res : s.vidRes === '1080p' ? '1080p' : '720p';
    // 음향(v4.74): 프로젝트의 audio 설정(없으면 모두 자동). 대표 스타일은 음성 합성을 하지 않고 실제 녹음만 쓴다
    const A = P.audio || {}, aud = { voice: A.voice === 'none' ? 'none' : TTS_VOICES[A.voice] ? A.voice : 'auto', cap: capOf(P.style, A.cap), music: typeof A.music === 'string' ? A.music.slice(0, 40) : 'auto', vol: [0.5, 1, 1.6].includes(+A.vol) ? +A.vol : 1, sfx: A.sfx !== false };
    const voicing = aud.voice !== 'none' && b.scenes.some(x => String(x.say || '').trim());
    let tl = timeline(P, b, { aiVideo, capStyle: aud.cap });
    if (tl.reduce((a, x) => a + x.dur, 0) > MLIM.maxSec) throw new MotionError('bad-request', `영상은 ${MLIM.maxSec / 60}분까지 만들 수 있습니다.`);
    const approved = Math.max(0, Math.round(+approvedWon || 0)), cap = anime ? Math.round(+s.anime.capWon) : s.tiers?.signature ? Math.max(+s.tiers.signature, 15000) : 15000;
    if (approved > cap) throw new MotionError('bad-request', `한 콘텐츠의 승인액은 ${cap.toLocaleString()}원까지입니다.`);
    let est = estimate(tl, { model, res, fx: rate, tc: s.voiceEngine === 'typecast' && tcVoiceOk(s.tcVoice) });
    // 승인액이 AI 영상 비용보다 작으면 AI 영상 장면을 사진·그래픽으로 바꾼다(저비용 대체)
    if (est.vidWon > approved && anime) throw new MotionError('bad-request', `애니메이션은 AI 영상 장면이 꼭 필요합니다. 예상 ${est.vidWon.toLocaleString()}원 이상을 승인해 주세요.`); // 애니메이션은 그래픽으로 바꿔 만들지 않는다(저품질 방지)
    if (est.vidWon > approved) { tl = timeline(P, b, { aiVideo: false, capStyle: aud.cap }); est = estimate(tl, { model, res, fx: rate, tc: s.voiceEngine === 'typecast' && tcVoiceOk(s.tcVoice) }); }
    const ref = jref(pid), runId = newId();
    const ok = await db.runTransaction(async t => {
      const j = (await t.get(ref)).data() || {};
      if (['queued', 'voicing', 'running', 'assembling'].includes(j.status) && j.at && now() - +new Date(j.at) < 30 * 60e3 && j.board === board) return false;
      const prev = j.scenes || {}, scenes = {};
      for (const x of tl) { const o = prev[x.id]; scenes[x.id] = o && o.key === x.key && o.state === 'ready' ? o : { i: x.i, key: x.key, engine: x.engine, kind: x.kind, dur: x.dur, state: 'queued', tries: 0 }; }
      t.set(ref, { status: voicing ? 'voicing' : 'running', aud, aiVideo: aiVideo && est.vidSecs > 0, voice: j.voice || {}, voiceLease: 0, runId, board, ...SIZE[board], fps: FPS, order: tl.map(x => x.id), tl, scenes, final: null, est: { ...est, model: est.vidSecs ? model : null, res }, approvedWon: approved, spentWon: j.runId ? j.spentWon || 0 : 0, renderMs: 0, audio: 'none', by, at: new Date(now()), startedAt: new Date(now()) });
      return true;
    });
    if (!ok) throw new MotionError('busy', '이미 영상을 만드는 중입니다. 진행 상황을 확인해 주세요.');
    const J = (await ref.get()).data();
    if (voicing) { await kick(pid, { voice: true, runId }); return view(J); }
    await Promise.all(tl.filter(x => J.scenes[x.id].state !== 'ready').map(x => kick(pid, { sid: x.id, runId })));
    if (tl.every(x => J.scenes[x.id].state === 'ready')) await kick(pid, { final: true, runId });
    return view(J);
  }
  const view = J => J && ({ status: J.status, board: J.board, est: J.est, aud: J.aud || null, voiced: Object.values(J.voice || {}).filter(v => v.path).length, spentWon: J.spentWon || 0, approvedWon: J.approvedWon, final: J.final || null, audio: J.audio,
    scenes: (J.order || []).map(id => ({ id, ...pick(J.scenes?.[id]) })) });
  const pick = s => s ? { state: s.state, engine: s.engine, kind: s.kind, dur: s.dur, err: s.err || null, won: s.won || 0, thumb: s.thumb || null } : {};

  // 상태 조회 + 복구: 임대가 끝난 장면은 다시 낸다. AI 영상은 외부 작업 ID가 있으면 조회만, 없으면(과금 불확실) 'unknown'으로 멈춘다
  async function status({ pid }) {
    await project(pid);
    const ref = jref(pid), J = (await ref.get()).data(); if (!J) return null;
    if (J.status === 'voicing') { if ((J.voiceLease || 0) < now() && now() - +new Date(J.at) > 60e3) await kick(pid, { voice: true, runId: J.runId }); return view(J); }
    if (!['running', 'assembling'].includes(J.status)) return view(J);
    const stale = [];
    for (const id of J.order) {
      const s = J.scenes[id];
      if (s.state === 'running' && (s.leaseUntil || 0) < now()) stale.push(id);
      if (s.state === 'queued' && now() - +new Date(J.at) > 3 * 60e3) stale.push(id);
    }
    for (const id of stale) {
      const s = J.scenes[id];
      if (s.engine === 'ai_video' && s.calling && !s.op) { await ref.set({ scenes: { [id]: { state: 'unknown', err: 'AI 영상 요청 결과를 확인할 수 없어 멈췄어요(중복 과금 방지)' } } }, { merge: true }); continue; }
      await ref.set({ scenes: { [id]: { state: 'queued', leaseUntil: 0 } }, at: new Date(now()) }, { merge: true });
      await kick(pid, { sid: id, runId: J.runId });
    }
    if (J.status === 'assembling' && (J.finalLease || 0) < now()) await kick(pid, { final: true, runId: J.runId });
    return view((await ref.get()).data());
  }
  async function cancel({ pid }) { await project(pid); await jref(pid).set({ status: 'canceled', at: new Date(now()) }, { merge: true }); return view((await jref(pid).get()).data()); }
  // 실패 장면만 다시. unknown(과금 불확실)은 대표가 명시적으로 고를 때만(force)
  async function retry({ pid, force = false }) {
    await project(pid); const ref = jref(pid), J = (await ref.get()).data(); if (!J) throw new MotionError('bad-request', '다시 만들 작업이 없습니다.');
    const ids = J.order.filter(id => J.scenes[id].state === 'failed' || (force && J.scenes[id].state === 'unknown'));
    if (!ids.length) return view(J);
    await ref.set({ status: 'running', at: new Date(now()), scenes: Object.fromEntries(ids.map(id => [id, { state: 'queued', tries: 0, err: null, calling: false, op: null }])) }, { merge: true });
    await Promise.all(ids.map(id => kick(pid, { sid: id, runId: J.runId })));
    return view((await ref.get()).data());
  }

  // 트리거 작업 한 건: 장면 렌더 또는 최종 합치기
  async function work(pid, body) {
    const ref = jref(pid);
    if (body.final) return assemble(pid, body);
    if (body.voice) return voiceStep(pid, body);
    const sid = body.sid;
    // 장면 임대(같은 장면을 두 번 돌리지 않는다)
    const J = await db.runTransaction(async t => {
      const j = (await t.get(ref)).data(); const s = j?.scenes?.[sid];
      if (!j || j.runId !== body.runId || j.status === 'canceled' || !s || s.state === 'ready' || s.state === 'unknown' || (s.state === 'running' && (s.leaseUntil || 0) > now())) return null;
      if ((s.tries || 0) >= MLIM.tries && !(s.engine === 'ai_video' && s.op)) { t.set(ref, { scenes: { [sid]: { state: 'failed' } } }, { merge: true }); return null; }
      t.set(ref, { scenes: { [sid]: { state: 'running', leaseUntil: now() + MLIM.leaseMs, tries: (s.tries || 0) + (s.op ? 0 : 1) } } }, { merge: true });
      return j;
    });
    if (!J) return 'skip';
    const sc = J.tl.find(x => x.id === sid), s = J.scenes[sid], set = patch => ref.set({ scenes: { [sid]: patch }, at: new Date(now()) }, { merge: true });
    const t0 = now();
    try {
      // 1 같은 조건의 장면 영상이 있으면 재사용
      const hit = await db.collection('contentAssets').where('key', '==', sc.key).limit(1).get();
      if (!hit.empty) { const a = hit.docs[0].data(); await set({ state: 'ready', path: a.path, thumb: a.thumb || null, reused: true, won: 0, err: null }); return done(pid); }
      let video = null, bg = null, wonV = 0, qcN = [];
      if (sc.engine === 'ai_video') {
        const r = await aiVideo(pid, J, sc, s, set);
        if (r === 'unknown') { await finishIfStuck(pid); return r; }
        if (r === 'wait') { await set({ state: 'queued', leaseUntil: 0 }); await kick(pid, { sid, runId: J.runId }); return r; } // 서버가 스스로 다시 조회(앱을 닫아도 계속)
        video = r.file; wonV = r.won;
        if (!video) { sc.engine = 'graphic'; qcN.push('AI 영상 실패 → 그래픽으로 대체'); }
      }
      if (sc.engine === 'photo') bg = await store.image(sc.bg).catch(() => null);
      if (sc.engine === 'photo' && !bg) qcN.push('사진을 불러오지 못해 그래픽으로 대체');
      const tail = sid === J.order[J.order.length - 1] ? 0 : sc.preset.trans.sec;
      const out = tmp(`${sid}.mp4`), th = tmp(`${sid}.jpg`);
      const r = await render.scene({ ...sc, dur: sc.dur + tail }, out, { bg, video, fps: FPS });
      const q = await render.probe(out); await render.thumb(out, th, Math.min(1, sc.dur / 2));
      const notes = [...qcN, ...(r.clipped ? ['자막이 길어 글자를 줄임'] : []), ...qcNotes(q, sc, tail)];
      if (!q.ok) throw new MotionError('qc', '영상 파일 검사 실패');
      const id = newId(), path = `content/${pid}/m/${sid}-${id.slice(0, 6)}.mp4`, tpath = `content/${pid}/m/${sid}-${id.slice(0, 6)}.jpg`;
      await store.put(path, out, 'video/mp4'); await store.put(tpath, th, 'image/jpeg');
      const ms = now() - t0;
      await db.doc(`contentAssets/${id}`).set({ kind: 'clip', origin: sc.engine === 'ai_video' ? 'ai' : sc.bg?.ai ? 'ai-image' : sc.engine === 'photo' ? sc.bg?.src : 'graphic', engine: sc.engine, motion: sc.kind, preset: sc.style, path, thumb: tpath, key: sc.key, pid, scene: sid,
        model: sc.engine === 'ai_video' ? J.est.model : null, prompt: sc.vid?.prompt || null, src: sc.bg ? { src: sc.bg.src, path: sc.bg.path, url: sc.bg.url } : null,
        dur: sc.dur, tail, w: sc.w, h: sc.h, ratio: sc.ratio, fps: FPS, estWon: wonV, won: wonV, renderMs: ms,
        rights: { src: sc.engine === 'ai_video' ? 'Vertex AI 생성' : sc.bg?.src === 'listing' ? 'PARTNERS 실제 매물 사진' : sc.bg?.ai ? 'Vertex AI 생성 이미지' : 'PARTNERS 자체 그래픽', commercial: sc.engine === 'ai_video' || sc.bg?.ai ? '미확인' : '자체', ai: sc.engine === 'ai_video' || !!sc.bg?.ai },
        qc: { auto: true, w: q.w, h: q.h, fps: q.fps, dur: q.dur, notes }, reusable: true, at: new Date(now()) });
      await set({ state: 'ready', path, thumb: tpath, won: (s.won || 0) + wonV, renderMs: ms, notes, err: null, leaseUntil: 0 });
      await ref.set({ renderMs: FieldValue.increment(ms) }, { merge: true });
      return done(pid);
    } catch (e) {
      await set({ state: (s.tries || 0) + 1 >= MLIM.tries ? 'failed' : 'queued', err: String(e.code === 'qc' ? e.message : '장면을 만들지 못함').slice(0, 80), leaseUntil: 0 });
      if ((s.tries || 0) + 1 < MLIM.tries) await kick(pid, { sid, runId: J.runId }); else await finishIfStuck(pid);
      return 'error';
    }
  }
  function qcNotes(q, sc, tail) {
    const n = [];
    if (q.w !== sc.w || q.h !== sc.h) n.push(`해상도 ${q.w}×${q.h}`);
    if (Math.abs(q.fps - FPS) > 0.5) n.push(`프레임 ${q.fps}`);
    if (Math.abs(q.dur - (sc.dur + tail)) > 0.25) n.push(`길이 ${q.dur.toFixed(1)}초`);
    if (q.black.some(([a, b]) => b - a > 0.8)) n.push('빈(검은) 화면 구간');
    return n;
  }

  // AI 영상: 원장 예약 → 요청 직전 'calling' 기록 → 외부 작업 ID 저장 → 조회. 응답 없이 끊기면 다시 부르지 않는다
  async function aiVideo(pid, J, sc, s, set) {
    const st = await conf(), rate = await fx(), m = VID_MODELS[J.est.model] || VID_MODELS[VID_DEFAULT], price = won(sc.vid.secs * (m.usd[J.est.res] || m.usd['720p']), rate);
    const P = await project(pid); if (isListing(P)) return { file: null, won: 0 }; // 서버 강제: 실제 매물 콘텐츠는 생성 영상 금지
    let op = s.op;
    const stopUnknown = async () => { await set({ state: 'unknown', calling: false, leaseUntil: 0, err: 'AI 영상 요청 결과를 확인할 수 없어 멈췄어요(중복 과금 방지)' }); return 'unknown'; };
    if (s.calling && !op) return stopUnknown(); // 요청은 보냈는데 작업 ID가 없다 → 다시 부르지 않는다
    if (op && now() - (s.opAt || now()) > 30 * 60e3) { await set({ op: null }); return { file: null, won: s.reserved || price }; }
    if (!op) {
      if ((J.spentWon || 0) + price > J.approvedWon) return { file: null, won: 0 };
      if ((await reserve(price, caps(st), 'vid', 'google')) !== 'ok') return { file: null, won: 0 };
      await set({ calling: true, reserved: price });
      let refs = []; try { for (const [k, path] of (sc.vid.cast || []).entries()) { const f = tmp(`ref-${sc.id}-${k}`); await store.get(path, f); refs.push({ bytes: await readFile(f), mime: /\.png$/i.test(path) ? 'image/png' : /\.webp$/i.test(path) ? 'image/webp' : 'image/jpeg' }); } } catch { refs = []; }
      if ((sc.vid.cast || []).length && !refs.length) { await settle(-price, 'vid'); await set({ calling: false, reserved: 0, err: '캐릭터 기준 그림을 읽지 못했어요' }); return { file: null, won: 0 }; } // 기준 그림 없이 만들면 캐릭터가 달라진다 → 만들지 않는다
      try { op = await veo(J.est.model).start({ prompt: sc.vid.prompt, ratio: sc.ratio, secs: sc.vid.secs, res: J.est.res, refs }); }
      catch (e) {
        if (e.free) { await settle(-price, 'vid', 'google'); await set({ calling: false, reserved: 0 }); return { file: null, won: 0 }; }
        await jref(pid).set({ spentWon: FieldValue.increment(price) }, { merge: true }); return stopUnknown(); // 과금 여부를 몰라 최대 비용으로 셈
      }
      await set({ op, calling: false, opAt: now() });
      await jref(pid).set({ spentWon: FieldValue.increment(price) }, { merge: true });
    }
    for (let i = 0; i < MLIM.pollMax; i++) {
      const r = await veo(J.est.model).poll(op);
      if (r.done) {
        if (!r.bytes) { await set({ op: null, err: r.err || 'AI 영상이 걸러짐' }); return { file: null, won: s.reserved || price }; } // 걸러진 결과도 과금될 수 있어 비용은 그대로 둔다(확인 전)
        const f = tmp(`${sc.id}-ai.mp4`); await store.write(f, r.bytes); return { file: f, won: s.reserved || price };
      }
      if (i >= 20) return 'wait';
      await new Promise(z => setTimeout(z, MLIM.pollMs));
    }
    return 'wait';
  }

  // 모든 장면이 준비되면 최종 합치기를 한 번만 낸다
  async function done(pid) {
    const ref = jref(pid);
    const go = await db.runTransaction(async t => {
      const j = (await t.get(ref)).data(); if (!j || j.status !== 'running') return false;
      if (!j.order.every(id => j.scenes[id].state === 'ready')) return false;
      t.set(ref, { status: 'assembling', finalLease: now() + MLIM.leaseMs }, { merge: true }); return j.runId;
    });
    if (go) await kick(pid, { final: true, runId: go }); else await finishIfStuck(pid);
    return 'ok';
  }
  async function finishIfStuck(pid) {
    const ref = jref(pid), j = (await ref.get()).data();
    if (j && j.status === 'running' && j.order.every(id => ['ready', 'failed', 'unknown'].includes(j.scenes[id].state)) && j.order.some(id => j.scenes[id].state !== 'ready')) await ref.set({ status: 'failed', at: new Date(now()) }, { merge: true });
  }
  // 음성 단계: 장면별 내레이션 생성(같은 입력은 재사용) → 실제 길이 측정 → 장면 길이·자막 시간 확정 → 장면 렌더를 낸다
  async function voiceStep(pid, body) {
    const ref = jref(pid);
    const J = await db.runTransaction(async t => { const j = (await t.get(ref)).data(); if (!j || j.runId !== body.runId || j.status !== 'voicing' || (j.voiceLease || 0) > now()) return null; t.set(ref, { voiceLease: now() + MLIM.leaseMs }, { merge: true }); return j; });
    if (!J) return 'skip';
    const P = await project(pid), b = (P.plan?.boards || []).find(z => z.k === J.board), st = await conf(), rate = await fx(), capMax = ['VIRAL', 'KINETIC'].includes(J.aud.cap) ? 10 : 16;
    const pre = voiceOf(P.style, J.aud.voice === 'auto' ? null : J.aud.voice), narr = {}, voice = {}; let spent = 0;
    const recorded = pre.voice ? [] : (await db.collection('contentAssets').where('pid', '==', pid).limit(100).get()).docs.map(d => ({ id: d.id, ...d.data() })).filter(a => a.kind === 'narration' && a.origin === 'recorded');
    for (const x of b.scenes.slice(0, MLIM.scenes)) {
      const sid = String(x.id || '').replace(/[^\w-]/g, '').slice(0, 40), say = String(x.say || '').trim().slice(0, 400); if (!say || !sid) continue;
      const segs = segments(say, 10), prev = J.voice?.[sid]; let v = null;
      try {
        if (!pre.voice) { // 대표 스타일: 올려 둔 실제 녹음만. 없으면 음성 없이(합성·복제하지 않음)
          const a = recorded.find(z => z.scene === sid); if (!a) { voice[sid] = { state: 'none', note: '대표 녹음 파일 필요' }; continue; }
          const f = tmp(`r-${sid}`), w = tmp(`rv-${sid}.wav`); await store.get(a.path, f); await render.trimVoice(f, w); const dur = await render.audioDur(w); if (!(dur > 0.2)) throw new Error('rec');
          const path = `content/${pid}/a/${sid}-rec-${a.id.slice(0, 6)}.wav`; await store.put(path, w, 'audio/wav'); v = { path, dur, marks: null, assetId: a.id, won: 0, recorded: true };
        } else {
          const tc = st.voiceEngine === 'typecast' && tcVoiceOk(st.tcVoice) && tcast ? st.tcVoice : null, engine = tc || pre.voice; // 음성 엔진(v4.97): 설정에서 타입캐스트를 고르고 목소리를 정한 경우만. 아니면 기존 Google 음성
          const { ssml, billed } = tc ? { ssml: tcText(segs), billed: tcText(segs).length } : ssmlOf(segs, pre), key = ttsKey(tc ? `typecast:${tc}:${pre.rate}` : pre.voice, ssml), hit = await db.collection('contentAssets').where('key', '==', key).limit(1).get();
          if (!hit.empty) { const a = hit.docs[0].data(); v = { path: a.path, dur: a.dur, marks: a.marks || null, assetId: hit.docs[0].id, won: 0, reused: true }; }
          else {
            if (prev?.state === 'calling' && prev.key === key) { voice[sid] = { state: 'unknown', key, note: '음성 요청 결과를 확인할 수 없어 멈춤(중복 과금 방지)' }; continue; } // 다시 부르지 않는다
            const price = tc ? tcWon(billed, rate) : ttsWon(billed, pre.voice, rate);
            if ((J.spentWon || 0) + spent + price > J.approvedWon) { voice[sid] = { state: 'none', note: '승인액 부족으로 음성 생략' }; continue; }
            if ((await reserve(price, caps(st), 'tts', tc ? 'typecast' : 'google')) !== 'ok') { voice[sid] = { state: 'none', note: '한도에 닿아 음성 생략' }; continue; }
            await ref.set({ voice: { [sid]: { state: 'calling', key } } }, { merge: true });
            let g; try { g = tc ? await tcast().synth({ text: ssml, voice: tc, rate: pre.rate }) : await tts().synth({ ssml, voice: pre.voice }); }
            catch (e) { if (e.free) { await settle(-price, 'tts', tc ? 'typecast' : 'google'); voice[sid] = { state: 'failed', note: '음성을 만들지 못함' }; } else { spent += price; voice[sid] = { state: 'unknown', key, won: price, note: '음성 요청 결과를 확인할 수 없어 멈춤(중복 과금 방지)' }; } continue; }
            spent += price;
            const raw = tmp(`t-${sid}.wav`), w = tmp(`v-${sid}.wav`); await store.write(raw, g.bytes); await render.trimVoice(raw, w); const dur = await render.audioDur(w);
            if (!(dur > 0.2)) { voice[sid] = { state: 'failed', won: price, note: '음성 파일이 비어 있음' }; continue; }
            const id = newId(), path = `content/${pid}/a/${sid}-${id.slice(0, 6)}.wav`, cps = spoken(say).replace(/\s/g, '').length / dur; await store.put(path, w, 'audio/wav');
            await db.doc(`contentAssets/${id}`).set({ kind: 'narration', origin: 'tts', path, key, pid, scene: sid, model: engine, engine: tc ? 'typecast' : 'google', settings: { rate: pre.rate, pitch: pre.pitch, pause: pre.pause, emph: pre.emph }, text: say, spoken: spoken(say), chars: billed, dur, marks: g.marks || [],
              estWon: price, won: price, wonBy: 'chars', rights: { src: tc ? '타입캐스트 합성 음성' : 'Google Cloud TTS 합성 음성', ai: true, commercial: '미확인' }, qc: { auto: true, dur, cps: +cps.toFixed(1), notes: cps > MIX.maxCps ? ['말이 빠름'] : [] }, reusable: true, at: new Date(now()) });
            v = { path, dur, marks: g.marks || null, assetId: id, won: price };
          }
        }
      } catch { voice[sid] = { state: 'failed', note: '음성 처리 실패' }; continue; }
      const caps_ = regroup(timing(segs, v.marks, v.dur), capMax);
      narr[sid] = { dur: v.dur, caps: caps_ }; voice[sid] = { state: 'ready', path: v.path, dur: +v.dur.toFixed(2), assetId: v.assetId, won: v.won, reused: !!v.reused, recorded: !!v.recorded, sync: caps_[0]?.by || 'none' };
    }
    const tl = timeline(P, b, { aiVideo: J.aiVideo === true, narr, capStyle: J.aud.cap }), scenes = {};
    for (const x of tl) { const o = J.scenes?.[x.id]; scenes[x.id] = o && o.key === x.key && o.state === 'ready' ? o : { i: x.i, key: x.key, engine: x.engine, kind: x.kind, dur: x.dur, state: 'queued', tries: 0 }; }
    await ref.set({ ...J, status: 'running', tl, order: tl.map(x => x.id), scenes, voice, voiceLease: 0, spentWon: (J.spentWon || 0) + spent, at: new Date(now()) });
    await Promise.all(tl.filter(x => scenes[x.id].state !== 'ready').map(x => kick(pid, { sid: x.id, runId: J.runId })));
    if (tl.every(x => scenes[x.id].state === 'ready')) await kick(pid, { final: true, runId: J.runId });
    return 'voiced';
  }

  // 최종 합성: 장면 잇기 → 내레이션 + 효과음 + 배경음악 믹스(H.264 + AAC) → 자막 파일(SRT·VTT) → 자동 검사 → 보관
  async function assemble(pid, body) {
    const ref = jref(pid), J = (await ref.get()).data();
    if (!J || J.runId !== body.runId || !['assembling', 'running'].includes(J.status) || !J.order.every(id => J.scenes[id].state === 'ready')) return 'skip';
    await ref.set({ status: 'assembling', finalLease: now() + MLIM.leaseMs, at: new Date(now()) }, { merge: true });
    const t0 = now(), files = [];
    for (const id of J.order) { const f = tmp(`f-${id}.mp4`); await store.get(J.scenes[id].path, f); files.push(f); }
    const tl = J.tl, trans = tl[0]?.preset?.trans || PRESETS.minimal.trans, pic = tmp('picture.mp4'), out = tmp('final.mp4'), th = tmp('final.jpg');
    await render.concat(files, tl.map(x => x.dur), trans, pic, { fps: FPS });
    const total = tl.reduce((a, x) => a + x.dur, 0), notes = [], P = await project(pid), aud = J.aud || { cap: 'none', music: 'none', vol: 1, sfx: false }, S = SOUND[P.style] || SOUND.minimal;
    // 오디오 재료: 장면별 내레이션(장면 시작 + 앞 여유), 자체 효과음, 권리가 확인된 배경음악(없으면 음악 없이)
    const narr = []; let off = 0;
    for (const x of tl) { const v = aud.voice === 'none' ? null : J.voice?.[x.id]; if (v?.path) { const f = tmp(`n-${x.id}.wav`); await store.get(v.path, f); narr.push({ file: f, at: off + MIX.lead, scene: x.id }); } off += x.dur; }
    const plan = aud.sfx ? sfxPlan(tl, P.style) : [], fxFiles = {};
    for (const k of new Set(plan.map(z => z.k))) { fxFiles[k] = tmp(`sfx-${k}.wav`); await render.sfx(k, fxFiles[k]); }
    const lib = aud.music === 'none' ? [] : (await db.collection('contentAssets').where('kind', '==', 'music').limit(50).get()).docs.map(d => ({ id: d.id, ...d.data() }));
    const mu = pickMusic(lib, P.style, aud.music); let music = null;
    if (mu) { const f = tmp('music'); await store.get(mu.path, f); music = { file: f, vol: +(S.musicVol * aud.vol).toFixed(3) }; }
    // 자체 배경음(v4.82): 등록 음원을 쓰지 않고 '자체 배경음'을 골랐을 때만 코드로 합성한다(권리 문제 없음, 비용 0)
    const selfBed = !mu && aud.music === 'bed' && typeof render.bed === 'function';
    if (selfBed) { const f = tmp('bed.wav'); await render.bed(S.mood, total, f); music = { file: f, vol: +(S.musicVol * 0.8 * aud.vol).toFixed(3) }; }
    await render.mix({ video: pic, out, dur: total, narr, fx: plan.map(z => ({ file: fxFiles[z.k], at: z.at, vol: z.vol })), music, lufs: MIX.lufs, peak: MIX.peak });
    const q = await render.probe(out), au = await render.audioStats(out); await render.thumb(out, th, 0.8);
    if (!q.ok) notes.push('재생 검사 실패');
    if (Math.abs(q.dur - total) > 0.5) notes.push(`전체 길이 ${q.dur.toFixed(1)}초 / 계획 ${total.toFixed(1)}초`);
    if (q.w !== J.w || q.h !== J.h) notes.push(`해상도 ${q.w}×${q.h}`);
    if (q.codec && q.codec !== 'h264') notes.push(`영상 코덱 ${q.codec}`);
    if (q.acodec !== 'aac') notes.push(`음성 코덱 ${q.acodec || '없음'}`);
    const said = tl.filter(x => x.say), miss = said.filter(x => !J.voice?.[x.id]?.path);
    if (aud.voice !== 'none' && miss.length) notes.push(`음성 누락 장면 ${miss.length}개${Object.values(J.voice || {}).some(v => v.state === 'unknown') ? '(요청 결과 미확인 포함)' : ''}`);
    if (narr.length && au.max != null && au.max > -0.3) notes.push(`오디오 클리핑 위험(최대 ${au.max}dB)`);
    if (narr.length && au.mean != null && (au.mean < -30 || au.mean > -9)) notes.push(`음량 편차(평균 ${au.mean}dB)`);
    if (narr.length && au.silent.some(([a, e]) => e - a > 4)) notes.push('4초 넘는 무음 구간');
    if (selfBed) notes.push('배경음: 자체 합성 배경음(등록 음원 아님)');
    else if (!mu && aud.music !== 'none') notes.push('배경음악 없음(양쪽 플랫폼 권리가 확인된 등록 음원 없음)');
    if (tl.some(x => (J.scenes[x.id].notes || []).some(n => /자막/.test(n)))) notes.push('자막이 길어 글자를 줄인 장면 있음');
    if (J.board === 'vert' && total > 180) notes.push(`길이 ${Math.round(total)}초: YouTube Shorts 3분 초과`);
    const aiUsed = J.order.some(id => J.scenes[id].engine === 'ai_video');
    if (isListing(P) && aiUsed) notes.push('실제 매물 콘텐츠에 생성 영상 포함(차단 대상)');
    // 가격 원본 일치: 영상에 넣은 가격이 지금 매물 가격과 다르면 알린다(제원 문구는 대표 검토)
    if (P.vid && P.car?.price) { const v = (await db.doc(`vehicles/${P.vid}`).get()).data(); if (v && +v.price && +v.price !== +P.car.price) notes.push(`가격 불일치: 영상 ${P.car.price}만원 / 현재 매물 ${v.price}만원`); }
    const id = newId(), stem = `content/${pid}/m/final-${id.slice(0, 8)}`, path = `${stem}.mp4`, tpath = `${stem}.jpg`, track = captionTrack(tl);
    await store.put(path, out, 'video/mp4'); await store.put(tpath, th, 'image/jpeg');
    let capFiles = null;
    if (track.length) { const a = tmp('final.srt'), c = tmp('final.vtt'); await store.write(a, srt(track)); await store.write(c, vtt(track)); await store.put(`${stem}.srt`, a, 'application/x-subrip'); await store.put(`${stem}.vtt`, c, 'text/vtt'); capFiles = { srt: `${stem}.srt`, vtt: `${stem}.vtt` }; }
    const ms = J.renderMs + (now() - t0), rate = await fx(), renderWon = Math.max(1, won((ms / 1000) * RENDER_USD_PER_SEC, rate));
    // 아직 프로젝트 비용에 더하지 않은 것만 더한다(재사용한 장면·음성은 다시 세지 않음)
    const vid = J.order.reduce((a, k) => a + (J.scenes[k].billed ? 0 : J.scenes[k].won || 0), 0), ttsW = Object.values(J.voice || {}).reduce((a, v) => a + (v.billed ? 0 : v.won || 0), 0);
    const bad = /실패|차단|불일치|코덱|클리핑/, rightsOk = !mu || (mu.rights?.youtube === true && mu.rights?.instagram === true);
    const final = { path, thumb: tpath, dur: q.dur, w: q.w, h: q.h, fps: q.fps, codec: q.codec, acodec: q.acodec, pix: q.pix, assetId: id, ...(capFiles || {}), caps: track.length, capStyle: aud.cap, audio: narr.length > 0, voiced: narr.length, voiceNeed: said.length, music: mu ? { id: mu.id, name: mu.name || '', src: mu.rights?.src || '' } : null, sfx: plan.length, loud: au,
      qc: { ok: q.ok && rightsOk && !notes.some(n => bad.test(n)), notes, auto: true }, at: new Date(now()) };
    const common = { pid, board: J.board, at: new Date(now()) };
    await db.doc(`contentAssets/${id}`).set({ ...common, kind: 'finalVideo', origin: aiUsed ? 'mixed-ai' : 'code', path, thumb: tpath, scenes: J.order.map(k => J.scenes[k].path), dur: q.dur, w: q.w, h: q.h, ratio: tl[0]?.ratio, fps: q.fps,
      estWon: (J.est?.vidWon || 0) + (J.est?.ttsWon || 0) + (J.est?.renderWon || 0), won: vid + ttsW, renderWon, renderMs: ms, rights: { ai: aiUsed || narr.length > 0, commercial: aiUsed ? '미확인' : '자체', music: mu?.rights || null }, qc: final.qc, reusable: false, audio: final.audio });
    await db.doc(`contentAssets/${id}mix`).set({ ...common, kind: 'audioMix', video: id, narration: narr.map(n => J.voice[n.scene].assetId), musicAssetId: mu?.id || null, musicVol: music?.vol ?? 0, soundEffects: plan, lufs: MIX.lufs, peak: MIX.peak, ducking: !!(mu && narr.length), loud: au, rights: { src: 'PARTNERS 자체 믹스', sfx: '코드 합성(자체 제작)', music: mu?.rights || null }, reusable: false });
    if (capFiles) await db.doc(`contentAssets/${id}cap`).set({ ...common, kind: 'caption', video: id, ...capFiles, style: aud.cap, segments: track, sync: Object.values(J.voice || {}).some(v => v.sync === 'ratio') ? 'ratio' : 'mark', reusable: false });
    const mark = Object.fromEntries(J.order.map(k => [k, { billed: true }])), vmark = Object.fromEntries(Object.keys(J.voice || {}).map(k => [k, { billed: true }]));
    await ref.set({ status: 'done', final, renderWon, at: new Date(now()), finalLease: 0, scenes: mark, voice: vmark }, { merge: true });
    await db.doc(`contentProjects/${pid}`).set({ video: { [J.board]: { path, thumb: tpath, dur: q.dur, audio: final.audio, music: !!mu, caps: track.length, ...(capFiles || {}), at: new Date(now()), qc: final.qc } },
      plan: { audio: { narrationStyle: (voiceOf(P.style).mood), voicePreset: aud.voice === 'auto' ? voiceOf(P.style).voice : aud.voice, captionStyle: aud.cap, captionSegments: track.length, musicMood: S.mood, musicAssetId: mu?.id || null, soundEffects: plan.length, audioMix: { lufs: MIX.lufs, peak: MIX.peak, musicVol: music?.vol ?? 0, ducking: !!(mu && narr.length) } } },
      cost: { actualWon: FieldValue.increment(vid + ttsW), renderWon: FieldValue.increment(renderWon), vidWon: FieldValue.increment(vid), ttsWon: FieldValue.increment(ttsW) }, updatedAt: FieldValue.serverTimestamp() }, { merge: true });
    return 'done';
  }
  // 음원 등록(서버만 저장): 배경음악(권리 정보 필수) · 대표 실제 녹음(본인 동의 필수, 음성 합성·복제 없음)
  async function addAudio({ kind, name = '', mood = '', b64 = '', mime = '', rights = {}, pid = '', scene = '', consent = false, by = '' }) {
    const ext = { 'audio/mpeg': 'mp3', 'audio/wav': 'wav', 'audio/x-wav': 'wav', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/aac': 'aac' }[mime];
    if (!ext) throw new MotionError('bad-request', 'MP3·WAV·M4A 파일만 올릴 수 있습니다.');
    const bytes = Buffer.from(String(b64), 'base64'); if (bytes.length < 2000 || bytes.length > 7 * 1024 * 1024) throw new MotionError('bad-request', '파일은 7MB까지 올릴 수 있습니다.');
    const id = newId();
    if (kind === 'music') {
      const src = String(rights.src || '').trim().slice(0, 120); if (!src) throw new MotionError('bad-request', '음원의 출처·사용 허가 근거를 적어 주세요.');
      const path = `content/_lib/${id}.${ext}`; await store.putBytes(path, bytes, mime);
      await db.doc(`contentAssets/${id}`).set({ kind: 'music', origin: 'upload', path, name: String(name).slice(0, 60) || '배경음악', mood: MOODS.includes(mood) ? mood : '', bytes: bytes.length, mime,
        rights: { src, license: String(rights.license || '').slice(0, 200), youtube: rights.youtube === true, instagram: rights.instagram === true, ai: false }, licenseWon: Math.max(0, Math.round(+rights.won || 0)), won: 0, qc: { auto: false, notes: [] }, reusable: true, by, at: new Date(now()) });
      return { id };
    }
    if (kind === 'voice') {
      await project(pid); if (consent !== true) throw new MotionError('bad-request', '본인이 직접 녹음했고 사용에 동의한 파일만 올릴 수 있습니다.');
      const sid = String(scene).replace(/[^\w-]/g, '').slice(0, 40); if (!sid) throw new MotionError('bad-request', '장면을 골라 주세요.');
      const path = `content/${pid}/a/rec-${sid}-${id.slice(0, 6)}.${ext}`; await store.putBytes(path, bytes, mime);
      await db.doc(`contentAssets/${id}`).set({ kind: 'narration', origin: 'recorded', path, pid, scene: sid, bytes: bytes.length, mime, rights: { src: '대표 본인 녹음', consent: true, ai: false }, won: 0, qc: { auto: false, notes: [] }, reusable: false, by, at: new Date(now()) });
      return { id };
    }
    throw new MotionError('bad-request', '알 수 없는 종류입니다.');
  }
  // 음성 서비스(타입캐스트, v4.97): 키는 서버 비밀 저장소에만 둔다(브라우저·DB에 남기지 않는다). 목록 조회는 무료, 미리 듣기는 짧은 한 문장만(한도 안에서, 과금)
  const VOICE_TEST = '안녕하세요, 파트너스예요. 테슬라 중고차, 이것만 보고 고르시면 돼요.';
  async function voice({ op, key = '', voice: vid = '' }) {
    if (!tcast || !secrets) throw new MotionError('bad-request', '음성 서비스를 쓸 수 없습니다.');
    if (op === 'key') { const k = String(key).trim(); if (!/^[\x21-\x7e]{16,200}$/.test(k)) throw new MotionError('bad-request', 'API 키 형식을 확인해 주세요.'); await secrets.set('typecast', k); return { hasKey: true }; }
    if (op === 'removeKey') { await secrets.remove('typecast'); return { hasKey: false }; }
    const hasKey = await secrets.has('typecast').catch(() => false);
    if (op === 'state') return { hasKey, testChars: VOICE_TEST.length, testWon: tcWon(VOICE_TEST.length, await fx()) };
    if (!hasKey) throw new MotionError('bad-request', '타입캐스트 API 키를 먼저 등록해 주세요.');
    try {
      if (op === 'list') return { voices: await tcast().voices() };
      if (op === 'test') {
        if (!tcVoiceOk(vid)) throw new MotionError('bad-request', '목소리를 먼저 골라 주세요.');
        const price = tcWon(VOICE_TEST.length, await fx()); if ((await reserve(price, caps(await conf()), 'tts', 'typecast')) !== 'ok') throw new MotionError('busy', '오늘 또는 이번 달 한도에 닿았습니다.');
        let g; try { g = await tcast().synth({ text: VOICE_TEST, voice: vid }); } catch (e) { if (e.free) await settle(-price, 'tts', 'typecast'); throw e; }
        return { b64: g.bytes.toString('base64'), mime: 'audio/wav', won: price, text: VOICE_TEST };
      }
    } catch (e) { if (e instanceof MotionError) throw e; throw new MotionError('bad-request', /401|403/.test(e.message) ? '타입캐스트 키가 거부되었습니다. 키를 확인해 주세요.' : /402/.test(e.message) ? '타입캐스트 크레딧이 부족합니다.' : /429/.test(e.message) ? '타입캐스트 호출 한도에 닿았습니다. 잠시 후 다시 해 주세요.' : '타입캐스트에 연결하지 못했습니다.'); }
    throw new MotionError('bad-request', '지원하지 않는 요청입니다.');
  }
  return { start, status, cancel, retry, work, view, addAudio, voice };
}

// Vertex AI Veo 어댑터(서비스 계정 토큰). start → 외부 작업 이름, poll → { done, bytes?, err? }. 다른 영상 API도 같은 모양으로 더한다
export function veoVideo({ project, model, fetch = globalThis.fetch, loc = 'us-central1' }) {
  const host = `${loc}-aiplatform.googleapis.com`, url = v => `https://${host}/v1/projects/${project}/locations/${loc}/publishers/google/models/${model}:${v}`;
  const token = async () => { const t = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', { headers: { 'Metadata-Flavor': 'Google' } }); if (!t.ok) throw Object.assign(new MotionError('upstream', `token ${t.status}`), { free: true }); return (await t.json()).access_token; };
  const post = async (v, body) => fetch(url(v), { method: 'POST', headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(60e3) });
  return {
    id: model,
    async start({ prompt, ratio, secs, res, refs = [] }) {
      // refs: 캐릭터 기준 그림(참조 이미지 'asset', Veo 3.1 지원 확인 2026-12-19. 요청 필드 모양은 실제 호출로 아직 확인 전)
      const r = await post('predictLongRunning', { instances: [{ prompt: `${prompt} No text, captions, logos or license plates. Not a specific real used car for sale.`, ...(refs.length ? { referenceImages: refs.slice(0, 3).map(x => ({ image: { bytesBase64Encoded: x.bytes.toString('base64'), mimeType: x.mime }, referenceType: 'asset' })) } : {}) }], parameters: { aspectRatio: ratio === '16:9' ? '16:9' : '9:16', durationSeconds: secs, resolution: res, generateAudio: false, sampleCount: 1 } });
      if (!r.ok) { const e = new MotionError(r.status === 429 ? 'rate' : 'rejected', `veo ${r.status}`); e.free = r.status >= 400 && r.status < 500; throw e; }
      const j = await r.json(); if (!j.name) throw new MotionError('upstream', 'veo 작업 이름 없음'); return j.name;
    },
    async poll(name) {
      const r = await post('fetchPredictOperation', { operationName: name }); if (!r.ok) return { done: false };
      const j = await r.json(); if (!j.done) return { done: false };
      const v = j.response?.videos?.[0];
      return v?.bytesBase64Encoded ? { done: true, bytes: Buffer.from(v.bytesBase64Encoded, 'base64') } : { done: true, err: j.error?.message ? 'AI 영상 오류' : 'AI 영상이 안전 필터로 걸러짐' };
    },
  };
}
