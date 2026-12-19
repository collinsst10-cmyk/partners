// SNS 채널 연결 관리(v5.100 PHASE 01, docs/SNS_OPERATIONS.md).
// 계정 = 자리(slot) 하나: youtube_main(대표 채널), instagram_test(개발자 테스트), instagram_main(사업용) … 자리는 늘릴 수 있다.
// 관리자 로그인(Firebase)과 SNS 인증 계정은 별개다. 누가 연결했는지(uid)와 어떤 SNS 계정이 연결됐는지(extId)를 따로 적는다.
// 데이터: snsAccounts/{slot} 관리자 읽기·서버만 씀(토큰 없음) / snsTokens/{slot} 암호문, 서버 전용 / snsAuth/{stateHash} 일회용 승인 시도, 서버 전용
import { createHash, randomBytes } from 'node:crypto';
import { SnsError } from './providers.js';

export const SLOTS = {
  youtube_main: { platform: 'youtube', role: 'owner', label: '대표 채널' },
  instagram_test: { platform: 'instagram', role: 'test', label: '테스트 계정' },
  instagram_main: { platform: 'instagram', role: 'owner', label: '사업용 계정' },
};
export const STATES = ['connected', 'reauth', 'limited', 'error', 'disconnected'];
const WINDOW = 10 * 60e3, HIST = 10;
const nonce = () => randomBytes(32).toString('base64url');
const sha = v => createHash('sha256').update(v).digest('base64url');
const validState = s => typeof s === 'string' && /^[A-Za-z0-9_-]{43}$/.test(s);
// 대표: 모든 자리. 개발자(관리자, 직원 아님): 테스트 자리만. 직원: 연결 불가
export function canManage(u, slot) {
  if (u?.role !== 'admin' || u.active !== true) return false;
  if (u.owner === true) return true;
  return u.kind !== 'staff' && SLOTS[slot]?.role === 'test';
}

export class SnsAccountError extends Error { constructor(code, msg) { super(msg); this.code = code; } }

