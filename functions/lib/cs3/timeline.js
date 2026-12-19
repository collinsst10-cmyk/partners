// CONTENT STUDIO 3.0 음성 기준 타임라인(v5.140, PHASE 09). 음성을 확정(잠금)하면 실제 음성 길이로 장면 길이를 다시 계산한다.
// 58초 계획 → 81초 결과가 다시 나오지 않도록: 목표 길이를 5% 넘으면 '대본 줄이기 제안'을 만들고 대표 확인 전에는 영상 생성으로 넘어가지 않는다.
// 계산은 서버 규칙(초당 글자 수 실측)만 쓰고, 문장을 실제로 줄이는 것은 대표가 고르거나 AI 기획 다시 받기(유료, 확인 창)로 한다.
import { retime } from '../cs2/voice.js';

const len = t => String(t || '').replace(/\s+/g, '').length;
// scenes: 스토리보드, durs: { 장면 id: 실제 음성 초 }, target: 목표 길이(초)
export function plan(scenes = [], durs = {}, target = 0, { over = 0.05 } = {}) {
  const re = retime(scenes, durs), total = +re.reduce((a, s) => a + s.secs, 0).toFixed(1), voiced = re.filter(s => s.voiceSec);
  const chars = voiced.reduce((a, s) => a + len(s.say), 0), talk = voiced.reduce((a, s) => a + s.voiceSec, 0), cps = talk ? +(chars / talk).toFixed(2) : null;
  const limit = target ? +(target * (1 + over)).toFixed(1) : 0, excess = limit && total > limit ? +(total - target).toFixed(1) : 0;
  // 줄이기 제안: 말이 긴 장면부터, 넘는 초 × 실제 초당 글자 수만큼 줄일 글자 수
  let left = excess; const cut = [];
  if (excess && cps) for (const s of [...voiced].sort((a, b) => b.voiceSec - a.voiceSec)) { if (left <= 0) break; const sec = Math.min(left, Math.max(0, s.voiceSec - 1.2)); if (sec < 0.3) continue; cut.push({ id: s.id, title: s.title, chars: Math.ceil(sec * cps), now: len(s.say), secs: +sec.toFixed(1) }); left -= sec; }
  return { scenes: re, total, target, limit, excess, cps, cut, needConfirm: !!excess, note: excess ? `목표 ${target}초보다 ${excess}초 길어요. 대본을 줄이거나 길이를 늘리는 것을 대표가 확인해야 해요.` : '' };
}
// 대표 확인: 'shorten'(제안대로 줄일 장면 표시 → 그 장면 음성만 다시) | 'accept'(늘어난 길이로 진행, 목표 길이 갱신)
export function confirm(p, choice) {
  if (!p?.needConfirm) return { ok: true, scenes: p?.scenes || [], target: p?.target || 0 };
  if (choice === 'accept') return { ok: true, scenes: p.scenes, target: Math.ceil(p.total), accepted: true };
  if (choice === 'shorten') { const ids = new Set(p.cut.map(c => c.id)); return { ok: false, scenes: p.scenes.map(s => ids.has(s.id) ? { ...s, shorten: p.cut.find(c => c.id === s.id).chars, voiceLock: false } : s), target: p.target }; }
  return { ok: false, scenes: p.scenes, target: p.target };
}
