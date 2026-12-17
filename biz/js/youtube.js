import { $, html, set, toast } from '../../js/core/util.js';
import { SDK, getApp, emulator, demo } from '../../js/core/firebase.js';
import { bar, busy } from './ui.js';

let callable;
export async function businessHome(action, extra) {
  if (demo) return action ? {} : { youtube: { publicStatus: 'ok', privateStatus: 'ok' } }; // 예시 미리보기: 연동된 모습
  if (emulator) return {};
  callable ||= Promise.all([getApp(), import(SDK + 'firebase-functions.js')])
    .then(([app, fx]) => fx.httpsCallable(fx.getFunctions(app, 'asia-northeast3'), 'businessHome', { timeout: 28000 }))
    .catch(err => { callable = null; throw err; });
  return (await (await callable)(action ? { action, ...extra } : {})).data;
}

const STATES = {
  ok: '연결됨', unlinked: 'API 미연동', approval: '권한 승인 필요', error: '일시적 오류', uncollected: '연결됨 · 집계 데이터 없음',
};
const RESULTS = {
  connected: 'YouTube 계정을 연결했습니다.',
  channel: '대상 채널이 아닙니다. 중고차파트너강대표 채널 소유자 계정으로 다시 승인해 주세요.',
  scope: '두 읽기 권한을 모두 승인해 주세요.',
  denied: 'YouTube 승인이 취소되었습니다.',
  expired: '승인 요청이 만료되었습니다. 다시 연결해 주세요.',
  error: 'YouTube 연결을 완료하지 못했습니다. 다시 시도해 주세요.',
};

export async function youtubeSettings(box, me, alive) {
  const url = new URL(location.href);
  const code = url.searchParams.get('youtube');
  const feedback = code === 'connected' ? '승인 결과를 확인하고 있습니다.' : Object.hasOwn(RESULTS, code) ? RESULTS[code] : '';
  if (code) {
    url.searchParams.delete('youtube');
    history.replaceState(history.state, '', url);
  }
  set(box, html`${bar('외부 서비스 연동', { back: '#/ops' })}<section class="pad ops">
    <h2 class="ops-h">YouTube</h2>
    <div class="card">
      <b>중고차파트너강대표</b><p class="muted small">@중고차파트너강대표</p>
      ${feedback ? html`<p class="note" data-feedback role="status">${feedback}</p>` : ''}
      <div data-status role="status"><p>연결 상태를 확인하고 있습니다.</p></div>
      ${me.owner && !demo && !emulator ? html`<button type="button" class="btn btn--main" data-connect>YouTube 계정 연결</button>` : ''}
      <p class="muted small">${me.owner ? '채널 소유자 Google 계정으로 읽기 권한을 승인합니다.' : '대표 관리자가 채널 소유자 승인을 시작할 수 있습니다.'}</p>
    </div>
  </section>`);

  const btn = $('[data-connect]', box);
  if (btn) btn.onclick = () => busy(btn, '승인 요청 중', async () => {
    try {
      const result = await businessHome('youtubeStart');
      if (result?.status !== 'ready') {
        toast(result?.status === 'busy' ? '승인 결과를 처리하고 있습니다. 잠시 후 다시 시도해 주세요.' : '서버에 OAuth 클라이언트 등록이 필요합니다.', 'bad');
        return;
      }
      const approval = new URL(result.url);
      if (approval.origin !== 'https://accounts.google.com' || approval.pathname !== '/o/oauth2/v2/auth') throw new Error('Unexpected OAuth endpoint');
      if (alive()) location.assign(approval);
    } catch {
      if (alive()) toast('승인 요청을 시작하지 못했습니다. 서버 연결과 관리자 권한을 확인해 주세요.', 'bad');
    }
  });
  const yt = await businessHome().then(r => r.youtube || { publicStatus: 'unlinked', privateStatus: 'approval' })
    .catch(() => ({ publicStatus: 'error', privateStatus: 'error' }));
  if (!alive()) return;
  set($('[data-status]', box), html`<p>공개 채널 데이터 · ${STATES[yt.publicStatus] || STATES.unlinked}</p>
    <p>채널 내부 통계 · ${STATES[yt.privateStatus] || STATES.approval}</p>`);
  if (code === 'connected') $('[data-feedback]', box).textContent = yt.connectedAt ? RESULTS.connected : '서버에서 승인 결과를 확인하지 못했습니다.';
  if (btn && (yt.connectedAt || ['ok', 'uncollected'].includes(yt.privateStatus))) btn.textContent = 'YouTube 권한 다시 승인';
}
