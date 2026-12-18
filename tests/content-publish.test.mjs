// CONTENT STUDIO PHASE 09(v4.76) PUBLISH: 승인된 콘텐츠만·중복 게시 차단·자동 게시 꺼짐 기본·결과 불확실 시 재게시 없음·예약·직접 올리기 기록, 게시 글 한도·출처 링크·내려받기 묶음
import assert from 'node:assert/strict';
import { createPublish, metaOf, pubId, youtubeAdapter, instagramAdapter, PLATFORMS } from '../functions/lib/content-publish.js';
import * as U from '../admin/js/cs-pub.js';
import { memDb } from './helpers/memdb.mjs';

const meta = { title: '테슬라 배터리, 10년 뒤엔?', text: '설명입니다.', tags: ['#테슬라', '테슬라', '전기 차!'], link: 'https://example.com/partners/?utm_source=youtube' };
// 게시 글 한도
let m = metaOf('youtube', meta); assert.deepEqual(m.tags, ['테슬라', '전기차']); assert.equal(m.link, meta.link);
assert.equal(metaOf('youtube', { ...meta, title: 'x'.repeat(300) }).title.length, 100); assert.throws(() => metaOf('youtube', { text: 'a' }), /제목/); assert.throws(() => metaOf('tiktok', meta), /플랫폼/);
assert.equal(metaOf('instagram', { text: 'y'.repeat(3000), tags: ['a'] }).text.length, 2200 - 3); assert.equal(metaOf('youtube', { ...meta, link: 'javascript:alert(1)' }).link, '');
assert.equal(pubId('p/1', 'youtube'), 'p1_youtube');

function setup({ live = false, fail = null } = {}) {
  const db = memDb(); let t = 1e12; const posts = [];
  const ad = { name: 'youtube', post: async x => { posts.push(x); if (fail) throw Object.assign(new Error('x'), fail); return { id: 'vid1', url: 'https://www.youtube.com/watch?v=vid1' }; } };
  const P = createPublish({ db, adapters: { youtube: ad }, settings: async () => ({ live, youtube: true }), now: () => t });
  db.m.set('contentProjects/p1', { title: 't', outs: ['yt_shorts', 'ig_reels'], approved: { at: 1, vers: 0 }, video: { vert: { path: 'content/p1/final.mp4', thumb: 'content/p1/t.jpg' } } });
  db.m.set('contentProjects/p2', { title: 'u', outs: ['yt_shorts'], video: { vert: { path: 'x.mp4' } } });
  return { db, P, posts, tick: ms => { t += ms; }, now: () => t };
}

