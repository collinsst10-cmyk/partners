// 판매 문구·상담 지원. AI가 연결되지 않으면 등록된 차량 정보로 문구 틀을 채운다. 결과는 항상 관리자가 검토한 뒤 쓴다
import { $, $$, html, raw, set, man, km, num, copyText, toast, dateText } from '../../js/core/util.js';
import { HV, HW, AP, fullName, isListed, STAGES } from '../../js/core/model.js';
import * as api from './api.js';
import * as S from './suite.js';
import * as AI from './ai-service.js';
import { list, listLeads } from './data.js';
import { head, empty, table, sec, act, busy, confirmBox } from './kit.js';
import { opts } from './ui.js';
import { matchWant } from '../../js/core/calc.js';
import { detailText } from './customers.js';

const OUT = { detail: '차량 상세 소개', reason: '차량별 추천 이유', kakao: '카카오톡 상담 문구', youtube: '유튜브 영상 설명', sns: 'SNS 게시물', share: '차량 공유 메시지' };
const link = v => new URL(`../car/?id=${v.id}`, location.href.split('#')[0]).href;
// 확인된 정보만 문장에 넣는다. 미확인 항목은 쓰지 않는다
export function facts(v) {
  const f = [`${v.year}년식`, v.km != null && `주행거리 ${km(v.km)}`, v.extColor && `외장 ${v.extColor}`, v.intColor && `내장 ${v.intColor}`, v.drive && v.drive, v.ev.range > 0 && `완충 시 주행가능거리 ${v.ev.range}km`, v.ev.soh != null && `배터리 건강도 ${v.ev.soh}%${v.ev.sohDate ? ` (${v.ev.sohDate} 진단)` : ''}`, v.condition.accident.v !== 'unknown' && `사고 이력 ${HV[v.condition.accident.v]}`, v.tesla.hw !== 'unknown' && HW[v.tesla.hw], v.tesla.ap !== 'unknown' && AP[v.tesla.ap], v.ev.warranty && `보증 ${v.ev.warranty}`].filter(Boolean);
  const u = [v.ev.soh == null && '배터리 건강도', v.condition.accident.v === 'unknown' && '사고 이력', v.condition.flood.v === 'unknown' && '침수 이력', v.tesla.hw === 'unknown' && '하드웨어', v.tesla.ap === 'unknown' && '주행 보조 옵션'].filter(Boolean);
  return { f, u };
}
export function template(kind, v, why = '') {
  const { f } = facts(v), n = `${fullName(v)}`, opt = String(v.condition.options || '').split(/[\n,]+/).map(s => s.trim()).filter(Boolean);
  const flaw = v.condition.flaws ? `\n\n아쉬운 점도 말씀드립니다. ${v.condition.flaws}` : '';
  return { detail: `${v.year}년식 ${n}입니다.\n${f.slice(1).join(', ')}.${opt.length ? `\n주요 옵션은 ${opt.join(', ')}입니다.` : ''}${flaw}`, reason: why || `${f.slice(0, 4).join(', ')}인 차량입니다.`,
    kakao: `안녕하세요. 문의하신 ${n} (${v.stockNo}) 안내드립니다.\n\n판매 가격 ${man(v.price)}\n${f.join('\n')}\n\n자세한 사진과 상태는 아래에서 보실 수 있습니다.\n${link(v)}`, youtube: `${n} ${v.year}년식\n\n판매 가격 ${man(v.price)}\n${f.map(x => `- ${x}`).join('\n')}${opt.length ? `\n- 옵션: ${opt.join(', ')}` : ''}\n\n차량 상세와 상담: ${link(v)}\n\n영상 촬영 시점 기준이며 판매 상태와 가격은 링크에서 확인해 주세요.`,
    sns: `${n}\n${v.year}년식, ${km(v.km)}, ${man(v.price)}\n${f.slice(2, 6).join(' / ')}\n\n상담과 상세 사진은 프로필 링크에서 확인하세요.`, share: `${n} ${man(v.price)}\n${v.year}년식, ${km(v.km)}\n${link(v)}` }[kind];
}
const note = s => AI.ready(s) ? html`<p class="muted">AI 초안은 틀릴 수 있습니다. 검토하고 고친 뒤 사용하세요.</p>` : html`<p class="note">AI 서비스가 연결되지 않아 등록된 차량 정보로 문구 틀을 채웁니다. <a class="link" href="#/settings/ai">AI 서비스 설정</a></p>`;

