// CONTENT STUDIO AUTO PILOT(v4.79 PHASE 12). 대표가 정한 운영 방향(월 목표·예산·요일·주제 비중) 안에서 '오늘 만들 콘텐츠'를 예약해 둔다.
// 이 버전의 자동화 범위(유료 호출 없음): 소재·성과 수집 → 주제 비중에 맞는 제작 작업 예약 → 대표가 한 번 눌러 제작 → 검수 → 승인 → 게시.
// 하지 않는 것: 대표 확인 없는 유료 AI 제작·AI 아이디어 생성(ideas 어댑터가 연결되고 autoIdeas를 켠 경우에만), 승인 없는 게시.
export class PilotError extends Error { constructor(code, message) { super(message); this.code = code; } }

export const TOPICS = { listing: '실제 매물', guide: '구매 가이드', care: '차량 관리법', tesla_news: '테슬라 뉴스', brand: '브랜드', market: '시세 분석' };
export const PDEF = { on: false, paused: false, direction: '', monthGoal: 8, monthWon: 20000, perWon: 2000, days: [1, 3, 5], platforms: ['yt_shorts', 'ig_reels'], topics: { listing: 30, guide: 30, care: 20, tesla_news: 10, brand: 10, market: 0 }, autoIdeas: false };
const OUTS = ['yt_shorts', 'ig_reels', 'ig_carousel', 'ig_feed'];
const TYPE_OF_CAT = { tesla_news: 'tesla_news', auto_news: 'tesla_news', tesla_tech: 'guide', auto_tech: 'guide', tesla_guide: 'guide', auto_know: 'guide', compare: 'guide', tesla_life: 'care', market: 'market', auto_culture: 'brand' };
const int = (v, lo, hi, d) => Number.isFinite(+v) ? Math.max(lo, Math.min(hi, Math.round(+v))) : d;
const kst = ms => new Date(ms + 9 * 3600e3);
export const dayId = ms => kst(ms).toISOString().slice(0, 10).replace(/-/g, '');
const ms = t => !t ? 0 : typeof t.toMillis === 'function' ? t.toMillis() : t.seconds ? t.seconds * 1000 : +new Date(t) || 0;

export function normalize(s = {}) {
  const topics = Object.fromEntries(Object.keys(TOPICS).map(k => [k, int(s.topics?.[k], 0, 100, PDEF.topics[k])]));
  const days = [...new Set((Array.isArray(s.days) ? s.days : PDEF.days).map(d => +d).filter(d => Number.isInteger(d) && d >= 0 && d <= 6))].sort();
  const platforms = (Array.isArray(s.platforms) ? s.platforms : PDEF.platforms).filter(p => OUTS.includes(p));
  return { on: s.on === true, paused: s.paused === true, direction: String(s.direction || '').slice(0, 300), monthGoal: int(s.monthGoal, 0, 60, PDEF.monthGoal), monthWon: int(s.monthWon, 0, 1e6, PDEF.monthWon), perWon: int(s.perWon, 0, 15000, PDEF.perWon), days, platforms: platforms.length ? platforms : PDEF.platforms, topics, autoIdeas: s.autoIdeas === true };
}
// 다음에 만들 주제: 목표 비중 대비 이번 달에 가장 덜 만든 주제(비중 0은 제외). made: {주제: 개수}
export function nextTopics(s, made = {}) {
  const sum = Object.values(s.topics).reduce((a, b) => a + b, 0), total = Object.values(made).reduce((a, b) => a + b, 0) + 1;
  if (!sum) return [];
  return Object.keys(TOPICS).filter(k => s.topics[k] > 0).map(k => ({ k, gap: s.topics[k] / sum * total - (made[k] || 0) })).sort((a, b) => b.gap - a.gap || s.topics[b.k] - s.topics[a.k]).map(x => x.k);
}
// 오늘 작업을 예약할지. 이유를 함께 돌려줘 기록에 남긴다
export function due(s, { now, made = 0, spent = 0, hasToday = false }) {
  if (!s.on) return { ok: false, why: '자동 운영 꺼짐' };
  if (s.paused) return { ok: false, why: '일시 중지 중' };
  if (!s.days.includes(kst(now).getUTCDay())) return { ok: false, why: '제작 요일 아님' };
  if (hasToday) return { ok: false, why: '오늘 작업 이미 있음' };
  if (made >= s.monthGoal) return { ok: false, why: `이번 달 목표 ${s.monthGoal}개 달성` };
  if (s.monthWon > 0 && spent + s.perWon > s.monthWon) return { ok: false, why: `이번 달 예산 ${s.monthWon.toLocaleString()}원에 닿음` };
  return { ok: true, why: '' };
}

