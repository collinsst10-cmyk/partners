// CONTENT STUDIO PHASE 10(v4.77) ANALYTICS: 성과 수집(모의 API)·받지 못한 값은 null·수집 간격·직접 입력, 콘텐츠별 집계·전환·주제/스타일별
import assert from 'node:assert/strict';
import { createStats, ytIdOf, youtubePublic, youtubePrivate, instagramInsights, SLIM } from '../functions/lib/content-stats.js';
import * as A from '../admin/js/cs-stats.js';
import { memDb } from './helpers/memdb.mjs';

assert.equal(ytIdOf('https://www.youtube.com/watch?v=abcdefghijk&t=3'), 'abcdefghijk'); assert.equal(ytIdOf('https://youtube.com/shorts/ABCDEFGH_-1?x=1'), 'ABCDEFGH_-1');
assert.equal(ytIdOf('https://youtu.be/abcdefghijk'), 'abcdefghijk'); assert.equal(ytIdOf('https://www.instagram.com/reel/x/'), '');

// 어댑터(모의 fetch): 키·토큰이 없으면 호출하지 않고 null
{
  let n = 0; const f = async u => { n++; return { ok: true, json: async () => /youtubeanalytics/.test(u) ? { rows: [['abcdefghijk', 120, 21, 4, 2]] } : { items: [{ id: 'abcdefghijk', statistics: { viewCount: '1500', likeCount: '40' } }] } }; };
  assert.equal(await youtubePublic({ fetch: f, key: async () => '' })(['a']), null); assert.equal(await youtubePrivate({ fetch: f, token: async () => '', channel: 'c' })(['a']), null); assert.equal(n, 0);
  assert.deepEqual(await youtubePublic({ fetch: f, key: async () => 'k' })(['abcdefghijk']), { abcdefghijk: { views: 1500, likes: 40, comments: null } });
  assert.deepEqual(await youtubePrivate({ fetch: f, token: async () => 't', channel: 'c' })(['abcdefghijk']), { abcdefghijk: { watchMin: 120, avgViewSec: 21, shares: 4, subs: 2 } });
  await assert.rejects(youtubePublic({ fetch: async () => ({ ok: false, status: 403 }), key: async () => 'k' })(['a']), /403/);
  const ig = await instagramInsights({ fetch: async u => ({ json: async () => /insights/.test(u) ? { data: [{ name: 'reach', values: [{ value: 900 }] }, { name: 'saved', values: [{ value: 12 }] }] } : { like_count: 30, comments_count: 2 } }), token: async () => 't' })(['m1']);
  assert.deepEqual(ig.m1, { likes: 30, comments: 2, reach: 900, saves: 12, shares: null, views: null });
}
// 수집: 게시 완료 기록만, 받은 값만 저장, 일별 기록, 6시간 간격, 한쪽 API 실패해도 나머지는 저장
{
  const db = memDb(); let t = Date.UTC(2026, 11, 19, 3), calls = 0;
  db.m.set('contentPublish/p1_youtube', { pid: 'p1', platform: 'youtube', state: 'posted', url: 'https://www.youtube.com/shorts/abcdefghijk' });
  db.m.set('contentPublish/p1_instagram', { pid: 'p1', platform: 'instagram', state: 'posted', url: 'https://www.instagram.com/reel/x/' });
  db.m.set('contentPublish/p2_youtube', { pid: 'p2', platform: 'youtube', state: 'scheduled', url: '' });
  let views = 1500;
  const S = createStats({ db, now: () => t, yt: async ids => { calls++; return Object.fromEntries(ids.map(id => [id, { views, likes: 40, comments: null }])); }, ytPrivate: async () => { throw new Error('x'); } });
  let r = await S.collect(); assert.equal(r.youtube, 1); assert.equal(r.instagram, 0); assert.equal(r.noId, 1); assert.deepEqual(r.status, { youtube: 'ok', youtubeAnalytics: 'error', instagram: 'unlinked' });
  let d = db.m.get('contentStats/p1_youtube'); assert.equal(d.views, 1500); assert.equal(d.comments, null); assert.equal(d.watchMin, null); assert.equal(d.src, 'api'); assert.equal(d.extId, 'abcdefghijk'); assert.equal(d.hist.length, 1);
  assert.equal((await S.collect()).skipped, true); assert.equal(calls, 1, '6시간 안에는 다시 받지 않는다');
  t += SLIM.minGapMs + 864e5; views = 2100; await S.collect(); d = db.m.get('contentStats/p1_youtube'); assert.equal(d.views, 2100); assert.equal(d.hist.length, 2); assert.equal(calls, 2);
  // 직접 입력: 게시 완료만, 적은 값만 바뀜
  await assert.rejects(S.manual({ pid: 'p2', platform: 'youtube', values: { views: 1 } }), /게시 완료/); await assert.rejects(S.manual({ pid: 'p1', platform: 'instagram', values: {} }), /숫자/);
  await assert.rejects(S.manual({ pid: 'p1', platform: 'tiktok', values: { views: 1 } }), /플랫폼/);
  await S.manual({ pid: 'p1', platform: 'instagram', values: { views: '800', saves: 12, likes: 'abc' } }); const i = db.m.get('contentStats/p1_instagram');
  assert.equal(i.views, 800); assert.equal(i.saves, 12); assert.equal(i.likes, null); assert.equal(i.src, 'manual');
  await S.manual({ pid: 'p1', platform: 'instagram', values: { likes: 55 } }); assert.equal(db.m.get('contentStats/p1_instagram').views, 800, '적지 않은 값 유지'); assert.equal(db.m.get('contentStats/p1_instagram').likes, 55);
}
// 화면 계산: 전환(출처 링크)·콘텐츠별·합계·묶음·증가
{
  const src = (id, s = 'youtube') => ({ source: s, medium: 'content', campaign: 'cs', content: id });
  const ev = [{ t: 'visit', sid: 'a', src: src('p1') }, { t: 'visit', sid: 'a', src: src('p1') }, { t: 'visit', sid: 'b', src: src('p1', 'instagram') }, { t: 'view', sid: 'a', src: src('p1') }, { t: 'kakao', sid: 'a', src: src('p1') }, { t: 'visit', sid: 'c', src: { source: 'youtube', campaign: 'other', content: 'p1' } }, { t: 'visit', sid: 'd', src: src('p2') }];
  const conv = A.convOf(ev, [{ src: src('p1') }, { src: { source: 'kakao' } }], [{ src: src('p1') }]);
  assert.deepEqual({ ...conv.get('p1'), by: 0 }, { visit: 2, view: 1, click: 1, lead: 1, join: 1, by: 0 }); assert.deepEqual(conv.get('p1').by, { youtube: 2, instagram: 1 }); assert.equal(conv.get('p2').visit, 1);
  const sc = (sub, dur = 3) => ({ sub, say: '', dur });
  const L = [{ id: 'p1', stage: 'published', type: 'guide', style: 'viral', cost: { actualWon: 300 }, plan: { title: 'A', boards: [{ k: 'vert', scenes: [sc('10년 뒤엔?'), sc('x', 20)] }] } }, { id: 'p2', stage: 'published', type: 'guide', style: 'news', cost: { actualWon: 100 }, plan: { title: 'B', boards: [{ k: 'vert', scenes: [sc('소식')] }] } }, { id: 'p3', stage: 'published', type: 'care', style: 'news', cost: { actualWon: 50 }, plan: { title: 'C', boards: [] } }, { id: 'p4', stage: 'review', plan: { title: 'D', boards: [] } }];
  const stats = [{ pid: 'p1', platform: 'youtube', views: 2000, likes: 40, comments: null, avgViewSec: 18, at: new Date(1e12), hist: [{ d: '2026-12-01', views: 500 }, { d: '2099-01-01', views: 2000 }] }, { pid: 'p1', platform: 'instagram', views: 1000, likes: 10, saves: 5, src: 'manual', at: new Date(2e12) }, { pid: 'p2', platform: 'youtube', views: 400, likes: 3, at: new Date(1e12) }];
  const R = A.rowsOf(L, stats, conv); assert.deepEqual(R.map(r => r.id), ['p1', 'p2', 'p3']);
  const a = R[0]; assert.equal(a.views, 3000); assert.equal(a.likes, 50); assert.equal(a.comments, null); assert.equal(a.saves, 5); assert.equal(a.avgViewSec, 18); assert.equal(a.manual, true); assert.equal(a.wonPerView, 0.1); assert.equal(a.len, 23); assert.equal(a.hookQ, true); assert.equal(a.hookN, true); assert.equal(a.lead, 1);
  assert.equal(R[2].views, null, '성과를 받지 못한 콘텐츠는 0이 아니라 null'); assert.equal(R[2].wonPerView, null);
  const T = A.totals(R); assert.equal(T.n, 3); assert.equal(T.measured, 2); assert.equal(T.views, 3400); assert.equal(T.cost, 450); assert.equal(T.visit, 3); assert.equal(T.lead, 1); assert.equal(T.watchMin, null);
  assert.equal(A.totals([]).views, null);
  const G = A.groups(R, 'type'); assert.deepEqual(G.map(g => [g.k, g.n, g.m, g.avg]), [['guide', 2, 2, 1700], ['care', 1, 0, null]]); assert.equal(G[0].per1000, 8500);
  assert.deepEqual(A.groups(R, 'style').map(g => g.k), ['viral', 'news']); assert.equal(A.byPlatform(stats).find(g => g.k === 'youtube').views, 2400);
  assert.equal(A.growth(stats), 1500); assert.equal(A.growth([{ hist: [{ d: '2026-12-01', views: 5 }] }]), null);
}
console.log('content-stats: 수집(모의)·null 유지·수집 간격·직접 입력·전환·콘텐츠별·묶음 OK');
