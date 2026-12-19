// YouTube 채널 데이터(v5.130 SNS PHASE 02-A·B·C, docs/SNS_OPERATIONS.md). 읽기 전용: 이 모듈은 YouTube에 아무것도 쓰지 않는다.
// 02-A 채널·영상 동기화(업로드 재생목록 → videos.list, 바뀐 문서만 씀) · 02-B 영상 목록(매물 연결은 PARTNERS 쪽 기록) · 02-C 댓글 수신함(규칙 분류, AI·답글 전송 없음)
// 데이터: snsMedia/{slot}__{videoId} · snsComments/{slot}__{commentId} (관리자 읽기, 서버만 씀). 댓글 본문은 외부 입력: 저장만 하고 지시로 쓰지 않는다.
import { createHash } from 'node:crypto';
import { classify } from './providers.js';

const API = 'https://www.googleapis.com/youtube/v3/';
const MAX_VIDEOS = 1000, MAX_CMT_PAGES = 5;
const hash = o => createHash('sha1').update(JSON.stringify(o)).digest('base64url').slice(0, 16);
// ISO 8601 기간(PT1M5S) → 초
export const secOf = d => { const m = /^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(String(d || '')); return m ? (+m[1] || 0) * 86400 + (+m[2] || 0) * 3600 + (+m[3] || 0) * 60 + (+m[4] || 0) : null; };
// 종류: API에 Shorts 표시가 없다. 라이브 기록 → live, 3분 이하이고 세로(소유자 fileDetails) → short, 3분 이하인데 화면비를 모르면 'short?'(추정), 그 외 video
export function kindOf(v) {
  if (v.liveStreamingDetails) return 'live';
  const s = secOf(v.contentDetails?.duration), st = v.fileDetails?.videoStreams?.[0];
  if (s == null) return 'unknown';
  if (s > 180) return 'video';
  if (st?.widthPixels && st?.heightPixels) return st.heightPixels > st.widthPixels ? 'short' : 'video';
  return 'short?';
}
// 댓글 분류(규칙, 무료). 판정 순서: 스팸 후보 > 불만 > 구매 > 가격 > 차량 질문 > 일반 (수신함 정렬은 PRIO: 구매 > 가격 > 불만 > 차량)
const RX = {
  spam: /(https?:\/\/|www\.|텔레그램|telegram|카톡\s*아이디|수익\s*보장|부업|코인|구독\s*(하고|해\s*주)|맞구독)/i,
  buy: /(구매|살\s*수|사고\s*싶|매물|상담|연락|방문|시승|계약|출고|할부|리스|탁송|전화번호|아직\s*(있|팔))/,
  price: /(가격|얼마|시세|만원|할인|네고|비싸|싸게|견적)/,
  complaint: /(사기|허위|불만|환불|최악|실망|거짓|속았|양심)/,
  car: /(배터리|주행\s*거리|키로|km|옵션|fsd|오토파일럿|사고|보증|하드웨어|hw\s*\d|롱레인지|퍼포먼스|모델\s*[3ysx]|model\s*[3ysx]|충전|타이어|소모품)/i,
};
export function catOf(text) { const t = String(text || ''); for (const k of ['spam', 'complaint', 'buy', 'price', 'car']) if (RX[k].test(t)) return k; return 'general'; }
const PRIO = { buy: 0, price: 1, complaint: 2, car: 3, general: 4, spam: 9 };
const plain = s => String(s || '').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').slice(0, 2000);

