// CONTENT STUDIO 2.0 VOICE / AUDIO STUDIO(v5.70). 타입캐스트(기존 연결) + ElevenLabs(새 연결)를 같은 방식으로 쓴다.
// - 테슬라 전문용어 발음 사전: 음성으로 보내기 전에 '읽는 글'만 바꾼다(화면 자막은 원문 그대로)
// - 성우 프리셋: 콘텐츠 종류별 목소리·속도·안정감(지원하는 공급자만 적용)
// - 실제 음성 길이로 장면 길이를 다시 맞추고, 음악은 말할 때 자동으로 낮춘다(ducking)
// - 목소리 복제 기능은 만들지 않는다(동의 없는 복제 금지). 음악·효과음은 권리 확인된 자료만(기존 contentAudio 규칙)
// - 고품질 모드(STANDARD 이상)는 Google 기본 음성으로 자동 대체하지 않는다(router.js MODES.lowVoice)

// 기본 발음 사전(관리자가 더하고 고칠 수 있음). 읽는 소리만 정의한다(사실 정보 아님)
export const DICT = [
  ['FSD', '에프에스디'], ['OTA', '오티에이'], ['HW4', '하드웨어 포'], ['HW3', '하드웨어 쓰리'], ['SOH', '에스오에이치'], ['kWh', '킬로와트시'], ['kW', '킬로와트'],
  ['Model Y', '모델 와이'], ['Model 3', '모델 쓰리'], ['Model S', '모델 에스'], ['Model X', '모델 엑스'], ['Cybertruck', '사이버트럭'], ['Supercharger', '슈퍼차저'],
  ['Autopilot', '오토파일럿'], ['EAP', '이에이피'], ['LFP', '엘에프피'], ['NCM', '엔씨엠'], ['V2L', '브이투엘'], ['AWD', '사륜구동'], ['RWD', '후륜구동'], ['PARTNERS', '파트너스'],
];
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export function dictOf(list) {
  const L = (Array.isArray(list) ? list : DICT).filter(x => Array.isArray(x) && typeof x[0] === 'string' && typeof x[1] === 'string' && x[0].trim() && x[0].length <= 30 && x[1].length <= 40).slice(0, 300).map(([a, b]) => [a.trim(), b.trim()]);
  return L.sort((a, b) => b[0].length - a[0].length); // 긴 말부터(Model Y가 Y보다 먼저)
}
// 단어 경계를 지켜 바꾼다(영문 대소문자 구분 안 함)
export function applyDict(text, dict = dictOf()) {
  let s = String(text || '');
  for (const [a, b] of dict) s = s.replace(new RegExp(`(^|[^A-Za-z0-9])${esc(a)}(?![A-Za-z0-9])`, 'gi'), (m, p) => p + b);
  return s;
}
// 성우 프리셋: 공급자·목소리 id·말 빠르기·안정감 등. 목소리 id는 관리자가 목록에서 고른 값만(지어낸 id 금지)
export const PRESET_KINDS = { guide: '가이드·설명', news: '뉴스', battle: '배틀·애니메이션', brand: '브랜드 필름', listing: '매물 소개' };
export function presetOf(x = {}) {
  const n = (v, lo, hi) => v == null || v === '' || !Number.isFinite(+v) ? null : Math.min(Math.max(+v, lo), hi);
  return { model: /^[\w:.-]{3,80}$/.test(x.model || '') ? x.model : '', voice: /^[\w-]{3,60}$/.test(x.voice || '') ? x.voice : '', name: String(x.name || '').slice(0, 40),
    speed: n(x.speed, 0.7, 1.2), stability: n(x.stability, 0, 1), similarity: n(x.similarity, 0, 1), style: n(x.style, 0, 1), pause: n(x.pause, 0, 1.5) };
}
// 공급자가 지원하는 설정만 남긴다(없는 기능을 켠 척하지 않음)
export function settingsFor(m, p) {
  const c = new Set(m?.controls || []), o = {};
  if (p.speed != null) o.speed = p.speed; // 타입캐스트 audio_tempo, ElevenLabs speed
  if (c.has('stability') && p.stability != null) o.stability = p.stability;
  if (c.has('similarity_boost') && p.similarity != null) o.similarity = p.similarity;
  if (c.has('style') && p.style != null) o.style = p.style;
  return o;
}
// 실제 음성 길이 → 장면 길이(앞 0.25초 + 말 + 뒤 0.45초, 최소 1.5초. 기존 content-audio MIX와 같은 값)
export function retime(scenes, durs, { lead = 0.25, tail = 0.45, min = 1.5 } = {}) {
  let t = 0;
  return scenes.map(s => { const d = +durs[s.id] || 0, secs = d > 0 ? Math.max(min, Math.ceil((lead + d + tail) * 10) / 10) : +s.secs || min, out = { ...s, secs, voiceSec: d || null, start: +t.toFixed(2) }; t += secs; return out; });
}
// 글자별 시각(ElevenLabs alignment) → 자막 줄 시각. 줄 = 문장 단위, max 글자
export function capsFromAlign(text, align, max = 18) {
  const ch = align?.chars || [], S = align?.s || [], E = align?.e || []; if (!ch.length) return [];
  const out = []; let buf = '', s0 = null;
  for (let i = 0; i < ch.length; i++) {
    if (s0 == null && ch[i].trim()) s0 = +S[i];
    buf += ch[i];
    const end = /[.!?。…]/.test(ch[i]) || (buf.length >= max && ch[i] === ' ') || i === ch.length - 1;
    if (end && buf.trim()) { out.push({ s: +(+s0).toFixed(2), e: +(+E[i]).toFixed(2), t: buf.trim() }); buf = ''; s0 = null; }
  }
  return out;
}
// 음악 자동 볼륨(ducking): 말하는 구간은 음악을 -12dB, 나머지는 -4dB. 효과음·전환음은 장면 시작에. 각 트랙 개별 음량
export const MIXDEF = { music: -4, duck: -12, voice: 0, sfx: -6, fade: 0.3 };
export function mixPlan(scenes, { music = MIXDEF.music, duck = MIXDEF.duck, voice = MIXDEF.voice, sfx = MIXDEF.sfx } = {}) {
  const talk = scenes.filter(s => s.voiceSec).map(s => ({ s: +(s.start + 0.25).toFixed(2), e: +(s.start + 0.25 + s.voiceSec).toFixed(2) }));
  const hits = scenes.filter((s, i) => i && s.transition && s.transition !== 'cut').map(s => ({ t: s.start, kind: s.transition === 'whip' ? 'whoosh' : 'soft' }));
  return { tracks: { voice, music, sfx }, duck: { db: duck, ranges: talk, fade: MIXDEF.fade }, hits };
}
// 같은 대사 성우 비교: 후보별 예상 비용(글자 수 × 단가). 실제 호출은 승인 후 arena와 같은 예약 흐름
export const compareText = (text, dict) => applyDict(String(text || '').slice(0, 300), dict);
