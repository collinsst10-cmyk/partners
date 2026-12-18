// CONTENT STUDIO ANALYTICS(v4.77 PHASE 10). 게시한 콘텐츠의 성과를 공식 API로 받아 contentStats에 남긴다.
// 원칙: 받은 값만 저장하고 받을 수 없는 값은 null(화면은 '연결 전'). 추정·보정으로 숫자를 만들지 않는다.
// YouTube: 공개 통계(조회·좋아요·댓글)는 API 키, 시청 시간·평균 시청·공유·구독 증가는 기존 채널 분석 동의(yt-analytics.readonly)로.
// Instagram: 인사이트 어댑터만(계정 연결 전). 연결 전에는 대표가 앱에서 본 숫자를 직접 적을 수 있다(src: manual).
export class StatsError extends Error { constructor(code, message) { super(message); this.code = code; } }

export const SLIM = { minGapMs: 6 * 3600e3, max: 100, hist: 30 };
const n = v => v == null || v === '' || !Number.isFinite(+v) ? null : Math.max(0, Math.round(+v));
const day = ms => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
export function ytIdOf(url) { const m = String(url || '').match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|shorts\/|live\/|embed\/)|youtu\.be\/)([\w-]{11})/); return m ? m[1] : ''; }
export const METRICS = ['views', 'likes', 'comments', 'shares', 'saves', 'reach', 'watchMin', 'avgViewSec', 'subs'];

