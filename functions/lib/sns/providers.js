// SNS 공급자 정의(v5.100 PHASE 01). 공식 문서 확인 2026-12-19:
// - YouTube: Google OAuth 웹 서버 흐름 + PKCE, include_granted_scopes 로 단계별 권한 추가. videos.insert 는 업로드 전용 할당(기본 하루 100회).
// - Instagram API with Instagram Login: www.instagram.com/oauth/authorize → api.instagram.com/oauth/access_token(단기, 1시간)
//   → graph.instagram.com/access_token(ig_exchange_token, 60일) → refresh_access_token(24시간 지난 뒤, 만료 전). 프로페셔널 계정만.
// 토큰·비밀 값은 로그·응답·오류 문구에 넣지 않는다.
import { oauthClient } from '../youtube-oauth.js';

export class SnsError extends Error {
  // kind: reauth(다시 승인) | limited(API 한도) | scope(권한 부족) | error(일시 오류)
  constructor(kind, msg, status = 0) { super(msg); this.kind = kind; this.status = status; }
}
const T = 10000;
async function req(send, url, opt = {}) {
  let res; try { res = await send(url, { ...opt, signal: AbortSignal.timeout(T) }); }
  catch { throw new SnsError('error', '네트워크 오류'); }
  let body = null; try { body = await res.json(); } catch { body = null; }
  if (!res.ok) throw classify(res.status, body);
  return body || {};
}
// 공급자 오류를 운영 상태로 바꾼다(문구에 토큰·원문 응답을 넣지 않는다)
export function classify(status, body) {
  const g = body?.error, ig = body?.error && typeof body.error === 'object' ? body.error : null;
  const reason = String(ig?.errors?.[0]?.reason || g?.errors?.[0]?.reason || '');
  if (g === 'invalid_grant' || status === 401 || ig?.code === 190) return new SnsError('reauth', '권한이 만료되었거나 취소되었습니다', status);
  if (/quota|rateLimit|userRateLimit/i.test(reason) || [4, 17, 32, 613].includes(ig?.code) || status === 429) return new SnsError('limited', 'API 사용 한도에 걸렸습니다', status);
  if (status === 403) return new SnsError('scope', '권한이 부족합니다', status);
  return new SnsError('error', `일시 오류(${status})`, status);
}

