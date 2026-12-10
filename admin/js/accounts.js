// 관리자 계정과 권한. 대표(users.owner == true)는 Firebase 콘솔에서만 지정하고, owner가 없는 관리자는 개발자다.
// 대표는 이 화면에서 개발자를 추가·중지·다시 사용할 수 있다. 실제 검사는 firestore.rules 가 한다
import { $, html, set, toast } from '../../js/core/util.js';
import { fs } from '../../js/core/firebase.js';
import * as api from './api.js';
import { head, table, sec, act, confirmBox } from './kit.js';
export const roleName = u => u?.owner === true ? '대표' : u?.role === 'admin' ? '개발자' : u?.role || '-';
const save = async (uid, data, isNew) => { const f = await fs(); const d = f.doc(f.db, 'users', uid); await (isNew ? f.setDoc(d, data) : f.updateDoc(d, data)); };
export default async function render(box, ctx) {
  const us = await api.listUsers(), me = api.currentUser(), boss = me?.owner === true, redo = () => render(box, ctx);
  const btn = u => !boss || u.owner === true || u.id === me.uid ? '' : html`<button class="btn" type="button" data-uid="${u.id}" data-on="${u.active === true ? '0' : '1'}">${u.active === true ? '중지' : '다시 사용'}</button>`;
  set(box, html`${head(ctx.label, boss ? '대표는 개발자 계정을 추가하고 중지할 수 있습니다. 대표 지정은 보안을 위해 Firebase 콘솔에서만 합니다.' : '계정 추가와 중지는 대표 계정만 할 수 있습니다.')}
    ${sec('등록된 계정', table(['계정 UID', '이름', '권한', '상태', ''], us.map(u => [html`${u.id}${u.id === me.uid ? html` <span class="tag">나</span>` : ''}`, u.name || '-', roleName(u.id === me.uid ? { ...u, owner: me.owner } : u), u.active === true ? html`<span class="good">사용 중</span>` : html`<span class="muted">중지</span>`, btn(u)])))}
    ${boss ? sec('개발자 추가', html`<form id="add" class="grid" autocomplete="off"><label class="f"><span>계정 UID</span><input name="uid" required pattern="[A-Za-z0-9]{10,40}" spellcheck="false"></label><label class="f"><span>이름</span><input name="name" maxlength="20"></label><div class="f--w"><button class="btn btn--main">개발자로 추가</button></div></form>
      <p class="muted">추가할 사람이 관리자 화면에 먼저 로그인하면 '관리자 권한이 없습니다' 화면에 UID가 보입니다. 그 UID를 여기에 넣습니다. 로그인 계정 자체는 Firebase 콘솔 Authentication에서 만듭니다.</p>`) : ''}
    ${sec('역할별 권한', table(['구분', '대표', '개발자'], [['차량·고객·분석 등 업무 화면', '읽기·쓰기', '읽기·쓰기'], ['판매 실적·매출·손익 합계(매출 및 손익 메뉴, HOME 실적)', '보기', '숨김'], ['대표와 상담하기(채팅), 지금 상담 가능 스위치', '읽기·쓰기', '차단'], ['AI 예산(관리자·고객 한도와 월 비용), 할부 금리 기본값', '변경', '보기만'], ['AI 공급자·모델·API 키, 데이터 연동, 시스템 설정', '변경', '변경'], ['계정 추가·중지', '가능(대표 지정은 콘솔)', '차단']]))}
    <p class="muted">이 권한은 화면이 아니라 서버의 보안 규칙에서 검사합니다. 고객은 공개 차량·콘텐츠만 읽고, 접수·상담은 정해진 항목만 작성할 수 있습니다.</p>`);
  box.querySelectorAll('[data-uid]').forEach(b => b.onclick = async () => {
    const on = b.dataset.on === '1';
    if (!on && !await confirmBox('개발자 계정 중지', '이 계정은 바로 관리자 화면과 자료에 접근할 수 없게 됩니다. 다시 사용으로 되돌릴 수 있습니다.', '중지', true)) return;
    if (await act(() => save(b.dataset.uid, { active: on }), on ? '다시 사용합니다' : '중지했습니다')) redo();
  });
  const f = $('#add', box);
  if (f) f.onsubmit = async e => {
    e.preventDefault(); const uid = f.uid.value.trim();
    if (us.some(u => u.id === uid)) return toast('이미 등록된 계정입니다', 'bad');
    if (await act(() => save(uid, { role: 'admin', active: true, ...(f.name.value.trim() ? { name: f.name.value.trim() } : {}) }, true), '개발자로 추가했습니다')) redo();
  };
}