// YouTube Data API v3 videos.list(statistics): 50개씩. 키가 없으면 null(연결 전)
export function youtubePublic({ fetch = globalThis.fetch, key }) {
  return async ids => {
    const k = await key(); if (!k || !ids.length) return null; const out = {};
    for (let i = 0; i < ids.length; i += 50) {
      const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?${new URLSearchParams({ part: 'statistics', id: ids.slice(i, i + 50).join(','), key: k })}`, { signal: AbortSignal.timeout(8000) });
      if (!r.ok) throw new StatsError('unavailable', `YouTube 통계를 받지 못했습니다(${r.status})`);
      for (const v of (await r.json()).items || []) out[v.id] = { views: n(v.statistics?.viewCount), likes: n(v.statistics?.likeCount), comments: n(v.statistics?.commentCount) };
    }
    return out;
  };
}
// YouTube Analytics API v2 reports(dimensions=video): 채널 소유자 동의가 있을 때만. 없으면 null
export function youtubePrivate({ fetch = globalThis.fetch, token, channel, now = () => Date.now() }) {
  return async ids => {
    const t = await token(); if (!t || !ids.length) return null; const out = {};
    const q = new URLSearchParams({ ids: `channel==${channel}`, startDate: '2020-01-01', endDate: day(now()), dimensions: 'video', metrics: 'estimatedMinutesWatched,averageViewDuration,shares,subscribersGained', filters: `video==${ids.slice(0, 200).join(',')}` });
    const r = await fetch(`https://youtubeanalytics.googleapis.com/v2/reports?${q}`, { headers: { Authorization: `Bearer ${t}` }, signal: AbortSignal.timeout(8000) });
    if (!r.ok) throw new StatsError('unavailable', `YouTube 분석을 받지 못했습니다(${r.status})`);
    for (const [id, min, avg, sh, subs] of (await r.json()).rows || []) out[id] = { watchMin: n(min), avgViewSec: n(avg), shares: n(sh), subs: n(subs) };
    return out;
  };
}
// Instagram Graph API 미디어 인사이트(계정 연결·검수 뒤 사용). 실제 호출 미검증
export function instagramInsights({ fetch = globalThis.fetch, token }) {
  return async ids => {
    const t = await token(); if (!t || !ids.length) return null; const out = {};
    for (const id of ids.slice(0, 50)) {
      const b = await (await fetch(`https://graph.facebook.com/v21.0/${id}?fields=like_count,comments_count&access_token=${encodeURIComponent(t)}`, { signal: AbortSignal.timeout(8000) })).json().catch(() => ({}));
      const i = await (await fetch(`https://graph.facebook.com/v21.0/${id}/insights?metric=reach,saved,shares,views&access_token=${encodeURIComponent(t)}`, { signal: AbortSignal.timeout(8000) })).json().catch(() => ({}));
      const m = Object.fromEntries((i.data || []).map(x => [x.name, x.values?.[0]?.value]));
      out[id] = { likes: n(b.like_count), comments: n(b.comments_count), reach: n(m.reach), saves: n(m.saved), shares: n(m.shares), views: n(m.views) };
    }
    return out;
  };
}

/* 데이터: contentStats/{pid}_{platform} { pid, platform, extId, src: api|manual, views…subs(없으면 null), hist[{d, views}](최근 30일), at } */
export function createStats({ db, yt = async () => null, ytPrivate = async () => null, ig = async () => null, now = () => Date.now() }) {
  const ref = id => db.doc(`contentStats/${id}`);
  const put = async (p, m, src) => {
    const id = `${p.pid}_${p.platform}`, cur = (await ref(id).get()).data() || {}, d = day(now());
    const row = Object.fromEntries(METRICS.map(k => [k, m[k] ?? cur[k] ?? null]));
    const hist = [...(cur.hist || []).filter(h => h.d !== d), ...(row.views != null ? [{ d, views: row.views }] : [])].slice(-SLIM.hist);
    await ref(id).set({ pid: p.pid, platform: p.platform, extId: p.extId || cur.extId || '', src, ...row, hist, at: new Date(now()) });
    return row;
  };
  // 게시 완료 기록을 읽어 플랫폼별로 한 번에 받는다. 6시간 안에 받은 적이 있으면 건너뛴다(force 제외)
  async function collect({ force = false } = {}) {
    const state = (await db.doc('appSettings/contentStats').get()).data() || {};
    if (!force && state.at && now() - +new Date(state.at) < SLIM.minGapMs) return { skipped: true, at: state.at };
    const posts = (await db.collection('contentPublish').where('state', '==', 'posted').limit(SLIM.max).get()).docs.map(d => d.data());
    const Y = posts.filter(p => p.platform === 'youtube').map(p => ({ ...p, extId: p.extId || ytIdOf(p.url) })).filter(p => p.extId), I = posts.filter(p => p.platform === 'instagram' && p.extId);
    const out = { youtube: 0, instagram: 0, noId: posts.length - Y.length - I.length, status: {} };
    const safe = async (k, fn) => { try { const r = await fn(); out.status[k] = r ? 'ok' : 'unlinked'; return r; } catch (e) { out.status[k] = 'error'; return null; } };
    const [a, b, c] = [await safe('youtube', () => yt(Y.map(p => p.extId))), await safe('youtubeAnalytics', () => ytPrivate(Y.map(p => p.extId))), await safe('instagram', () => ig(I.map(p => p.extId)))];
    for (const p of Y) if (a?.[p.extId] || b?.[p.extId]) { await put(p, { ...(a?.[p.extId] || {}), ...(b?.[p.extId] || {}) }, 'api'); out.youtube++; }
    for (const p of I) if (c?.[p.extId]) { await put(p, c[p.extId], 'api'); out.instagram++; }
    await db.doc('appSettings/contentStats').set({ at: new Date(now()), ...out });
    return out;
  }
  // 직접 적기: API로 받을 수 없는 플랫폼의 숫자를 대표가 앱에서 보고 적는다. 적지 않은 항목은 그대로 둔다
  async function manual({ pid, platform, values = {} }) {
    if (!['youtube', 'instagram'].includes(platform)) throw new StatsError('bad-request', '알 수 없는 플랫폼입니다.');
    const p = (await db.doc(`contentPublish/${String(pid).replace(/[^\w-]/g, '').slice(0, 40)}_${platform}`).get()).data();
    if (!p || p.state !== 'posted') throw new StatsError('bad-request', '게시 완료로 기록한 콘텐츠만 성과를 적을 수 있습니다.');
    const m = Object.fromEntries(METRICS.filter(k => values[k] != null && values[k] !== '').map(k => [k, n(values[k])]).filter(([, v]) => v != null && v < 1e10));
    if (!Object.keys(m).length) throw new StatsError('bad-request', '숫자를 하나 이상 적어 주세요.');
    return put(p, m, 'manual');
  }
  return { collect, manual };
}