// 1) 기본(자동 게시 꺼짐): API 게시 거절, 직접 올리기 기록만. 승인 없는 콘텐츠·다른 플랫폼용 콘텐츠 거절
{
  const { db, P, posts } = setup();
  await assert.rejects(P.request({ pid: 'p1', platform: 'youtube', meta, owner: true }), /꺼져/);
  await assert.rejects(P.request({ pid: 'p2', platform: 'youtube', meta, mode: 'manual' }), /최종 검토/);
  db.m.set('contentProjects/p3', { outs: ['ig_carousel'], approved: { at: 1 } }); await assert.rejects(P.request({ pid: 'p3', platform: 'youtube', meta, mode: 'manual' }), /YouTube용/);
  await assert.rejects(P.request({ pid: 'p1', platform: 'youtube', meta, mode: 'manual', url: 'https://evil.example/x' }), /주소/);
  const r = await P.request({ pid: 'p1', platform: 'youtube', meta, mode: 'manual', url: 'https://www.youtube.com/shorts/abc', by: 'u1' });
  assert.equal(r.state, 'posted'); assert.equal(db.m.get('contentProjects/p1').stage, 'published'); assert.equal(db.m.get('contentProjects/p1').publish.youtube.url, 'https://www.youtube.com/shorts/abc');
  await assert.rejects(P.request({ pid: 'p1', platform: 'youtube', meta, mode: 'manual' }), /이미 YouTube/); // 중복 기록 차단
  await P.request({ pid: 'p1', platform: 'instagram', meta: { text: '캡션', tags: [] }, mode: 'manual' }); // 다른 플랫폼은 따로
  assert.equal(Object.keys(await P.status({ pid: 'p1' })).length, 2); assert.equal(posts.length, 0, '외부 호출 없음');
  assert.deepEqual(await P.connected(), { live: false, youtube: true, instagram: false });
}
// 2) 자동 게시 켠 뒤(모의 어댑터): 대표만, 한 번만, 승인 뒤 수정하면 멈춤
{
  const { db, P, posts } = setup({ live: true });
  await assert.rejects(P.request({ pid: 'p1', platform: 'youtube', meta, owner: false }), /대표/);
  await assert.rejects(P.request({ pid: 'p1', platform: 'instagram', meta: { text: 'a' }, owner: true }), /연결되지/);
  const r = await P.request({ pid: 'p1', platform: 'youtube', meta, owner: true }); assert.equal(r.state, 'queued');
  assert.deepEqual(await Promise.all([P.run('p1', 'youtube'), P.run('p1', 'youtube')]).then(a => a.sort()), ['posted', 'skip'], '동시에 두 번 불러도 한 번만');
  assert.equal(posts.length, 1); assert.equal(posts[0].file, 'content/p1/final.mp4'); assert.equal(db.m.get('contentPublish/p1_youtube').url, 'https://www.youtube.com/watch?v=vid1');
  await assert.rejects(P.request({ pid: 'p1', platform: 'youtube', meta, owner: true }), /이미/); assert.equal(await P.run('p1', 'youtube'), 'skip'); assert.equal(posts.length, 1);
  // 승인 뒤 내용이 바뀌면(approved 없음) 대기 중인 게시는 올리지 않는다
  db.m.set('contentProjects/p4', { outs: ['yt_shorts'], approved: { at: 1, vers: 0 }, video: { vert: { path: 'a.mp4' } } });
  await P.request({ pid: 'p4', platform: 'youtube', meta, owner: true }); db.m.set('contentProjects/p4', { ...db.m.get('contentProjects/p4'), approved: null });
  assert.equal(await P.run('p4', 'youtube'), 'blocked'); assert.match(db.m.get('contentPublish/p4_youtube').note, /승인 뒤/); assert.equal(posts.length, 1);
}
// 3) 예약: 시각 전에는 올리지 않고, tick이 시각이 된 건만 처리. 예약 취소
{
  const { db, P, posts, tick, now } = setup({ live: true });
  await assert.rejects(P.request({ pid: 'p1', platform: 'youtube', meta, owner: true, at: now() - 1000 }), /예약 시각/);
  const r = await P.request({ pid: 'p1', platform: 'youtube', meta, owner: true, at: now() + 3600e3 }); assert.equal(r.state, 'scheduled'); assert.equal(db.m.get('contentProjects/p1').stage, 'scheduled');
  assert.equal((await P.tick()).posted, 0); assert.equal(posts.length, 0);
  tick(3700e3); assert.equal((await P.tick()).posted, 1); assert.equal(posts.length, 1); assert.equal((await P.tick()).posted, 0);
  db.m.set('contentProjects/p5', { outs: ['yt_shorts'], approved: { at: 1 }, video: { vert: { path: 'a.mp4' } } });
  await P.request({ pid: 'p5', platform: 'youtube', meta, owner: true, at: now() + 3600e3 }); await P.cancel({ pid: 'p5', platform: 'youtube' });
  tick(4000e3); assert.equal((await P.tick()).posted, 0); await assert.rejects(P.cancel({ pid: 'p5', platform: 'youtube' }), /취소할 수/);
  await P.request({ pid: 'p5', platform: 'youtube', meta, owner: true }); // 취소 뒤에는 다시 요청 가능
}
// 4) 실패: 올라가지 않은 것이 확실하면 failed(다시 요청 가능), 불확실하면 unknown(자동·수동 재요청 모두 막고 사람이 확인)
{
  const a = setup({ live: true, fail: { free: true } });
  await a.P.request({ pid: 'p1', platform: 'youtube', meta, owner: true }); assert.equal(await a.P.run('p1', 'youtube'), 'failed');
  await a.P.request({ pid: 'p1', platform: 'youtube', meta, owner: true }); // 다시 요청 가능
  const b = setup({ live: true, fail: {} });
  await b.P.request({ pid: 'p1', platform: 'youtube', meta, owner: true }); assert.equal(await b.P.run('p1', 'youtube'), 'unknown');
  await assert.rejects(b.P.request({ pid: 'p1', platform: 'youtube', meta, owner: true }), /이미/); assert.equal((await b.P.tick()).posted, 0); assert.equal(b.posts.length, 1, '다시 올리지 않는다');
  await b.P.resolve({ pid: 'p1', platform: 'youtube', posted: false }); await b.P.request({ pid: 'p1', platform: 'youtube', meta, owner: true });
  // 게시 중 끊긴 건(임대 만료)은 결과를 모르므로 unknown
  const c = setup({ live: true }); await c.P.request({ pid: 'p1', platform: 'youtube', meta, owner: true });
  c.db.m.set('contentPublish/p1_youtube', { ...c.db.m.get('contentPublish/p1_youtube'), state: 'posting', lease: c.now() - 1 });
  assert.equal((await c.P.tick()).unknown, 1); assert.equal(c.posts.length, 0);
}
// 5) 어댑터(모의 fetch): 미연결이면 호출 없이 거절, 업로드 시작 뒤 실패는 unknown
{
  let calls = 0; const yt0 = youtubeAdapter({ fetch: async () => { calls++; }, token: async () => '', read: async () => Buffer.alloc(4) });
  await assert.rejects(yt0.post({ file: 'a', meta: m }), e => e.free === true && /연결되지/.test(e.message)); assert.equal(calls, 0);
  const seq = [{ ok: true, headers: { get: () => 'https://upload.example/u1' } }, { ok: false, status: 500 }];
  const yt1 = youtubeAdapter({ fetch: async () => seq.shift(), token: async () => 't', read: async () => Buffer.alloc(4) });
  await assert.rejects(yt1.post({ file: 'a', meta: m }), e => e.free !== true && e.code === 'unknown');
  const ok = [{ ok: true, headers: { get: () => 'https://upload.example/u1' } }, { ok: true, json: async () => ({ id: 'abc' }) }];
  assert.equal((await youtubeAdapter({ fetch: async () => ok.shift(), token: async () => 't', read: async () => Buffer.alloc(4) }).post({ file: 'a', meta: m })).url, 'https://www.youtube.com/watch?v=abc');
  const ig = instagramAdapter({ fetch: async u => ({ ok: true, json: async () => /media_publish/.test(u) ? { id: 'm1' } : /status_code/.test(u) ? { status_code: 'FINISHED' } : { id: 'c1' } }), token: async () => 't', userId: async () => '1', publicUrl: async f => `https://x/${f}`, wait: async () => {} });
  assert.equal((await ig.post({ file: 'a.mp4', meta: metaOf('instagram', { text: 'c', tags: ['a'] }) })).id, 'm1');
  await assert.rejects(instagramAdapter({ fetch: async () => ({}), token: async () => '', userId: async () => '' , publicUrl: async () => '' }).post({ file: 'a', meta: m }), e => e.free === true);
}
// 6) 화면 계산: 초안·한도·출처 링크·묶음·썸네일
{
  const P = { id: 'p1', type: 'guide', outs: ['yt_shorts', 'ig_reels'], plan: { title: '테슬라 배터리, 10년 뒤엔?', message: '배터리는 천천히 줄어듭니다.', hook: '10년 뒤 배터리는?', boards: [{ k: 'vert', scenes: [{ id: 'a', say: '첫 문장', asset: { src: 'graphic' } }, { id: 'b', say: '둘째 문장', asset: { src: 'listing', path: 'cars/v1/1.webp' } }, { id: 'c', say: '셋째', asset: { src: 'ai', path: 'content/p1/c.png' } }], pages: [] }] }, video: { vert: { path: 'content/p1/final.mp4', thumb: 'content/p1/t.jpg', srt: 'content/p1/final.srt' } } };
  assert.deepEqual(U.platformsOf(P), ['youtube', 'instagram']); assert.deepEqual(U.platformsOf({ outs: ['ig_carousel'] }), ['instagram']);
  const d = U.metaDraft(P, 'youtube'); assert.equal(d.title, P.plan.title); assert.ok(d.tags.includes('테슬라')); assert.ok(d.tags.length <= 10); assert.match(d.text, /천천히/);
  assert.equal(U.metaDraft(P, 'instagram').title, ''); assert.match(U.metaDraft(P, 'instagram').text, /^10년 뒤 배터리는\?/);
  const link = U.linkOf(P, 'youtube'); assert.match(link, /utm_source=youtube&utm_medium=content&utm_campaign=cs&utm_content=p1$/); assert.match(U.linkOf({ id: 'p9', vid: 'v 1' }, 'instagram'), /car\/\?id=v%201&utm_source=instagram/);
  assert.deepEqual(U.checkMeta('youtube', d, link), []); assert.ok(U.checkMeta('youtube', { title: '', text: '' }).length >= 2); assert.ok(U.checkMeta('instagram', { text: '마감 임박' }).some(x => /희소성/.test(x)));
  assert.ok(U.checkMeta('instagram', { text: 'a', tags: Array.from({ length: 31 }, (_, i) => `t${i}`) }).some(x => /30개/.test(x)));
  assert.match(U.postText('youtube', d, link), /utm_content=p1\n\n#/); assert.doesNotMatch(U.postText('instagram', d, link), /utm_/);
  const pk = U.packageOf(P, 'youtube', d, link); assert.deepEqual(pk.map(f => f.k), ['video', 'thumb', 'srt', 'text']); assert.match(pk[3].text, /\[제목\]/);
  assert.match(U.packageOf(P, 'instagram', d, link).at(-1).text, /프로필 링크/); assert.deepEqual(U.thumbsOf(P).map(t => t.id), ['video', 'b', 'c']);
  for (const k of Object.keys(U.PF)) { assert.equal(U.PF[k].text, PLATFORMS[k].text); assert.equal(U.PF[k].tags, PLATFORMS[k].tags); assert.deepEqual(U.PF[k].outs, PLATFORMS[k].outs); }
}
console.log('content-publish: 승인 필수·중복 차단·자동 게시 꺼짐·예약·불확실 시 재게시 없음·어댑터(모의)·게시 글·출처 링크·묶음 OK');
