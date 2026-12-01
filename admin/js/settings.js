import { $, html, set, toast } from '../../js/core/util.js';
import * as api from './api.js';
import { SAMPLES } from './samples.js';
import { busy, confirmBox } from './ui.js';

export default async function (box) {
  const u = api.currentUser(), tests = (await api.listVehicles()).filter(v => v.isTest);
  set(box, html`<div class="ph"><h1>환경 설정</h1></div>
    <h3>계정</h3><p>${u.email}</p><p class="muted">관리자 추가와 중지는 Firebase 콘솔에서만 할 수 있습니다.</p><button class="btn" type="button" id="pw">비밀번호 재설정 메일 받기</button>
    <h3>데이터 백업</h3><p class="muted">차량, 관리자 메모, 추천, 딜러, 홈페이지 설정을 파일로 내려받습니다. 사진 파일은 포함되지 않습니다. 차량번호와 메모가 들어 있으니 안전하게 보관하세요.</p><button class="btn" type="button" id="bk">백업 파일 내려받기</button>
    <h3>테스트 차량</h3><p class="muted">기능 확인용 가상 차량입니다. 서버 규칙으로 공개가 차단되어 고객 화면에는 나오지 않습니다. 현재 ${tests.length}대.</p><div class="ph__btns"><button class="btn" type="button" id="add">테스트 차량 ${SAMPLES.length}대 넣기</button>${tests.length ? html`<button class="btn btn--bad" type="button" id="del">테스트 차량 모두 삭제</button>` : ''}</div>`);
  const run = (id, label, fn) => { const b = $(id, box); if (b) b.onclick = () => busy(b, label, async () => { try { await fn(); } catch (e) { console.error(e); toast(api.errText(e), 'bad'); } }); };
  const reload = () => dispatchEvent(new HashChangeEvent('hashchange'));
  run('#pw', '요청 중', async () => { await api.resetPassword(u.email); toast('재설정 메일을 요청했습니다', 'good'); });
  run('#bk', '준비 중', async () => { const b = new Blob([JSON.stringify(await api.backup(), null, 1)], { type: 'application/json' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = `partners-backup-${new Date().toISOString().slice(0, 10)}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); });
  run('#add', '넣는 중', async () => { await api.addSamples(SAMPLES); toast('테스트 차량을 넣었습니다', 'good'); reload(); });
  run('#del', '삭제 중', async () => { if (!await confirmBox('테스트 차량 삭제', `테스트 차량 ${tests.length}대를 영구 삭제합니다.`, '삭제', true)) return; for (const v of tests) { if (!v.deletedAt) await api.trash(v.id); await api.destroy(v.id); } toast('삭제했습니다', 'good'); reload(); });
}