const YT = 'https://www.googleapis.com/auth/';
export const youtube = {
  id: 'youtube', label: 'YouTube', pkce: true,
  // 단계별 권한: read = 채널 정보·성과, publish = 업로드 추가
  // manage(v5.130) = 댓글 답글·영상 정보 수정·재생목록·채널 정보(youtube.force-ssl). 받아도 대표 승인 전에는 쓰지 않는다
  stages: { read: [YT + 'youtube.readonly', YT + 'yt-analytics.readonly'], publish: [YT + 'youtube.readonly', YT + 'yt-analytics.readonly', YT + 'youtube.upload'],
    manage: [YT + 'youtube.readonly', YT + 'yt-analytics.readonly', YT + 'youtube.upload', YT + 'youtube.force-ssl'] },
  client: secrets => oauthClient(secrets),
  authUrl: (c, { redirect, state, challenge, scopes }) => 'https://accounts.google.com/o/oauth2/v2/auth?' + new URLSearchParams({
    client_id: c.client_id, redirect_uri: redirect, scope: scopes.join(' '), response_type: 'code', access_type: 'offline',
    include_granted_scopes: 'true', prompt: 'consent select_account', state, code_challenge: challenge, code_challenge_method: 'S256' }),
  async exchange(c, { code, verifier, redirect }, send) {
    const t = await req(send, 'https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ ...c, code, code_verifier: verifier, redirect_uri: redirect, grant_type: 'authorization_code' }) });
    if (!t.access_token || !t.refresh_token) throw new SnsError('scope', '오프라인 권한을 받지 못했습니다');
    return { access: t.access_token, refresh: t.refresh_token, scopes: String(t.scope || '').split(/\s+/).filter(Boolean), exp: null };
  },
  // Google 갱신 토큰은 만료일이 없다(테스트 모드 앱은 7일). 매번 새 접근 토큰을 받는다
  async access(c, tok, send) {
    const t = await req(send, 'https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ ...c, refresh_token: tok.refresh, grant_type: 'refresh_token' }) });
    return { access: t.access_token, tok };
  },
  async profile(access, send) {
    const j = await req(send, 'https://www.googleapis.com/youtube/v3/channels?part=snippet,statistics&mine=true&maxResults=50', { headers: { Authorization: 'Bearer ' + access } });
    const c = j.items?.[0]; if (!c) throw new SnsError('scope', '이 계정에 YouTube 채널이 없습니다');
    const s = c.statistics || {}, n = v => v == null ? null : +v;
    return { extId: c.id, name: c.snippet?.title || '', handle: c.snippet?.customUrl || '', avatar: c.snippet?.thumbnails?.default?.url || '',
      followers: s.hiddenSubscriberCount ? null : n(s.subscriberCount), media: n(s.videoCount), views: n(s.viewCount), type: 'channel', all: (j.items || []).map(x => x.id) };
  },
};

export const instagram = {
  id: 'instagram', label: 'Instagram', pkce: false,
  stages: { read: ['instagram_business_basic', 'instagram_business_manage_insights'], publish: ['instagram_business_basic', 'instagram_business_manage_insights', 'instagram_business_content_publish'] },
  async client(secrets) {
    const raw = await secrets.get('instagram-app'); if (!raw) return null;
    let c; try { c = JSON.parse(raw); } catch { throw new Error('Instagram 앱 설정 형식이 올바르지 않습니다.'); }
    if (!/^\d{5,25}$/.test(String(c?.app_id || '')) || typeof c.app_secret !== 'string' || !c.app_secret) throw new Error('Instagram 앱 설정 형식이 올바르지 않습니다.');
    return { app_id: String(c.app_id), app_secret: c.app_secret };
  },
  authUrl: (c, { redirect, state, scopes, again }) => 'https://www.instagram.com/oauth/authorize?' + new URLSearchParams({
    client_id: c.app_id, redirect_uri: redirect, response_type: 'code', scope: scopes.join(','), state, ...(again ? { force_reauth: 'true' } : {}) }),
  async exchange(c, { code, redirect }, send, now = Date.now) {
    const s = await req(send, 'https://api.instagram.com/oauth/access_token', { method: 'POST', body: new URLSearchParams({ client_id: c.app_id, client_secret: c.app_secret, grant_type: 'authorization_code', redirect_uri: redirect, code: code.replace(/#_$/, '') }) });
    const d = Array.isArray(s.data) ? s.data[0] || {} : s; // 문서 예시가 두 모양이라 둘 다 받는다
    if (!d.access_token) throw new SnsError('error', '토큰을 받지 못했습니다');
    const L = await req(send, 'https://graph.instagram.com/access_token?' + new URLSearchParams({ grant_type: 'ig_exchange_token', client_secret: c.app_secret, access_token: d.access_token }));
    const perms = Array.isArray(d.permissions) ? d.permissions : String(d.permissions || '').split(',');
    return { access: L.access_token, refresh: null, scopes: perms.map(x => x.trim()).filter(Boolean), exp: now() + (+L.expires_in || 0) * 1000, at: now() };
  },
  // 장기 토큰 60일. 24시간이 지났고 만료 20일 전이면 미리 갱신한다(60일 안에 갱신하지 않으면 다시 승인해야 함)
  async access(c, tok, send, now = Date.now) {
    if (tok.exp && tok.exp <= now()) throw new SnsError('reauth', '토큰이 만료되었습니다');
    if (now() - (tok.at || 0) > 86400e3 && tok.exp - now() < 20 * 86400e3) {
      const r = await req(send, 'https://graph.instagram.com/refresh_access_token?' + new URLSearchParams({ grant_type: 'ig_refresh_token', access_token: tok.access }));
      tok = { ...tok, access: r.access_token, exp: now() + (+r.expires_in || 0) * 1000, at: now() }; return { access: tok.access, tok, renewed: true };
    }
    return { access: tok.access, tok };
  },
  async profile(access, send) {
    const j = await req(send, 'https://graph.instagram.com/me?' + new URLSearchParams({ fields: 'user_id,username,name,profile_picture_url,account_type,followers_count,media_count', access_token: access }));
    const n = v => v == null ? null : +v;
    return { extId: String(j.user_id || j.id || ''), name: j.name || j.username || '', handle: j.username ? '@' + j.username : '', avatar: j.profile_picture_url || '',
      followers: n(j.followers_count), media: n(j.media_count), views: null, type: String(j.account_type || '').toLowerCase() };
  },
};

export const PROVIDERS = { youtube, instagram };
