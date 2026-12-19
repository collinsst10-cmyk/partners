// CONTENT STUDIO AUDIO ENGINE(v4.74 PHASE 07): 내레이션(스타일별 음성 프리셋·발음 사전·SSML), 실제 음성 타이밍 기반 자막, 효과음·배경음악 구성.
// 여기는 순수 계산 + 음성 서비스 어댑터. 파일 처리(자르기·믹스)는 motion-render.js, 작업 흐름은 content-motion.js.
// 원칙: 화면에 보이는 글(표시용)과 읽는 글(발음용)을 나눈다. 음원은 권리가 확인된 것만(없으면 배경음악 없이). 동의 없는 음성 복제는 하지 않는다(대표 스타일은 실제 녹음만).
import { createHash } from 'node:crypto';

// Google Cloud Text-to-Speech(ko-KR). 공식 요금표 확인 2026-12-18: Neural2 100만 자당 $16(월 100만 자 무료), WaveNet $4(월 400만 자 무료). <mark> 태그는 과금 글자 수에서 빠진다
export const TTS_VOICES = {
  'ko-KR-Neural2-A': { label: '여성 · 밝고 또렷', usd: 16 }, 'ko-KR-Neural2-B': { label: '여성 · 차분', usd: 16 }, 'ko-KR-Neural2-C': { label: '남성 · 차분', usd: 16 },
  'ko-KR-Wavenet-D': { label: '남성 · 낮은 톤', usd: 4 },
};
export const TTS_DEFAULT = 'ko-KR-Neural2-C';
// 스타일별 음성 프리셋: 음성(성별·음역), 속도(1=보통), 음높이(반음), 문장 사이 쉼(ms), 강조, 전달 분위기
export const VOICE_PRESETS = {
  cinematic: { voice: 'ko-KR-Neural2-C', rate: 0.92, pitch: -2, pause: 520, emph: 'reduced', mood: '낮고 차분하게, 여운 있게' },
  documentary: { voice: 'ko-KR-Neural2-C', rate: 0.97, pitch: -1, pause: 420, emph: 'none', mood: '설명하듯 또박또박' },
  viral: { voice: 'ko-KR-Neural2-A', rate: 1.12, pitch: 1, pause: 180, emph: 'strong', mood: '빠르고 힘 있게' },
  news: { voice: 'ko-KR-Neural2-B', rate: 1.04, pitch: 0, pause: 300, emph: 'moderate', mood: '또렷한 전달' },
  infographic: { voice: 'ko-KR-Neural2-B', rate: 1.02, pitch: 0, pause: 320, emph: 'moderate', mood: '명확한 설명, 숫자 강조' },
  magazine: { voice: 'ko-KR-Neural2-B', rate: 0.95, pitch: -1, pause: 460, emph: 'reduced', mood: '에세이처럼 부드럽게' },
  story: { voice: 'ko-KR-Neural2-A', rate: 0.98, pitch: 0, pause: 400, emph: 'moderate', mood: '이야기하듯 따뜻하게' },
  humor: { voice: 'ko-KR-Neural2-A', rate: 1.1, pitch: 2, pause: 200, emph: 'strong', mood: '친근하고 가볍게' },
  minimal: { voice: 'ko-KR-Neural2-C', rate: 0.96, pitch: -1, pause: 480, emph: 'none', mood: '짧고 담백하게' },
  ceo: { voice: null, rate: 1, pitch: 0, pause: 0, emph: 'none', mood: '대표 본인 녹음만(음성 합성·복제 없음)' },
};
export const voiceOf = (style, pick) => { const p = VOICE_PRESETS[style] || VOICE_PRESETS.minimal; return TTS_VOICES[pick] ? { ...p, voice: pick } : p; };
// 자막 스타일 7종과 콘텐츠 스타일별 자동 선택
export const CAP_STYLES = ['STANDARD', 'KINETIC', 'KEYWORD', 'NUMBER', 'DOCUMENTARY', 'VIRAL', 'NEWS'];
export const CAP_OF = { cinematic: 'DOCUMENTARY', documentary: 'DOCUMENTARY', viral: 'VIRAL', news: 'NEWS', infographic: 'NUMBER', magazine: 'STANDARD', story: 'STANDARD', humor: 'KINETIC', minimal: 'KEYWORD', ceo: 'STANDARD' };
export const capOf = (style, pick) => CAP_STYLES.includes(pick) ? pick : pick === 'none' ? 'none' : CAP_OF[style] || 'STANDARD';
// 음향 연출: 배경음악 분위기(등록된 음원에서 고를 때 씀), 효과음 배치(코드로 합성한 PARTNERS 자체 효과음), 믹스 기본값
export const SOUND = {
  cinematic: { mood: 'ambient', open: 'impact', trans: null, num: null, sfxVol: 0.35, musicVol: 0.22 },
  documentary: { mood: 'calm', open: null, trans: null, num: 'tick', sfxVol: 0.25, musicVol: 0.18 },
  viral: { mood: 'beat', open: 'whoosh', trans: 'whoosh', num: 'pop', sfxVol: 0.5, musicVol: 0.24 },
  news: { mood: 'news', open: 'impact', trans: 'tick', num: 'tick', sfxVol: 0.35, musicVol: 0.16 },
  infographic: { mood: 'light', open: 'pop', trans: 'whoosh', num: 'tick', sfxVol: 0.4, musicVol: 0.18 },
  magazine: { mood: 'lofi', open: null, trans: null, num: null, sfxVol: 0.25, musicVol: 0.2 },
  story: { mood: 'warm', open: null, trans: null, num: null, sfxVol: 0.25, musicVol: 0.2 },
  humor: { mood: 'fun', open: 'pop', trans: 'whoosh', num: 'pop', sfxVol: 0.5, musicVol: 0.22 },
  minimal: { mood: 'ambient', open: 'pop', trans: 'whoosh', num: 'tick', sfxVol: 0.22, musicVol: 0.16 },
  ceo: { mood: 'calm', open: null, trans: null, num: null, sfxVol: 0.2, musicVol: 0.1 },
};
export const MOODS = ['ambient', 'calm', 'beat', 'news', 'light', 'lofi', 'warm', 'fun'];
export const MIX = { lufs: -14, peak: -1.5, lead: 0.25, tail: 0.45, minScene: 1.5, maxCps: 7.5 }; // 플랫폼 권장 음량(가안) · 장면 앞뒤 여유 · 초당 글자 상한

