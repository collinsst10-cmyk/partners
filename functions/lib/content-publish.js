// CONTENT STUDIO PUBLISH(v4.76 PHASE 09). 최종 승인된 콘텐츠만 게시 대기열에 올린다. 플랫폼은 어댑터로 붙인다.
// 원칙: ① 승인(approved) 없는 콘텐츠는 게시 불가 ② 같은 콘텐츠·같은 플랫폼은 한 번만(문서 ID로 중복 차단)
// ③ 실제 외부 게시는 설정 live=true + 계정 연결 + 대표 계정일 때만. 그 전에는 '직접 올리기'(패키지 내려받기 → 주소 기록)만
// ④ 게시 요청 결과를 확인하지 못하면 unknown으로 멈추고 자동으로 다시 올리지 않는다(중복 게시 방지)
export class PublishError extends Error { constructor(code, message) { super(message); this.code = code; } }

export const PLATFORMS = {
  youtube: { name: 'YouTube', outs: ['yt_shorts', 'yt_video'], title: 100, text: 5000, tags: 15, kind: 'video' },
  instagram: { name: 'Instagram', outs: ['ig_reels', 'ig_carousel', 'ig_feed'], title: 0, text: 2200, tags: 30, kind: 'video' },
};
export const PLIM = { leaseMs: 5 * 60e3, maxAhead: 60 * 864e5 };
const clip = (s, n) => String(s || '').trim().slice(0, n);
const tagsOf = (L, n) => [...new Set((Array.isArray(L) ? L : String(L || '').split(/[\s,#]+/)).map(t => String(t).replace(/^#/, '').replace(/[^\p{L}\p{N}_]/gu, '').slice(0, 30)).filter(Boolean))].slice(0, n);
// 플랫폼 한도에 맞춘 게시 글. 글이 비면 게시할 수 없다
export function metaOf(platform, m = {}) {
  const P = PLATFORMS[platform]; if (!P) throw new PublishError('bad-request', '알 수 없는 플랫폼입니다.');
  const tags = tagsOf(m.tags, P.tags), title = clip(m.title, P.title || 100), text = clip(m.text, P.text - (platform === 'instagram' ? tags.reduce((a, t) => a + t.length + 2, 0) : 0));
  if (P.title && !title) throw new PublishError('bad-request', '제목을 적어 주세요.');
  if (!text && !title) throw new PublishError('bad-request', '게시 글이 비어 있습니다.');
  return { title, text, tags, link: /^https:\/\/[\w.-]+\/[^\s]*$/.test(m.link || '') ? clip(m.link, 300) : '' };
}
export const pubId = (pid, platform) => `${String(pid).replace(/[^\w-]/g, '').slice(0, 40)}_${platform}`;

/* ---------- 어댑터: post({file, thumb, meta, kind}) → {id, url}. 실패는 e.free=true(올라가지 않음이 확실)일 때만 다시 시도 가능 ---------- */
// YouTube Data API v3 videos.insert(재개 가능 업로드). youtube.upload 범위 동의와 Google 검수가 필요하다(미검수 앱의 업로드는 비공개로 잠김). 실제 호출 미검증
export function youtubeAdapter({ fetch = globalThis.fetch, token, read }) {
  return { name: 'youtube', async post({ file, meta, privacy = 'private', publishAt = '', synthetic = false }) {
    const t = await token(); if (!t) throw Object.assign(new PublishError('not-connected', 'YouTube 업로드 권한이 연결되지 않았습니다.'), { free: true });
    const bytes = await read(file);
    let r; try {
      r = await fetch('https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=' + (privacy === 'public' && !publishAt), { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json', 'X-Upload-Content-Type': 'video/mp4', 'X-Upload-Content-Length': String(bytes.length) },
        body: JSON.stringify({ snippet: { title: meta.title, description: [meta.text, meta.link].filter(Boolean).join('\n\n'), tags: meta.tags, categoryId: '2' }, status: { privacyStatus: publishAt ? 'private' : privacy, ...(publishAt ? { publishAt } : {}), selfDeclaredMadeForKids: false, ...(synthetic ? { containsSyntheticMedia: true } : {}) } }), signal: AbortSignal.timeout(20000) });
    } catch { throw Object.assign(new PublishError('unavailable', 'YouTube에 연결하지 못했습니다.'), { free: true }); }
    if (!r.ok) throw Object.assign(new PublishError('unavailable', `YouTube 업로드 시작 실패(${r.status})`), { free: true });
    const up = r.headers.get('location'); if (!up) throw Object.assign(new PublishError('unavailable', 'YouTube 업로드 주소를 받지 못했습니다.'), { free: true });
    // 여기부터는 영상이 올라갔을 수 있다 → 실패해도 free 아님(자동 재시도 금지)
    const u = await fetch(up, { method: 'PUT', headers: { 'Content-Type': 'video/mp4', 'Content-Length': String(bytes.length) }, body: bytes, signal: AbortSignal.timeout(240000) });
    if (!u.ok) throw new PublishError('unknown', `YouTube 업로드 결과를 확인하지 못했습니다(${u.status})`);
    const id = (await u.json())?.id; if (!id) throw new PublishError('unknown', 'YouTube 영상 ID를 받지 못했습니다.');
    return { id, url: `https://www.youtube.com/watch?v=${id}` };
  } };
}
// Instagram Graph API 콘텐츠 게시(Reels): 컨테이너 생성(video_url은 공개 주소여야 함) → 처리 대기 → media_publish.
// 비즈니스·크리에이터 계정, Facebook 페이지 연결, 앱 검수(instagram_content_publish)가 필요하다. 실제 호출 미검증
export function instagramAdapter({ fetch = globalThis.fetch, token, userId, publicUrl, wait = ms => new Promise(r => setTimeout(r, ms)) }) {
  const G = 'https://graph.facebook.com/v21.0';
  return { name: 'instagram', async post({ file, meta }) {
    const t = await token(), uid = await userId(); if (!t || !uid) throw Object.assign(new PublishError('not-connected', 'Instagram 게시 권한이 연결되지 않았습니다.'), { free: true });
    const caption = [meta.text, meta.tags.map(x => `#${x}`).join(' ')].filter(Boolean).join('\n\n'), video = await publicUrl(file);
    let r; try { r = await fetch(`${G}/${uid}/media`, { method: 'POST', body: new URLSearchParams({ media_type: 'REELS', video_url: video, caption, access_token: t }), signal: AbortSignal.timeout(20000) }); }
    catch { throw Object.assign(new PublishError('unavailable', 'Instagram에 연결하지 못했습니다.'), { free: true }); }
    const c = await r.json().catch(() => ({})); if (!r.ok || !c.id) throw Object.assign(new PublishError('unavailable', `Instagram 준비 실패(${r.status})`), { free: true });
    for (let i = 0; i < 30; i++) { // 영상 처리 대기(게시 전이라 실패해도 올라가지 않음)
      const s = await (await fetch(`${G}/${c.id}?fields=status_code&access_token=${encodeURIComponent(t)}`, { signal: AbortSignal.timeout(15000) })).json().catch(() => ({}));
      if (s.status_code === 'FINISHED') break;
      if (s.status_code === 'ERROR' || i === 29) throw Object.assign(new PublishError('unavailable', 'Instagram이 영상을 처리하지 못했습니다.'), { free: true });
      await wait(5000);
    }
    const p = await fetch(`${G}/${uid}/media_publish`, { method: 'POST', body: new URLSearchParams({ creation_id: c.id, access_token: t }), signal: AbortSignal.timeout(30000) }).catch(() => null);
    const o = p ? await p.json().catch(() => ({})) : {}; if (!p?.ok || !o.id) throw new PublishError('unknown', 'Instagram 게시 결과를 확인하지 못했습니다.');
    return { id: o.id, url: '' };
  } };
}

/* 데이터: contentPublish/{pid}_{platform} { pid, platform, mode: api|manual, state: scheduled|queued|posting|posted|failed|unknown|canceled|held(v5.100 채널 교체·해제로 멈춤, 다시 승인), at(예약), meta, file, thumb, url, extId, note, lease, by, createdAt, postedAt } */
export function createPublish({ db, adapters = {}, settings = async () => ({}), now = () => Date.now() }) {
  const ref = (pid, platform) => db.doc(`contentPublish/${pubId(pid, platform)}`);
  const project = async pid => { const s = await db.doc(`contentProjects/${String(pid || '').replace(/[^\w-]/g, '').slice(0, 40)}`).get(); if (!s.exists) throw new PublishError('bad-request', '프로젝트를 찾지 못했습니다.'); return s.data(); };
  const LIVE = ['scheduled', 'queued', 'posting', 'posted', 'unknown'];
  const view = (d, id) => d && ({ id, pid: d.pid, platform: d.platform, mode: d.mode, state: d.state, at: d.at || null, url: d.url || '', note: d.note || '', meta: d.meta, postedAt: d.postedAt || null });
  const fileOf = (P, platform) => { const v = P.video?.vert || P.video?.long; if (!v?.path) throw new PublishError('bad-request', '게시할 영상이 없습니다. 먼저 영상을 만들어 주세요.'); return { file: v.path, thumb: v.thumb || '' }; };
  const mark = (pid, platform, patch) => db.doc(`contentProjects/${pid}`).set({ publish: { [platform]: patch }, ...(patch.state === 'posted' ? { stage: 'published' } : patch.state === 'scheduled' ? { stage: 'scheduled' } : {}) }, { merge: true });

  // 게시 요청(바로·예약) 또는 직접 올린 주소 기록. 승인된 콘텐츠만, 같은 플랫폼에는 한 번만
  async function request({ pid, platform, meta, at = null, mode = 'api', url = '', by = '', owner = false }) {
    const P = await project(pid), m = metaOf(platform, meta), manual = mode === 'manual';
    if (!P.approved?.at) throw new PublishError('bad-request', '최종 검토를 마친 콘텐츠만 게시할 수 있습니다.');
    if (!PLATFORMS[platform].outs.some(o => (P.outs || []).includes(o))) throw new PublishError('bad-request', `이 콘텐츠는 ${PLATFORMS[platform].name}용으로 만들지 않았습니다.`);
    let when = null;
    if (manual) { if (url && !/^https:\/\/(www\.|m\.)?(youtube\.com|youtu\.be|instagram\.com)\/[^\s]+$/.test(url)) throw new PublishError('bad-request', '올린 게시물 주소를 확인해 주세요.'); }
    else {
      const s = await settings();
      if (s.live !== true) throw new PublishError('not-connected', '자동 게시는 아직 꺼져 있습니다. 내려받아 직접 올린 뒤 주소를 기록해 주세요.');
      if (!owner) throw new PublishError('forbidden', '외부 게시는 대표 계정만 할 수 있습니다.');
      if (!adapters[platform]) throw new PublishError('not-connected', `${PLATFORMS[platform].name} 계정이 연결되지 않았습니다.`);
      if (at != null) { when = +new Date(at); if (!(when > now() + 60e3) || when > now() + PLIM.maxAhead) throw new PublishError('bad-request', '예약 시각은 지금부터 60일 안으로 정해 주세요.'); }
    }
    const f = manual ? { file: P.video?.vert?.path || '', thumb: P.video?.vert?.thumb || '' } : fileOf(P, platform), r = ref(pid, platform);
    const doc = { pid, platform, mode: manual ? 'manual' : 'api', state: manual ? 'posted' : when ? 'scheduled' : 'queued', at: when ? new Date(when) : null, meta: m, ...f, url: manual ? url : '', extId: '', note: '', lease: 0, by, ver: P.approved.vers ?? 0, createdAt: new Date(now()), postedAt: manual ? new Date(now()) : null };
    const ok = await db.runTransaction(async t => { const cur = (await t.get(r)).data(); if (cur && LIVE.includes(cur.state)) return false; t.set(r, doc); return true; });
    if (!ok) throw new PublishError('duplicate', `이미 ${PLATFORMS[platform].name}에 올렸거나 올리는 중입니다.`);
    await mark(pid, platform, { state: doc.state, at: doc.postedAt || doc.at || null, url: doc.url, mode: doc.mode });
    return view(doc, pubId(pid, platform));
  }
  // 실제 게시 1건: 임대로 한 번만. posting으로 바꾼 뒤 어댑터 호출 → 결과 불확실하면 unknown(다시 올리지 않음)
  async function run(pid, platform) {
    const r = ref(pid, platform);
    const d = await db.runTransaction(async t => { const c = (await t.get(r)).data(); if (!c || !['queued', 'scheduled'].includes(c.state) || (c.lease || 0) > now()) return null; if (c.state === 'scheduled' && +new Date(c.at) > now()) return null; t.set(r, { state: 'posting', lease: now() + PLIM.leaseMs }, { merge: true }); return c; });
    if (!d) return 'skip';
    const P = await project(pid), s = await settings();
    if (s.live !== true || !adapters[platform] || !P.approved?.at || (P.approved.vers ?? 0) !== d.ver) { // 승인 뒤 수정했거나 꺼졌으면 올리지 않는다
      await r.set({ state: 'failed', lease: 0, note: s.live !== true ? '자동 게시가 꺼져 있음' : !P.approved?.at || (P.approved.vers ?? 0) !== d.ver ? '승인 뒤 내용이 바뀌어 멈춤' : '계정 연결 없음' }, { merge: true });
      await mark(pid, platform, { state: 'failed' }); return 'blocked';
    }
    try {
      const o = await adapters[platform].post({ file: d.file, thumb: d.thumb, meta: d.meta });
      await r.set({ state: 'posted', extId: o.id || '', url: o.url || '', lease: 0, postedAt: new Date(now()) }, { merge: true }); await mark(pid, platform, { state: 'posted', at: new Date(now()), url: o.url || '', mode: 'api' }); return 'posted';
    } catch (e) {
      const free = e?.free === true; await r.set({ state: free ? 'failed' : 'unknown', lease: 0, note: String(e?.message || '게시 실패').slice(0, 160) }, { merge: true }); await mark(pid, platform, { state: free ? 'failed' : 'unknown' }); return free ? 'failed' : 'unknown';
    }
  }
  // 예약 시각이 된 건과 대기 중인 건을 처리(스케줄러·요청 직후). posting 상태로 임대가 끝난 건은 결과를 모르므로 unknown으로 둔다
  async function tick() {
    const out = { posted: 0, failed: 0, unknown: 0, skip: 0, blocked: 0 };
    for (const st of ['queued', 'scheduled']) for (const d of (await db.collection('contentPublish').where('state', '==', st).limit(20).get()).docs) { const x = d.data(); out[await run(x.pid, x.platform)]++; }
    for (const d of (await db.collection('contentPublish').where('state', '==', 'posting').limit(20).get()).docs) { const x = d.data(); if ((x.lease || 0) < now()) { await ref(x.pid, x.platform).set({ state: 'unknown', lease: 0, note: '게시 중 끊겨 결과를 확인하지 못함' }, { merge: true }); await mark(x.pid, x.platform, { state: 'unknown' }); out.unknown++; } }
    return out;
  }
  async function cancel({ pid, platform }) {
    const r = ref(pid, platform), ok = await db.runTransaction(async t => { const c = (await t.get(r)).data(); if (!c || !['scheduled', 'queued', 'failed', 'held'].includes(c.state)) return false; t.set(r, { state: 'canceled', lease: 0 }, { merge: true }); return true; });
    if (!ok) throw new PublishError('bad-request', '취소할 수 있는 상태가 아닙니다.');
    await mark(pid, platform, { state: 'canceled' }); return { ok: true };
  }
  // 직접 확인: unknown(결과 미확인)을 사람이 확인해 올라갔으면 주소 기록, 안 올라갔으면 실패로 돌린다(그 뒤 다시 요청 가능)
  async function resolve({ pid, platform, posted, url = '' }) {
    const r = ref(pid, platform), c = (await r.get()).data(); if (!c || c.state !== 'unknown') throw new PublishError('bad-request', '확인이 필요한 게시가 아닙니다.');
    await r.set(posted ? { state: 'posted', url: String(url).slice(0, 300), postedAt: new Date(now()) } : { state: 'failed', note: '올라가지 않은 것을 직접 확인' }, { merge: true });
    await mark(pid, platform, posted ? { state: 'posted', at: new Date(now()), url: String(url).slice(0, 300) } : { state: 'failed' }); return { ok: true };
  }
  async function status({ pid }) { const out = {}; for (const k of Object.keys(PLATFORMS)) { const s = await ref(pid, k).get(); if (s.exists) out[k] = view(s.data(), pubId(pid, k)); } return out; }
  const connected = async () => { const s = await settings(); return { live: s.live === true, youtube: !!adapters.youtube && s.youtube === true, instagram: !!adapters.instagram && s.instagram === true }; };
  return { request, run, tick, cancel, resolve, status, connected };
}
