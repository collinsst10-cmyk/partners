// CONTENT STUDIO 소재 수집(PHASE 02, v4.69). AI를 부르지 않는다(무료). 결과는 contentSources(서버만 쓰기, 관리자 읽기)에 쌓는다.
// 출처: ① 기존 회원 NEWS(teslaNews/feed, 이미 요약된 테슬라 소식) ② 공개 RSS(구글 뉴스 검색·Electrek) 제목·요약문·링크만
// ③ 구글 트렌드 공개 RSS(자동차 관련 검색어만) ④ YouTube Data API 인기 동영상(자동차 분류, API 키가 있을 때만) ⑤ PARTNERS 판매 중 매물.
// 기사 본문·사진은 가져오지 않는다. 가져올 수 없는 자료는 만들지 않고 실패한 출처를 상태에 남긴다.
import { createHash } from 'node:crypto';
import { parseRss } from './tesla-news.js';
import { listed } from './share.js';

const q = s => encodeURIComponent(s);
const gnews = (s, ko = true) => `https://news.google.com/rss/search?q=${q(s)}&${ko ? 'hl=ko&gl=KR&ceid=KR:ko' : 'hl=en-US&gl=US&ceid=US:en'}`;
// 계절 관리 정보: 달마다 검색어를 바꾼다(한국 기준)
const SEASON = ['겨울철 자동차 관리', '겨울철 자동차 관리', '봄철 자동차 관리', '봄철 자동차 관리', '장마 전 자동차 점검', '장마철 자동차 관리', '여름철 전기차 관리', '여름철 자동차 관리', '추석 장거리 운전', '가을철 자동차 점검', '겨울 대비 자동차 점검', '겨울철 전기차 주행거리'];
// 피드 → 소재 분류(admin/js/cs-config.js CATS 키). kind: news 뉴스, trend 검색 트렌드, video 인기 영상, listing 매물
export const FEEDS = [
  { k: 'auto', cat: 'auto_news', url: gnews('자동차 (신차 OR 출시 OR 공개) when:7d') },
  { k: 'tech', cat: 'auto_tech', url: gnews('자동차 (신기술 OR 배터리 OR 자율주행 OR 소프트웨어) when:7d') },
  { k: 'ev', cat: 'future', url: gnews('(전기차 OR 로보택시 OR 미래 모빌리티) when:7d') },
  { k: 'used', cat: 'market', url: gnews('중고차 (시세 OR 시장 OR 감가) when:14d') },
  { k: 'global', cat: 'auto_news', url: gnews('(automotive OR "electric vehicle") (launch OR unveil OR recall OR industry) when:7d', false) },
  { k: 'teslaGlobal', cat: 'tesla_news', url: 'https://electrek.co/guides/tesla/feed/', name: 'Electrek' },
  { k: 'season', cat: 'tesla_guide', url: m => gnews(`${SEASON[m]} when:30d`) },
];
export const TRENDS_URL = 'https://trends.google.com/trending/rss?geo=KR';
// 검색 트렌드 중 자동차 관련 검색어만 남긴다
// 광고·사이트 소개성 글(견적·가격비교·특가 등)은 소재에서 뺀다(v4.71, 첫 실제 수집에서 확인)
export const AD_RE = /가격\s*비교|견적|no\.?\s*1\b|최저가|특가|쿠폰|할인\s*혜택|이벤트\s*진행|무료\s*체험|sponsored|advertorial|\[광고\]|\(광고\)/i;
const CAR_RE = /자동차|차량|테슬라|tesla|전기차|ev\b|현대|기아|제네시스|bmw|벤츠|아우디|포르쉐|볼보|토요타|렉서스|쉐보레|르노|kgm|쌍용|페라리|람보르기니|모터쇼|자율주행|fsd|충전|주유|기름값|고속도로|운전|면허|리콜|모델\s?[3ysx]|아이오닉|ev[3-9]|f1|레이싱|타이어/i;
const MAX_AGE = 30 * 864e5, MAX_DOCS = 400, PER_FEED = 12;
const STOP = new Set(['그리고', '하지만', '대한', '위한', '통해', '이번', '관련', '기자', '뉴스', '오늘', '올해', '내년', '지난', 'the', 'and', 'for', 'with', 'from', 'that', 'this', 'new', 'how', 'why', 'what']);

