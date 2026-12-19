// SNS PHASE 01(v5.100): 채널 연결·해제·재인증, 단계별 권한, 토큰 암호화 보관, 계정 교체 시 예약 게시 멈춤, 권한(대표·개발자·직원), 오류 분류, Instagram 토큰 갱신
import assert from 'node:assert/strict';
import { createSns, canManage, SLOTS } from '../functions/lib/sns/accounts.js';
import { PROVIDERS, classify } from '../functions/lib/sns/providers.js';
import { sealer } from '../functions/lib/sns/seal.js';
import { memorySecrets } from '../functions/lib/secrets.js';
import { memDb } from './helpers/memdb.mjs';

const CH = 'UChHeNz6dd99zbti8WCRHong';
const res = (status, body) => ({ ok: status < 400, status, json: async () => body });
function setup() {
  const db = memDb(), secrets = memorySecrets(); let t = 1.8e12; const calls = [];
  const net = { ytChannel: CH, igUser: '1789', igType: 'BUSINESS', ytScope: 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly', igPerms: 'instagram_business_basic,instagram_business_manage_insights', fail: null };
  const send = async (url, opt = {}) => {
    calls.push(String(url));
    if (net.fail) return res(net.fail.status, net.fail.body);
    if (url === 'https://oauth2.googleapis.com/token') { const b = opt.body; return res(200, b.get('grant_type') === 'refresh_token' ? { access_token: 'ya.new' } : { access_token: 'ya.1', refresh_token: 'rt.1', scope: net.ytScope }); }
    if (url.startsWith('https://www.googleapis.com/youtube/v3/channels')) return res(200, { items: [{ id: net.ytChannel, snippet: { title: '중고차파트너강대표', customUrl: '@partners', thumbnails: { default: { url: 'https://yt3.ggpht.com/a.jpg' } } }, statistics: { subscriberCount: '1200', videoCount: '80', viewCount: '99999' } }] });
    if (url === 'https://api.instagram.com/oauth/access_token') return res(200, { data: [{ access_token: 'IGs', user_id: net.igUser, permissions: net.igPerms }] });
    if (url.startsWith('https://graph.instagram.com/access_token')) return res(200, { access_token: 'IGL', expires_in: 5184000 });
    if (url.startsWith('https://graph.instagram.com/refresh_access_token')) return res(200, { access_token: 'IGL2', expires_in: 5184000 });
    if (url.startsWith('https://graph.instagram.com/me')) return res(200, { user_id: net.igUser, username: 'junho.test', name: '준호', account_type: net.igType, followers_count: 12, media_count: 3 });
    return res(404, {});
  };
  const legacy = []; const S = createSns({ db, secrets, sealer: sealer(secrets), providers: PROVIDERS, redirect: 'https://x/cb', returnPage: 'https://admin/', send, now: () => t, expect: { youtube_main: CH }, legacy: async r => legacy.push(r) });
  db.m.set('users/boss', { role: 'admin', active: true, owner: true }); db.m.set('users/dev', { role: 'admin', active: true, kind: 'dev' }); db.m.set('users/staff', { role: 'admin', active: true, kind: 'staff' });
  return { db, secrets, S, net, calls, legacy, tick: ms => { t += ms; } };
}
const stateOf = url => new URL(url).searchParams.get('state');
const result = url => new URL(url.replace('#/cs/channels', '')).searchParams.get('sns');

// 권한: 대표 전부, 개발자는 테스트 자리만, 직원·비활성 불가
assert.equal(canManage({ role: 'admin', active: true, owner: true }, 'youtube_main'), true);
assert.equal(canManage({ role: 'admin', active: true }, 'instagram_test'), true);
assert.equal(canManage({ role: 'admin', active: true }, 'youtube_main'), false);
assert.equal(canManage({ role: 'admin', active: true, kind: 'staff' }, 'instagram_test'), false);
assert.equal(canManage({ role: 'admin', active: false, owner: true }, 'youtube_main'), false);
assert.equal(SLOTS.instagram_test.role, 'test');
// 오류 분류
assert.equal(classify(400, { error: 'invalid_grant' }).kind, 'reauth');
assert.equal(classify(400, { error: { code: 190 } }).kind, 'reauth');
assert.equal(classify(403, { error: { errors: [{ reason: 'quotaExceeded' }] } }).kind, 'limited');
assert.equal(classify(400, { error: { code: 4 } }).kind, 'limited');
assert.equal(classify(403, {}).kind, 'scope');
assert.equal(classify(500, {}).kind, 'error');

// 1) 앱 설정 전: unset. YouTube 연결(PKCE·단계별 권한·암호화 보관·기존 업무앱 승인 이어 쓰기)
{
  const { db, secrets, S, legacy, calls } = setup();
  assert.deepEqual(await S.start('boss', { slot: 'youtube_main' }), { status: 'unset' });
  await secrets.set('youtube-client', JSON.stringify({ client_id: '1.apps.googleusercontent.com', client_secret: 's' }));
  await assert.rejects(S.start('dev', { slot: 'youtube_main' }), /대표만/);
  await assert.rejects(S.start('boss', { slot: 'tiktok_main' }), /알 수 없는/);
  const r = await S.start('boss', { slot: 'youtube_main' }), u = new URL(r.url);
  assert.equal(u.searchParams.get('code_challenge_method'), 'S256'); assert.equal(u.searchParams.get('include_granted_scopes'), 'true');
  assert.ok(!u.searchParams.get('scope').includes('youtube.upload')); // 처음에는 읽기 권한만
  const back = await S.finish({ state: stateOf(r.url), code: 'c1' });
  assert.equal(result(back), 'connected');
  const a = db.m.get('snsAccounts/youtube_main'); assert.equal(a.state, 'connected'); assert.equal(a.followers, 1200); assert.equal(a.stage, 'read'); assert.equal(a.autoPost, false);
  const tk = db.m.get('snsTokens/youtube_main'); assert.ok(tk.box.ct); assert.ok(!JSON.stringify(tk).includes('rt.1')); // 평문 토큰 없음
  assert.ok(!JSON.stringify(a).includes('rt.1') && !JSON.stringify(a).includes('ya.1'));
  assert.deepEqual(legacy, ['rt.1']);
  assert.equal(result(await S.finish({ state: stateOf(r.url), code: 'c1' })), 'expired'); // 일회용
  assert.ok(!calls.some(c => c.includes('rt.1')));
  // 상태 확인: 갱신 토큰으로 새 접근 토큰
  assert.equal((await S.check('youtube_main')).state, 'connected');
  // 게시 권한 단계
  const p = await S.start('boss', { slot: 'youtube_main', stage: 'publish' }); assert.ok(new URL(p.url).searchParams.get('scope').includes('youtube.upload'));
}
// 2) 다른 채널·권한 일부 거절·승인 취소
{
  const { secrets, S, net } = setup();
  await secrets.set('youtube-client', JSON.stringify({ client_id: '1.apps.googleusercontent.com', client_secret: 's' }));
  net.ytChannel = 'UCother'; let r = await S.start('boss', { slot: 'youtube_main' });
  assert.equal(result(await S.finish({ state: stateOf(r.url), code: 'c' })), 'channel');
  net.ytChannel = CH; net.ytScope = 'https://www.googleapis.com/auth/youtube.readonly'; r = await S.start('boss', { slot: 'youtube_main' });
  assert.equal(result(await S.finish({ state: stateOf(r.url), code: 'c' })), 'scope');
  r = await S.start('boss', { slot: 'youtube_main' });
  assert.equal(result(await S.finish({ state: stateOf(r.url), error: 'access_denied' })), 'denied');
  assert.equal(result(await S.finish({ state: 'bad' })), 'expired');
}
// 3) Instagram 테스트 계정(개발자 연결) → 사업용 아님 거절 → 계정 교체 시 예약 게시 멈춤, 이력 분리
{
  const { db, S, net, tick } = setup();
  await assert.rejects(S.appKey('staff', { appId: '123456', appSecret: 'a'.repeat(32) }), /대표·개발자/);
  await assert.rejects(S.appKey('dev', { appId: 'x', appSecret: 'y' }), /형식/);
  await S.appKey('dev', { appId: '123456', appSecret: 'a'.repeat(32) });
  assert.deepEqual(await S.setup(), { youtube: false, instagram: true });
  net.igType = 'PERSONAL'; let r = await S.start('dev', { slot: 'instagram_test' });
  assert.equal(result(await S.finish({ state: stateOf(r.url), code: 'c#_' })), 'type');
  net.igType = 'MEDIA_CREATOR'; r = await S.start('dev', { slot: 'instagram_test' });
  assert.ok(new URL(r.url).searchParams.get('scope').split(',').includes('instagram_business_manage_insights'));
  assert.equal(result(await S.finish({ state: stateOf(r.url), code: 'c' })), 'connected');
  let a = db.m.get('snsAccounts/instagram_test'); assert.equal(a.role, 'test'); assert.equal(a.autoPost, false); assert.equal(a.handle, '@junho.test'); assert.ok(a.tokenExp > Date.now());
  // 같은 계정을 다른 자리에 두 번 연결 불가
  r = await S.start('boss', { slot: 'instagram_main' }); assert.equal(result(await S.finish({ state: stateOf(r.url), code: 'c' })), 'dup');
  // 예약 게시 두 건(인스타·유튜브) + 직접 올리기 기록
  db.m.set('contentPublish/p1_instagram', { pid: 'p1', platform: 'instagram', mode: 'api', state: 'scheduled' });
  db.m.set('contentPublish/p2_youtube', { pid: 'p2', platform: 'youtube', mode: 'api', state: 'scheduled' });
  db.m.set('contentPublish/p3_instagram', { pid: 'p3', platform: 'instagram', mode: 'manual', state: 'posted' });
  net.igUser = '2000'; r = await S.start('dev', { slot: 'instagram_test' }); assert.equal(new URL(r.url).searchParams.get('force_reauth'), 'true');
  assert.equal(result(await S.finish({ state: stateOf(r.url), code: 'c' })), 'swapped');
  a = db.m.get('snsAccounts/instagram_test'); assert.equal(a.extId, '2000'); assert.equal(a.history[0].extId, '1789'); assert.equal(a.gen, 2);
  assert.equal(db.m.get('contentPublish/p1_instagram').state, 'held'); assert.equal(db.m.get('contentPublish/p2_youtube').state, 'scheduled'); assert.equal(db.m.get('contentPublish/p3_instagram').state, 'posted');
  assert.equal(db.m.get('contentProjects/p1').publish.instagram.state, 'held');
  // 토큰 갱신: 24시간 지나고 만료 20일 전에만
  tick(2 * 86400e3); assert.equal((await S.access('instagram_test')).access, 'IGL');
  tick(45 * 86400e3); assert.equal((await S.access('instagram_test')).access, 'IGL2');
  // 만료 후 → 다시 승인 필요
  tick(70 * 86400e3); await assert.rejects(S.access('instagram_test')); assert.equal(db.m.get('snsAccounts/instagram_test').state, 'reauth');
  // 해제: 토큰 삭제·상태·예약 멈춤
  db.m.set('contentPublish/p4_instagram', { pid: 'p4', platform: 'instagram', mode: 'api', state: 'queued' });
  await assert.rejects(S.disconnect('staff', 'instagram_test'), /권한/);
  await S.disconnect('dev', 'instagram_test');
  assert.equal(db.m.has('snsTokens/instagram_test'), false); assert.equal(db.m.get('snsAccounts/instagram_test').state, 'disconnected'); assert.equal(db.m.get('contentPublish/p4_instagram').state, 'held');
  assert.equal((await S.check('instagram_test')).state, 'disconnected');
}
// 4) 권한 철회·API 한도 → 상태 반영(재시도 없이)
{
  const { db, secrets, S, net } = setup();
  await secrets.set('youtube-client', JSON.stringify({ client_id: '1.apps.googleusercontent.com', client_secret: 's' }));
  const r = await S.start('boss', { slot: 'youtube_main' }); await S.finish({ state: stateOf(r.url), code: 'c' });
  net.fail = { status: 400, body: { error: 'invalid_grant' } }; assert.equal((await S.check('youtube_main')).state, 'reauth'); assert.equal(db.m.get('snsAccounts/youtube_main').state, 'reauth');
  net.fail = { status: 403, body: { error: { errors: [{ reason: 'quotaExceeded' }] } } }; assert.equal((await S.check('youtube_main')).state, 'limited');
  net.fail = null; assert.equal((await S.check('youtube_main')).state, 'connected');
  const all = await S.checkAll(); assert.equal(all.length, Object.keys(SLOTS).length);
}
// 5) 암호화: 다른 키로는 열리지 않는다
{
  const s1 = sealer(memorySecrets()), s2 = sealer(memorySecrets()), box = await s1.seal({ a: 1 });
  assert.deepEqual(await s1.open(box), { a: 1 }); await assert.rejects(s2.open(box));
}
console.log('sns-accounts: ok');