export function createYtData({ db, access, send = fetch, now = Date.now }) {
  async function get(path, token) {
    let res; try { res = await send(API + path, { headers: { Authorization: 'Bearer ' + token }, signal: AbortSignal.timeout(15000) }); } catch { throw classify(0, null); }
    let body = null; try { body = await res.json(); } catch { body = null; }
    if (!res.ok) throw classify(res.status, body);
    return body || {};
  }
  const acc = slot => db.doc(`snsAccounts/${slot}`);

  // 02-A: 채널 지표 + 업로드 영상 전체(최대 1,000개). 할당: 재생목록 50개당 1 + 영상 50개당 1 + 채널 1
  async function syncVideos(slot) {
    const { access: tok, extId } = await access(slot);
    const ch = (await get(`channels?part=snippet,statistics,contentDetails,brandingSettings&id=${extId}`, tok)).items?.[0];
    if (!ch) throw Object.assign(new Error('채널을 찾지 못했습니다'), { kind: 'error' });
    const up = ch.contentDetails?.relatedPlaylists?.uploads, ids = [];
    for (let page = ''; up && ids.length < MAX_VIDEOS;) {
      const j = await get(`playlistItems?part=contentDetails&maxResults=50&playlistId=${up}${page ? `&pageToken=${page}` : ''}`, tok);
      ids.push(...(j.items || []).map(i => i.contentDetails?.videoId).filter(Boolean)); page = j.nextPageToken; if (!page) break;
    }
    let written = 0, kinds = { video: 0, short: 0, 'short?': 0, live: 0, unknown: 0 };
    for (let i = 0; i < ids.length; i += 50) {
      const q = `id=${ids.slice(i, i + 50).join(',')}`, base = 'videos?part=snippet,contentDetails,statistics,status,liveStreamingDetails';
      let j; try { j = await get(`${base},fileDetails&${q}`, tok); } catch (e) { if (e.kind !== 'scope') throw e; j = await get(`${base}&${q}`, tok); } // fileDetails(화면비)는 소유자만. 거절되면 빼고 다시
      for (const v of j.items || []) {
        const s = v.statistics || {}, n = x => x == null ? null : +x, kind = kindOf(v); kinds[kind]++;
        const doc = { slot, platform: 'youtube', id: v.id, kind, title: v.snippet?.title || '', desc: String(v.snippet?.description || '').slice(0, 5000), tags: (v.snippet?.tags || []).slice(0, 60),
          thumb: v.snippet?.thumbnails?.medium?.url || v.snippet?.thumbnails?.default?.url || '', privacy: v.status?.privacyStatus || '', publishedAt: Date.parse(v.snippet?.publishedAt) || null,
          sec: secOf(v.contentDetails?.duration), views: n(s.viewCount), likes: n(s.likeCount), comments: n(s.commentCount), madeForKids: v.status?.madeForKids === true, cat: v.snippet?.categoryId || '' };
        const ref = db.doc(`snsMedia/${slot}__${v.id}`), cur = (await ref.get()).data(), h = hash(doc);
        if (cur?.h === h) continue; // 바뀐 영상만 쓴다(증분)
        await ref.set({ ...doc, h, syncedAt: now(), ...(cur ? {} : { firstSeen: now() }) }, { merge: true }); written++;
      }
    }
    const st = ch.statistics || {}, n = x => x == null ? null : +x;
    await acc(slot).set({ followers: st.hiddenSubscriberCount ? null : n(st.subscriberCount), media: n(st.videoCount), views: n(st.viewCount), name: ch.snippet?.title || '',
      brand: { desc: String(ch.snippet?.description || '').slice(0, 1000), keywords: String(ch.brandingSettings?.channel?.keywords || '').slice(0, 500), banner: ch.brandingSettings?.image?.bannerExternalUrl || '', country: ch.snippet?.country || '' },
      videoSync: { at: now(), total: ids.length, written, kinds, capped: ids.length >= MAX_VIDEOS }, state: 'connected', err: '', lastSync: now() }, { merge: true });
    // 일별 스냅숏(KST 날짜, 하루 한 문서 덮어씀): 추이 그래프용. 시청 시간은 Analytics 연동 전이라 null
    const day = new Date(now() + 9 * 3600e3).toISOString().slice(0, 10).replace(/-/g, '');
    await db.doc(`snsDays/${slot}__${day}`).set({ slot, platform: 'youtube', d: day, followers: st.hiddenSubscriberCount ? null : n(st.subscriberCount), views: n(st.viewCount), media: n(st.videoCount), watchMin: null, at: now() });
    return { total: ids.length, written, kinds };
  }

  // 02-C: 채널 전체 댓글(최근 것부터, 마지막 수집 시각까지, 최대 5쪽). 채널이 답글을 달았는지 함께 본다
  async function syncComments(slot) {
    const { access: tok, extId } = await access(slot), a = (await acc(slot).get()).data() || {}, since = a.commentSync?.newest || 0;
    let page = '', got = 0, fresh = 0, newest = since;
    for (let p = 0; p < MAX_CMT_PAGES; p++) {
      const j = await get(`commentThreads?part=snippet,replies&allThreadsRelatedToChannelId=${extId}&order=time&maxResults=100&textFormat=plainText${page ? `&pageToken=${page}` : ''}`, tok);
      let old = false;
      for (const t of j.items || []) {
        const top = t.snippet?.topLevelComment, s = top?.snippet || {}, at = Date.parse(s.publishedAt) || 0;
        newest = Math.max(newest, at); got++;
        const replied = (t.replies?.comments || []).some(r => r.snippet?.authorChannelId?.value === extId);
        if (s.authorChannelId?.value === extId) continue; // 채널 본인 댓글은 수신함에 넣지 않는다
        const ref = db.doc(`snsComments/${slot}__${top.id}`), cur = (await ref.get()).data(), text = plain(s.textDisplay || s.textOriginal), cat = cur?.catBy === 'admin' ? cur.cat : catOf(text);
        if (cur && cur.replied === replied && cur.likes === (s.likeCount || 0) && cur.replies === (t.snippet?.totalReplyCount || 0)) { if (at <= since) old = true; continue; }
        await ref.set({ slot, platform: 'youtube', id: top.id, videoId: t.snippet?.videoId || s.videoId || '', author: String(s.authorDisplayName || '').slice(0, 80), text, at, likes: s.likeCount || 0,
          replies: t.snippet?.totalReplyCount || 0, replied, cat, prio: PRIO[cat] ?? 4, state: cur?.state || (replied ? 'done' : cat === 'spam' ? 'spam' : 'open'), canReply: t.snippet?.canReply !== false, syncedAt: now() }, { merge: true });
        if (!cur) fresh++; if (at <= since) old = true;
      }
      page = j.nextPageToken; if (!page || old) break;
    }
    await acc(slot).set({ commentSync: { at: now(), newest, got, fresh } }, { merge: true });
    return { got, fresh };
  }

  // PARTNERS 쪽 기록만 바꾼다(YouTube에는 쓰지 않음): 매물 연결, 댓글 처리 상태·분류
  async function link(slot, id, carId) {
    const ref = db.doc(`snsMedia/${slot}__${id}`); if (!(await ref.get()).exists) throw Object.assign(new Error('영상을 찾지 못했습니다'), { code: 'not-found' });
    if (carId && !(await db.doc(`vehicles/${carId}`).get()).exists) throw Object.assign(new Error('매물을 찾지 못했습니다'), { code: 'not-found' });
    await ref.set({ carId: carId || null, linkedAt: now() }, { merge: true }); return { ok: true };
  }
  async function mark(slot, id, { state, cat } = {}) {
    const ref = db.doc(`snsComments/${slot}__${id}`); if (!(await ref.get()).exists) throw Object.assign(new Error('댓글을 찾지 못했습니다'), { code: 'not-found' });
    const p = {}; if (['open', 'done', 'ignored', 'spam'].includes(state)) p.state = state; if (cat && PRIO[cat] != null) { p.cat = cat; p.prio = PRIO[cat]; p.catBy = 'admin'; }
    await ref.set({ ...p, markedAt: now() }, { merge: true }); return { ok: true };
  }
  return { syncVideos, syncComments, link, mark };
}
