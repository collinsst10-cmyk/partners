// 회원 NEWS(테슬라 소식) 모으기: 공개 RSS의 제목·요약문·링크만 읽고, AI(tnews)가 쓴 짧은 한국어 소식과 출처 링크를 teslaNews/feed 에 쓴다.
// 기사 본문·사진은 가져오지 않는다. 피드 하나가 막혀도 나머지로 계속한다. 회원 화면은 이 문서만 읽는다
const q = s => encodeURIComponent(s);
export const FEEDS = [
  { url: `https://news.google.com/rss/search?q=${q('테슬라 (FSD OR 업데이트 OR 신차 OR 슈퍼차저) when:3d')}&hl=ko&gl=KR&ceid=KR:ko` },
  { url: `https://news.google.com/rss/search?q=${q('Tesla (FSD OR "software update" OR "Model Y" OR "Model 3") when:3d')}&hl=en-US&gl=US&ceid=US:en` },
  { url: `https://news.google.com/rss/search?q=${q('테슬라 ("소프트웨어 업데이트" OR "릴리즈 노트" OR "FSD Lite") when:4d')}&hl=ko&gl=KR&ceid=KR:ko` },
  { url: `https://news.google.com/rss/search?q=${q('Tesla ("release notes" OR "software update" OR "FSD Lite") when:4d')}&hl=en-US&gl=US&ceid=US:en` },
  { url: 'https://electrek.co/guides/tesla/feed/', name: 'Electrek' },
];
// 기존 회원 화면 타임라인(js/core/fsd.js BASE)에 있는 이정표. AI가 같은 것을 다시 넣지 않게 알려 준다
export const KNOWN = ['v8 2020.10', 'v9 2021.07', 'v11 2022.11', 'v12 2024.01', 'v13 2024.11', 'v14 2025.10', '한국 미국산 S·X 2025.11', '한국 미국산 3·Y v14 Lite 2026.07', 'v15 2026.11'];
// 중국산 3·Y 한국 승인 절차의 기본 단계(확인한 날짜, js/core/fsd.js KR_STEPS와 같다). 새 단계·현황 문장은 feed.kr 에 쌓인다
export const KR_STEPS = [{ t: '특례 신청', d: '2026.10' }, { t: '보완 자료', d: '2026.12' }];
// 회원 화면에 이미 있는 소프트웨어 업데이트(js/core/fsd.js SW_BASE와 같다). 새 업데이트는 feed.sw 에 쌓인다(최근 6개)
export const SW_KNOWN = ['2026.44.25', 'FSD v14.2 Lite'];
const MAX_ITEMS = 24, MAX_SEEN = 300, DAYS = 4, DAY = 864e5;
// 저장 형식 판: 2 = 소식마다 앱 안 핵심 정리(pts·own). 판이 오르면 예전 소식·본 기사 목록을 버리고 최근 기사로 다시 만든다(이정표·승인 표시는 유지)
const VER = 2;

