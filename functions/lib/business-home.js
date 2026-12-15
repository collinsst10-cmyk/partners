import { createSign } from 'node:crypto';
import { oauthClient, tokenRequest, youtubeConnection, YOUTUBE_CHANNEL_ID } from './youtube-oauth.js';

const DAY = 864e5;
const date = ms => new Date(ms + 9 * 3600e3).toISOString().slice(0, 10);
const youtube = 'https://www.googleapis.com/youtube/v3/';
const videoId = id => /^[\w-]{11}$/.test(id || '');
const status = err => [400, 401, 403].includes(err.status) ? 'approval' : 'error';
const nullableNumber = v => v == null || !Number.isFinite(Number(v)) ? null : Number(v);

async function request(url, options = {}) {
  const res = await fetch(url, { ...options, signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw Object.assign(new Error('Dashboard provider request failed'), { status: res.status });
  return res.json();
}

function query(base, path, params) {
  return base + path + '?' + new URLSearchParams(params);
}

async function publicYouTube(key) {
  if (!key) return { publicStatus: 'unlinked' };
  const get = (path, params) => request(query(youtube, path, { ...params, key }));
  const channel = (await get('channels', { part: 'statistics,contentDetails', id: YOUTUBE_CHANNEL_ID })).items?.[0];
  if (!channel) return { publicStatus: 'unlinked' };
  const [recent, top] = await Promise.allSettled([
    get('playlistItems', { part: 'contentDetails', playlistId: channel.contentDetails.relatedPlaylists.uploads, maxResults: '1' }),
    get('search', { part: 'snippet', type: 'video', channelId: channel.id, order: 'viewCount', maxResults: '3' }),
  ]);
  const latestIds = recent.value?.items?.map(x => x.contentDetails.videoId).filter(videoId);
  const popularIds = top.value?.items?.map(x => x.id.videoId).filter(videoId);
  const ids = [...new Set([...(latestIds || []), ...(popularIds || [])])];
  const records = ids.length ? (await get('videos', { part: 'snippet,statistics', id: ids.join(',') })).items : [];
  const videos = list => list?.map(id => records.find(v => v.id === id)).filter(Boolean)
    .map(v => ({ id: v.id, title: v.snippet.title, views: nullableNumber(v.statistics?.viewCount) })) ?? null;
  return {
    publicStatus: 'ok', subscribers: channel.statistics.hiddenSubscriberCount ? null : nullableNumber(channel.statistics.subscriberCount),
    subscribersHidden: channel.statistics.hiddenSubscriberCount === true,
    latest: videos(latestIds), popular: videos(popularIds),
    latestStatus: recent.status === 'rejected' ? status(recent.reason) : 'ok',
    popularStatus: top.status === 'rejected' ? status(top.reason) : 'ok',
  };
}

async function privateYouTube(secrets) {
  const credentials = await secrets.get('youtube-oauth');
  if (!credentials) return { privateStatus: 'approval' };
  const stored = JSON.parse(credentials);
  const client = await oauthClient(secrets) || { client_id: stored.client_id, client_secret: stored.client_secret };
  if (!client.client_id || !client.client_secret || !stored.refresh_token) return { privateStatus: 'approval' };
  const { access_token } = await tokenRequest({ ...client, refresh_token: stored.refresh_token, grant_type: 'refresh_token' });
  const now = Date.now(), base = { ids: 'channel==' + YOUTUBE_CHANNEL_ID, startDate: date(now - 30 * DAY), endDate: date(now - DAY) };
  const get = params => request(query('https://youtubeanalytics.googleapis.com/v2/', 'reports', { ...base, ...params }),
    { headers: { Authorization: 'Bearer ' + access_token } });
  const totals = await get({ metrics: 'views,estimatedMinutesWatched,subscribersGained,subscribersLost' });
  const row = totals.rows?.[0];
  if (!row) return { privateStatus: 'uncollected' };
  const [views, minutes, gained, lost] = row;
  const result = { privateStatus: 'ok', views, hours: Math.round(minutes / 6) / 10, subscriberChange: gained - lost };
  try {
    const trend = await get({ metrics: 'subscribersGained,subscribersLost', dimensions: 'day', sort: 'day' });
    let net = 0;
    result.subscriberTrend = trend.rows?.map(([, adds, removes]) => net += adds - removes);
  } catch {}
  return result;
}

// GA4 Data API 호출 준비: 속성·스트림 번호가 있어야 한다. 서버 함수 자체 계정(biz-home, GA4 뷰어)으로 읽고,
// 서버 밖(에뮬레이터 등)에서만 비밀 키(서비스 계정 JSON)를 쓴다(없으면 상태만 돌려준다)
const GA_SCOPE = 'https://www.googleapis.com/auth/analytics.readonly';
async function runtimeToken() {
  if (process.env.FUNCTIONS_EMULATOR === 'true') return null;
  try {
    const url = 'http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=' + encodeURIComponent(GA_SCOPE);
    return (await request(url, { headers: { 'Metadata-Flavor': 'Google' } })).access_token || null;
  } catch { return null; }
}
async function keyToken(secret) {
  const credentials = await secret();
  if (!credentials) return null;
  const { client_email, private_key } = JSON.parse(credentials);
  const iat = Math.floor(Date.now() / 1000);
  const encode = v => Buffer.from(JSON.stringify(v)).toString('base64url');
  const tokenUrl = 'https://oauth2.googleapis.com/token';
  const unsigned = encode({ alg: 'RS256', typ: 'JWT' }) + '.' + encode({ iss: client_email, scope: GA_SCOPE, aud: tokenUrl, iat, exp: iat + 3300 });
  const assertion = unsigned + '.' + createSign('RSA-SHA256').update(unsigned).sign(private_key, 'base64url');
  return (await request(tokenUrl, { method: 'POST', body: new URLSearchParams({ assertion, grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer' }) })).access_token;
}
async function gaClient(settings, secret) {
  const { gaPropertyId, gaStreamId } = settings || {};
  if (!/^\d+$/.test(gaPropertyId) || !/^\d+$/.test(gaStreamId)) return { status: 'unlinked' };
  const token = await runtimeToken() || await keyToken(secret);
  if (!token) return { status: 'approval' };
  const auth = { access_token: token };
  const call = (method, body) => request(`https://analyticsdata.googleapis.com/v1beta/properties/${gaPropertyId}:${method}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + auth.access_token }, body: JSON.stringify(body),
  });
  return { call, gaStreamId };
}

// PARTNERS INSIGHT 고객 분석: 자체 기록에 없는 값(참여 시간·지역·브라우저·신규/재방문·메뉴별 체류)만 GA4에서 집계해 받는다
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export async function ga4Insight(settings, secret, start, end) {
  if (!DAY_RE.test(start) || !DAY_RE.test(end) || start > end) throw Object.assign(new Error('bad range'), { status: 400 });
  const c = await gaClient(settings, secret);
  if (!c.call) return c;
  const dimensionFilter = { filter: { fieldName: 'streamId', stringFilter: { matchType: 'EXACT', value: String(c.gaStreamId) } } };
  const dateRanges = [{ startDate: start, endDate: end }];
  const r = (dims, metrics, extra = {}) => ({ dateRanges, dimensionFilter, dimensions: dims.map(name => ({ name })), metrics: metrics.map(name => ({ name })), ...extra });
  const desc = name => ({ orderBys: [{ metric: { metricName: name }, desc: true }] });
  const [a, b] = await Promise.all([
    c.call('batchRunReports', { requests: [
      r([], ['activeUsers', 'sessions', 'engagedSessions', 'userEngagementDuration', 'screenPageViews']),
      r(['newVsReturning'], ['activeUsers']),
      r(['region'], ['activeUsers'], { ...desc('activeUsers'), limit: 8 }),
      r(['deviceCategory'], ['activeUsers']),
      r(['browser'], ['activeUsers'], { ...desc('activeUsers'), limit: 6 }),
    ] }),
    c.call('batchRunReports', { requests: [
      r(['sessionSourceMedium'], ['sessions', 'keyEvents'], { ...desc('sessions'), limit: 10 }),
      r(['pagePath'], ['screenPageViews', 'userEngagementDuration', 'activeUsers'], { ...desc('screenPageViews'), limit: 10 }),
      r(['hour'], ['sessions']),
    ] }),
  ]);
  const [sum, nvr, region, device, browser] = a.reports, [source, pages, hours] = b.reports;
  if (sum.metadata?.timeZone && sum.metadata.timeZone !== 'Asia/Seoul') return { status: 'approval' };
  const rows = rep => (rep.rows || []).map(x => [...(x.dimensionValues || []).map(d => d.value), ...x.metricValues.map(m => Number(m.value))]);
  const [users, sessions, engaged, engage, views] = rows(sum)[0] || [0, 0, 0, 0, 0];
  return { status: 'ok', thresholded: !!(sum.metadata?.subjectToThresholding || region.metadata?.subjectToThresholding),
    users, sessions, engagedRate: sessions ? Math.round(1000 * engaged / sessions) / 10 : null, avgEngage: users ? Math.round(engage / users) : null, views,
    newVsReturning: rows(nvr), region: rows(region), device: rows(device), browser: rows(browser), source: rows(source),
    pages: rows(pages).map(([path, pv, sec, u]) => [path, pv, u ? Math.round(sec / u) : null]), hours: rows(hours) };
}

async function ga4(settings, secret) {
  const c = await gaClient(settings, secret);
  if (!c.call) return c;
  const { call, gaStreamId } = c, now = Date.now();
  const exact = (fieldName, value) => ({ filter: { fieldName, stringFilter: { matchType: 'EXACT', value: String(value) } } });
  const dimensionFilter = { andGroup: { expressions: [exact('deviceCategory', 'mobile'), exact('streamId', gaStreamId)] } };
  const metric = name => ({ name });
  const periods = [1, 7, 30];
  const makeRange = (days, shift = 0) => ({ startDate: date(now - (shift + days - 1) * DAY), endDate: date(now - shift * DAY) });
  const historical = async days => {
    const dateRanges = [makeRange(days), makeRange(days, days)];
    const [summary, previous, trend, sources] = (await call('batchRunReports', { requests: [
      { dateRanges: dateRanges.slice(0, 1), dimensionFilter, metrics: ['totalUsers', 'sessions'].map(metric) },
      { dateRanges: dateRanges.slice(1), dimensionFilter, metrics: [metric('totalUsers')] },
      { dateRanges: dateRanges.slice(0, 1), dimensionFilter, dimensions: [metric(days === 1 ? 'dateHour' : 'date')], metrics: [metric('totalUsers')] },
      { dateRanges: dateRanges.slice(0, 1), dimensionFilter, dimensions: [metric('sessionSource')], metrics: [metric('sessions')], limit: 500 },
    ] })).reports;
    if (summary.metadata?.timeZone !== 'Asia/Seoul') return { status: 'approval' };
    if (summary.metadata?.subjectToThresholding || summary.metadata?.samplingMetadatas?.length) return { status: 'uncollected' };
    const [total, sessions] = summary.rows?.[0]?.metricValues?.map(v => Number(v.value)) || [0, 0];
    const before = Number(previous.rows?.[0]?.metricValues?.[0]?.value || 0);
    const steps = new Map(trend.rows?.map(row => [row.dimensionValues[0].value, Number(row.metricValues[0].value)]));
    const nowKst = new Date(now + 9 * 3600e3);
    const axis = Array.from({ length: days === 1 ? nowKst.getUTCHours() + 1 : days }, (_, i) => days === 1
      ? date(now).replaceAll('-', '') + String(i).padStart(2, '0')
      : date(now - (days - i - 1) * DAY).replaceAll('-', ''));
    const rows = (sources.rows || []).map(row => [row.dimensionValues[0].value, Number(row.metricValues[0].value)]);
    const youtube = rows.filter(([s]) => /^(?:(?:www\.|m\.)?youtube(?:\.com)?|youtu\.be)$/i.test(s)).reduce((a, [, n]) => a + n, 0);
    return { status: 'ok', total, sessions, change: before ? Math.round(100 * (total - before) / before) : null, series: axis.map(key => steps.get(key) || 0),
      sources: rows.filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).slice(0, 3), youtube: sources.rowCount > rows.length ? null : youtube };
  };
  const results = await Promise.allSettled([call('runRealtimeReport', {
    dimensionFilter, metrics: [metric('activeUsers')], minuteRanges: [{ startMinutesAgo: 29, endMinutesAgo: 0 }],
  }), ...periods.map(historical)]);
  const [realtime, ...reports] = results;
  return {
    status: 'ok', realtimeStatus: realtime.status === 'fulfilled' ? 'ok' : status(realtime.reason),
    recent: realtime.status === 'fulfilled' ? Number(realtime.value.rows?.[0]?.metricValues?.[0]?.value || 0) : null,
    periods: Object.fromEntries(periods.map((days, i) => [days, reports[i].value || { status: status(reports[i].reason) }])),
  };
}

export function createBusinessHome(db, secrets) {
  const config = db.doc('appSettings/businessHomeSources');
  let publicCache, privateCache, analyticsCache, pending, connectionVersion;
  async function refresh(previous, ttl, run, field) {
    const now = Date.now();
    if (previous && now - previous.checked < (previous.value[field] === 'error' ? 60e3 : ttl)) return previous;
    try {
      const value = await run();
      return { value, checked: now, updated: now };
    } catch (e) {
      const failure = status(e);
      const fallback = failure === 'error' ? previous : null;
      return { value: { ...fallback?.value, [field]: failure }, checked: now, updated: fallback?.updated || null };
    }
  }
  const insightCache = new Map();
  // 같은 기간은 30분 동안 함수 인스턴스에 저장해 GA4 호출을 줄인다(실패는 1분)
  async function readInsight(start, end) {
    const key = start + ':' + end, hit = insightCache.get(key), now = Date.now();
    if (hit && now - hit.at < (hit.value.status === 'ok' ? 30 * 60e3 : 60e3)) return hit.value;
    let value;
    try { value = await ga4Insight((await config.get()).data(), () => secrets.get('ga4'), start, end); }
    catch (e) { if (e.status === 400 && e.message === 'bad range') throw e; value = { status: status(e) }; }
    if (insightCache.size > 20) insightCache.clear();
    insightCache.set(key, { at: now, value: { ...value, updated: now } });
    return { ...value, updated: now };
  }
  readHome.insight = readInsight;
  return readHome;
  function readHome() {
    if (pending) return pending;
    pending = (async () => {
      const connection = (await youtubeConnection(db).get()).data();
      if (connection?.connectionVersion !== connectionVersion) {
        privateCache = null;
        connectionVersion = connection?.connectionVersion;
      }
      const [pub, prv, ga] = await Promise.all([
        refresh(publicCache, 6 * 3600e3, async () => publicYouTube(await secrets.get('youtube')), 'publicStatus'),
        refresh(privateCache, 3600e3, () => privateYouTube(secrets), 'privateStatus'),
        refresh(analyticsCache, 5 * 60e3, async () => ga4((await config.get()).data(), () => secrets.get('ga4')), 'status'),
      ]);
      publicCache = pub;
      privateCache = prv;
      analyticsCache = ga;
      return { youtube: { ...pub.value, ...prv.value, publicUpdated: pub.updated, privateUpdated: prv.updated, connectedAt: connection?.connectedAt || null },
        analytics: { ...ga.value, updated: ga.updated } };
    })().finally(() => { pending = null; });
    return pending;
  };
}
