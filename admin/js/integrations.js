// 데이터 연동 설정: 실제로 연결된 것만 연결됨으로 표시한다
import { html, set, raw, $ } from '../../js/core/util.js';
import { CONSENT } from '../../js/core/model.js';
import * as api from './api.js';
import { list, listEvents } from './data.js';
import { head, table, sec, act, confirmBox, empty } from './kit.js';
export default async function (box, { label }) {
  const home = await api.getHome(); let ready = true, ev = []; try { await list('leads'); ev = await listEvents(1); } catch { ready = false; }
  const sw = (k, l) => html`<label class="sw"><input type="checkbox" data-k="${k}" ${home[k] === true ? raw('checked') : ''} ${ready ? '' : raw('disabled')}><i></i><span>${l}</span></label>`;
  set(box, html`${head(label, '')}${ready ? '' : html`<p class="note">새 보안 규칙이 서버에 배포되지 않아 켤 수 없습니다. SETUP.md의 규칙 배포 순서를 확인해 주세요.</p>`}
    ${sec('고객 온라인 접수', html`${sw('formsOpen', '상담·판매·방문·희망 매물 접수 받기')}<p class="muted">끄면 고객 화면에는 전화와 카카오톡만 나오고, 서버도 접수를 거부합니다.</p><dl class="lead-d"><dt>수집 항목</dt><dd>${CONSENT.items}</dd><dt>이용 목적</dt><dd>${CONSENT.purpose}</dd><dt>보유 기간</dt><dd>${CONSENT.keep}</dd></dl>`)}
    ${sec('이용 통계', html`${sw('analytics', '유입 경로, 차량 조회, 검색 조건, 버튼 클릭 기록')}<p class="muted">이름이나 연락처는 기록하지 않으며, 방문마다 새로 만드는 임시 번호로만 구분합니다. 최근 하루 기록 ${ev.length}건.</p>`)}
    ${sec('외부 연동', table(['서비스', '상태', '필요한 것'], [['Firebase (데이터·사진·로그인)', html`<span class="good">연결됨</span>`, '-'], ['유튜브 영상 링크·UTM 유입', html`<span class="good">사용 가능</span>`, '영상 설명란에 UTM 링크 입력'], ['YouTube·Instagram 채널', html`<a class="link" href="#/cs/channels">상태 확인</a>`, '채널 연결 화면에서 채널 소유자가 로그인하고 승인'], ['외부 중고차 플랫폼 시세', html`<a class="link" href="#/market/api">상태 확인</a>`, 'API 연동 관리에서 키 등록과 이용 조건 확인'], ['카카오 알림톡·문자 발송', '업무앱에서 확인', '업무앱 운영관리 › 고객 문자·알림톡에서 발송 키와 템플릿 등록']]))}`);
  box.addEventListener('change', async e => {
    const k = e.target.dataset.k; if (!k) return; const on = e.target.checked;
    const ask = k === 'formsOpen' ? ['온라인 접수 시작', '고객의 이름과 연락처를 수집합니다. 개인정보 수집 항목과 보유 기간을 확인했고, 개인정보 처리방침을 준비했을 때 켜 주세요.'] : ['이용 통계 수집 시작', '고객 화면의 이용 기록을 저장합니다. 개인정보 처리방침에 이용 기록 수집을 안내했을 때 켜 주세요.'];
    if (on && !await confirmBox(ask[0], ask[1], '시작')) { e.target.checked = false; return; }
    if (!await act(() => api.patchHome({ [k]: on }), on ? '시작했습니다' : '중지했습니다')) e.target.checked = !on;
  });
}