const ent = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&nbsp;/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, '&');
const text = s => ent(ent(String(s || '')).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const tag = (x, t) => { const m = x.match(new RegExp(`<${t}(?:\\s[^>]*)?>([\\s\\S]*?)</${t}>`, 'i')); return m ? m[1] : ''; };
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
// RSS <item> → { t 제목, d 요약문, s 매체, url, at(ms) }. 구글 뉴스는 <source>가 매체(제목 끝 ' - 매체'는 뗀다), 나머지는 피드 이름
export function parseRss(xml, name = '') {
  return (String(xml || '').match(/<item[\s>][\s\S]*?<\/item>/gi) || []).map(x => {
    const url = text(tag(x, 'link')), src = text(tag(x, 'source')) || name || host(url);
    let t = text(tag(x, 'title')); if (src && t.endsWith(` - ${src}`)) t = t.slice(0, -(src.length + 3));
    const d = text(tag(x, 'description')).replace(t, '').slice(0, 220), at = Date.parse(text(tag(x, 'pubDate'))) || 0;
    return { t: t.slice(0, 160), d, s: src.slice(0, 40), url, at };
  }).filter(x => x.t && /^https:\/\//.test(x.url));
}
const key = x => x.t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '').slice(0, 40);
const ym = t => { const d = new Date(t + 9 * 36e5); return `${d.getUTCFullYear()}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${String(d.getUTCDate()).padStart(2, '0')}`; };

// run: 새 기사가 없으면 AI를 부르지 않는다(비용). ai(data) → tasks.js tnews 결과({items, tl, krcn})
export async function collect({ db, fetch, ai, now = Date.now(), log = () => {} }) {
  const ref = db.doc('teslaNews/feed'), was = (await ref.get()).data() || {}, cur = was.v === VER ? was : { ...was, items: [], seen: [] };
  const seen = new Set(cur.seen || []), got = [];
  for (const { url: u, name } of FEEDS) {
    try { const r = await fetch(u, { headers: { 'user-agent': 'Mozilla/5.0 (compatible; news-reader)' }, signal: AbortSignal.timeout(10e3) }); if (!r.ok) throw new Error(`HTTP ${r.status}`); got.push(...parseRss(await r.text(), name)); }
    catch (e) { log('feed', { host: host(u), err: String(e?.message || e).slice(0, 80) }); }
  }
  const fresh = [], keys = new Set();
  for (const x of got.sort((a, b) => b.at - a.at)) { const k = key(x); if (!k || keys.has(k) || seen.has(k) || (x.at && now - x.at > DAYS * DAY)) continue; keys.add(k); fresh.push(x); }
  const list = fresh.slice(0, 40);
  if (!list.length) { await ref.set({ checkedAt: now }, { merge: true }); return { added: 0 }; }
  const known = [...KNOWN, ...(cur.tl || []).map(x => `${x.v || x.t} ${x.d}`)].slice(-30);
  const krNow = [...KR_STEPS, ...(cur.kr?.steps || [])];
  const o = await ai({ items: list.map(x => ({ t: x.t, d: x.d, s: x.s, at: x.at ? ym(x.at) : '' })), known, krSteps: krNow.map(x => `${x.t} ${x.d}`), krNote: cur.kr?.note || '', sw: [...SW_KNOWN, ...(cur.sw || []).map(x => x.v)] });
  const add = (o.items || []).map(x => { const a = list[x.i]; return { id: key(a).slice(0, 20) + (a.at || now).toString(36), t: x.t, s: x.s, pts: x.pts || [], own: x.own || '', tag: x.tag, src: a.s, url: a.url, at: a.at || now }; });
  const items = [...add, ...(cur.items || [])].sort((a, b) => b.at - a.at).slice(0, MAX_ITEMS);
  const tl = [...(cur.tl || [])];
  for (const x of o.tl || []) if (!tl.some(y => (x.v && y.v === x.v) || (y.d === x.d && y.t === x.t))) tl.push({ d: x.d, v: x.v, t: x.t, kr: x.kr, src: [...new Set(x.i.map(i => list[i].url))].slice(0, 3), at: now });
  const patch = { items, tl: tl.slice(-20), seen: [...seen, ...list.map(key)].slice(-MAX_SEEN), checkedAt: now, updatedAt: now, v: VER };
  if (o.kr) {
    const add = o.kr.steps.filter(x => !krNow.some(y => y.t === x.t || y.d === x.d && y.t.replace(/\s/g, '') === x.t.replace(/\s/g, '')));
    if (add.length || o.kr.note) patch.kr = { steps: [...(cur.kr?.steps || []), ...add].slice(-4), note: o.kr.note || cur.kr?.note || '', src: [...new Set(o.kr.i.map(i => list[i].url))].slice(0, 3), at: now };
  }
  const swHad = [...SW_KNOWN, ...(cur.sw || []).map(x => x.v)], swAdd = (o.sw || []).filter(x => !swHad.includes(x.v));
  if (swAdd.length) patch.sw = [...swAdd.map(({ i, ...x }) => ({ ...x, src: [...new Set(i.map(k => list[k].url))].slice(0, 3), at: now })), ...(cur.sw || [])].slice(0, 6);
  if (!cur.krcn && o.krcn?.length) patch.krcn = { at: now, src: [...new Set(o.krcn.map(i => list[i].url))].slice(0, 3) };
  await ref.set(patch, { merge: true });
  return { added: add.length, tl: tl.length - (cur.tl || []).length, kr: !!patch.kr, sw: swAdd.length, krcn: !!patch.krcn };
}
