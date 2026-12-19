// CONTENT STUDIO 3.0 REFERENCE STUDIO(v5.140, PHASE 05). 참고 영상의 '연출 특성'을 재서 PARTNERS 기획에 쓴다.
// 분석 수준을 언제나 구분한다:
// - video: 직접 올린(권한 있는) 영상 파일 → ffmpeg로 실제 측정(컷 시각·평균 장면 길이·첫 3초 컷 수·음량·무음·밝기)
// - metadata: YouTube 등 링크 → 공식 oEmbed(제목·채널·썸네일)만. 링크로 영상을 내려받지 않는다(무단 다운로드 금지)
// - manual: 대표가 본 뒤 적은 메모(Hook·카메라·색감·자막·CTA 등). AI 추측이 아니라 사람 기록
// 결과는 '일반적인 연출 기법' 프리셋으로만 남긴다. 원본의 장면·대사·음악·캐릭터는 저장하지도 복제하지도 않는다.
const s = (v, n) => typeof v === 'string' ? v.trim().slice(0, n) : '';
// 컷 찾기: select='gt(scene,0.32)',showinfo → pts_time. 밝기: signalstats YAVG 평균. 음량: ebur128
export const CUT_ARGS = f => ['-hide_banner', '-nostats', '-i', f, '-filter_complex', "[0:v]scale=320:-2,select='gt(scene\\,0.32)',showinfo[v]", '-map', '[v]', '-af', 'silencedetect=n=-45dB:d=1,ebur128', '-f', 'null', '-'];
export const LUMA_ARGS = f => ['-hide_banner', '-nostats', '-i', f, '-vf', 'fps=1,scale=160:-2,signalstats,metadata=print:key=lavfi.signalstats.YAVG', '-an', '-f', 'null', '-'];
export const parseCuts = log => [...String(log).matchAll(/pts_time:([\d.]+)/g)].map(m => +(+m[1]).toFixed(2));
export const parseDur = log => { const m = String(log).match(/Duration: (\d+):(\d+):([\d.]+)/); return m ? +m[1] * 3600 + +m[2] * 60 + +m[3] : 0; };
export const parseLuma = log => { const v = [...String(log).matchAll(/YAVG=([\d.]+)/g)].map(m => +m[1]); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
// 측정값 → 연출 특성(숫자만 근거로 쓰는 말)
export function measure({ cuts = [], dur = 0, lufs = null, silence = [], luma = null }) {
  const c = cuts.filter(t => t > 0.05 && t < dur - 0.05), shots = c.length + 1, avg = dur ? +(dur / shots).toFixed(2) : null;
  const sil = silence.reduce((a, r) => a + (r.e - r.s), 0);
  return { dur: +dur.toFixed(1), shots, avgShot: avg, cutsPerMin: dur ? +(c.length / dur * 60).toFixed(1) : null, hookCuts: c.filter(t => t <= 3).length, firstCut: c[0] ?? null, lufs, silenceSec: +sil.toFixed(1), luma,
    pace: avg == null ? '' : avg < 1.5 ? '매우 빠른 컷' : avg < 3 ? '빠른 컷' : avg < 6 ? '보통' : '긴 호흡', tone: luma == null ? '' : luma < 60 ? '어두운 톤' : luma > 150 ? '밝은 톤' : '중간 톤' };
}
// 대표 메모(사람이 본 것) 항목
export const NOTES = { hook: '첫 3초 Hook', arc: '구성·감정선', camera: '카메라 구도·이동', lens: '렌즈·피사체 배치', color: '색감·조명', voice: '내레이션 속도', sound: '효과음·음악 타이밍', caption: '자막 크기·위치·리듬', engage: '시청자 참여 유도', cta: 'CTA 구성' };
export const notesOf = x => Object.fromEntries(Object.keys(NOTES).map(k => [k, s(x?.[k], 200)]).filter(([, v]) => v));
// 링크 판별: YouTube만 공식 oEmbed로 메타데이터를 읽는다. 그 밖의 주소는 링크만 기록
export function linkKind(url) {
  let u; try { u = new URL(url); } catch { return null; }
  if (u.protocol !== 'https:') return null;
  if (/(^|\.)youtube\.com$|^youtu\.be$/.test(u.hostname)) return { kind: 'youtube', oembed: `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(u.toString())}` };
  return { kind: 'link' };
}
// 스타일 프리셋: 측정값 + 메모 → 감독(AI DIRECTOR)에게 줄 '일반 연출 기법' 문장. 원본 고유 요소(대사·캐릭터·장면 묘사)는 넣지 않는다
export function presetOf(ref) {
  const m = ref.m || {}, n = ref.notes || {}, out = [];
  if (m.avgShot) out.push(`평균 장면 ${m.avgShot}초(${m.pace}), 분당 컷 ${m.cutsPerMin}회`);
  if (m.hookCuts != null && ref.level === 'video') out.push(`첫 3초에 컷 ${m.hookCuts}번`);
  if (m.tone) out.push(m.tone);
  for (const k of ['hook', 'camera', 'lens', 'color', 'voice', 'sound', 'caption', 'cta']) if (n[k]) out.push(`${NOTES[k]}: ${n[k]}`);
  const text = out.join('. ').slice(0, 600);
  return { name: s(ref.name, 40) || '참고 스타일', level: ref.level, text, secs: m.dur ? Math.round(m.dur) : null, avgShot: m.avgShot || null, from: ref.id || '' };
}
// 기록 정리(저장 모양). 원본 파일 경로는 대표가 올린 Storage 경로만(content/refs/...)
export function refOf(x = {}) {
  return { name: s(x.name, 60), level: ['video', 'metadata', 'manual'].includes(x.level) ? x.level : 'manual', url: s(x.url, 300), path: /^content\/refs\/[\w./-]+$/.test(x.path || '') ? x.path : '', rights: s(x.rights, 120),
    meta: x.meta ? { title: s(x.meta.title, 120), author: s(x.meta.author, 60), thumb: /^https:\/\//.test(x.meta.thumb || '') ? s(x.meta.thumb, 300) : '' } : null, m: x.m || null, notes: notesOf(x.notes), script: s(x.script, 2000) };
}
