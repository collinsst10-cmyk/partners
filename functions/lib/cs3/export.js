// CONTENT STUDIO 3.0 MULTI CHANNEL EXPORT(v5.140, PHASE 12). 원본 한 편 → 채널별 내보내기 계획.
// 게시는 기존 SNS 통합 운영(contentPublish·snsAuth 계정 연결)을 그대로 쓴다: 여기서는 채널별 화면 비율·길이·자막 안전 영역·썸네일·제목·CTA·추적 링크만 정한다.
// 단순 중앙 자르기로 차가 잘리지 않게: 장면마다 피사체 위치(subject.x 0~1)가 있으면 그 위치를 중심으로 자르고, 없으면 '확인 필요'로 남긴다.
// 비율을 바꾸려면 새로 생성해야 하는 장면(가로→세로에서 피사체가 화면 밖)은 추가 비용을 미리 알린다. 게시 전 대표 승인은 그대로.
import { linkOf } from '../cs2/perf.js';

// 채널 규격(각 플랫폼 공개 도움말 기준, 2026-12-19 확인 범위). 길이는 PARTNERS 권장값(플랫폼 최대값 아님)
export const CHANNELS = {
  youtube: { label: 'YouTube 본편', ratio: '16:9', w: 1920, h: 1080, secs: [60, 600], safe: { top: 0.05, bottom: 0.1, side: 0.05 }, src: 'youtube', thumb: '1280×720' },
  shorts: { label: 'YouTube Shorts', ratio: '9:16', w: 1080, h: 1920, secs: [15, 60], safe: { top: 0.12, bottom: 0.2, side: 0.08 }, src: 'youtube', thumb: '영상 프레임' },
  reels: { label: 'Instagram Reels', ratio: '9:16', w: 1080, h: 1920, secs: [15, 60], safe: { top: 0.14, bottom: 0.22, side: 0.08 }, src: 'instagram', thumb: '1080×1920(피드 4:5 미리보기)' },
  igcard: { label: 'Instagram 카드뉴스', ratio: '4:5', w: 1080, h: 1350, secs: null, safe: { top: 0.06, bottom: 0.08, side: 0.06 }, src: 'instagram', slides: [3, 10] },
  web: { label: 'PARTNERS 홈페이지', ratio: '16:9', w: 1920, h: 1080, secs: [15, 180], safe: { top: 0.05, bottom: 0.08, side: 0.05 }, src: 'site' },
  kakao: { label: '카카오톡 공유', ratio: '1:1', w: 800, h: 800, secs: null, safe: { top: 0, bottom: 0, side: 0 }, src: 'kakao', share: true },
};
const R = r => { const [a, b] = String(r).split(':').map(Number); return a / b; };
// 장면 자르기 계획: 원본 비율 → 채널 비율. subject.x(가로 중심, 0~1)가 있으면 그 중심으로, 없으면 center + 확인 필요
export function cropOf(scene, from, to) {
  const rf = R(from), rt = R(to);
  if (Math.abs(rf - rt) < 0.01) return { mode: 'same' };
  if (rt < rf) { // 가로 → 세로: 가로 일부만 남는다
    const keep = rt / rf, x = scene.subject?.x;
    if (x == null) return { mode: 'center', keep: +keep.toFixed(3), check: true, why: '피사체 위치 미지정(중앙 자르기라 차가 잘릴 수 있음)' };
    const w = scene.subject.w ?? 0.3, cx = Math.min(Math.max(x, keep / 2), 1 - keep / 2);
    return w > keep ? { mode: 'regen', keep: +keep.toFixed(3), why: '피사체가 세로 화면보다 넓어 새로 만들어야 함' } : { mode: 'subject', keep: +keep.toFixed(3), cx: +cx.toFixed(3) };
  }
  return { mode: 'pad', why: '세로 → 가로는 양옆을 브랜드 배경으로 채움(흐림 채우기 안 씀)' };
}
// ffmpeg 자르기 필터(피사체 중심). 렌더 서버(contentMotionWork)에서 쓰는 모양
export function cropFilter(c, W, H) {
  if (c.mode === 'subject' || c.mode === 'center') { const cx = c.cx ?? 0.5; return `crop=ih*${W}/${H}:ih:(iw-ih*${W}/${H})*${(cx - c.keep / 2) / (1 - c.keep) || 0.5}:0,scale=${W}:${H}`; }
  if (c.mode === 'pad') return `scale=-2:${H},pad=${W}:${H}:(ow-iw)/2:0:color=0x111111`;
  return `scale=${W}:${H}`;
}
// 프로젝트 → 채널별 계획. regenWon: 새로 생성해야 하는 장면 1개 예상 비용(라우터 견적) — 미리 알림만, 실행은 따로 승인
export function exportPlan(P, picks = [], { site = 'https://collinsst10-cmyk.github.io/partners/', brand = null, regenWon = null } = {}) {
  const st = P.studio || {}, from = st.ratio || P.plan?.ratio || '9:16', sc = st.scenes || [], dur = +P.motion?.dur || sc.reduce((a, s) => a + (+s.secs || 0), 0);
  return picks.filter(k => CHANNELS[k]).map(k => {
    const c = CHANNELS[k], crops = c.secs === null && k !== 'kakao' ? [] : sc.map(s => ({ id: s.id, ...cropOf(s, from, c.ratio) }));
    const regen = crops.filter(x => x.mode === 'regen'), check = crops.filter(x => x.check);
    const lenWarn = c.secs && dur ? (dur > c.secs[1] ? `권장 ${c.secs[1]}초보다 ${Math.round(dur - c.secs[1])}초 길어요(도입부·결말 줄이기)` : dur < c.secs[0] ? `권장 ${c.secs[0]}초보다 짧아요` : '') : '';
    return { ch: k, label: c.label, ratio: c.ratio, size: `${c.w}×${c.h}`, safe: c.safe, caption: brand?.caption ? { ...brand.caption, pos: c.safe.bottom > 0.15 ? 'middle' : brand.caption.pos } : null,
      link: linkOf(site, P.id, c.src), cta: brand?.cta?.[k === 'shorts' ? 'youtube' : k === 'reels' || k === 'igcard' ? 'instagram' : k] || '', thumb: c.thumb || '',
      crops, regen: regen.length, regenWon: regen.length && regenWon != null ? regen.length * regenWon : null, check: check.length, lenWarn, approve: true };
  });
}
