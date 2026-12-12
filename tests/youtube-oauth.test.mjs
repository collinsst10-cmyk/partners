import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { createYouTubeOAuth, YOUTUBE_CHANNEL_ID, YOUTUBE_REDIRECT_URI } from '../functions/lib/youtube-oauth.js';
import { createBusinessHome } from '../functions/lib/business-home.js';

function fixture() {
  const secrets = new Map([['youtube-client', JSON.stringify({
    client_id: 'example.apps.googleusercontent.com', client_secret: 'fixture-client-secret',
  })]]);
  const record = {}, owner = { active: true, role: 'admin', owner: true };
  const read = data => ({ get: async () => ({ data: () => data }) });
  const db = {
    doc: name => read(name.startsWith('users/') ? owner : record),
    runTransaction: work => work({ get: ref => ref.get(), set: (_, patch) => Object.assign(record, patch) }),
  };
  let timestamp = Date.now(), channel = YOUTUBE_CHANNEL_ID, scopes, tokenCalls = 0;
  const send = async (url, init) => {
    if (url.includes('/token')) {
      tokenCalls++;
      return { ok: true, json: async () => ({
        scope: scopes ?? 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly',
        access_token: 'fixture-access', refresh_token: 'fixture-refresh',
      }) };
    }
    assert.equal(init.headers.Authorization, 'Bearer fixture-access');
    return { ok: true, json: async () => ({ items: [{ id: channel }] }) };
  };
  const oauth = createYouTubeOAuth(db, secrets, { send, now: () => timestamp });
  const start = async () => new URL((await oauth.start('owner')).url).searchParams;
  const finish = async (state, values = {}) => new URL(await oauth.finish({ state, code: 'fixture-code', ...values })).searchParams.get('youtube');
  return { secrets, record, owner, start, finish, calls: () => tokenCalls, advance: ms => { timestamp += ms; },
    channel: id => { channel = id; }, scopes: value => { scopes = value; } };
}

test('offline approval uses fixed redirect, PKCE and a one-time state', async () => {
  const f = fixture();
  const query = await f.start(), state = query.get('state');
  assert.equal(query.get('access_type'), 'offline');
  assert.equal(query.get('redirect_uri'), YOUTUBE_REDIRECT_URI);
  assert.equal(query.get('code_challenge_method'), 'S256');
  assert.equal(query.get('code_challenge'), createHash('sha256').update(f.record.attempt.verifier).digest('base64url'));
  assert.notEqual(f.record.attempt.stateHash, state);
  assert.equal(await f.finish('Z'.repeat(43)), 'expired');
  assert.equal(await f.finish(state), 'connected');
  assert.deepEqual(JSON.parse(f.secrets.get('youtube-oauth')), { refresh_token: 'fixture-refresh' });
  assert.ok(f.record.connectionVersion);
  assert.equal(await f.finish(state), 'expired');
  assert.equal(f.calls(), 1);
});

test('rejects expired and superseded attempts, even with a code', async () => {
  const f = fixture();
  const old = (await f.start()).get('state');
  const recent = (await f.start()).get('state');
  assert.equal(await f.finish(old), 'expired');
  f.advance(10 * 60e3);
  assert.equal(await f.finish(recent), 'expired');
  assert.equal(f.calls(), 0);
});

test('wrong channel, missing scope or removed administrator cannot change the connected account', async () => {
  const f = fixture();
  f.secrets.set('youtube-oauth', 'previous-connection');
  f.channel('wrong-channel');
  assert.equal(await f.finish((await f.start()).get('state')), 'channel');
  f.scopes('https://www.googleapis.com/auth/youtube.readonly');
  assert.equal(await f.finish((await f.start()).get('state')), 'scope');
  const query = await f.start();
  f.owner.active = false;
  assert.equal(await f.finish(query.get('state')), 'denied');
  assert.equal(f.secrets.get('youtube-oauth'), 'previous-connection');
  assert.equal(f.calls(), 2);
});

test('dashboard refreshes access server-side and invalidates a cached approval state after linking', async t => {
  const f = fixture(), connection = {};
  const db = { doc: name => ({ get: async () => ({ data: () => name === 'businessIntegrations/youtube' ? connection : null }) }) };
  let refreshes = 0;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url.startsWith('https://oauth2.googleapis.com/')) {
      assert.equal(options.body.get('grant_type'), 'refresh_token');
      assert.equal(options.body.get('refresh_token'), 'fixture-refresh');
      refreshes++;
      return { ok: true, json: async () => ({ access_token: 'fixture-access' }) };
    }
    assert.equal(options.headers.Authorization, 'Bearer fixture-access');
    assert.equal(new URL(url).searchParams.get('ids'), 'channel==' + YOUTUBE_CHANNEL_ID);
    return { ok: true, json: async () => ({ rows: new URL(url).searchParams.has('dimensions') ? [] : [[0, 0, 0, 0]] }) };
  });
  const read = createBusinessHome(db, f.secrets);
  assert.equal((await read()).youtube.privateStatus, 'approval');
  f.secrets.set('youtube-oauth', JSON.stringify({ refresh_token: 'fixture-refresh' }));
  connection.connectionVersion = 'new';
  connection.connectedAt = Date.now();
  const linked = await read();
  assert.equal(linked.youtube.privateStatus, 'ok');
  assert.equal(linked.youtube.views, 0);
  assert.doesNotMatch(JSON.stringify(linked), /fixture-refresh|fixture-access|fixture-client-secret/);
  await read();
  assert.equal(refreshes, 1);
});
