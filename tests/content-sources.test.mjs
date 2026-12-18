// CONTENT STUDIO 소재 수집(v4.69) 서버 로직 테스트(외부 통신 없음, 모의 저장소·모의 응답). 실행: node tests/content-sources.test.mjs
import assert from 'node:assert/strict';
import { collectSources, words, similar, FEEDS, AD_RE } from '../functions/lib/content-sources.js';
import { TASKS, CS } from '../functions/lib/ai/tasks.js';

// firebase-admin과 같은 모양의 아주 작은 메모리 저장소
function memDb(init = {}) {
  const M = new Map(Object.entries(init));
  const snap = p => ({ id: p.split('/').pop(), exists: M.has(p), data: () => M.get(p) && structuredClone(M.get(p)) });
  const col = (c, w = []) => ({ doc: id => ({ path: `${c}/${id}` }), where: (f, op, v) => col(c, [...w, [f, op, v]]),
    get: async () => ({ docs: [...M.keys()].filter(k => k.startsWith(c + '/') && !k.slice(c.length + 1).includes('/')).filter(k => w.every(([f, op, v]) => op === 'in' ? v.includes(M.get(k)[f]) : M.get(k)[f] === v)).map(snap) }) });
  return { M, collection: c => col(c), doc: p => ({ path: p, get: async () => snap(p) }),
    batch: () => { const ops = []; return { set: (r, d) => ops.push(() => M.set(r.path, structuredClone(d))), delete: r => ops.push(() => M.delete(r.path)), commit: async () => ops.forEach(f => f()) }; } };
}
const NOW = Date.parse('2026-12-18T00:00:00Z');
const rss = items => `<rss><channel>${items.map(([t, u, d = '']) => `<item><title>${t}</title><link>${u}</link><description>${d}</description><pubDate>${new Date(NOW - 36e5).toUTCString()}</pubDate><source>매체</source></item>`).join('')}</channel></rss>`;
const trends = `<rss><channel><item><title>테슬라 모델 Y</title><pubDate>${new Date(NOW).toUTCString()}</pubDate><ht:approx_traffic>2000+</ht:approx_traffic><ht:news_item_title>테슬라 새 모델</ht:news_item_title><ht:news_item_url>https://news.example/a</ht:news_item_url></item><item><title>아이돌 콘서트</title><pubDate>${new Date(NOW).toUTCString()}</pubDate></item></channel></rss>`;
let n = 0;
const fetch = async url => {
  if (url.includes('trends.google')) return { ok: true, text: async () => trends };
  if (url.includes('electrek')) return { ok: false, status: 503 };
  if (url.includes('googleapis.com/youtube')) return { ok: true, json: async () => ({ items: [{ id: 'v1', snippet: { title: '자동차 리뷰 영상', channelTitle: '채널', publishedAt: '2026-12-17T00:00:00Z' }, statistics: { viewCount: '12345' } }] }) };
  n++; return { ok: true, text: async () => rss([[`전기차 배터리 신기술 공개 ${n}`, `https://news.example/${n}`, '요약'], ['현대차 신차 아이오닉 공개 행사', 'https://news.example/same']]) };
};

