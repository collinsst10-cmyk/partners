import { createHash, randomBytes } from 'node:crypto';

export const YOUTUBE_CHANNEL_ID = 'UChHeNz6dd99zbti8WCRHong';
export const YOUTUBE_REDIRECT_URI = 'https://asia-northeast3-partners-8333e.cloudfunctions.net/youtubeOAuthCallback';
const RETURN_PAGE = 'https://collinsst10-cmyk.github.io/partners/biz/';
const SCOPES = ['https://www.googleapis.com/auth/youtube.readonly', 'https://www.googleapis.com/auth/yt-analytics.readonly'];
const WINDOW = 10 * 60e3;
const nonce = () => randomBytes(32).toString('base64url');
const sha = value => createHash('sha256').update(value).digest('base64url');
const validState = s => typeof s === 'string' && /^[A-Za-z0-9_-]{43}$/.test(s);
const owner = u => u?.role === 'admin' && u?.active === true && u?.owner === true;

export async function tokenRequest(params, send = fetch) {
  const res = await send('https://oauth2.googleapis.com/token', {
    method: 'POST', body: new URLSearchParams(params), signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw Object.assign(new Error('YouTube OAuth token request failed'), { status: res.status });
  return res.json();
}

export async function verifyChannel(token, send = fetch) {
  const res = await send('https://www.googleapis.com/youtube/v3/channels?part=id&mine=true&maxResults=50', {
    headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw Object.assign(new Error('YouTube OAuth channel request failed'), { status: res.status });
  return (await res.json()).items?.some(item => item.id === YOUTUBE_CHANNEL_ID) === true;
}

export async function oauthClient(secrets) {
  const raw = await secrets.get('youtube-client');
  if (!raw) return null;
  let client;
  try { client = JSON.parse(raw); } catch { throw new Error('Invalid YouTube OAuth client configuration'); }
  const { client_id, client_secret } = client || {};
  if (typeof client_id !== 'string' || !client_id.endsWith('.apps.googleusercontent.com') || typeof client_secret !== 'string' || !client_secret) {
    throw new Error('Invalid YouTube OAuth client configuration');
  }
  return { client_id, client_secret };
}

export const youtubeConnection = db => db.doc('businessIntegrations/youtube');

export function createYouTubeOAuth(db, secrets, { send = fetch, now = Date.now } = {}) {
  const ref = youtubeConnection(db);
  const redirect = result => RETURN_PAGE + '?youtube=' + result + '#/ops/youtube';
  async function start(uid) {
    const client = await oauthClient(secrets);
    if (!client) return { status: 'unlinked' };
    const state = nonce(), verifier = nonce();
    const started = await db.runTransaction(async tx => {
      const saved = (await tx.get(ref)).data()?.attempt;
      if (saved?.processing && saved.expires > now()) return false;
      tx.set(ref, { attempt: { stateHash: sha(state), verifier, uid, expires: now() + WINDOW } }, { mergeFields: ['attempt'] });
      return true;
    });
    if (!started) return { status: 'busy' };
    const args = new URLSearchParams({
      client_id: client.client_id, redirect_uri: YOUTUBE_REDIRECT_URI, scope: SCOPES.join(' '),
      response_type: 'code', access_type: 'offline', prompt: 'consent select_account', state,
      code_challenge: sha(verifier), code_challenge_method: 'S256',
    });
    return { status: 'ready', url: 'https://accounts.google.com/o/oauth2/v2/auth?' + args };
  }

  async function finish({ state, code, error }) {
    if (!validState(state)) return redirect('expired');
    const attempt = await db.runTransaction(async tx => {
      const saved = (await tx.get(ref)).data()?.attempt;
      if (!saved || saved.processing || saved.expires <= now() || saved.stateHash !== sha(state)) return null;
      tx.set(ref, { attempt: { ...saved, processing: true, expires: now() + WINDOW } }, { merge: true });
      return saved;
    });
    if (!attempt) return redirect('expired');
    let result = 'error';
    let connected = false;
    try {
      const userRef = db.doc('users/' + attempt.uid);
      if (!owner((await userRef.get()).data())) return redirect('denied');
      if (typeof error === 'string') return redirect(error === 'access_denied' ? 'denied' : 'error');
      if (typeof code !== 'string' || !code || code.length > 4096) return redirect('error');
      const client = await oauthClient(secrets);
      if (!client) return redirect('error');
      const token = await tokenRequest({
        ...client, code, code_verifier: attempt.verifier, redirect_uri: YOUTUBE_REDIRECT_URI, grant_type: 'authorization_code',
      }, send);
      const granted = new Set((token.scope || '').split(/\s+/));
      if (!token.access_token || !token.refresh_token || SCOPES.some(scope => !granted.has(scope))) return redirect('scope');
      if (!await verifyChannel(token.access_token, send)) return redirect('channel');
      if (!owner((await userRef.get()).data())) return redirect('denied');
      await secrets.set('youtube-oauth', JSON.stringify({ refresh_token: token.refresh_token }));
      connected = true;
      result = 'connected';
    } catch {
      result = 'error';
    } finally {
      await db.runTransaction(async tx => {
        const doc = (await tx.get(ref)).data();
        if (doc?.attempt?.stateHash !== attempt.stateHash) return;
        tx.set(ref, { attempt: null, ...(connected ? { connectedAt: now(), connectionVersion: nonce() } : {}) }, { merge: true });
      });
    }
    return redirect(result);
  }

  return { start, finish };
}