// 제목 → 비교용 낱말(조사 일부 제거). 중복·유사 판단과 키워드에 쓴다
export const words = s => [...new Set(String(s || '').toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/)
  .map(w => w.replace(/(은|는|이|가|을|를|의|에|에서|으로|로|와|과|도|만|까지|부터|이다|했다|한다)$/u, '')).filter(w => w.length >= 2 && !STOP.has(w)))];
export function similar(a, b) { const A = new Set(a), B = new Set(b); if (!A.size || !B.size) return 0; let n = 0; for (const x of A) if (B.has(x)) n++; return n / Math.min(A.size, B.size); }
const keyOf = t => String(t || '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 48);
const idOf = s => createHash('sha1').update(s).digest('hex').slice(0, 20);
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const str = (v, n) => String(v ?? '').slice(0, n);

// YouTube 인기 동영상(대한민국, 자동차·교통 분류 2). 할당량 1단위. 키가 없으면 건너뛴다
export async function popularVideos(key, fetch) {
  if (!key) return null;
  const r = await fetch(`https://www.googleapis.com/youtube/v3/videos?part=snippet,statistics&chart=mostPopular&regionCode=KR&videoCategoryId=2&maxResults=15&key=${q(key)}`, { signal: AbortSignal.timeout(10e3) });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return ((await r.json()).items || []).map(v => ({ t: str(v.snippet?.title, 160), d: str(v.snippet?.description, 220).replace(/\s+/g, ' '), s: str(v.snippet?.channelTitle, 40), url: `https://www.youtube.com/watch?v=${v.id}`, at: Date.parse(v.snippet?.publishedAt) || 0, views: +v.statistics?.viewCount || null }));
}

// 한 번 모으기. db: firebase-admin Firestore, ytKey: () => YouTube Data API 키(없으면 null)
export async function collectSources({ db, fetch, ytKey = async () => null, now = Date.now(), log = () => {} }) {
  const col = db.collection('contentSources'), status = { ok: {}, err: {} }, got = [];
  const month = new Date(now + 9 * 36e5).getUTCMonth();
  for (const f of FEEDS) {
    const url = typeof f.url === 'function' ? f.url(month) : f.url;
    try {
      const r = await fetch(url, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; news-reader)' }, signal: AbortSignal.timeout(10e3) }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const items = parseRss(await r.text(), f.name).filter(x => (!x.at || now - x.at < MAX_AGE) && !AD_RE.test(x.t)).slice(0, PER_FEED);
      status.ok[f.k] = items.length; got.push(...items.map(x => ({ ...x, cat: f.cat, kind: 'news', feed: f.k })));
    } catch (e) { status.err[f.k] = str(e?.message || e, 80); log('feed', { k: f.k, err: status.err[f.k] }); }
  }
  // 검색 트렌드: 자동차와 관련된 검색어만(없으면 0건)
  try {
    const r = await fetch(TRENDS_URL, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; news-reader)' }, signal: AbortSignal.timeout(10e3) }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const xml = await r.text(), items = (xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || []).map(x => {
      const g = t => (x.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`, 'i'))?.[1] || '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').trim();
      const news = g('ht:news_item_title'), nurl = g('ht:news_item_url');
      return { t: str(g('title'), 80), d: str(news, 220), s: 'Google 트렌드', url: /^https:\/\//.test(nurl) ? nurl : `https://trends.google.com/trending?geo=KR`, at: Date.parse(g('pubDate')) || now, traffic: str(g('ht:approx_traffic'), 20) };
    }).filter(x => x.t && CAR_RE.test(`${x.t} ${x.d}`));
    status.ok.trends = items.length; got.push(...items.map(x => ({ ...x, cat: 'auto_news', kind: 'trend', feed: 'trends' })));
  } catch (e) { status.err.trends = str(e?.message || e, 80); }
  // 인기 동영상
  try {
    const v = await popularVideos(await ytKey().catch(() => null), fetch);
    if (v) { status.ok.videos = v.length; got.push(...v.map(x => ({ ...x, cat: 'fun', kind: 'video', feed: 'videos' }))); } else status.err.videos = 'YouTube API 키 없음';
  } catch (e) { status.err.videos = str(e?.message || e, 80); }
  // 기존 회원 NEWS(이미 사실만 요약됨)
  try {
    const n = (await db.doc('teslaNews/feed').get()).data()?.items || [];
    const items = n.filter(x => x.url && /^https:\/\//.test(x.url) && now - (x.at || 0) < MAX_AGE).map(x => ({ t: str(x.t, 160), d: str(x.s, 220), s: str(x.src, 40), url: x.url, at: x.at || 0, cat: 'tesla_news', kind: 'news', feed: 'teslaNews' }));
    status.ok.teslaNews = items.length; got.push(...items);
  } catch (e) { status.err.teslaNews = str(e?.message || e, 80); }
  // PARTNERS 판매 중 매물(공개된 것만, 확인된 이름만)
  try {
    const vs = (await db.collection('vehicles').where('status', 'in', ['available', 'contract']).get()).docs.map(d => ({ id: d.id, ...d.data() })).filter(v => listed(v) && !v.isTest);
    const items = vs.map(v => ({ t: [v.year && `${v.year}년식`, v.model, v.trim].filter(Boolean).join(' '), d: '', s: 'PARTNERS 매물', url: `https://collinsst10-cmyk.github.io/partners/car/?id=${v.id}`, at: v.updatedAt?.toMillis?.() || now, cat: 'partners', kind: 'listing', feed: 'listings', vid: v.id })).filter(x => x.t);
    status.ok.listings = items.length; got.push(...items);
  } catch (e) { status.err.listings = str(e?.message || e, 80); }

  // 이미 있는 소재·만든 콘텐츠와 비교한다(같은 기사는 건너뛰고, 비슷한 소재·이미 다룬 주제는 표시)
  const old = (await col.get()).docs.map(d => ({ id: d.id, ...d.data() }));
  const projects = (await db.collection('contentProjects').get()).docs.map(d => ({ id: d.id, w: words(`${d.data().title || ''} ${d.data().topic || ''} ${d.data().idea?.core || ''}`) })).filter(p => p.w.length);
  const have = new Set(old.map(o => o.key)), ops = [], fresh = [];
  const batch = { set: (r, d, o) => ops.push(b => b.set(r, d, o || {})), delete: r => ops.push(b => b.delete(r)) };
  let added = 0;
  for (const x of got.sort((a, b) => b.at - a.at)) {
    const key = x.kind === 'listing' ? `listing:${x.vid}` : keyOf(x.t);
    if (!key || have.has(key)) continue; have.add(key);
    const w = words(x.t), pool = [...fresh, ...old.filter(o => o.kind === x.kind)];
    const dup = x.kind === 'listing' ? null : pool.find(o => similar(w, o.w || words(o.t)) >= 0.6)?.id || null;
    const made = projects.find(p => similar(w, p.w) >= 0.5)?.id || null;
    const doc = { key, t: x.t, sum: x.d || '', cat: x.cat, kind: x.kind, src: x.s || host(x.url), url: x.url, pubAt: x.at || null, at: now, kw: w.slice(0, 6), w: w.slice(0, 20), dup, made, verify: 'link', feed: x.feed,
      ...(x.vid ? { vid: x.vid } : {}), ...(x.views != null ? { views: x.views } : {}), ...(x.traffic ? { traffic: x.traffic } : {}) };
    const id = idOf(key); batch.set(col.doc(id), doc); fresh.push({ ...doc, id }); added++;
  }
  // 30일 지난 소재는 지운다(대표가 확인했거나 프로젝트에 쓴 것은 남긴다). 전체 개수도 제한
  const keep = old.filter(o => o.verify === 'checked' || o.made || (o.used && o.used.length));
  const drop = old.filter(o => !keep.includes(o) && (now - (o.at || 0) > MAX_AGE)).concat(old.filter(o => !keep.includes(o)).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(Math.max(0, MAX_DOCS - added)));
  for (const o of new Set(drop)) batch.delete(col.doc(o.id));
  // 바뀐 매물(판매 종료)은 더 이상 소재로 두지 않는다
  const live = new Set(got.filter(x => x.kind === 'listing').map(x => `listing:${x.vid}`));
  if (status.ok.listings != null) for (const o of old) if (o.kind === 'listing' && !live.has(o.key) && !drop.includes(o)) batch.delete(col.doc(o.id));
  batch.set(db.doc('appSettings/contentCollect'), { at: now, added, ok: status.ok, err: status.err });
  // 한 번에 500건 제한이 있어 나눠 쓴다
  for (let i = 0; i < ops.length; i += 400) { const b = db.batch(); ops.slice(i, i + 400).forEach(f => f(b)); await b.commit(); }
  return { added, ok: status.ok, err: status.err };
}