const db = memDb({
  'teslaNews/feed': { items: [{ t: 'FSD v15 배포', s: '요약', src: 'Electrek', url: 'https://electrek.co/x', at: NOW - 864e5 }] },
  'vehicles/c1': { status: 'available', published: true, model: 'Model Y', trim: 'Long Range', year: 2023 },
  'vehicles/c2': { status: 'sold', published: true, model: 'Model 3' },
  'contentProjects/p1': { title: '현대차 신차 아이오닉 공개 행사 정리', topic: '' },
  'contentSources/old': { key: 'old', t: '오래된 소식', kind: 'news', at: NOW - 40 * 864e5, verify: 'link' },
});
const r = await collectSources({ db, fetch, ytKey: async () => 'k', now: NOW });
const S = [...db.M.entries()].filter(([k]) => k.startsWith('contentSources/')).map(([, v]) => v);
assert.equal(r.err.teslaGlobal, 'HTTP 503', '막힌 출처는 오류로 남기고 계속한다');
assert.equal(r.ok.trends, 1, '트렌드는 자동차 관련 검색어만');
assert.equal(r.ok.videos, 1); assert.equal(r.ok.listings, 1, '판매 중·공개 매물만'); assert.equal(r.ok.teslaNews, 1);
assert.ok(!S.some(s => s.t === '오래된 소식'), '30일 지난 소재는 지운다');
assert.equal(S.filter(s => s.t === '현대차 신차 아이오닉 공개 행사').length, 1, '같은 기사는 한 번만');
assert.ok(S.find(s => s.t === '현대차 신차 아이오닉 공개 행사').made === 'p1', '이미 만든 콘텐츠와 비슷하면 표시');
assert.ok(S.every(s => s.url && s.src && s.at === NOW && s.verify === 'link'), '모든 소재에 출처·원문·수집 시각');
assert.ok(S.some(s => s.kind === 'listing' && s.vid === 'c1') && !S.some(s => s.vid === 'c2'));
assert.ok(S.some(s => s.dup), '비슷한 제목(번호만 다른 기사)은 유사 소재로 표시');
assert.equal(db.M.get('appSettings/contentCollect').added, r.added);
assert.ok(similar(words('테슬라 배터리 10년 수명'), words('테슬라 배터리 수명 10년 뒤')) >= 0.6);
assert.ok(FEEDS.every(f => CS.cats.includes(f.cat)), '피드 분류는 정해진 분류 키');
// 키가 없으면 인기 영상은 건너뛴다(만들지 않음)
const r2 = await collectSources({ db: memDb(), fetch, now: NOW }); assert.equal(r2.err.videos, 'YouTube API 키 없음');

// AI 아이디어 작업: 지시문·자료 제한, 응답 검사
const T = TASKS.cs_ideas, b = T.build({ dir: 'partners', n: 20, sources: Array(40).fill({ t: 'a' }), cars: [{ name: 'Model Y', facts: ['무사고'] }] });
assert.equal(b.data.sources.length, 30); assert.ok(b.instructions.includes('8개') && b.instructions.includes('조회수 예측이 아니다')); assert.equal(b.data.cars.length, 1);
assert.ok(!T.build({ dir: 'auto' }).data.cars, '매물은 PARTNERS 방향에서만 보낸다');
const idea = { title: '제목', core: '핵심', type: 'auto', cat: 'fun', why: 'w', interest: 'i', aud: 'a', hook: 'h', flow: ['1'], diff: 'd', style: 'news', styleHow: ['빠른 전환'], outs: ['yt_shorts'], len: '45초', level: '쉬움', basis: 'source', src: [9], checks: [], score: { pop: 9, cur: 0, share: 3, time: 3, ever: 3, diff: 3, eff: 3, brand: 3 } };
const o = T.check({ ideas: [idea, idea, { ...idea, title: '', outs: [] }] }, { sources: [{ t: 'x' }] });
assert.equal(o.ideas.length, 1, '빈 제목·중복 제목은 뺀다'); assert.equal(o.ideas[0].basis, 'general', '근거 번호가 없으면 일반 지식'); assert.deepEqual([o.ideas[0].score.pop, o.ideas[0].score.cur], [5, 1]);
assert.throws(() => T.check({ ideas: [] }, {}));
console.log(`content-sources: 새 소재 ${r.added}개, 출처 오류 ${Object.keys(r.err).length}곳 OK`);
// 광고·사이트 소개성 제목은 거른다(v4.71)
for (const t of ['자동차 전문 견적, 가격비교 NO.1 플랫폼', '연말 특가 타이어', '[광고] 신차 할인 혜택']) assert.ok(AD_RE.test(t), t);
for (const t of ['테슬라 모델 Y, 올해 수입차 1위 가능성', '겨울 전기차 주행거리 감소']) assert.ok(!AD_RE.test(t), t);