export function createSns({ db, secrets, sealer, providers, redirect, returnPage, send = fetch, now = Date.now, expect = {}, legacy = null }) {
  const acc = slot => db.doc(`snsAccounts/${slot}`), tokRef = slot => db.doc(`snsTokens/${slot}`);
  const back = (slot, r) => `${returnPage}?sns=${r}&slot=${slot || ''}#/cs/channels`;
  const user = async uid => (await db.doc(`users/${uid}`).get()).data();
  const slotOf = s => { if (!SLOTS[s]) throw new SnsAccountError('bad-request', '알 수 없는 채널 자리입니다.'); return SLOTS[s]; };

  // 연결 시작: 공급자 승인 주소를 만든다. stage: read(정보·성과) | publish(게시 권한 추가)
  async function start(uid, { slot, stage = 'read' } = {}) {
    const S = slotOf(slot), P = providers[S.platform];
    if (!P.stages[stage]) throw new SnsAccountError('bad-request', '알 수 없는 권한 단계입니다.');
    if (!canManage(await user(uid), slot)) throw new SnsAccountError('permission-denied', S.role === 'test' ? '관리자만 연결할 수 있습니다.' : '대표만 연결할 수 있습니다.');
    const c = await P.client(secrets); if (!c) return { status: 'unset' }; // 앱 설정(클라이언트 값) 전
    const state = nonce(), verifier = nonce(), cur = (await acc(slot).get()).data();
    await db.doc(`snsAuth/${sha(state)}`).set({ slot, stage, uid, verifier, expires: now() + WINDOW, used: false });
    return { status: 'ready', url: P.authUrl(c, { redirect, state, challenge: sha(verifier), scopes: P.stages[stage], again: !!cur?.extId }) };
  }

  // 공급자에서 돌아옴(공개 콜백). 결과는 관리자 화면 주소의 sns= 값으로만 알린다
  async function finish({ state, code, error, error_reason } = {}) {
    if (!validState(state)) return back('', 'expired');
    const aRef = db.doc(`snsAuth/${sha(state)}`);
    const A = await db.runTransaction(async t => { const d = (await t.get(aRef)).data(); if (!d || d.used || d.expires <= now()) return null; t.set(aRef, { used: true }, { merge: true }); return d; });
    if (!A) return back('', 'expired');
    const { slot, stage, uid } = A, S = SLOTS[slot], P = providers[S?.platform];
    if (!P) return back(slot, 'error');
    try {
      if (!canManage(await user(uid), slot)) return back(slot, 'denied');
      if (typeof error === 'string' || error_reason) return back(slot, error === 'access_denied' || error_reason === 'user_denied' ? 'denied' : 'error');
      if (typeof code !== 'string' || !code || code.length > 4096) return back(slot, 'error');
      const c = await P.client(secrets); if (!c) return back(slot, 'error');
      const tok = await P.exchange(c, { code, verifier: A.verifier, redirect }, send, now);
      const need = P.stages[stage], unsure = !tok.scopes.length && S.platform === 'instagram'; // 응답에 권한 목록이 없으면 요청한 범위로 적고 표시한다
      if (unsure) tok.scopes = [...need];
      const have = new Set(tok.scopes);
      if (need.some(s => !have.has(s))) return back(slot, 'scope'); // 필요한 권한을 일부만 허용한 경우
      const prof = await P.profile(tok.access, send);
      if (!prof.extId) return back(slot, 'error');
      if (expect[slot] && prof.extId !== expect[slot] && !(prof.all || []).includes(expect[slot])) return back(slot, 'channel'); // 대표 채널 자리에는 정해진 채널만
      if (S.platform === 'instagram' && prof.type && !['business', 'media_creator', 'creator'].includes(prof.type)) return back(slot, 'type');
      // 같은 SNS 계정을 두 자리에 연결하지 않는다
      for (const k of Object.keys(SLOTS)) if (k !== slot) { const o = (await acc(k).get()).data(); if (o?.extId === prof.extId && o.state !== 'disconnected') return back(slot, 'dup'); }
      if (!canManage(await user(uid), slot)) return back(slot, 'denied');
      const cur = (await acc(slot).get()).data() || {}, swap = !!cur.extId && cur.extId !== prof.extId;
      await tokRef(slot).set({ box: await sealer.seal({ access: tok.access, refresh: tok.refresh, exp: tok.exp, at: tok.at || now() }), extId: prof.extId, exp: tok.exp || null, at: now() });
      const hist = swap ? [{ extId: cur.extId, name: cur.name || '', from: cur.connectedAt || null, to: now() }, ...(cur.history || [])].slice(0, HIST) : cur.history || [];
      await acc(slot).set({ slot, platform: S.platform, role: S.role, label: S.label, extId: prof.extId, name: prof.name, handle: prof.handle, avatar: prof.avatar, type: prof.type,
        followers: prof.followers, media: prof.media, scopes: tok.scopes, stage: P.stages.manage?.every(s => have.has(s)) ? 'manage' : P.stages.publish.every(s => have.has(s)) ? 'publish' : 'read',
        scopesUnsure: unsure, state: 'connected', err: '', errAt: null, tokenExp: tok.exp || null, connectedAt: now(), lastSync: now(), by: uid,
        autoPost: false, gen: (cur.gen || 0) + (swap || !cur.extId ? 1 : 0), history: hist }, { merge: false });
      if (swap) await hold(S.platform, slot, '연결 계정이 바뀌어 다시 승인이 필요해요');
      if (legacy && S.platform === 'youtube' && tok.refresh && prof.extId === expect[slot]) await legacy(tok.refresh).catch(() => {}); // 기존 업무앱 통계도 새 승인으로 이어 쓴다
      return back(slot, swap ? 'swapped' : 'connected');
    } catch (e) {
      return back(slot, e instanceof SnsError && e.kind === 'scope' ? 'scope' : 'error');
    }
  }

  // 연결 해제: 저장한 토큰을 지우고 예약 게시를 멈춘다. 공급자 쪽 앱 권한 취소는 화면에서 안내한다(기존 업무앱 통계와 승인을 같이 쓰므로 자동 취소하지 않음)
  async function disconnect(uid, slot) {
    const S = slotOf(slot); if (!canManage(await user(uid), slot)) throw new SnsAccountError('permission-denied', '권한이 없습니다.');
    const cur = (await acc(slot).get()).data(); if (!cur) return { ok: true };
    await tokRef(slot).delete();
    await acc(slot).set({ state: 'disconnected', err: '', tokenExp: null, autoPost: false, disconnectedAt: now(), by: uid }, { merge: true });
    await hold(S.platform, slot, '채널 연결이 해제되어 멈췄어요');
    return { ok: true };
  }

  // 예약·대기 게시를 멈춘다(state held). 다시 올리려면 게시 화면에서 새로 승인해야 한다
  async function hold(platform, slot, note) {
    let n = 0;
    for (const st of ['scheduled', 'queued']) for (const d of (await db.collection('contentPublish').where('state', '==', st).limit(100).get()).docs) {
      const x = d.data(); if (x.platform !== platform || (x.acct && x.acct !== slot) || x.mode === 'manual') continue;
      await db.doc(`contentPublish/${d.id}`).set({ state: 'held', note, lease: 0 }, { merge: true });
      await db.doc(`contentProjects/${x.pid}`).set({ publish: { [platform]: { state: 'held' } } }, { merge: true }); n++;
    }
    return n;
  }

  // 다른 단계(PHASE 02~)에서 쓰는 접근 토큰. 갱신이 필요하면 하고 다시 봉한다. 실패하면 계정 상태를 바꾼다
  async function access(slot) {
    const S = slotOf(slot), P = providers[S.platform], d = (await tokRef(slot).get()).data();
    if (!d?.box) throw new SnsAccountError('failed-precondition', '채널이 연결되지 않았습니다.');
    const c = await P.client(secrets); if (!c) throw new SnsAccountError('failed-precondition', '앱 설정이 필요합니다.');
    try {
      const r = await P.access(c, await sealer.open(d.box), send, now);
      if (r.renewed) { await tokRef(slot).set({ box: await sealer.seal(r.tok), exp: r.tok.exp, at: now() }, { merge: true }); await acc(slot).set({ tokenExp: r.tok.exp }, { merge: true }); }
      return { access: r.access, extId: d.extId };
    } catch (e) { if (e instanceof SnsError) await mark(slot, e); throw e; }
  }
  const mark = (slot, e) => acc(slot).set({ state: STATES.includes(e.kind) ? e.kind : 'error', err: e.message, errAt: now() }, { merge: true });

  // 상태 확인·프로필 동기화(화면의 '상태 확인', 매일 아침 자동). 연결한 SNS 계정이 바뀌었으면 막는다
  async function check(slot) {
    const S = slotOf(slot), P = providers[S.platform], cur = (await acc(slot).get()).data();
    if (!cur?.extId || cur.state === 'disconnected') return { slot, state: cur?.state || 'none' };
    try {
      const { access: a } = await access(slot), prof = await P.profile(a, send);
      if (prof.extId !== cur.extId) { await mark(slot, new SnsError('reauth', '다른 계정의 권한이 들어왔습니다. 다시 연결해 주세요')); return { slot, state: 'reauth' }; }
      await acc(slot).set({ name: prof.name, handle: prof.handle, avatar: prof.avatar, followers: prof.followers, media: prof.media, state: 'connected', err: '', errAt: null, lastSync: now() }, { merge: true });
      return { slot, state: 'connected' };
    } catch (e) { if (!(e instanceof SnsError)) { await mark(slot, new SnsError('error', '확인하지 못했습니다')); } return { slot, state: e.kind || 'error' }; }
  }
  const checkAll = async () => { const out = []; for (const s of Object.keys(SLOTS)) out.push(await check(s)); return out; };

  // 앱 설정 상태(값은 돌려주지 않는다)
  async function setup() { const o = {}; for (const [k, P] of Object.entries(providers)) { try { o[k] = !!await P.client(secrets); } catch { o[k] = false; } } return o; }
  // Instagram 앱 ID·시크릿 등록(대표만). 값은 비밀 저장소에만
  async function appKey(uid, { appId, appSecret } = {}) {
    const u = await user(uid); if (u?.role !== 'admin' || u.active !== true || (u.owner !== true && u.kind === 'staff')) throw new SnsAccountError('permission-denied', '대표·개발자만 등록할 수 있습니다.'); // 앱 설정은 기술 설정(개발자 가능)
    if (!/^\d{5,25}$/.test(String(appId || '')) || typeof appSecret !== 'string' || !/^[A-Za-z0-9]{16,64}$/.test(appSecret)) throw new SnsAccountError('bad-request', '앱 ID 또는 시크릿 형식이 올바르지 않습니다.');
    await secrets.set('instagram-app', JSON.stringify({ app_id: String(appId), app_secret: appSecret })); return { ok: true };
  }

  return { start, finish, disconnect, check, checkAll, access, hold, setup, appKey };
}