/* 데이터: contentPilot/{YYYYMMDD} 작업 1건 { day, topic, type, title, why, vid, idea{bid,id}, src, needIdea, outs, capWon, state: proposed|made|dismissed|expired, projectId }
   appSettings/contentPilot(대표만 저장) 운영 방향 · appSettings/contentPilotState(서버만) 마지막 실행·기록 */
export function createPilot({ db, now = () => Date.now(), hooks = {}, ideas = null }) {
  const stateRef = () => db.doc('appSettings/contentPilotState');
  const all = async (c, n = 60) => (await db.collection(c).limit(n).get()).docs.map(d => ({ id: d.id, ...d.data() }));
  const say = async (log, patch = {}) => { const cur = (await stateRef().get()).data() || {}; await stateRef().set({ ...cur, ...patch, at: new Date(now()), log: [...(cur.log || []), ...log.map(t => ({ at: now(), t: String(t).slice(0, 120) }))].slice(-40) }); };

  // 주제에 맞는 무료 소재 찾기: 매물 변화 → 저장된 아이디어 → 최근 뉴스. 없으면 '아이디어 필요' 작업
  async function pick(topic, P) {
    const used = new Set(P.filter(p => p.vid && p.stage !== 'archived').map(p => `${p.type}:${p.vid}`)), from = new Set(P.map(p => p.idea?.from).filter(Boolean)), t = now(), days = x => (t - ms(x)) / 864e5;
    if (topic === 'listing') {
      const V = (await all('vehicles', 80)).filter(v => !v.deletedAt && !v.isTest && v.published === true && v.status === 'available'), name = v => [v.year && `${v.year}년식`, v.model, v.trim].filter(Boolean).join(' ') || '매물';
      for (const v of V) if (v.showDrop === true && v.priceWas > v.price && days(v.priceDropAt) <= 30 && !used.has(`price_drop:${v.id}`)) return { type: 'price_drop', vid: v.id, title: `${name(v)} 가격 인하 홍보`, why: '가격을 내린 매물이에요' };
      for (const v of V) if (days(v.publishedAt || v.createdAt) <= 7 && !used.has(`listing_new:${v.id}`)) return { type: 'listing_new', vid: v.id, title: `${name(v)} 신규 매물 소개`, why: '이번 주에 새로 올린 매물이에요' };
      for (const v of V) if (days(v.publishedAt || v.createdAt) >= 60 && !used.has(`long_stock:${v.id}`)) return { type: 'long_stock', vid: v.id, title: `${name(v)} 매물 다시 소개`, why: `${Math.floor(days(v.publishedAt || v.createdAt))}일째 판매 중이에요` };
      return null;
    }
    const B = await all('contentIdeas', 30), I = B.flatMap(b => (b.ideas || []).map(i => ({ ...i, bid: b.id }))).filter(i => ['new', 'saved'].includes(i.state) && (TYPE_OF_CAT[i.cat] || 'guide') === topic && !from.has(`${i.bid}.${i.id}`));
    const sc = i => Object.values(i.score || {}).reduce((a, b) => a + (+b || 0), 0) + (i.state === 'saved' ? 5 : 0), best = I.sort((a, b) => sc(b) - sc(a))[0];
    if (best) return { type: topic, idea: { bid: best.bid, id: best.id }, title: String(best.title || '').slice(0, 60), why: best.state === 'saved' ? '저장해 둔 아이디어예요' : '받아 둔 AI 아이디어예요' };
    if (topic === 'tesla_news') { const S = (await all('contentSources', 80)).filter(s => s.kind === 'news' && days(s.pubAt || s.at) <= 3).sort((a, b) => ms(b.pubAt || b.at) - ms(a.pubAt || a.at))[0]; if (S) return { type: 'tesla_news', src: { id: S.id, t: String(S.t || '').slice(0, 120), url: S.url || '' }, title: String(S.t || '').slice(0, 60), why: '최근 3일 안의 소식이에요. 원문을 확인해 주세요' }; }
    return { type: topic, needIdea: true, title: `${TOPICS[topic]} 콘텐츠`, why: '쓸 수 있는 아이디어가 없어요. AI 아이디어를 받아 주세요' };
  }
  // 주기 실행(하루 한 번, 기존 소재 수집 스케줄러가 부른다): 게시 예약 처리 → 성과 수집 → 지난 작업 정리 → 오늘 작업 예약
  async function tick() {
    const log = [], t = now(), day = dayId(t), month = day.slice(0, 6), s = normalize((await db.doc('appSettings/contentPilot').get()).data() || {});
    for (const [k, label] of [['publish', '게시 예약'], ['stats', '성과 수집']]) if (hooks[k]) { try { const r = await hooks[k](); log.push(`${label}: ${k === 'publish' ? `게시 ${r.posted || 0} · 확인 필요 ${r.unknown || 0}` : r.skipped ? '최근에 받음' : `${(r.youtube || 0) + (r.instagram || 0)}건`}`); } catch { log.push(`${label}: 실패`); } }
    const T = await all('contentPilot', 80), mine = T.filter(x => String(x.day).startsWith(month));
    for (const x of T) if (x.state === 'proposed' && x.day < dayId(t - 3 * 864e5)) { await db.doc(`contentPilot/${x.day}`).set({ state: 'expired' }, { merge: true }); log.push(`지난 작업 정리: ${x.title}`); }
    const made = mine.filter(x => x.state === 'made').length, spent = +((await db.doc(`contentLedger/m${month}`).get()).data()?.won) || 0, d = due(s, { now: t, made, spent, hasToday: T.some(x => x.day === day) });
    let task = null;
    if (d.ok) {
      const P = await all('contentProjects', 200), count = {}; for (const x of mine.filter(x => ['made', 'proposed'].includes(x.state))) count[x.topic] = (count[x.topic] || 0) + 1;
      for (const topic of nextTopics(s, count)) {
        let p = await pick(topic, P); if (!p) continue;
        if (p.needIdea && s.autoIdeas && ideas) { try { const r = await ideas({ topic, direction: s.direction, capWon: s.perWon }); if (r?.idea) p = { type: topic, idea: r.idea, title: String(r.title || '').slice(0, 60), why: 'AI가 새로 기획한 아이디어예요' }; } catch { log.push('AI 아이디어 자동 생성 실패'); } }
        task = { day, topic, outs: s.platforms, capWon: s.perWon, state: 'proposed', projectId: '', at: new Date(t), vid: null, idea: null, src: null, needIdea: false, ...p }; break;
      }
      if (task) { await db.doc(`contentPilot/${day}`).set(task); log.push(`오늘 작업 예약: ${task.title}`); } else log.push('오늘 작업 없음: 쓸 소재가 없어요');
    } else log.push(`작업 예약 안 함: ${d.why}`);
    await say(log, { month, made, spent, on: s.on, paused: s.paused, goal: s.monthGoal });
    return { day, task, why: d.why, made, spent, log };
  }
  // 대표가 작업을 제작으로 넘겼을 때(프로젝트 연결) 또는 건너뛸 때
  async function mark({ day, state, projectId = '' }) {
    if (!/^\d{8}$/.test(String(day)) || !['made', 'dismissed'].includes(state)) throw new PilotError('bad-request', '잘못된 요청입니다.');
    const ref = db.doc(`contentPilot/${day}`), ok = await db.runTransaction(async t => { const c = (await t.get(ref)).data(); if (!c || c.state !== 'proposed') return false; t.set(ref, { state, projectId: String(projectId).replace(/[^\w-]/g, '').slice(0, 40) }, { merge: true }); return c; });
    if (!ok) throw new PilotError('bad-request', '이미 처리한 작업입니다.');
    await say([`${state === 'made' ? '제작 시작' : '건너뜀'}: ${ok.title}`]); return { ok: true };
  }
  return { tick, mark, pick };
}
