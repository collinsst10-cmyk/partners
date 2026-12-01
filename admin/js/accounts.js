// 관리자 계정과 권한 현황. 추가와 중지는 Firebase 콘솔에서만 가능하다
import { html, set } from '../../js/core/util.js';
import * as api from './api.js';
import { head, table, sec } from './kit.js';
export default async function (box, { label }) {
  const us = await api.listUsers(), me = api.currentUser();
  set(box, html`${head(label, '계정 추가, 권한 변경, 중지는 보안을 위해 Firebase 콘솔에서만 할 수 있습니다.')}
    ${sec('등록된 계정', table(['계정 UID', '이름', '권한', '상태'], us.map(u => [html`${u.id}${u.id === me.uid ? html` <span class="tag">나</span>` : ''}`, u.name || '-', u.role === 'admin' ? '관리자' : u.role || '-', u.active === true ? html`<span class="good">사용 중</span>` : html`<span class="muted">중지</span>`])))}
    ${sec('접근 권한', table(['자료', '고객', '관리자'], [['공개 차량, 공개 콘텐츠, 홈페이지 설정', '읽기', '읽기·쓰기'], ['비공개 차량과 사진, 차량번호 원본, 메모', '차단', '읽기·쓰기'], ['상담 접수', '접수가 켜진 동안 작성만', '읽기·쓰기'], ['접수 사진', '접수 직후 업로드만', '읽기·삭제'], ['이용 기록', '수집이 켜진 동안 작성만', '읽기'], ['매입가·손익·비용·시장·수요 자료', '차단', '읽기·쓰기'], ['관리자 계정', '차단', '읽기']]))}
    <p class="muted">이 권한은 화면이 아니라 서버의 보안 규칙에서 검사합니다.</p>`);
}