export default async function (box, ctx) { return ({ copy: copyV, talk: talkV, settings: setV })[ctx.p.tab](box, ctx); }
async function copyV(box, { label }) {
  const s = await AI.settings(), vs = (await api.listVehicles()).filter(v => !v.isTest && !v.deletedAt && v.status !== 'sold' && v.model); let ac = null;
  set(box, html`${head(label, '차량 정보에 없는 옵션, 상태, 보증, 성능은 쓰지 않습니다.')}${note(s)}${vs.length ? sec('문구 만들기', html`<div class="grid"><label class="f"><span>차량</span><select id="v">${opts(Object.fromEntries(vs.map(v => [v.id, `${fullName(v)} (${v.stockNo})`])))}</select></label><label class="f"><span>용도</span><select id="k">${opts(OUT)}</select></label><label class="f"><span>강조할 점 (선택)</span><input id="why" maxlength="120"></label></div><div id="un"></div><div class="ph__btns" style="margin:10px 0"><button class="btn" type="button" id="tp">문구 틀 채우기</button>${AI.ready(s) ? html`<button class="btn btn--main" type="button" id="ai">AI 초안</button><button class="btn" type="button" id="stop" hidden>취소</button>` : ''}</div><label class="f"><span>초안 (직접 고칠 수 있습니다)</span><textarea id="draft" rows="12"></textarea></label><div class="ph__btns" style="margin-top:8px"><button class="btn btn--main" type="button" id="cp">복사</button></div>`) : empty('판매 전 차량이 없습니다')}`);
  if (!vs.length) return; const V = () => vs.find(v => v.id === $('#v', box).value), K = () => $('#k', box).value;
  const un = () => { const u = facts(V()).u; set($('#un', box), u.length ? html`<p class="muted">미확인이라 문구에서 뺀 항목: ${u.join(', ')}</p>` : ''); };
  $('#v', box).onchange = un; un(); $('#tp', box).onclick = () => { $('#draft', box).value = template(K(), V(), $('#why', box).value.trim()); };
  $('#cp', box).onclick = async () => toast(await copyText($('#draft', box).value) ? '복사했습니다' : '복사하지 못했습니다', 'good');
  const b = $('#ai', box); if (b) { $('#stop', box).onclick = () => ac?.abort(); b.onclick = () => busy(b, '작성 중', async () => { ac = new AbortController(); $('#stop', box).hidden = false; try { $('#draft', box).value = await AI.ask({ task: 'copy', signal: ac.signal, data: { kind: K(), name: fullName(V()), price: man(V().price), facts: facts(V()).f, options: V().condition.options, flaws: V().condition.flaws, emphasis: AI.scrub($('#why', box).value) } }); toast('초안을 만들었습니다. 사실과 맞는지 확인해 주세요', 'good'); } catch (e) { toast(e.name === 'AbortError' ? '취소했습니다' : e.message, 'bad'); } finally { $('#stop', box).hidden = true; } }); }
}
async function talkV(box, { label, q }) {
  const s = await AI.settings(), [C, vsAll] = await Promise.all([list('customers').catch(() => []), api.listVehicles()]), cars = vsAll.filter(v => isListed(v) && v.status === 'available' && !v.isTest), open = C.filter(c => !['delivered', 'closed'].includes(c.stage));
  set(box, html`${head(label, '실제 판매 가능한 차량만 추천합니다. 고객에게 자동으로 보내지 않습니다.')}${note(s)}${open.length ? sec('고객 선택', html`<label class="f"><span>고객</span><select id="c">${opts(Object.fromEntries(open.map(c => [c.id, `${c.name} (${STAGES[c.stage]})`])), q.get('c'))}</select></label><div id="r"></div>`) : empty('진행 중인 고객이 없습니다', '', html`<a class="btn" href="#/crm">고객 관리</a>`)}`);
  if (!open.length) return;
  const draw = () => {
    const c = open.find(x => x.id === $('#c', box).value), talk = (c.log || []).filter(l => l.kind === 'talk'), R = cars.map(v => ({ v, m: matchWant({ model: c.model, trim: c.trim, budget: c.budget, year: c.year }, v) })).filter(x => x.m).sort((a, b) => b.m.fit - a.m.fit).slice(0, 5), ask = [!c.budget && '예산', !c.purpose && '구매 목적', !c.timing && '구매 시기', !c.model && '희망 모델'].filter(Boolean);
    set($('#r', box), html`<h3>희망 조건 정리</h3><p>${[c.model, c.trim, c.budget && `예산 ${man(c.budget)}`, c.year && `${c.year}년 이후`, c.purpose, c.timing].filter(Boolean).join(', ') || '입력된 조건이 없습니다'}</p>${ask.length ? html`<p class="warn">다음 상담에서 확인할 내용: ${ask.join(', ')}</p>` : ''}
      <h3>상담 요약</h3>${talk.length ? html`<ul class="plain">${talk.slice(-5).map(t => html`<li>${new Date(t.at).toLocaleDateString('ko-KR')} ${t.method || ''}: ${t.text}</li>`)}</ul>` : html`<p class="muted">상담 기록이 없습니다.</p>`}
      <h3>추천할 수 있는 차량</h3>${R.length ? table(['차량', { t: '가격', n: 1 }, '맞는 점', '다른 점', '확인할 것'], R.map(x => [html`<a class="link" href="#/vehicles/${x.v.id}">${fullName(x.v)}</a>`, html`${man(x.v.price)}${c.budget && x.v.price > c.budget ? html`<small class="warn">예산 초과</small>` : ''}`, x.m.why.join(', ') || '-', x.m.miss.join(', ') || '-', facts(x.v).u.join(', ') || '-'])) : empty('조건에 맞는 판매 차량이 없습니다', '', html`<a class="btn" href="#/radar">매입 후보 보기</a>`)}${R.length ? html`<p style="margin-top:8px"><a class="btn btn--main" href="#/proposals?new=1&customer=${c.id}&v=${R.slice(0, 3).map(x => x.v.id).join(',')}">추천 페이지로 만들기</a></p>` : ''}
      <h3>후속 상담 문구</h3><textarea id="msg" rows="6">${`안녕하세요. PARTNERS입니다.\n지난번 말씀하신 ${[c.model, c.purpose].filter(Boolean).join(', ') || '차량'} 관련해 연락드렸습니다.${R.length ? `\n조건에 맞는 차량이 ${R.length}대 있어 안내드리고 싶습니다.` : '\n아직 조건에 꼭 맞는 차량은 없어 계속 확인하고 있습니다.'}\n편하신 시간에 말씀해 주세요.`}</textarea><div class="ph__btns" style="margin-top:8px"><button class="btn" type="button" id="mc">복사</button>${AI.ready(s) ? html`<button class="btn" type="button" id="ma">AI로 다듬기</button>` : ''}</div>`);
    $('#mc', box).onclick = async () => toast(await copyText($('#msg', box).value) ? '복사했습니다. 직접 보내 주세요' : '복사하지 못했습니다', 'good');
    const a = $('#ma', box); if (a) a.onclick = () => busy(a, '작성 중', async () => { try { $('#msg', box).value = await AI.ask({ task: 'talk', data: { draft: AI.scrub($('#msg', box).value), needs: { model: c.model || '', budget: c.budget != null ? String(c.budget) : '', purpose: c.purpose || '' }, notes: talk.slice(-3).map(t => AI.scrub(t.text)), cars: R.slice(0, 3).map(x => ({ name: fullName(x.v), price: man(x.v.price), facts: facts(x.v).f })) } }); } catch (e) { toast(e.message, 'bad'); } });
  };
  $('#c', box).onchange = draw; draw();
}
async function setV(box, { label }) {
  const [s, home] = await Promise.all([AI.settings(), api.getHome()]); let U = [], st = null, stErr = '';
  [U, st] = await Promise.all([AI.usage().catch(() => []), AI.status().catch(e => { stErr = e.message; return null; })]);
  const nv = v => String(v ?? '').trim() === '' ? null : +String(v).replace(/,/g, ''), on = v => v ? raw('checked') : '';
  const boss = api.currentUser()?.owner === true, lock = boss ? '' : raw('disabled'); // 예산은 대표만(규칙도 막는다)
  const bar = b => b ? `${b.dayCount} / ${b.dayLimit}회 · ${num(Math.round(b.monthWon + b.held))} / ${num(b.monthLimit)}원` : '-';
  const by = k => U.filter(u => (u.budget || 'admin') === k), won = L => num(Math.round(L.reduce((a, u) => a + (u.won || 0), 0)));
  const keyRow = st ? st.providers.map(p => [p.name + (p.verified ? '' : ' (실제 연결 미확인)'), p.hasKey ? html`<span class="good">등록됨</span>` : html`<span class="muted">없음</span>`]) : [];
  set(box, html`${head(label, 'API 키는 서버 비밀 저장소에만 보관합니다. 이 화면, 데이터베이스, 공개 코드에는 남지 않습니다.')}<div class="aiset">
    ${sec('상태', html`<p>${AI.ready(s) ? html`<span class="good">사용 설정됨</span>` : html`<span class="muted">미연동. 문구 틀 기능은 그대로 쓸 수 있습니다.</span>`}${st?.test ? html` <span class="warn">테스트 서버(모의 응답)</span>` : ''}</p>${stErr ? html`<p class="warn">AI 서버 함수에 연결하지 못했습니다: ${stErr}</p>` : ''}
      ${st ? table(['예산', '오늘 · 이번 달(예약 포함)', { t: '기록 비용', n: 1 }], [['관리자', bar(st.admin), `${won(by('admin'))}원`], ['고객', bar(st.customer), `${won(by('customer'))}원`]]) : ''}
      ${fxLine(s, st)}
      <p class="muted">이번 달 요청 ${U.length}회, 오류 ${U.filter(u => u.err).length}회. 한도를 넘으면 AI 없이 기존 기능으로 동작합니다.</p>`)}
    ${sec('연결과 단가', html`<form id="f" class="aiform"><div class="aicol"><h3>연결·모델·단가</h3>
      <label class="sw f--w"><input type="checkbox" name="enabled" ${on(s.enabled)}><i></i><span>AI 사용</span></label>
      <label class="f"><span>공급자</span><select name="provider">${opts({ claude: 'Claude (Anthropic)', openai: 'OpenAI' }, s.provider)}</select></label>
      <label class="f"><span>기본 모델 (관리자 작업)</span><select name="model">${opts(mlist(s.model), s.model || 'claude-sonnet-5-5')}</select></label>
      <label class="f"><span>콘텐츠 기획 모델 (CONTENT STUDIO 아이디어·제작 계획)</span><select name="csModel">${opts({ '': '기본 모델과 같게', ...Object.fromEntries(Object.entries(AI.MODELS).map(([k, v]) => [k, `${v[2]} (${k})`])) }, s.csModel || '')}</select></label>
      <label class="f"><span>추론 강도 (선택)</span><select name="effort">${opts({ '': '보내지 않음', minimal: 'minimal', low: 'low', medium: 'medium', high: 'high' }, s.effort)}</select></label>
      <label class="f"><span>입력 단가</span><span class="unit"><input name="priceIn" inputmode="decimal" value="${s.priceIn ?? ''}"><i>USD / 100만 토큰</i></span></label>
      <label class="f"><span>출력 단가</span><span class="unit"><input name="priceOut" inputmode="decimal" value="${s.priceOut ?? ''}"><i>USD / 100만 토큰</i></span></label>
      </div><div class="aicol"><h3>환율</h3>
      <label class="sw f--w"><input type="checkbox" name="fxAuto" ${on(s.fxAuto)}><i></i><span>환율 자동 (매일 공개 환율)</span></label>
      <label class="f"><span>${s.fxAuto ? '환율 (자동을 못 받을 때)' : '환율'}</span><span class="unit"><input name="usdKrw" inputmode="decimal" value="${s.usdKrw ?? ''}"><i>원 / USD</i></span></label>
      <h3 class="f--w">관리자 예산</h3>
      <label class="f"><span>하루 요청</span><span class="unit"><input name="aDay" inputmode="numeric" ${lock} value="${s.admin.day}"><i>회</i></span></label>
      <label class="f"><span>월 비용</span><span class="unit"><input name="aMonth" inputmode="numeric" ${lock} value="${s.admin.monthWon}"><i>원</i></span></label>
      <label class="f"><span>관리자 1명 하루</span><span class="unit"><input name="aUser" inputmode="numeric" ${lock} value="${s.admin.userDay}"><i>회</i></span></label>
      </div><div class="aicol"><h3 class="f--w">고객 예산 (로그인 없는 고객)</h3>
      <label class="sw f--w"><input type="checkbox" name="cOn" ${on(s.customer.enabled)} ${lock}><i></i><span>고객 화면 AI 사용</span></label>
      <label class="f"><span>고객용 모델</span><select name="cModel">${opts({ '': '기본 모델과 같게', ...mlist(s.customer.model) }, s.customer.model || 'claude-haiku-5-5')}</select></label>
      <label class="f"><span>하루 전체 요청</span><span class="unit"><input name="cDay" inputmode="numeric" ${lock} value="${s.customer.day}"><i>회</i></span></label>
      <label class="f"><span>월 비용</span><span class="unit"><input name="cMonth" inputmode="numeric" ${lock} value="${s.customer.monthWon}"><i>원</i></span></label>
      <label class="f"><span>방문 1회 하루</span><span class="unit"><input name="cSes" inputmode="numeric" ${lock} value="${s.customer.sessionDay}"><i>회</i></span></label>
      </div><div class="f--w aiform__opts">
      <label class="sw f--w"><input type="checkbox" name="cApp" ${on(s.customer.appCheck)}><i></i><span>App Check 확인된 요청만 받기 (App Check 설정 후 켜기)</span></label>
      <label class="sw f--w"><input type="checkbox" name="cAsk" ${on(home.askLive === true)} ${lock}><i></i><span>ASK PARTNERS 자유 질문 받기 (고객 화면 AI가 켜져 있을 때만. 끄면 직접 질문은 대표에게 상담으로 갑니다)</span></label>
<div class="f--w aiform__end"><button class="btn btn--main">저장</button><p class="muted">목록의 Claude 모델(Haiku 5.5 $0.10/$0.50, Sonnet 5.5 $2/$10, Opus 5.5 $4/$20, 100만 토큰당)은 공식 단가를 서버가 자동으로 쓰므로 단가 칸을 비워 둬도 됩니다. 환율은 자동을 켜면 서버가 매일 받아 오고, 끄면 직접 넣습니다. 다른 모델은 단가와 환율을 공급자 가격표에서 확인한 값으로 넣습니다. 비어 있으면 AI를 부르지 않습니다. 서버는 요청마다 이 값으로 최대 비용을 먼저 예약하고, 응답 뒤 실제 비용으로 정산합니다.</p></div></form>
      <p class="muted">${boss ? '예산 금액은 대표가 정합니다. 지금 값이 임시값이면 확정값으로 바꿔 주세요.' : '예산(한도·월 비용·고객 AI 사용)은 대표 계정만 바꿀 수 있습니다. 개발자는 연결·모델·단가만 바꿉니다.'}</p>`)}
    ${sec('API 키', html`${st ? table(['공급자', '키'], keyRow) : html`<p class="muted">서버 함수에 연결된 뒤 확인할 수 있습니다.</p>`}
      <form id="k" class="grid" autocomplete="off"><label class="f"><span>공급자</span><select name="p">${opts({ claude: 'Claude (Anthropic)', openai: 'OpenAI' }, s.provider)}</select></label><label class="f f--w"><span>새 API 키</span><input name="key" type="password" autocomplete="new-password" spellcheck="false" placeholder="등록하면 서버 비밀 저장소로만 보냅니다"></label>
      <div class="ph__btns f--w"><button class="btn btn--main">키 등록·교체</button><button class="btn" type="button" id="kd">키 삭제</button><button class="btn" type="button" id="kt">연결 확인</button></div></form>
      <p class="muted">키를 바꾸면 이전 키는 서버에서 폐기됩니다. 키를 대화, 메일, 문서에 남기지 마세요. 연결 확인은 아주 짧은 요청 1회를 관리자 예산에서 씁니다.</p>`)}</div>`);
  $('#f', box).onsubmit = async e => {
    e.preventDefault(); const f = e.target, x = { enabled: f.enabled.checked, provider: f.provider.value, model: f.model.value.trim(), effort: f.effort.value, csModel: f.csModel.value, priceIn: nv(f.priceIn.value), priceOut: nv(f.priceOut.value), usdKrw: nv(f.usdKrw.value), fxAuto: f.fxAuto.checked,
      admin: { day: nv(f.aDay.value) ?? 0, monthWon: nv(f.aMonth.value) ?? 0, userDay: nv(f.aUser.value) ?? 0 }, customer: { enabled: f.cOn.checked, model: f.cModel.value.trim(), day: nv(f.cDay.value) ?? 0, monthWon: nv(f.cMonth.value) ?? 0, sessionDay: nv(f.cSes.value) ?? 0, appCheck: f.cApp.checked } };
    if (!boss) { x.admin = s.admin; x.customer = { ...s.customer, model: x.customer.model, appCheck: x.customer.appCheck }; for (const k of ['dailyLimit', 'monthlyWon']) if (s[k] != null) x[k] = s[k]; }
    const nums = [x.priceIn, x.priceOut, x.usdKrw, ...Object.values(x.admin), x.customer.day, x.customer.monthWon, x.customer.sessionDay];
    if (nums.some(v => v != null && !(Number.isFinite(v) && v >= 0))) return toast('숫자를 확인해 주세요', 'bad');
    if (/sk-|key|token/i.test(x.model + x.customer.model)) return toast('모델 이름 칸에 키를 넣지 마세요', 'bad');
    if (x.enabled && !AI.ready(x)) return toast('AI를 켜려면 모델 이름과 환율(자동 또는 직접)을 입력해 주세요(목록에 없는 모델은 단가도)', 'bad');
    if (x.enabled && !s.enabled && !await confirmBox('AI 사용 시작', '요청마다 비용이 생깁니다. 예산 한도를 확인했나요?', '시작')) return;
    if (x.customer.enabled && !s.customer.enabled && !await confirmBox('고객 화면 AI 사용', '로그인하지 않은 고객도 정해진 횟수 안에서 AI 설명을 받습니다. 고객 예산을 확인했나요?', '켜기')) return;
    const ask = boss ? x.customer.enabled && f.cAsk.checked : home.askLive === true && x.customer.enabled;
    if (await act(async () => { await S.write(['appSettings', 'ai'], x); if (ask !== (home.askLive === true)) await api.patchHome({ askLive: ask }); }, '저장했습니다')) dispatchEvent(new HashChangeEvent('hashchange'));
  };
  $('#k', box).onsubmit = async e => { e.preventDefault(); const f = e.target, k = f.key.value.trim(); if (!k) return toast('키를 입력해 주세요', 'bad'); const ok = await act(() => AI.setKey(f.p.value, k), '키를 등록했습니다'); f.key.value = ''; if (ok) dispatchEvent(new HashChangeEvent('hashchange')); };
  $('#kd', box).onclick = async () => { const p = $('#k', box).p.value; if (await confirmBox('키 삭제', '서버에 보관한 키를 폐기합니다. AI는 문구 틀로만 동작합니다.', '삭제', true) && await act(() => AI.removeKey(p), '키를 삭제했습니다')) dispatchEvent(new HashChangeEvent('hashchange')); };
  $('#kt', box).onclick = () => busy($('#kt', box), '확인 중', async () => { try { const r = await AI.test(); toast(`연결되었습니다. 비용 ${r.cost ?? 0}원`, 'good'); } catch (e) { toast(e.message, 'bad'); } });
}
// 모델 고르기: 목록 + 저장된 목록 밖 모델
function mlist(cur) { const m = Object.fromEntries(Object.entries(AI.MODELS).map(([k, v]) => [k, `${v[2]} (${k})`])); if (cur && !m[cur]) m[cur] = cur; return m; }
// 환율 표시: 자동 값의 기준일, 3일 넘게 지났거나 못 받았으면 경고
function fxLine(s, st) {
  if (st && s.fxAuto && !st.settings?.fxAuto) return html`<p class="muted">저장하면 매일 공개 환율을 자동으로 씁니다.</p>`;
  if (!st || !s.fxAuto) return s.usdKrw ? html`<p class="muted">환율 ${num(s.usdKrw)}원 (직접 입력)</p>` : '';
  const x = st.fx, d = x && new Date(x.src).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });
  if (!x) return html`<p class="warn">자동 환율을 받지 못했습니다. ${s.usdKrw ? `직접 넣은 ${num(s.usdKrw)}원을 씁니다.` : '환율을 직접 넣어 주세요.'}</p>`;
  return html`<p class="${x.old ? 'warn' : 'muted'}">환율 ${num(Math.round(x.rate * 10) / 10)}원 (자동, ${d} 기준${x.old ? ' · 오래된 값입니다. 공개 환율 갱신이 멈췄을 수 있습니다' : ''}) · <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a></p>`;
}