/* ---------- 발음 사전: 표시용 글 → 읽는 글 ---------- */
const DICT = [
  [/\bkm\s*\/\s*h\b/gi, '킬로미터 퍼 아워'], [/(\d)\s*kWh\b/g, '$1 킬로와트시'], [/\bkWh\b/g, '킬로와트시'], [/(\d)\s*kW\b/g, '$1 킬로와트'], [/\bkW\b/g, '킬로와트'],
  [/(\d)\s*km\b/gi, '$1 킬로미터'], [/(만)\s*km\b/gi, '$1 킬로미터'], [/(\d)\s*%/g, '$1 퍼센트'], [/(\d)\s*㎞/g, '$1 킬로미터'], [/몇\s*%/g, '몇 퍼센트'], [/%/g, ' 퍼센트'],
  [/\bTesla\b/gi, '테슬라'], [/\bModel\s*3\b/gi, '모델 쓰리'], [/\bModel\s*Y\b/gi, '모델 와이'], [/\bModel\s*S\b/gi, '모델 에스'], [/\bModel\s*X\b/gi, '모델 엑스'], [/모델\s*3\b/g, '모델 쓰리'], [/모델\s*Y\b/gi, '모델 와이'], [/모델\s*S\b/gi, '모델 에스'], [/모델\s*X\b/gi, '모델 엑스'],
  [/\bCybertruck\b/gi, '사이버트럭'], [/\bSupercharger\b/gi, '슈퍼차저'], [/\bAutopilot\b/gi, '오토파일럿'], [/\bLong\s*Range\b/gi, '롱 레인지'], [/\bPerformance\b/gi, '퍼포먼스'], [/\bStandard\s*Range\b/gi, '스탠다드 레인지'],
  [/\bFSD\b/g, '에프에스디'], [/\bAWD\b/g, '에이더블유디'], [/\bRWD\b/g, '알더블유디'], [/\bLFP\b/g, '엘에프피'], [/\bNCM\b/g, '엔씨엠'], [/\bVIN\b/g, '브이아이엔'], [/\bOTA\b/g, '오티에이'], [/\bSOH\b/g, '에스오에이치'],
  [/\bEV\b/g, '이브이'], [/\bSUV\b/g, '에스유브이'], [/\bAI\b/g, '에이아이'], [/\bPARTNERS\b/g, '파트너스'], [/\bvs\.?\b/gi, '대'], [/→/g, ', '], [/[~∼]/g, '에서 '], [/&/g, ' 그리고 '],
];
export function spoken(text) {
  let s = String(text || '').replace(/(\d),(?=\d{3}\b)/g, '$1'); // 3,890만원 → 3890만원(쉼표에서 끊어 읽지 않게)
  for (const [re, to] of DICT) s = s.replace(re, to);
  return s.replace(/(\d)(만|억|천)?\s*원/g, '$1$2 원').replace(/[“”"'‘’()[\]]/g, ' ').replace(/\s+/g, ' ').trim();
}
const chars = t => String(t || '').replace(/\s/g, '').length;
const esc = t => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const EM_RE = /\d[\d,.]*\s*(?:만\s*km|km|%|만원|억원|원|년식|년|kWh|kW|배|초|분|개|대|위|회)?/g;

// 자막 조각: 문장·쉼표에서 먼저 나누고, 긴 조각은 띄어쓰기에서 max자 안으로 나눈다(표시용 원문 유지)
export function segments(text, max = 14) {
  const out = [];
  for (const sent of String(text || '').split(/(?<=[.!?。…])\s+|\n+/).map(s => s.trim()).filter(Boolean)) {
    const parts = sent.split(/(?<=[,，、])(?!\d)\s*/).filter(Boolean); let first = out.length;
    for (const part of parts) {
      let cur = '';
      for (const w of part.split(/\s+/)) { if (cur && chars(cur) + chars(w) > max) { out.push({ t: cur }); cur = w; } else cur = cur ? `${cur} ${w}` : w; }
      if (cur) out.push({ t: cur });
    }
    if (out.length > first) out[out.length - 1].end = true; // 문장 끝 → 쉼
  }
  return out.map(s => ({ ...s, t: s.t.replace(/[,，、]$/, ''), em: (s.t.match(EM_RE) || []).map(z => z.trim()).filter(z => z.length > 1 || /\d{2,}/.test(z)) }));
}
// SSML: 조각마다 <mark>(실제 타이밍 받기), 문장 끝 쉼, 숫자 강조. 과금 글자 수(mark 제외)도 함께 돌려준다
export function ssmlOf(segs, pre) {
  const body = segs.map((s, i) => { let t = esc(spoken(s.t)); if (pre.emph !== 'none' && s.em?.length && pre.emph !== 'reduced') t = `<emphasis level="${pre.emph}">${t}</emphasis>`; return `<mark name="c${i}"/>${t}${s.end && i < segs.length - 1 ? `<break time="${pre.pause}ms"/>` : ' '}`; }).join('');
  const ssml = `<speak><prosody rate="${Math.round(pre.rate * 100)}%" pitch="${pre.pitch >= 0 ? '+' : ''}${pre.pitch}st">${body}</prosody><mark name="end"/></speak>`;
  return { ssml, billed: ssml.replace(/<mark[^>]*\/>/g, '').length };
}
export const ttsKey = (voice, ssml) => createHash('sha256').update(JSON.stringify(['tts', voice, ssml])).digest('hex').slice(0, 32);
export const ttsWon = (billed, voice, fx) => Math.max(1, Math.ceil(billed * (TTS_VOICES[voice]?.usd || 16) / 1e6 * fx));
// 실제 음성 타이밍(mark) → 자막 시간. mark가 없거나 모자라면 읽는 글자 수 비율로 나눈다(보완)
export function timing(segs, marks, dur) {
  const by = Object.fromEntries((marks || []).map(m => [m.name, +m.t])), has = segs.every((_, i) => by[`c${i}`] != null) && segs.length > 0;
  const total = segs.reduce((a, s) => a + chars(spoken(s.t)) + (s.end ? 2 : 0), 0) || 1; let acc = 0;
  const st = segs.map((s, i) => { const v = has ? by[`c${i}`] : dur * acc / total; acc += chars(spoken(s.t)) + (s.end ? 2 : 0); return v; });
  return segs.map((s, i) => ({ s: +Math.max(0, st[i]).toFixed(2), e: +Math.min(dur, i < segs.length - 1 ? st[i + 1] : dur).toFixed(2), t: s.t, em: s.em || [], end: !!s.end })).filter(c => c.e - c.s > 0.05).map(c => ({ ...c, by: has ? 'mark' : 'ratio' }));
}
// 잘게 나눈 자막(음성 생성 기준, 10자)을 스타일에 맞게 다시 묶는다 → 자막 스타일을 바꿔도 음성을 다시 만들지 않는다
export function regroup(caps, max) {
  const out = [];
  for (const c of caps) { const p = out[out.length - 1]; if (p && !p.end && chars(p.t) + chars(c.t) <= max) { p.t = `${p.t} ${c.t}`; p.e = c.e; p.em = [...p.em, ...c.em]; p.end = c.end; } else out.push({ ...c, em: [...c.em] }); }
  return out;
}
// 음성 길이 → 장면 길이(앞뒤 여유). 음성이 없으면 스토리보드 길이 그대로
export const sceneDur = (narr, plan) => narr > 0 ? Math.max(MIX.minScene, Math.ceil((MIX.lead + narr + MIX.tail) * 10) / 10) : plan;

/* ---------- 자막 파일 ---------- */
const stamp = (t, sep) => { const ms = Math.round(t * 1000), p = (n, l = 2) => String(n).padStart(l, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${sep}${p(ms % 1000, 3)}`; };
export const srt = caps => caps.map((c, i) => `${i + 1}\n${stamp(c.s, ',')} --> ${stamp(c.e, ',')}\n${c.t}\n`).join('\n');
export const vtt = caps => `WEBVTT\n\n${caps.map(c => `${stamp(c.s, '.')} --> ${stamp(c.e, '.')}\n${c.t}\n`).join('\n')}`;
// 장면 목록(각 장면의 caps는 장면 안 시간) → 전체 영상 시간의 자막 타임라인
export function captionTrack(tl) { let off = 0; const out = []; for (const x of tl) { for (const c of x.caps || []) out.push({ s: +(off + (x.lead || 0) + c.s).toFixed(2), e: +(off + (x.lead || 0) + c.e).toFixed(2), t: c.t, scene: x.id }); off += x.dur; } return out; }
// 효과음 배치: 오프닝, 장면 전환(다음 장면 시작 직전), 숫자·가격 장면 강조
export function sfxPlan(tl, style) {
  const S = SOUND[style] || SOUND.minimal, out = []; let off = 0;
  tl.forEach((x, i) => {
    if (i === 0 && S.open) out.push({ k: S.open, at: 0.05, scene: x.id, why: 'open' });
    if (i > 0 && S.trans) out.push({ k: S.trans, at: +Math.max(0, off - 0.18).toFixed(2), scene: x.id, why: 'trans' });
    if (S.num && ['count', 'price', 'compare', 'chart'].includes(x.kind)) out.push({ k: S.num, at: +(off + 0.35).toFixed(2), scene: x.id, why: 'number' });
    off += x.dur;
  });
  return out.slice(0, 40).map(s => ({ ...s, vol: S.sfxVol }));
}
// 배경음악 고르기: 등록된 음원 중 YouTube·Instagram 양쪽 권리가 확인된 것만. 없으면 null(무음 배경)
export function pickMusic(list, style, pick) {
  const ok = (list || []).filter(a => a.kind === 'music' && a.rights?.youtube === true && a.rights?.instagram === true && a.rights?.src);
  if (pick === 'none') return null;
  const live = ok.filter(a => a.reusable !== false);
  if (pick && pick !== 'auto') return live.find(a => a.id === pick) || null;
  const mood = (SOUND[style] || SOUND.minimal).mood;
  return live.find(a => a.mood === mood) || live.find(a => !a.mood) || null;
}

// Google Cloud TTS 어댑터(서비스 계정 토큰). synth({ssml, voice}) → { bytes(WAV 48kHz), marks[{name,t}] }. 다른 음성 서비스도 같은 모양으로 더한다
export function googleTts({ fetch = globalThis.fetch, project = '' } = {}) {
  return {
    id: 'google-tts',
    async synth({ ssml, voice }) {
      const t = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', { headers: { 'Metadata-Flavor': 'Google' } });
      if (!t.ok) throw Object.assign(new Error(`token ${t.status}`), { free: true });
      const r = await fetch('https://texttospeech.googleapis.com/v1beta1/text:synthesize', { method: 'POST', signal: AbortSignal.timeout(40e3),
        headers: { Authorization: `Bearer ${(await t.json()).access_token}`, 'Content-Type': 'application/json', ...(project ? { 'x-goog-user-project': project } : {}) },
        body: JSON.stringify({ input: { ssml }, voice: { languageCode: 'ko-KR', name: voice }, audioConfig: { audioEncoding: 'LINEAR16', sampleRateHertz: 48000 }, enableTimePointing: ['SSML_MARK'] }) });
      if (!r.ok) throw Object.assign(new Error(`tts ${r.status}`), { free: r.status >= 400 && r.status < 500 });
      const j = await r.json(); if (!j.audioContent) throw new Error('tts 빈 응답');
      return { bytes: Buffer.from(j.audioContent, 'base64'), marks: (j.timepoints || []).map(p => ({ name: p.markName, t: +p.timeSeconds })) };
    },
  };
}

// 타입캐스트(음성 전문 서비스, v4.97) 어댑터. 공식 문서 확인 2026-12-19: POST /v1/text-to-speech, X-API-KEY, text 1~2000자(글자당 1크레딧), model ssfm-v30, output.audio_tempo 0.5~2.0, WAV(16-bit mono).
// 요금: 라이트 플랜 1,000자당 $0.075, 추가 사용 $0.09 → 예상 비용은 높은 쪽($90/100만 자)으로 잡는다. 장면별 타이밍(mark)은 받지 않아 자막은 글자 수 비율로 맞춘다
export const TYPECAST = { usd: 90, model: 'ssfm-v30', max: 2000, base: 'https://api.typecast.ai' };
export const tcWon = (chars, fx) => Math.max(1, Math.ceil(chars * TYPECAST.usd / 1e6 * fx));
export const tcVoiceOk = v => /^(tc|uc)_[A-Za-z0-9]{6,40}$/.test(String(v || ''));
// 말하는 글: 문장 사이를 한 칸으로 잇는다(쉼·억양은 서비스가 문맥으로 정한다)
export const tcText = segs => segs.map(s => spoken(s.t)).join(' ').replace(/\s+/g, ' ').trim().slice(0, TYPECAST.max);
export function typecastTts({ fetch = globalThis.fetch, key = async () => '' } = {}) {
  const fail = (m, free) => Object.assign(new Error(m), { free });
  return {
    id: 'typecast',
    async synth({ text, voice, rate = 1, prev = '', next = '' }) {
      const k = await key(); if (!k) throw fail('타입캐스트 키 없음', true);
      const r = await fetch(`${TYPECAST.base}/v1/text-to-speech`, { method: 'POST', signal: AbortSignal.timeout(60e3), headers: { 'X-API-KEY': k, 'Content-Type': 'application/json' },
        body: JSON.stringify({ voice_id: voice, text, model: TYPECAST.model, language: 'kor', prompt: { emotion_type: 'smart', ...(prev ? { previous_text: prev.slice(0, 2000) } : {}), ...(next ? { next_text: next.slice(0, 2000) } : {}) }, output: { audio_format: 'wav', audio_tempo: Math.min(2, Math.max(0.5, +rate || 1)) } }) });
      if (!r.ok) throw fail(`typecast ${r.status}`, r.status >= 400 && r.status < 500); // 4xx는 만들지 않은 것(과금 없음). 그 밖은 알 수 없음
      const bytes = Buffer.from(await r.arrayBuffer()); if (bytes.length < 1000) throw new Error('typecast 빈 응답');
      return { bytes, marks: null };
    },
    // 목소리 목록(무료 조회). 한국어로 쓸 수 있는 목소리를 고르는 데 쓴다
    async voices() {
      const k = await key(); if (!k) throw fail('타입캐스트 키 없음', true);
      const r = await fetch(`${TYPECAST.base}/v3/voices?model=${TYPECAST.model}`, { signal: AbortSignal.timeout(20e3), headers: { 'X-API-KEY': k } });
      if (!r.ok) throw fail(`typecast ${r.status}`, true);
      const j = await r.json(), L = Array.isArray(j) ? j : j?.voices || j?.result || [];
      return L.filter(v => tcVoiceOk(v?.voice_id)).slice(0, 800).map(v => ({ id: v.voice_id, name: String(v.voice_name || v.name || v.voice_id).slice(0, 40), gender: String(v.gender || '').slice(0, 10), age: String(v.age || '').slice(0, 20), tags: (Array.isArray(v.use_cases) ? v.use_cases : []).slice(0, 4).map(t => String(t).slice(0, 20)) }));
    },
  };
}
