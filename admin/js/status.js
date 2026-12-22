// 시스템 상태와 개인정보 관리. 실제로 확인한 것만 작동으로 표시한다
import { $, html, raw, set, toMs, dateText, toast } from '../../js/core/util.js';
import { CONSENT, isListed } from '../../js/core/model.js';
import { emulator } from '../../js/core/firebase.js';
import * as api from './api.js';
import * as S from './suite.js';
import * as AI from './ai-service.js';
import { list, listLeads, remove, removeLead, dayOf } from './data.js';
import { head, table, sec, act, confirmBox, empty, busy } from './kit.js';

const OK = ['ok', '작동'], SET = ['set', '설정 필요'], NO = ['no', '미연동'], CHK = ['chk', '검수 필요'];
export default async function (box, ctx) { return ctx.p.tab === 'privacy' ? privacy(box, ctx) : status(box, ctx); }
async function status(box, { label }) {
  const t = async fn => { try { return await fn(); } catch (e) { console.warn(e); return null; } };
  const [vs, d, h, b, ai, pr, cu] = await Promise.all([t(api.listVehicles), t(api.getDealer), t(api.getHome), t(S.getBooking), t(AI.settings), t(S.listProposals), t(() => list('customers'))]);
  const live = vs?.filter(isListed) || [], st = await t(async () => { const v = vs.find(x => x.cover); if (!v) return 'none'; await api.coverUrl(v); return 'ok'; });
  const R = [['관리자 인증', OK, '로그인한 계정으로 이 화면을 열었습니다'], ['데이터베이스', vs ? OK : CHK, vs ? `차량 ${vs.filter(v => !v.deletedAt).length}대 조회` : '조회 실패'], ['보안 규칙', pr && cu ? OK : SET, pr && cu ? '새 자료를 조회했습니다' : '서버에 새 규칙을 배포해야 합니다'], ['사진 저장소', st === 'ok' ? OK : st === 'none' ? CHK : SET, st === 'ok' ? '사진을 조회했습니다' : st === 'none' ? '등록한 사진이 없어 확인 전' : '사진 조회 실패. 저장소 규칙을 확인해 주세요'],
    ['딜러 연락처', d?.phone || d?.kakao ? OK : SET, [d?.phone && '전화', d?.kakao && '카카오톡'].filter(Boolean).join(', ') || '전화나 카카오톡 링크가 없습니다'], ['판매자 법정 정보', d?.company && d?.companyAddress && d?.companyPhone && d?.employeeNo ? OK : SET, '매매상사, 주소, 전화, 종사원증 번호'], ['공개 판매 차량', live.length ? OK : SET, `${live.length}대`], ['고객 문의 접수', h?.formsOpen ? OK : SET, h?.formsOpen ? '온라인 접수를 받고 있습니다' : '꺼져 있습니다. 전화와 카카오톡만 안내합니다'], ['예약 관리', b?.on ? OK : SET, b?.on ? `${b.from}~${b.to}` : '운영 시간을 정하고 켜야 합니다'], ['공유 링크', CHK, '휴대폰에서 실제 링크를 열어 확인해 주세요'], ['카카오톡 상담 연결', d?.kakao ? CHK : SET, d?.kakao ? '실제 채팅 연결을 확인해 주세요' : '상담 링크가 없습니다'], ['차량별 카카오톡 미리보기', CHK, '차량 공유 버튼의 링크로 보내면 그 차량의 사진과 이름이 보입니다. 실제 채팅방에서 확인해 주세요'], ['외부 시세 데이터', CHK, html`시장 분석의 <a class="link" href="#/market/api">API 연동 관리</a>에서 연결 상태를 확인해 주세요`], ['헤이딜러 연동', NO, '공식 허가와 이용 범위 확인이 필요합니다'], ['AI 서비스', ai && AI.ready(ai) ? CHK : NO, ai && AI.ready(ai) ? '서버 함수로 사용하도록 설정되어 있습니다' : '문구 틀 기능만 사용합니다'], ['이용 통계', h?.analytics ? OK : SET, h?.analytics ? '수집 중' : '꺼져 있습니다'], ['업무 자동화', CHK, 'HOME 요약(30분마다)·테슬라 소식(매일)·수요 조사(매달)를 서버가 정해진 시간에 실행합니다'], ['검색 노출', CHK, '고객 화면은 검색을 허용합니다. 네이버·구글 등록 여부는 각 검색 도구에서 확인해 주세요']];
  set(box, html`${head(label, emulator ? '테스트 서버 기준입니다.' : '지금 확인한 결과입니다.')}<div class="sec">${table(['항목', '상태', '설명'], R.map(([n, s, x]) => [html`<b>${n}</b>`, html`<span class="ss ss--${s[0]}">${s[1]}</span>`, x]))}</div>`);
}
async function privacy(box, { label, alive }) {
  const load = async () => Promise.all([listLeads(), list('customers').catch(() => [])]); let [L, C] = await load();
  const draw = () => {
    const y = Date.now() - 365 * 864e5, oldL = L.filter(l => ['done', 'lost'].includes(l.status) && (toMs(l.updatedAt) || toMs(l.createdAt)) < y), oldC = C.filter(c => ['delivered', 'closed'].includes(c.stage) && toMs(c.updatedAt) < y);
    set(box, html`${head(label, '보유 기간은 동의서와 같은 상담 종료 후 1년입니다.')}
      ${sec('보유 현황', table(['자료', { t: '건수', n: 1 }, { t: '보유 기간 지남', n: 1 }, ''], [['상담·예약 접수', L.length, oldL.length, oldL.length ? html`<button class="btn btn--bad" type="button" data-x="lead">기간 지난 접수 삭제</button>` : ''], ['고객 관리', C.length, oldC.length, oldC.length ? html`<button class="btn btn--bad" type="button" data-x="cust">기간 지난 고객 삭제</button>` : '']]))}
      ${sec('고객 요청 처리', html`<p class="muted">고객이 열람이나 삭제를 요청하면 연락처로 찾아 처리합니다.</p><form id="pf" class="tools"><input name="p" inputmode="tel" placeholder="연락처" aria-label="연락처" style="max-width:220px"><button class="btn">찾기</button></form><div id="pr"></div>`)}
      ${sec('동의 내용', html`<dl class="lead-d"><dt>버전</dt><dd>${CONSENT.ver}</dd><dt>수집 항목</dt><dd>${CONSENT.items}</dd><dt>이용 목적</dt><dd>${CONSENT.purpose}</dd><dt>보유 기간</dt><dd>${CONSENT.keep}</dd></dl><p class="note">개인정보 처리방침과 이용약관은 사업자 정보를 넣어 검토한 뒤 공개해야 합니다.</p>`)}`);
    $('#pf', box).onsubmit = e => { e.preventDefault(); const p = e.target.p.value.replace(/\D/g, ''); if (p.length < 9) return toast('연락처를 확인해 주세요', 'bad'); const l = L.filter(x => x.phone === p), c = C.filter(x => x.phone === p); set($('#pr', box), l.length || c.length ? html`<p>접수 ${l.length}건, 고객 정보 ${c.length}건</p><button class="btn btn--bad" type="button" id="pd">모두 영구 삭제</button>` : html`<p class="muted">해당하는 자료가 없습니다.</p>`); const b = $('#pd', box); if (b) b.onclick = async () => { if (await confirmBox('개인정보 영구 삭제', `접수 ${l.length}건과 고객 정보 ${c.length}건, 첨부 사진을 되돌릴 수 없게 지웁니다.`, '영구 삭제', true) && await act(async () => { for (const x of l) await removeLead(x.id, +(x.detail?.photos || 0)); for (const x of c) await remove('customers', x.id); await S.audit('privacy-delete', `고객 요청 삭제: 접수 ${l.length}건, 고객 ${c.length}건`); }, '삭제했습니다')) { [L, C] = await load(); if (alive()) draw(); } }; };
    box.onclick = async e => { const k = e.target.closest('[data-x]')?.dataset.x; if (!k) return; const A = k === 'lead' ? oldL : oldC; if (await confirmBox('보유 기간이 지난 자료 삭제', `${A.length}건을 영구 삭제합니다. 되돌릴 수 없습니다.`, '영구 삭제', true) && await act(async () => { for (const x of A) k === 'lead' ? await removeLead(x.id, +(x.detail?.photos || 0)) : await remove('customers', x.id); await S.audit('retention-delete', `${k === 'lead' ? '접수' : '고객'} ${A.length}건`); }, '삭제했습니다')) { [L, C] = await load(); if (alive()) draw(); } };
  };
  draw();
}
