// 보안 규칙 테스트. 실행: tests/README.md 참고
import { initializeTestEnvironment, assertSucceeds as ok, assertFails as no } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs, writeBatch, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getBytes, deleteObject, listAll } from 'firebase/storage';
import assert from 'node:assert';
const R = process.env.ROOT;
const env = await initializeTestEnvironment({ projectId: 'demo-partners',
  firestore: { rules: readFileSync(R + '/firestore.rules', 'utf8'), host: '127.0.0.1', port: +(process.env.FS_PORT || 8080) },
  storage: { rules: readFileSync(R + '/storage.rules', 'utf8'), host: '127.0.0.1', port: +(process.env.ST_PORT || 9199) } });
await env.clearFirestore(); await env.withSecurityRulesDisabled(c => deleteObject(ref(c.storage(), 'leads/wsell/0.jpg')).catch(() => 0));
const V = (o = {}) => ({ stockNo: 'T', isTest: false, stage: 'complete', model: 'Model 3', trim: 'RWD', year: 2023, km: 100, price: 3000,
  status: 'available', published: false, deletedAt: null, rev: 1, cover: { mid: 'a', actual: true },
  legal: { plate: '테스트', lien: 'none', presentationNo: '1', inspectionNo: '1', inspectionUrl: '', saleType: 'direct' }, ...o });
const img = new Uint8Array([255, 216, 255, 224]);
await env.withSecurityRulesDisabled(async c => {
  const d = c.firestore();
  await setDoc(doc(d, 'users/adm'), { role: 'admin', active: true });
  await setDoc(doc(d, 'users/off'), { role: 'admin', active: false });
  await setDoc(doc(d, 'users/cust'), { role: 'customer', active: true });
  await setDoc(doc(d, 'dealerProfiles/main'), { phone: '1', kakao: '', name: 'n', employeeNo: '1', company: 'c', companyAddress: 'a', companyPhone: '2' });
  await setDoc(doc(d, 'vehicles/pub'), V({ published: true }));
  await setDoc(doc(d, 'vehicles/hid'), V());
  for (const v of ['pub', 'hid']) {
    await setDoc(doc(d, `vehicles/${v}/private/data`), { memo: 's' });
    await setDoc(doc(d, `vehicles/${v}/vehicleMedia/a`), { order: 0 });
    await uploadBytes(ref(c.storage(), `vehicles/${v}/a_s.jpg`), img, { contentType: 'image/jpeg' });
  }
});
const anon = env.unauthenticatedContext(), adm = env.authenticatedContext('adm');
const A = anon.firestore(), D = adm.firestore();
// 임시 개발 기간(firestore.rules devFull() == true): 대표가 아닌 관리자도 대표 권한. 그 동안 '개발자 차단' 항목은 허용으로 확인한다
const DEV_FULL = /function devOn\(\) \{ return true; \}/.test(readFileSync(R + '/firestore.rules', 'utf8')), devNo = p => DEV_FULL ? ok(p) : no(p);
let n = 0; const t = async (name, p) => { try { await p; n++; console.log('  통과', name); } catch (e) { console.log('  실패', name, e.message); process.exitCode = 1; } };

for (const [who, c] of [['비로그인', anon], ['일반 계정', env.authenticatedContext('cust')], ['가입만 한 계정', env.authenticatedContext('nobody')], ['중지된 관리자', env.authenticatedContext('off')]]) {
  const F = c.firestore(), S = c.storage();
  await t(`${who}: 공개 차량 조회`, ok(getDoc(doc(F, 'vehicles/pub'))));
  await t(`${who}: 공개 목록 조회`, ok(getDocs(query(collection(F, 'vehicles'), where('published', '==', true), where('status', 'in', ['available', 'contract'])))));
  await t(`${who}: 비공개 차량 차단`, no(getDoc(doc(F, 'vehicles/hid'))));
  await t(`${who}: 없는 차량 차단`, no(getDoc(doc(F, 'vehicles/none'))));
  await t(`${who}: 전체 목록 차단`, no(getDocs(collection(F, 'vehicles'))));
  await t(`${who}: 공개 차량의 관리자 메모 차단`, no(getDoc(doc(F, 'vehicles/pub/private/data'))));
  await t(`${who}: 비공개 사진 정보 차단`, no(getDocs(collection(F, 'vehicles/hid/vehicleMedia'))));
  await t(`${who}: 가격 변조 차단`, no(updateDoc(doc(F, 'vehicles/pub'), { price: 1, rev: 2 })));
  await t(`${who}: 차량 등록 차단`, no(setDoc(doc(F, 'vehicles/x'), V())));
  await t(`${who}: 차량 삭제 차단`, no(deleteDoc(doc(F, 'vehicles/pub'))));
  await t(`${who}: 딜러 정보 변조 차단`, no(updateDoc(doc(F, 'dealerProfiles/main'), { phone: 'x' })));
  await t(`${who}: 홈 설정 변조 차단`, no(setDoc(doc(F, 'homepageSettings/main'), {})));
  await t(`${who}: 이력 조회 차단`, no(getDocs(collection(F, 'vehicleStatusHistory'))));
  await t(`${who}: 앱 설정 차단`, no(getDoc(doc(F, 'appSettings/counter'))));
  await t(`${who}: 관리자 자가 승격 차단`, no(setDoc(doc(F, 'users/cust'), { role: 'admin', active: true })));
  await t(`${who}: 비공개 사진 파일 차단`, no(getBytes(ref(S, 'vehicles/hid/a_s.jpg'))));
  await t(`${who}: 사진 업로드 차단`, no(uploadBytes(ref(S, 'vehicles/pub/b.jpg'), img, { contentType: 'image/jpeg' })));
  await t(`${who}: 사진 삭제 차단`, no(deleteObject(ref(S, 'vehicles/pub/a_s.jpg'))));
  await t(`${who}: 사진 목록 차단`, no(listAll(ref(S, 'vehicles/pub'))));
}
await t('비로그인: 공개 사진 파일 조회', ok(getBytes(ref(anon.storage(), 'vehicles/pub/a_s.jpg'))));
await t('비로그인: 공개 사진 정보 조회', ok(getDocs(collection(A, 'vehicles/pub/vehicleMedia'))));
await t('비로그인: 딜러 정보 조회', ok(getDoc(doc(A, 'dealerProfiles/main'))));

await t('관리자: 전체 목록', ok(getDocs(collection(D, 'vehicles'))));
await t('관리자: 비공개 사진', ok(getBytes(ref(adm.storage(), 'vehicles/hid/a_s.jpg'))));
await t('관리자: 원본 사진 보관', ok(uploadBytes(ref(adm.storage(), 'originals/pub/o1'), img, { contentType: 'image/jpeg' })));
await t('관리자: 원본에 이미지 외 차단', no(uploadBytes(ref(adm.storage(), 'originals/pub/o2'), img, { contentType: 'text/html' })));
await t('비로그인: 공개 차량이어도 원본 열람 차단', no(getBytes(ref(env.unauthenticatedContext().storage(), 'originals/pub/o1'))));
await t('관리자: 이미지 외 업로드 차단', no(uploadBytes(ref(adm.storage(), 'vehicles/hid/a.html'), img, { contentType: 'text/html' })));
await t('관리자: 신규는 비공개로만 생성', no(setDoc(doc(D, 'vehicles/n1'), V({ published: true }))));
await t('관리자: 신규 생성', ok(setDoc(doc(D, 'vehicles/n1'), V())));
await t('관리자: 공개 문서에 메모 저장 차단', no(updateDoc(doc(D, 'vehicles/n1'), { memo: 'x', rev: 2 })));
await t('관리자: 오래된 수정본 저장 차단', no(updateDoc(doc(D, 'vehicles/n1'), { price: 9, rev: 1 })));
await t('관리자: 매물별 계약금 0·1001만원·문자 차단', Promise.all([no(setDoc(doc(D, 'vehicles/dp1'), V({ deposit: 0 }))), no(setDoc(doc(D, 'vehicles/dp1'), V({ deposit: 1001 }))), no(setDoc(doc(D, 'vehicles/dp1'), V({ deposit: '30' })))]));
await t('관리자: 매물별 계약금 30만원 저장, 비우기(null) 허용', (async () => { await ok(setDoc(doc(D, 'vehicles/dp1'), V({ deposit: 30 }))); await ok(updateDoc(doc(D, 'vehicles/dp1'), { deposit: null, rev: 2 })); })());
for (const [k, o] of Object.entries({ '가격 0': { price: 0 }, '모델 없음': { model: '' }, '등급 없음': { trim: '' }, '연식 없음': { year: null }, '주행거리 없음': { km: null }, '대표 사진 없음': { cover: null },
  '예시 사진': { cover: { mid: 'a', actual: false } }, '준비 중': { status: 'preparing' }, '임시 저장': { stage: 'draft' }, '삭제됨': { deletedAt: 1 },
  '차량번호 없음': { legal: { ...V().legal, plate: '' } }, '압류·저당 미확인': { legal: { ...V().legal, lien: 'unknown' } } }))
  await t(`관리자: 공개 조건 위반 차단 - ${k}`, no(updateDoc(doc(D, 'vehicles/n1'), { published: true, rev: 2, ...o })));
await t('관리자: 테스트 차량 공개 차단', (async () => { await setDoc(doc(D, 'vehicles/tst'), V({ isTest: true })); await no(updateDoc(doc(D, 'vehicles/tst'), { published: true, rev: 2 })); await no(updateDoc(doc(D, 'vehicles/tst'), { isTest: false, rev: 2 })); })());
await t('관리자: 연락처 없으면 공개 차단', (async () => { await updateDoc(doc(D, 'dealerProfiles/main'), { phone: '' }); await no(updateDoc(doc(D, 'vehicles/n1'), { published: true, rev: 2 })); await updateDoc(doc(D, 'dealerProfiles/main'), { phone: '1' }); })());
await t('관리자: 비공개 차량 추천 노출 차단', no(setDoc(doc(D, 'featuredVehicles/n1'), { active: true, order: 0 })));
await t('관리자: 공개', ok(updateDoc(doc(D, 'vehicles/n1'), { published: true, rev: 2 })));
await t('관리자: 추천 노출', ok(setDoc(doc(D, 'featuredVehicles/n1'), { active: true, order: 0 })));
await t('비로그인: 추천 목록', ok(getDocs(query(collection(A, 'featuredVehicles'), where('active', '==', true)))));
await t('비로그인: 전체 추천 목록 차단', no(getDocs(collection(A, 'featuredVehicles'))));
await t('관리자: 추천 유지한 채 판매 완료 차단', no(updateDoc(doc(D, 'vehicles/n1'), { status: 'sold', rev: 3 })));
await t('관리자: 판매 완료 + 추천 해제', ok((() => { const b = writeBatch(D); b.update(doc(D, 'vehicles/n1'), { status: 'sold', rev: 3 }); b.delete(doc(D, 'featuredVehicles/n1')); return b.commit(); })()));
await t('비로그인: 판매 완료 링크 유지', ok(getDoc(doc(A, 'vehicles/n1'))));
await t('비로그인: 판매 목록에서 제외', (async () => { const s = await getDocs(query(collection(A, 'vehicles'), where('published', '==', true), where('status', 'in', ['available', 'contract']))); assert(!s.docs.some(d => d.id === 'n1')); })());
await t('관리자: 바로 영구 삭제 차단', no(deleteDoc(doc(D, 'vehicles/n1'))));
await t('관리자: 휴지통 이동', ok(updateDoc(doc(D, 'vehicles/n1'), { published: false, deletedAt: serverTimestamp(), rev: 4 })));
await t('비로그인: 삭제 차량 차단', no(getDoc(doc(A, 'vehicles/n1'))));
await t('관리자: 이력 기록', ok(setDoc(doc(D, 'vehicleStatusHistory/h'), { by: 'adm', at: serverTimestamp() })));
await t('관리자: 이력 수정 차단', no(updateDoc(doc(D, 'vehicleStatusHistory/h'), { by: 'x' })));

/* ---------- 고객 접수, 이용 기록, 사업 데이터 ---------- */
const LEAD = (o = {}) => ({ type: 'buy', origin: 'web', status: 'new', name: '홍길동', phone: '01012345678', message: '문의', detail: {}, consent: true, consentVer: 'v1', src: {}, sid: 'a', createdAt: serverTimestamp(), ...o });
const EVT = (o = {}) => ({ t: 'view', sid: 'abc', at: serverTimestamp(), dev: 'm', page: 'car', ...o });
const { addDoc } = await import('firebase/firestore');
for (const c of ['marketApi/config', 'marketQuota/encarapi', 'marketData/encarapi', 'marketData/encarapi/parts/0', 'marketDaily/encarapi_2026-12', 'aiQuota/admin', 'aiQuota/customer', 'aiCache/x']) for (const [who, F] of [['비로그인', A], ['관리자', D]]) {
  await t(`${who}: ${c} 읽기 차단`, no(getDoc(doc(F, c)))); await t(`${who}: ${c} 쓰기 차단`, no(setDoc(doc(F, c), { dayUsed: 0 })));
}
// AI CENTER(v5.30): 설정·기록·이력·비교는 서버만, 지식은 관리자 읽기만
for (const c of ['aiCenter/h-202612', 'aiCenterHistory/x', 'aiCompare/x']) for (const [who, F] of [['비로그인', A], ['관리자', D]]) {
  await t(`${who}: ${c} 읽기 차단`, no(getDoc(doc(F, c)))); await t(`${who}: ${c} 쓰기 차단`, no(setDoc(doc(F, c), { a: 1 })));
}
await t('관리자(대표 포함): appSettings/aiCenter 직접 쓰기 차단(서버만)', no(setDoc(doc(D, 'appSettings/aiCenter'), { stop: false, totalMonthWon: 999999 })));
await t('비로그인: appSettings/aiCenter 읽기 차단', no(getDoc(doc(A, 'appSettings/aiCenter'))));
await t('관리자: aiKnowledge 읽기', ok(getDoc(doc(D, 'aiKnowledge/x'))));
// AI AGENT(v5.60): 업무·기록·브리핑·비용 원장·설정은 서버만
for (const c of ['agentTasks/x', 'agentLog/x', 'agentBrief/2026-12-19', 'agentLedger/m202612']) for (const [who, F] of [['비로그인', A], ['관리자', D]]) {
  await t(`${who}: ${c} 읽기 차단`, no(getDoc(doc(F, c)))); await t(`${who}: ${c} 쓰기 차단`, no(setDoc(doc(F, c), { st: 'done' })));
}
await t('관리자(대표 포함): appSettings/agent 직접 쓰기 차단(서버만)', no(setDoc(doc(D, 'appSettings/agent'), { enabled: true, aiAuto: true })));
await t('비로그인: aiKnowledge 읽기 차단', no(getDoc(doc(A, 'aiKnowledge/x'))));
await t('관리자: aiKnowledge 직접 쓰기 차단(승인 우회 방지)', no(setDoc(doc(D, 'aiKnowledge/x'), { status: 'approved', body: 'x' })));
// CONTENT STUDIO 2.0(v5.70): 모델·비교·작업·예산 예약·알림은 관리자 읽기만, 쓰기는 서버만
for (const c of ['studioModels/x', 'studioArena/x', 'studioJobs/x', 'studioLedger/r_x', 'studioRadar/x']) {
  await t(`관리자: ${c} 읽기`, ok(getDoc(doc(D, c))));
  await t(`비로그인: ${c} 읽기 차단`, no(getDoc(doc(A, c))));
  await t(`관리자: ${c} 직접 쓰기 차단(서버만)`, no(setDoc(doc(D, c), { a: 1 })));
}
await t('관리자(대표 포함): appSettings/studio2 직접 쓰기 차단(프리미엄 예산은 서버만)', no(setDoc(doc(D, 'appSettings/studio2'), { premium: { on: true, monthWon: 999999 } })));
const BIZ = ['vehicleFinance', 'expenses', 'marketListings', 'insights', 'contentProjects', 'contentIdeas'];
await t('접수 꺼짐: 고객 접수 거부', no(setDoc(doc(A, 'leads/l0'), LEAD())));
await t('통계 꺼짐: 기록 거부', no(addDoc(collection(A, 'events'), EVT())));
await env.withSecurityRulesDisabled(async c => {
  const d = c.firestore(); await setDoc(doc(d, 'homepageSettings/main'), { formsOpen: true, analytics: true });
  for (const b of BIZ) await setDoc(doc(d, `${b}/x`), { v: 1 });
  await setDoc(doc(d, 'leads/l1'), { ...LEAD(), createdAt: new Date() }); await setDoc(doc(d, 'events/e1'), { t: 'view' });
  await setDoc(doc(d, 'contents/pub'), { type: 'guide', published: true }); await setDoc(doc(d, 'contents/hid'), { type: 'guide', published: false });
});
for (const [who, c] of [['비로그인', anon], ['일반 계정', env.authenticatedContext('cust')], ['중지된 관리자', env.authenticatedContext('off')]]) {
  const F = c.firestore();
  for (const b of [...BIZ, 'leads', 'events']) {
    await t(`${who}: ${b} 목록 차단`, no(getDocs(collection(F, b))));
    await t(`${who}: ${b} 문서 차단`, no(getDoc(doc(F, b, b === 'leads' ? 'l1' : b === 'events' ? 'e1' : 'x'))));
  }
  for (const b of BIZ) await t(`${who}: ${b} 쓰기 차단`, no(setDoc(doc(F, b, 'y'), { v: 1 })));
  await t(`${who}: 접수 수정 차단`, no(updateDoc(doc(F, 'leads/l1'), { status: 'done' })));
  await t(`${who}: 접수 삭제 차단`, no(deleteDoc(doc(F, 'leads/l1'))));
  await t(`${who}: 접수 스위치 변조 차단`, no(setDoc(doc(F, 'homepageSettings/main'), { formsOpen: false })));
  await t(`${who}: 공개 콘텐츠 조회`, ok(getDocs(query(collection(F, 'contents'), where('published', '==', true), where('type', '==', 'guide')))));
  await t(`${who}: 비공개 콘텐츠 차단`, no(getDoc(doc(F, 'contents/hid'))));
  await t(`${who}: 콘텐츠 쓰기 차단`, no(setDoc(doc(F, 'contents/z'), { type: 'guide', published: true })));
}
let k = 0; for (const ty of ['buy', 'sell', 'visit', 'want']) await t(`고객 접수: ${ty}`, ok(setDoc(doc(A, 'leads/w' + ty), LEAD({ type: ty, detail: { model: 'Model Y' }, vehicleId: 'a', vehicleName: 'b', src: { source: 'youtube', content: 'x' } }))));
for (const [n2, o] of Object.entries({ '동의 없음': { consent: false }, '상태 위조': { status: 'done' }, '출처 위조': { origin: 'admin' }, '시각 위조': { createdAt: new Date(2020, 1, 1) }, '이름 없음': { name: '' }, '잘못된 번호': { phone: 'abc' }, '허용하지 않은 항목': { role: 'admin' }, '너무 긴 내용': { message: 'x'.repeat(1001) }, '상세 항목 추가': { detail: { memo: 'x' } }, '상세 과다': { detail: { model: 'x'.repeat(41) } }, '상세 숫자': { detail: { km: 1 } }, '유입 항목 추가': { src: { a: 'b' } }, '종류 위조': { type: 'x' } })) await t(`고객 접수 거부: ${n2}`, no(setDoc(doc(A, 'leads/b' + k++), LEAD(o))));
await t('접수 덮어쓰기 차단', no(setDoc(doc(A, 'leads/wbuy'), LEAD())));

/* ---------- 대표와 상담하기 ---------- */
await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'users/boss'), { role: 'admin', active: true, owner: true }));
{
  const g1 = env.authenticatedContext('g1').firestore(), g2 = env.authenticatedContext('g2').firestore(), B = env.authenticatedContext('boss').firestore();
  const C = (o = {}) => ({ uid: 'g1', name: '고객', phone: '01012345678', topic: 'buy', status: 'open', consent: true, consentVer: 'v', createdAt: serverTimestamp(), lastAt: serverTimestamp(), lastText: '안녕하세요', lastFrom: 'c', ownerNew: true, custNew: false, ...o });
  const M = (o = {}) => ({ from: 'c', text: '안녕하세요', at: serverTimestamp(), ...o });
  const open = (F, id, c = C(), m = M()) => { const b = writeBatch(F); b.set(doc(F, 'consults', id), c); b.set(doc(F, `consults/${id}/messages/m1`), m); return b.commit(); };
  const say = (F, id, from, text = '다음 글') => { const b = writeBatch(F); b.set(doc(F, `consults/${id}/messages/${from}${Math.random().toString(36).slice(2, 8)}`), M({ from, text }));
    b.update(doc(F, 'consults', id), { lastText: text, lastAt: serverTimestamp(), lastFrom: from, ownerNew: from === 'c', custNew: from === 'o' }); return b.commit(); };
  await t('상담하기: 비로그인 시작 차단', no(open(A, 'k0', C({ uid: 'x' }))));
  await t('상담하기: 고객 시작', ok(open(g1, 'k1')));
  await t('상담하기: 다른 사람 번호로 시작 차단', no(open(g1, 'k2', C({ uid: 'g2' }))));
  for (const [n2, o] of Object.entries({ '동의 없음': { consent: false }, '종료 상태': { status: 'closed' }, '잘못된 번호': { phone: '12' }, '허용 외 항목': { memo: 'x' }, '시각 위조': { createdAt: new Date(2020, 1, 1) } }))
    await t(`상담하기: ${n2} 차단`, no(open(g1, 'k3', C(o))));
  await t('상담하기: 대표 글 위조 차단', no(open(g1, 'k4', C(), M({ from: 'o' }))));
  await t('상담하기: 본인 대화 조회', ok(getDoc(doc(g1, 'consults/k1'))));
  await t('상담하기: 본인 목록 조회', ok(getDocs(query(collection(g1, 'consults'), where('uid', '==', 'g1')))));
  await t('상담하기: 본인 메시지 조회', ok(getDocs(collection(g1, 'consults/k1/messages'))));
  await t('상담하기: 고객 이어서 보내기', ok(say(g1, 'k1', 'c')));
  await t('상담하기: 고객이 대표 답변 위조 차단', no(say(g1, 'k1', 'o')));
  await t('상담하기: 메시지 단독 저장 차단', no(setDoc(doc(g1, 'consults/k1/messages/solo'), M())));
  await t('상담하기: 고객 상태 변경 차단', no(updateDoc(doc(g1, 'consults/k1'), { status: 'closed' })));
  await t('상담하기: 고객 이름 바꾸기 차단', no(updateDoc(doc(g1, 'consults/k1'), { name: 'x' })));
  await t('상담하기: 메시지 수정 차단', no(updateDoc(doc(g1, 'consults/k1/messages/m1'), { text: 'x' })));
  await t('상담하기: 고객 삭제 차단', no(deleteDoc(doc(g1, 'consults/k1'))));
  for (const [who, F] of [['다른 고객', g2], ['비로그인', A], ['일반 관리자', D]]) {
    await t(`상담하기: ${who} 대화 조회 차단`, (who === '일반 관리자' ? devNo : no)(getDoc(doc(F, 'consults/k1'))));
    await t(`상담하기: ${who} 메시지 조회 차단`, (who === '일반 관리자' ? devNo : no)(getDocs(collection(F, 'consults/k1/messages'))));
    await t(`상담하기: ${who} 전체 목록 차단`, (who === '일반 관리자' ? devNo : no)(getDocs(collection(F, 'consults'))));
    await t(`상담하기: ${who} 답변 차단`, (who === '일반 관리자' ? devNo : no)(say(F, 'k1', 'o')));
  }
  await t('상담하기: 대표 전체 목록', ok(getDocs(collection(B, 'consults'))));
  await t('상담하기: 대표 메시지 조회', ok(getDocs(collection(B, 'consults/k1/messages'))));
  await t('상담하기: 대표 답변', ok(say(B, 'k1', 'o')));
  await t('상담하기: 고객 읽음 표시', ok(updateDoc(doc(g1, 'consults/k1'), { custNew: false })));
  await t('상담하기: 고객 답장 알림 켜기', ok(updateDoc(doc(g1, 'consults/k1'), { pushToken: 'tok-' + 'x'.repeat(40) })));
  await t('상담하기: 고객 답장 알림 끄기', ok(updateDoc(doc(g1, 'consults/k1'), { pushToken: '' })));
  await t('상담하기: 알림 토큰과 다른 항목 함께 변경 차단', no(updateDoc(doc(g1, 'consults/k1'), { pushToken: 'tok', status: 'closed' })));
  await t('상담하기: 다른 고객 알림 토큰 변경 차단', no(updateDoc(doc(g2, 'consults/k1'), { pushToken: 'tok' })));
  await t('상담하기: 대표 고객 정보 변조 차단', no(updateDoc(doc(B, 'consults/k1'), { phone: '01099999999' })));
  await t('상담하기: 대표 종료', ok(updateDoc(doc(B, 'consults/k1'), { status: 'closed' })));
  await t('상담하기: 종료 후 고객 글 차단', no(say(g1, 'k1', 'c')));
  await t('상담하기: 대표 삭제', ok(deleteDoc(doc(B, 'consults/k1/messages/m1'))));
}
for (const ty of ['home', 'cta', 'model', 'consult', 'vcar', 'chat']) await t(`이용 기록: ${ty}`, ok(addDoc(collection(A, 'events'), EVT({ t: ty }))));
await t('이용 기록', ok(addDoc(collection(A, 'events'), EVT({ q: { model: 'Model 3' }, n: 0, src: { source: 'youtube' }, v: 'x' }))));
await t('이용 기록: 추천 시작·완료·전환', ok(Promise.all([EVT({ t: 'rs', page: 'find' }), EVT({ t: 'find', n: 0, c: { budget: '4500', purpose: 'family', model: 'Model Y', timing: '1m' } }), EVT({ t: 'rnext', v: 'want' })].map(e => addDoc(collection(A, 'events'), e)))));
for (const [n2, c] of Object.entries({ '연락처': { phone: '01012345678' }, '위치': { gps: '35.1,128.1' }, '긴 값': { budget: 'x'.repeat(21) }, '목록 아님': 'x' })) await t(`추천 조건 거부: ${n2}`, no(addDoc(collection(A, 'events'), EVT({ t: 'find', c }))));
await t('이용 기록: 관심 해제·기기 번호', ok(addDoc(collection(A, 'events'), EVT({ t: 'unwish', vid: 'abcdefgh12345678', v: 'x' }))));
await t('이용 기록 거부: 긴 기기 번호', no(addDoc(collection(A, 'events'), EVT({ vid: 'x'.repeat(21) }))));
await t('관심 배지 문서: 고객 읽기 가능', ok(getDoc(doc(A, 'homepageSettings/interest'))));
await t('관심 배지 문서: 고객 쓰기 차단', no(setDoc(doc(A, 'homepageSettings/interest'), { at: 1, rising: ['x'] })));
for (const [n2, o] of Object.entries({ '모르는 종류': { t: 'x' }, '개인정보 항목': { phone: '010' }, '시각 위조': { at: new Date(2020, 1, 1) }, '검색 항목 추가': { q: { name: 'x' } }, '긴 값': { page: 'x'.repeat(41) } })) await t(`이용 기록 거부: ${n2}`, no(addDoc(collection(A, 'events'), EVT(o))));
const jpg = { contentType: 'image/jpeg' }, AS = anon.storage();
await t('판매 접수 사진 올리기', ok(uploadBytes(ref(AS, 'leads/wsell/0.jpg'), img, jpg)));
await t('접수 사진 열람 차단', no(getBytes(ref(AS, 'leads/wsell/0.jpg'))));
await t('접수 사진 덮어쓰기 차단', no(uploadBytes(ref(AS, 'leads/wsell/0.jpg'), img, jpg)));
await t('접수 사진 7장째 차단', no(uploadBytes(ref(AS, 'leads/wsell/6.jpg'), img, jpg)));
await t('접수 사진 이름 차단', no(uploadBytes(ref(AS, 'leads/wsell/a.jpg'), img, jpg)));
await t('이미지 외 차단', no(uploadBytes(ref(AS, 'leads/wsell/1.jpg'), img, { contentType: 'text/html' })));
await t('구매 접수에는 사진 차단', no(uploadBytes(ref(AS, 'leads/wbuy/0.jpg'), img, jpg)));
await t('없는 접수에는 사진 차단', no(uploadBytes(ref(AS, 'leads/none/0.jpg'), img, jpg)));
await t('30분 지난 접수 사진 차단', (async () => { await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'leads/old'), { ...LEAD({ type: 'sell' }), createdAt: new Date(Date.now() - 31 * 6e4) })); await no(uploadBytes(ref(AS, 'leads/old/0.jpg'), img, jpg)); })());
await t('관리자: 접수 사진 열람', ok(getBytes(ref(adm.storage(), 'leads/wsell/0.jpg'))));
for (const b of [...BIZ, 'leads', 'events', 'contents']) await t(`관리자: ${b} 조회`, ok(getDocs(collection(D, b))));
await t('관리자: 접수 상태 변경', ok(updateDoc(doc(D, 'leads/wbuy'), { status: 'talk' })));
await t('관리자: 접수 시각 변조 차단', no(updateDoc(doc(D, 'leads/wbuy'), { createdAt: new Date() })));
await t('관리자: 상담 직접 등록', ok(setDoc(doc(D, 'leads/adm1'), { type: 'buy', origin: 'admin', status: 'new', name: 'a', createdAt: serverTimestamp() })));
await t('관리자: 동의 없는 후기 공개 차단', no(setDoc(doc(D, 'contents/r1'), { type: 'review', published: true, permit: false })));
await t('관리자: 동의한 후기 공개', ok(setDoc(doc(D, 'contents/r1'), { type: 'review', published: true, permit: true })));
await t('관리자: 이용 기록 수정 차단', no(updateDoc(doc(D, 'events/e1'), { t: 'lead' })));
await t('관리자: 매입가를 공개 차량에 저장 차단', no(updateDoc(doc(D, 'vehicles/pub'), { purchasePrice: 1, rev: 2 })));

/* ---------- STEP 02~09 ---------- */
await env.withSecurityRulesDisabled(async c => {
  const d = c.firestore();
  await setDoc(doc(d, 'vehicles/pub'), V({ published: true }));
  await setDoc(doc(d, 'vehicles/sld'), V({ published: true, status: 'sold' }));
  for (const v of ['pub', 'hid', 'sld']) {
    await setDoc(doc(d, `vehicles/${v}/report/main`), { published: true });
    await setDoc(doc(d, `vehicles/${v}/documents/a`), { pub: true }); await setDoc(doc(d, `vehicles/${v}/documents/b`), { pub: false });
    await setDoc(doc(d, `vehicles/${v}/priceHistory/a`), { from: 2, to: 1 });
    await uploadBytes(ref(c.storage(), `vehicles/${v}/doc_a.pdf`), img, { contentType: 'application/pdf' });
  }
  await setDoc(doc(d, 'vehicles/pub/report/value'), { published: false });
  await uploadBytes(ref(c.storage(), 'privateDocs/pub/doc_a.pdf'), img, { contentType: 'application/pdf' });
  await setDoc(doc(d, 'proposals/on'), { active: true, expiresAt: null, items: [] }); await setDoc(doc(d, 'proposals/off'), { active: false, expiresAt: null, items: [] });
  await setDoc(doc(d, 'proposals/old'), { active: true, expiresAt: new Date(Date.now() - 3600000), items: [] });
  await setDoc(doc(d, 'proposalNotes/on'), { name: '고객' }); await setDoc(doc(d, 'bookingSlots/2027-01-01'), { taken: ['10:00'] });
  for (const k of ['bookingOwners', 'customers', 'auctionListings', 'collectionLogs', 'aiUsageLogs', 'auditLogs']) await setDoc(doc(d, k + '/x'), { a: 1 });
});
await t('맞춤 추천: 주소로 열기', ok(getDoc(doc(A, 'proposals/on'))));
await t('맞춤 추천: 공개 중단 차단', no(getDoc(doc(A, 'proposals/off'))));
await t('맞춤 추천: 기간 만료 차단', no(getDoc(doc(A, 'proposals/old'))));
await t('맞춤 추천: 목록 조회 차단', no(getDocs(query(collection(A, 'proposals'), where('active', '==', true)))));
await t('맞춤 추천: 고객 메모 차단', no(getDoc(doc(A, 'proposalNotes/on'))));
await t('맞춤 추천: 공개 문서에 연락처 저장 차단', no(setDoc(doc(D, 'proposals/n'), { active: true, title: '', message: '', items: [], expiresAt: null, phone: '010' })));
await t('맞춤 추천: 관리자 저장', ok(setDoc(doc(D, 'proposals/n'), { active: true, title: '', message: '', items: [], mainId: '', expiresAt: null })));
await t('맞춤 추천: 고객 변조 차단', no(updateDoc(doc(A, 'proposals/on'), { title: 'x' })));
await t('리포트: 공개 차량', ok(getDoc(doc(A, 'vehicles/pub/report/main'))));
await t('리포트: 비공개 차량 차단', no(getDoc(doc(A, 'vehicles/hid/report/main'))));
await t('리포트: 판매 완료 차단', no(getDoc(doc(A, 'vehicles/sld/report/main'))));
await t('리포트: 공개 안 한 시세 차단', no(getDoc(doc(A, 'vehicles/pub/report/value'))));
await t('ASK 검토 답변: 관리자 공개 저장', ok(setDoc(doc(D, 'vehicles/pub/report/qa'), { published: true, items: [], sig: 'x' })));
await t('ASK 검토 답변: 판매 중 공개 차량 열람', ok(getDoc(doc(A, 'vehicles/pub/report/qa'))));
await t('ASK 검토 답변: 고객 변조 차단', no(setDoc(doc(A, 'vehicles/pub/report/qa'), { published: true, items: [] })));
await t('리포트: 정해진 문서 외 저장 차단', no(setDoc(doc(D, 'vehicles/pub/report/other'), { published: true })));
await t('이용 기록: 화면 도달·질문 이벤트 허용', ok(Promise.all([addDoc(collection(A, 'events'), EVT({ t: 'sec', v: 'pub', n: 2, page: 'car:price' })), addDoc(collection(A, 'events'), EVT({ t: 'ask', v: 'pub', page: 'ask:q-battery' }))])));
await t('시세: 비교 자료 3건 미만 공개 차단', no(setDoc(doc(D, 'vehicles/pub/report/value'), { published: true, n: 2 })));
await t('시세: 3건 이상 공개', ok(setDoc(doc(D, 'vehicles/pub/report/value'), { published: true, n: 3 })));
await t('문서: 공개용 목록', ok(getDocs(query(collection(A, 'vehicles/pub/documents'), where('pub', '==', true)))));
await t('문서: 관리자용 차단', no(getDoc(doc(A, 'vehicles/pub/documents/b'))));
await t('문서: 전체 목록 차단', no(getDocs(collection(A, 'vehicles/pub/documents'))));
await t('문서 파일: 공개 차량', ok(getBytes(ref(anon.storage(), 'vehicles/pub/doc_a.pdf'))));
await t('문서 파일: 판매 완료 차단', no(getBytes(ref(anon.storage(), 'vehicles/sld/doc_a.pdf'))));
await t('문서 파일: 비공개 차량 차단', no(getBytes(ref(anon.storage(), 'vehicles/hid/doc_a.pdf'))));
await t('문서 파일: 관리자 원본 차단', no(getBytes(ref(anon.storage(), 'privateDocs/pub/doc_a.pdf'))));
await t('문서 파일: 이름 규칙 위반 PDF 차단', no(uploadBytes(ref(adm.storage(), 'vehicles/pub/evil.pdf'), img, { contentType: 'application/pdf' })));
await t('문서 파일: 관리자 업로드', ok(uploadBytes(ref(adm.storage(), 'privateDocs/pub/doc_b.pdf'), img, { contentType: 'application/pdf' })));
await t('가격 이력: 조회', ok(getDocs(collection(A, 'vehicles/pub/priceHistory'))));
await t('가격 이력: 이유 등 내부 정보 저장 차단', no(setDoc(doc(D, 'vehicles/pub/priceHistory/z'), { from: 1, to: 2, at: serverTimestamp(), by: 'x' })));
await t('가격 이력: 수정 차단', no(updateDoc(doc(D, 'vehicles/pub/priceHistory/a'), { from: 9 })));
await t('예약 시간: 조회', ok(getDoc(doc(A, 'bookingSlots/2027-01-01'))));
await t('예약 시간: 고객 정보 저장 차단', no(setDoc(doc(D, 'bookingSlots/2027-01-02'), { taken: [], name: 'x' })));
await t('예약 시간: 고객 변조 차단', no(setDoc(doc(A, 'bookingSlots/2027-01-02'), { taken: ['10:00'] })));
await t('예약 시간: 고객 요청 시각 하나 잡기(새 날짜)', ok(setDoc(doc(A, 'bookingSlots/2027-01-03'), { req: ['10:00'] })));
await t('예약 시간: 고객 요청 시각 하나 추가', ok(updateDoc(doc(A, 'bookingSlots/2027-01-01'), { req: ['11:00'] })));
await t('예약 시간: 고객이 둘 이상 추가 차단', no(updateDoc(doc(A, 'bookingSlots/2027-01-01'), { req: ['11:00', '12:00', '13:00'] })));
await t('예약 시간: 고객이 요청 지우기 차단', no(updateDoc(doc(A, 'bookingSlots/2027-01-01'), { req: [] })));
await t('예약 시간: 고객이 확정 시각 지우기 차단', no(updateDoc(doc(A, 'bookingSlots/2027-01-01'), { taken: [], req: ['11:00', '12:00'] })));
await t('예약 시간: 시각 형식 외 차단', no(updateDoc(doc(A, 'bookingSlots/2027-01-01'), { req: ['11:00', '홍길동 01012345678'] })));
await t('예약 시간: 고객 정보 추가 차단', no(setDoc(doc(A, 'bookingSlots/2027-01-04'), { req: ['10:00'], name: 'x' })));
for (const k of ['bookingOwners', 'customers', 'auctionListings', 'collectionLogs', 'aiUsageLogs', 'auditLogs']) {
  await t(`${k}: 비로그인 차단`, no(getDoc(doc(A, k + '/x'))));
  await t(`${k}: 일반 계정 차단`, no(getDoc(doc(env.authenticatedContext('cust').firestore(), k + '/x'))));
  await t(`${k}: 관리자 조회`, ok(getDoc(doc(D, k + '/x'))));
}
for (const k of ['collectionLogs', 'aiUsageLogs', 'auditLogs']) await t(`${k}: 기록 수정 차단`, no(updateDoc(doc(D, k + '/x'), { a: 2 })));
await t('aiUsageLogs: 관리자 브라우저 기록 차단(서버만)', no(addDoc(collection(D, 'aiUsageLogs'), { task: 'copy', won: 0 })));
await t('aiUsageLogs: 비로그인 기록 차단', no(addDoc(collection(A, 'aiUsageLogs'), { task: 'copy', won: 0 })));
await t('감사 기록: 다른 사람 이름 차단', no(setDoc(doc(D, 'auditLogs/y'), { by: 'other', at: serverTimestamp() })));
await t('판매 사례: 동의 없이 공개 차단', no(setDoc(doc(D, 'contents/c1'), { type: 'case', published: true, permit: false })));
await t('판매 사례: 동의 후 공개', ok(setDoc(doc(D, 'contents/c1'), { type: 'case', published: true, permit: true })));
await t('FAQ: 초안 저장', ok(setDoc(doc(D, 'contents/f1'), { type: 'faq', published: false })));
await t('FAQ: 초안 조회 차단', no(getDoc(doc(A, 'contents/f1'))));
/* ---------- 대표·개발자 권한 (owner 없는 관리자 = 개발자) ---------- */
{
  const B = env.authenticatedContext('boss').firestore();
  const AI0 = { enabled: true, model: 'm', admin: { day: 30, monthWon: 10000, userDay: 30 }, customer: { enabled: false, model: '', day: 100, monthWon: 10000, sessionDay: 3, appCheck: false } };
  await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), 'appSettings/ai'), AI0); await setDoc(doc(c.firestore(), 'users/dev2'), { role: 'admin', active: true }); });
  await t('개발자: AI 모델·고객 모델 변경', ok(setDoc(doc(D, 'appSettings/ai'), { ...AI0, model: 'm2', customer: { ...AI0.customer, model: 'h', appCheck: true } })));
  await t('개발자: 관리자 AI 예산 변경 차단', devNo(setDoc(doc(D, 'appSettings/ai'), { ...AI0, admin: { ...AI0.admin, monthWon: 99999 } })));
  for (const k of ['enabled', 'day', 'monthWon', 'sessionDay']) await t(`개발자: 고객 AI ${k} 변경 차단`, devNo(setDoc(doc(D, 'appSettings/ai'), { ...AI0, customer: { ...AI0.customer, [k]: k === 'enabled' ? true : 1 } })));
  await t('개발자: AI 설정 삭제 차단', devNo(deleteDoc(doc(D, 'appSettings/ai'))));
  await t('개발자: 다른 앱 설정 저장', ok(setDoc(doc(D, 'appSettings/homeTasks'), { staleDays: 3 })));
  await t('개발자: 콘텐츠 예산 변경 차단', devNo(setDoc(doc(D, 'appSettings/contentStudio'), { monthWon: 99999 })));
  await t('개발자: 콘텐츠 예산 읽기', ok(getDoc(doc(D, 'appSettings/contentStudio'))));
  await t('대표: 콘텐츠 예산 변경', ok(setDoc(doc(B, 'appSettings/contentStudio'), { monthWon: 30000, tier: 'standard' })));
  await t('개발자: 콘텐츠 프로젝트 저장', ok(setDoc(doc(D, 'contentProjects/p1'), { title: 't', stage: 'idea' })));
  await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), 'contentSources/s1'), { t: '뉴스', url: 'https://a.b', verify: 'link' }); });
  await t('관리자: 소재 읽기', ok(getDoc(doc(D, 'contentSources/s1'))));
  await t('관리자: 소재 원문 확인 표시', ok(updateDoc(doc(D, 'contentSources/s1'), { verify: 'checked', checkedBy: 'dev', checkedAt: serverTimestamp() })));
  await t('관리자: 소재 내용 변경 차단', no(updateDoc(doc(D, 'contentSources/s1'), { t: '바꿈' })));
  await t('관리자: 소재 만들기 차단', no(setDoc(doc(D, 'contentSources/s2'), { t: 'x' })));
  await t('관리자: 소재 삭제 차단', no(deleteDoc(doc(D, 'contentSources/s1'))));
  await t('대표: 수집 상태 쓰기 차단', no(setDoc(doc(B, 'appSettings/contentCollect'), { at: 1 })));
  await t('비로그인: 소재 읽기 차단', no(getDoc(doc(env.unauthenticatedContext().firestore(), 'contentSources/s1'))));
  // VISUAL ENGINE(v4.72): 작업·장부·보관함은 서버만 쓰기, 보관함은 '다시 쓰기 허용'만 관리자 변경
  await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), 'contentJobs/p1'), { status: 'done' }); await setDoc(doc(c.firestore(), 'contentLedger/m202612'), { won: 100 }); await setDoc(doc(c.firestore(), 'contentAssets/a1'), { path: 'content/p1/a1.png', reusable: true, won: 50 }); await uploadBytes(ref(c.storage(), 'content/p1/a1.png'), new Uint8Array([1, 2, 3]), { contentType: 'image/png' }); });
  await t('관리자: 이미지 작업 읽기', ok(getDoc(doc(D, 'contentJobs/p1'))));
  await t('관리자: 이미지 작업 쓰기 차단', no(setDoc(doc(D, 'contentJobs/p1'), { status: 'running' })));
  await t('대표: 비용 장부 쓰기 차단', no(setDoc(doc(B, 'contentLedger/m202612'), { won: 0 })));
  await t('관리자: 비용 장부 읽기', ok(getDoc(doc(D, 'contentLedger/m202612'))));
  await t('관리자: 보관함 다시 쓰기 표시', ok(updateDoc(doc(D, 'contentAssets/a1'), { reusable: false })));
  await t('관리자: 보관함 비용 변경 차단', no(updateDoc(doc(D, 'contentAssets/a1'), { won: 0 })));
  await t('관리자: 보관함 만들기 차단', no(setDoc(doc(D, 'contentAssets/a2'), { path: 'x' })));
  await t('비로그인: 보관함 읽기 차단', no(getDoc(doc(env.unauthenticatedContext().firestore(), 'contentAssets/a1'))));
  await t('관리자: 생성 이미지 보기', ok(getBytes(ref(adm.storage(), 'content/p1/a1.png'))));
  await t('관리자: 생성 이미지 올리기 차단', no(uploadBytes(ref(adm.storage(), 'content/p1/b.png'), new Uint8Array([1]), { contentType: 'image/png' })));
  await t('비로그인: 생성 이미지 차단', no(getBytes(ref(env.unauthenticatedContext().storage(), 'content/p1/a1.png'))));
  // MOTION ENGINE(v4.73): 영상 작업·장면 트리거 문서는 서버만 쓴다, 영상 파일(content/{pid}/m/)은 관리자 읽기
  await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), 'contentJobs/m_p1'), { status: 'running' }); await setDoc(doc(c.firestore(), 'contentJobs/m_p1/scenes/s1_x'), { sid: 's1' }); await uploadBytes(ref(c.storage(), 'content/p1/m/final-1.mp4'), new Uint8Array([1, 2, 3]), { contentType: 'video/mp4' }); });
  // v4.76 PUBLISH: 게시 기록은 서버만, 자동 게시 켜기는 대표만
  await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), 'contentPublish/p1_youtube'), { state: 'posted' }); });
  await t('관리자: 게시 기록 읽기', ok(getDoc(doc(D, 'contentPublish/p1_youtube'))));
  await t('관리자: 게시 기록 쓰기 차단(서버만)', no(setDoc(doc(D, 'contentPublish/p1_youtube'), { state: 'failed' })));
  await t('대표: 게시 기록 새로 만들기 차단(서버만)', no(setDoc(doc(B, 'contentPublish/p2_youtube'), { state: 'posted' })));
  // v5.100 SNS 채널 연결: 계정 정보는 관리자 읽기·서버만 씀, 토큰·승인 시도는 서버 전용
  await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), 'snsAccounts/youtube_main'), { state: 'connected' }); await setDoc(doc(c.firestore(), 'snsTokens/youtube_main'), { box: {} }); });
  await t('관리자: SNS 계정 정보 읽기', ok(getDoc(doc(D, 'snsAccounts/youtube_main'))));
  await t('대표: SNS 계정 정보 쓰기 차단(서버만)', no(setDoc(doc(B, 'snsAccounts/youtube_main'), { state: 'connected' })));
  await t('대표: SNS 토큰 읽기 차단', no(getDoc(doc(B, 'snsTokens/youtube_main'))));
  await t('비로그인: SNS 계정 정보 차단', no(getDoc(doc(A, 'snsAccounts/youtube_main'))));
  await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), 'snsMedia/youtube_main__v1'), { title: 't' }); await setDoc(doc(c.firestore(), 'snsComments/youtube_main__c1'), { text: 'x' }); });
  await t('관리자: 채널 영상·댓글 읽기', ok(Promise.all([getDoc(doc(D, 'snsMedia/youtube_main__v1')), getDoc(doc(D, 'snsComments/youtube_main__c1'))])));
  await t('대표: 채널 영상·댓글 쓰기 차단(서버만)', no(setDoc(doc(B, 'snsComments/youtube_main__c1'), { state: 'done' })));
  await t('비로그인: 채널 댓글 차단', no(getDoc(doc(A, 'snsComments/youtube_main__c1'))));
  await t('대표: 승인 시도 쓰기 차단', no(setDoc(doc(B, 'snsAuth/x'), { slot: 'youtube_main' })));
  await t('관리자: 자동 게시 켜기 차단(대표만)', devNo(setDoc(doc(D, 'appSettings/contentPublish'), { live: true })));
  await t('대표: 자동 게시 설정 저장', ok(setDoc(doc(B, 'appSettings/contentPublish'), { live: false })));
  // v4.77 ANALYTICS: 성과 기록·수집 상태는 서버만
  await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), 'contentStats/p1_youtube'), { views: 10 }); });
  await t('관리자: 성과 읽기', ok(getDoc(doc(D, 'contentStats/p1_youtube'))));
  await t('관리자: 성과 쓰기 차단(서버만)', no(setDoc(doc(D, 'contentStats/p1_youtube'), { views: 999999 })));
  await t('대표: 성과 수집 상태 쓰기 차단(서버만)', no(setDoc(doc(B, 'appSettings/contentStats'), { at: 1 })));
  // v4.79 AUTO PILOT: 예약 작업·실행 기록은 서버만, 운영 방향은 대표만
  await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), 'contentPilot/20261221'), { state: 'proposed' }); });
  await t('관리자: 자동 운영 작업 읽기', ok(getDoc(doc(D, 'contentPilot/20261221'))));
  await t('관리자: 자동 운영 작업 쓰기 차단(서버만)', no(setDoc(doc(D, 'contentPilot/20261221'), { state: 'made' })));
  await t('관리자: 운영 방향 저장 차단(대표만)', devNo(setDoc(doc(D, 'appSettings/contentPilot'), { on: true })));
  await t('대표: 운영 방향 저장', ok(setDoc(doc(B, 'appSettings/contentPilot'), { on: false })));
  await t('대표: 자동 운영 실행 기록 쓰기 차단(서버만)', no(setDoc(doc(B, 'appSettings/contentPilotState'), { made: 0 })));
  await t('관리자: 영상 작업 읽기', ok(getDoc(doc(D, 'contentJobs/m_p1'))));
  await t('관리자: 영상 작업 쓰기 차단', no(setDoc(doc(D, 'contentJobs/m_p1'), { status: 'done' })));
  await t('관리자: 장면 작업 만들기 차단(서버만)', no(setDoc(doc(D, 'contentJobs/m_p1/scenes/s2_x'), { sid: 's2' })));
  await t('대표: 장면 작업 만들기 차단(서버만)', no(setDoc(doc(B, 'contentJobs/m_p1/scenes/s3_x'), { sid: 's3' })));
  await t('관리자: 영상 파일 보기', ok(getBytes(ref(adm.storage(), 'content/p1/m/final-1.mp4'))));
  await t('관리자: 영상 파일 올리기 차단', no(uploadBytes(ref(adm.storage(), 'content/p1/m/x.mp4'), new Uint8Array([1]), { contentType: 'video/mp4' })));
  await t('비로그인: 영상 파일 차단', no(getBytes(ref(env.unauthenticatedContext().storage(), 'content/p1/m/final-1.mp4'))));
  // 촬영 영상 AI 편집(v5.2): 원본(content/{pid}/raw/src.*)만 관리자가 올린다. 편집본(cut/)은 서버만
  await t('관리자: 촬영 원본 올리기', ok(uploadBytes(ref(adm.storage(), 'content/p1/raw/src.mp4'), new Uint8Array([1, 2]), { contentType: 'video/mp4' })));
  await t('관리자: 촬영 원본 이름·형식 제한', no(uploadBytes(ref(adm.storage(), 'content/p1/raw/other.mp4'), new Uint8Array([1]), { contentType: 'video/mp4' })));
  await t('관리자: 촬영 원본에 영상 아닌 파일 차단', no(uploadBytes(ref(adm.storage(), 'content/p1/raw/src.mov'), new Uint8Array([1]), { contentType: 'image/png' })));
  await t('관리자: 편집본 직접 올리기 차단', no(uploadBytes(ref(adm.storage(), 'content/p1/cut/final-1.mp4'), new Uint8Array([1]), { contentType: 'video/mp4' })));
  await t('비로그인: 촬영 원본 올리기·보기 차단', no(uploadBytes(ref(env.unauthenticatedContext().storage(), 'content/p1/raw/src.mp4'), new Uint8Array([1]), { contentType: 'video/mp4' })));
  await t('비로그인: 촬영 원본 보기 차단', no(getBytes(ref(env.unauthenticatedContext().storage(), 'content/p1/raw/src.mp4'))));
  await t('대표: AI 예산 변경', ok(setDoc(doc(B, 'appSettings/ai'), { ...AI0, admin: { ...AI0.admin, monthWon: 20000 } })));
  await t('개발자: 상담 가능 스위치 차단', devNo(setDoc(doc(D, 'homepageSettings/live'), { on: true })));
  await t('개발자: 금리 기본값 차단', devNo(setDoc(doc(D, 'homepageSettings/cost'), { rate: 5 })));
  await t('개발자: 예약 설정 저장', ok(setDoc(doc(D, 'homepageSettings/booking'), { on: true })));
  await t('대표: 상담 가능 스위치', ok(setDoc(doc(B, 'homepageSettings/live'), { on: true })));
  await t('대표: 금리 기본값', ok(setDoc(doc(B, 'homepageSettings/cost'), { rate: 5 })));
  await t('개발자: 계정 중지 차단', devNo(updateDoc(doc(D, 'users/dev2'), { active: false })));
  await t('개발자: 자기 대표 지정 차단', no(updateDoc(doc(D, 'users/adm'), { owner: true })));
  await t('개발자: 계정 추가 차단', devNo(setDoc(doc(D, 'users/new1'), { role: 'admin', active: true })));
  await t('대표: 개발자 추가', ok(setDoc(doc(B, 'users/new1'), { role: 'admin', active: true, name: '개발자' })));
  await t('대표: 대표 권한 부여 차단', no(setDoc(doc(B, 'users/new2'), { role: 'admin', active: true, owner: true })));
  await t('대표: 개발자 중지', ok(updateDoc(doc(B, 'users/dev2'), { active: false })));
  await t('중지된 개발자: 관리자 자료 차단', no(getDocs(collection(env.authenticatedContext('dev2').firestore(), 'customers'))));
  await t('대표: 개발자 다시 사용', ok(updateDoc(doc(B, 'users/dev2'), { active: true })));
  await t('대표: 개발자를 대표로 승격 차단', no(updateDoc(doc(B, 'users/dev2'), { owner: true })));
  await t('대표: 역할 변경 차단', no(updateDoc(doc(B, 'users/dev2'), { role: 'customer' })));
  await t('대표: 자기 계정 변경 차단', no(updateDoc(doc(B, 'users/boss'), { active: false })));
  await t('대표: 계정 삭제 차단', no(deleteDoc(doc(B, 'users/dev2'))));
  // v5.3 직원 관리: 직원(kind staff)은 개발 기간 예외 없이 대표 전용(채팅·금리·계정)이 막힌다. 권한(perm)은 화면에서만
  const PERM = { cars: true, talk: true, data: false, cs: false, ops: false };
  await t('대표: 직원 ID 추가(구분·권한·ID)', ok(setDoc(doc(B, 'users/st1'), { role: 'admin', active: true, name: '직원', kind: 'staff', perm: PERM, loginId: 'staff01' })));
  await t('대표: 잘못된 구분 차단', no(setDoc(doc(B, 'users/st2'), { role: 'admin', active: true, kind: 'owner' })));
  await t('대표: 직원 권한 바꾸기', ok(updateDoc(doc(B, 'users/st1'), { perm: { ...PERM, data: true } })));
  await t('대표: 직원 ID 바꾸기 차단', no(updateDoc(doc(B, 'users/st1'), { loginId: 'other' })));
  const S1 = env.authenticatedContext('st1').firestore();
  await t('직원: 업무 자료 읽기', ok(getDocs(collection(S1, 'customers'))));
  await t('직원: 상담 가능 스위치 차단', no(setDoc(doc(S1, 'homepageSettings/live'), { on: false })));
  await t('직원: 계정 추가 차단', no(setDoc(doc(S1, 'users/new3'), { role: 'admin', active: true })));
  await t('직원: 자기 권한 바꾸기 차단', no(updateDoc(doc(S1, 'users/st1'), { perm: { ...PERM, ops: true } })));
  await t('직원: 다른 직원 권한 바꾸기 차단', no(updateDoc(doc(S1, 'users/new1'), { kind: 'staff' })));
  await t('대표: 직원을 개발자로', ok(updateDoc(doc(B, 'users/st1'), { kind: 'dev' })));
  await t('개발자로 바뀐 계정: 개발 기간 예외', devNo(setDoc(doc(S1, 'homepageSettings/live'), { on: false })));
}

/* ---------- MEMBERS: 초대·기록·서류·요청·상품 ---------- */
{
  const pw = (u, email) => env.authenticatedContext(u, { email, firebase: { sign_in_provider: 'password' } });
  const ma = pw('ma', 'ma@x.com'), mb = pw('mb', 'mb@x.com'), mc = pw('mc', 'mc@x.com'), md = pw('md', 'md@x.com'), an = env.authenticatedContext('an', { firebase: { sign_in_provider: 'anonymous' } });
  const car = [{ id: 'pub', name: 'Model 3 RWD', model: 'Model 3' }];
  await env.withSecurityRulesDisabled(async c => {
    const d = c.firestore();
    await setDoc(doc(d, 'members/ma'), { name: 'A', phone: '01011112222', status: 'verified', cars: car, email: 'ma@x.com' });
    await setDoc(doc(d, 'members/mb'), { name: 'B', phone: '01033334444', status: 'verified', cars: car, email: 'mb@x.com' });
    await setDoc(doc(d, 'members/ma/care/r1'), { kind: 'tire', date: '2026-12-01' });
    await setDoc(doc(d, 'memberCatalog/t1'), { kind: 'tire', name: 'T', on: true });
    await setDoc(doc(d, 'teslaNews/feed'), { items: [] });
    const inv = { name: 'C', phone: '01055556666', cars: car, memberNo: 'OC-0003', refCode: 'ABC123', used: false, exp: new Date(Date.now() + 864e5) };
    await setDoc(doc(d, 'memberInvites/invaaaaaaaaaaaaaaaaaaaaa1'), inv);
    await setDoc(doc(d, 'memberInvites/invaaaaaaaaaaaaaaaaaaaaa2'), { ...inv, exp: new Date(Date.now() - 1000) });
    await setDoc(doc(d, 'memberRequests/q1'), { uid: 'ma', kind: 'tire', status: 'new' });
    await uploadBytes(ref(c.storage(), 'memberDocs/ma/abcdefghijkm.pdf'), img, { contentType: 'application/pdf' });
  });
  const FA = ma.firestore(), FB = mb.firestore(), FC = mc.firestore();
  await t('회원 기록: 본인 조회', ok(getDocs(collection(FA, 'members/ma/care'))));
  await t('회원 기록: 다른 회원 차단', no(getDocs(collection(FB, 'members/ma/care'))));
  await t('회원 기록: 본인 쓰기 차단', no(setDoc(doc(FA, 'members/ma/care/x'), { kind: 'tire' })));
  await t('회원 기록: 관리자 쓰기', ok(setDoc(doc(D, 'members/ma/care/x'), { kind: 'tire' })));
  await t('회원 상품: 인증 회원 조회', ok(getDocs(collection(FA, 'memberCatalog'))));
  await t('회원 상품: 미인증 차단', no(getDocs(collection(FC, 'memberCatalog'))));
  await t('회원 상품: 비로그인 차단', no(getDocs(collection(A, 'memberCatalog'))));
  await t('회원 상품: 회원 쓰기 차단', no(setDoc(doc(FA, 'memberCatalog/x'), { on: true })));
  await t('회원 NEWS: 인증 회원 조회', ok(getDoc(doc(FA, 'teslaNews/feed'))));
  await t('회원 NEWS: 일반 회원(미인증)도 조회', ok(getDoc(doc(FC, 'teslaNews/feed'))));
  await t('회원 NEWS: 익명 로그인 차단', no(getDoc(doc(an.firestore(), 'teslaNews/feed'))));
  await t('회원 NEWS: 비로그인 차단', no(getDoc(doc(A, 'teslaNews/feed'))));
  await t('회원 NEWS: 회원 쓰기 차단(서버만)', no(setDoc(doc(FA, 'teslaNews/feed'), { items: [] })));
  const rq = (u, o = {}) => ({ uid: u, kind: 'tire', status: 'new', at: serverTimestamp(), name: 'A', phone: '01011112222', note: '견적', ...o });
  await t('회원 요청: 인증 회원 작성', ok(setDoc(doc(FA, 'memberRequests/q2'), rq('ma'))));
  await t('회원 요청: 다른 사람 이름 차단', no(setDoc(doc(FA, 'memberRequests/q3'), rq('mb'))));
  await t('회원 요청: 처리 상태로 작성 차단', no(setDoc(doc(FA, 'memberRequests/q4'), rq('ma', { status: 'done' }))));
  await t('회원 요청: 금액 넣기 차단', no(setDoc(doc(FA, 'memberRequests/q5'), rq('ma', { amount: 10 }))));
  await t('회원 요청: 미인증 작성 차단', no(setDoc(doc(FC, 'memberRequests/q6'), rq('mc'))));
  await t('회원 요청: 익명 작성 차단', no(setDoc(doc(an.firestore(), 'memberRequests/q7'), rq('an'))));
  await t('회원 요청: 본인 목록', ok(getDocs(query(collection(FA, 'memberRequests'), where('uid', '==', 'ma')))));
  await t('회원 요청: 남의 목록 차단', no(getDocs(query(collection(FB, 'memberRequests'), where('uid', '==', 'ma')))));
  await t('회원 요청: 회원 수정 차단', no(updateDoc(doc(FA, 'memberRequests/q1'), { status: 'done' })));
  // 제휴 매장 예약(v4.29): 매장·날짜·시간은 형식만, 확정 상태로 작성·매장 링크 문서 읽기는 차단
  await t('매장 예약: 인증 회원 작성(제공 동의)', ok(setDoc(doc(FA, 'memberRequests/q8'), rq('ma', { shopId: 's1', shopName: '매장', date: '2026-12-20', time: '14:00', consent: '2026-12-17' }))));
  await t('매장 예약: 제3자 제공 동의 없으면 차단', no(setDoc(doc(FA, 'memberRequests/q8b'), rq('ma', { shopId: 's1', shopName: '매장', date: '2026-12-20', time: '14:00' }))));
  await t('매장 예약: 날짜 형식 차단', no(setDoc(doc(FA, 'memberRequests/q9'), rq('ma', { shopId: 's1', date: '12월 20일' }))));
  await t('매장 예약: 확정 상태로 작성 차단', no(setDoc(doc(FA, 'memberRequests/q10'), rq('ma', { shopId: 's1', status: 'booked' }))));
  await t('매장 링크: 관리자 저장', ok(setDoc(doc(D, 'shopAccess/s1'), { key: 'k'.repeat(24) })));
  await t('매장 링크: 회원 읽기 차단', no(getDoc(doc(FA, 'shopAccess/s1'))));
  await t('회원: 알림 동의 변경', ok(updateDoc(doc(FA, 'members/ma'), { notify: true, odo: { pub: { km: 12000, at: 1 } } })));
  await t('회원: 알림 기기 토큰 저장', ok(updateDoc(doc(FA, 'members/ma'), { notify: true, pushToken: 't'.repeat(40) })));
  await t('회원: 잘못된 토큰 차단', no(updateDoc(doc(FA, 'members/ma'), { pushToken: 'short' })));
  await t('회원: 차량 정보 직접 수정 차단', no(updateDoc(doc(FA, 'members/ma'), { cars: [] })));
  await t('회원: 다른 회원 문서 수정 차단', no(updateDoc(doc(FB, 'members/ma'), { notify: true })));
  const S = p => ref(ma.storage(), p);
  await t('회원 서류: 본인 열람', ok(getBytes(S('memberDocs/ma/abcdefghijkm.pdf'))));
  await t('회원 서류: 다른 회원 차단', no(getBytes(ref(mb.storage(), 'memberDocs/ma/abcdefghijkm.pdf'))));
  await t('회원 서류: 비로그인 차단', no(getBytes(ref(anon.storage(), 'memberDocs/ma/abcdefghijkm.pdf'))));
  await t('회원 서류: 회원 올리기 차단', no(uploadBytes(S('memberDocs/ma/zzzzzzzzzzzz.pdf'), img, { contentType: 'application/pdf' })));
  await t('회원 서류: 관리자 올리기', ok(uploadBytes(ref(adm.storage(), 'memberDocs/ma/zzzzzzzzzzzz.pdf'), img, { contentType: 'application/pdf' })));
  // 초대: 같은 일괄 쓰기에서 초대 사용 + 회원 문서 생성
  const claim = (F, uid, t2, o = {}) => { const b = writeBatch(F), now = serverTimestamp();
    b.set(doc(F, 'members/' + uid), { name: 'C', phone: '01055556666', status: 'verified', email: uid + '@x.com', cars: car, memberNo: 'OC-0003', refCode: 'ABC123', invite: t2, verifiedAt: now, note: '', createdAt: now, ...o });
    b.update(doc(F, 'memberInvites/' + t2), { used: true, usedBy: uid, usedAt: now }); return b.commit(); };
  await t('초대: 목록 조회 차단', no(getDocs(collection(FC, 'memberInvites'))));
  await t('초대: 비로그인 조회 차단', no(getDoc(doc(A, 'memberInvites/invaaaaaaaaaaaaaaaaaaaaa1'))));
  await t('초대: 다른 차량으로 바꿔 사용 차단', no(claim(FC, 'mc', 'invaaaaaaaaaaaaaaaaaaaaa1', { cars: [{ id: 'hid', name: 'X' }] })));
  await t('초대: 초대만 사용 처리 차단', no(updateDoc(doc(FC, 'memberInvites/invaaaaaaaaaaaaaaaaaaaaa1'), { used: true, usedBy: 'mc', usedAt: serverTimestamp() })));
  await t('초대: 기한 지난 초대 차단', no(claim(FC, 'mc', 'invaaaaaaaaaaaaaaaaaaaaa2')));
  await t('초대: 사용 → 인증 회원', ok(claim(FC, 'mc', 'invaaaaaaaaaaaaaaaaaaaaa1')));
  await t('초대: 같은 초대 재사용 차단', no(claim(md.firestore(), 'md', 'invaaaaaaaaaaaaaaaaaaaaa1')));
  await t('초대: 인증 후 회원 상품 조회', ok(getDocs(collection(FC, 'memberCatalog'))));
  await t('회원: 직접 인증 상태 만들기 차단', no(setDoc(doc(md.firestore(), 'members/md'), { name: 'D', phone: '01077778888', note: '', status: 'verified', email: 'md@x.com', createdAt: serverTimestamp() })));
  // 휴대전화 로그인 회원(v3.33): 연락처 = 인증한 번호, 초대는 초대받은 번호로만
  const tel = (u, n) => env.authenticatedContext(u, { phone_number: n, firebase: { sign_in_provider: 'phone' } });
  const T1 = tel('t1', '+821055556666').firestore(), T2 = tel('t2', '+821099990000').firestore();
  await env.withSecurityRulesDisabled(c => Promise.all([setDoc(doc(c.firestore(), 'memberInvites/invaaaaaaaaaaaaaaaaaaaaa3'), { name: 'C', phone: '01055556666', cars: car, memberNo: 'OC-0003', refCode: 'ABC123', used: false, exp: new Date(Date.now() + 864e5) }), setDoc(doc(c.firestore(), 'memberInvites/invaaaaaaaaaaaaaaaaaaaaa4'), { name: 'C', phone: '01055556666', cars: car, memberNo: 'OC-0003', refCode: 'ABC123', used: false, exp: new Date(Date.now() + 864e5) })]));
  const ask = (n, ph) => ({ name: n, phone: ph, note: '', status: 'pending', requestedAt: serverTimestamp(), email: '', createdAt: serverTimestamp() });
  await t('전화 회원: 다른 번호로 인증 요청 차단', no(setDoc(doc(T2, 'members/t2'), ask('E', '01011110000'))));
  await t('전화 회원: 내 번호로 인증 요청', ok(setDoc(doc(T2, 'members/t2'), ask('E', '01099990000'))));
  await t('전화 회원: 미인증 회원 상품 차단', no(getDocs(collection(T2, 'memberCatalog'))));
  await t('전화 회원: 남의 번호 초대 사용 차단', no(claim(T2, 't2', 'invaaaaaaaaaaaaaaaaaaaaa4', { email: '' })));
  await t('전화 회원: 초대받은 번호로 사용 → 인증', ok(claim(T1, 't1', 'invaaaaaaaaaaaaaaaaaaaaa3', { email: '' })));
  await t('전화 회원: 인증 후 회원 상품 조회', ok(getDocs(collection(T1, 'memberCatalog'))));
  await t('전화 회원: 본인 문서 조회', ok(getDoc(doc(T1, 'members/t1'))));
  await t('전화 회원: 남의 문서 차단', no(getDoc(doc(T2, 'members/t1'))));
  // 구글·카카오 간편 로그인(v4.5): 휴대전화 번호를 연결한 계정만 회원 로그인
  const soc = (u, pv, n) => env.authenticatedContext(u, { email: u + '@g.com', ...(n ? { phone_number: n } : {}), firebase: { sign_in_provider: pv } });
  const G1 = soc('g1', 'google.com', '+821044445555').firestore(), G0 = soc('g0', 'google.com').firestore(), K1 = soc('k1', 'oidc.kakao', '+821066667777').firestore(), X1 = soc('x1', 'facebook.com', '+821011112222').firestore();
  await t('간편 로그인: 번호 연결 안 한 구글 계정 차단', no(setDoc(doc(G0, 'members/g0'), ask('G', '01044445555'))));
  await t('간편 로그인: 구글 + 연결 번호로 인증 요청', ok(setDoc(doc(G1, 'members/g1'), ask('G', '01044445555'))));
  await t('간편 로그인: 구글 + 다른 번호 차단', no(setDoc(doc(K1, 'members/k1'), ask('K', '01044445555'))));
  await t('간편 로그인: 카카오 + 연결 번호로 인증 요청', ok(setDoc(doc(K1, 'members/k1'), ask('K', '01066667777'))));
  await t('간편 로그인: X + 연결 번호로 인증 요청', ok(setDoc(doc(soc('t9', 'twitter.com', '+821088889999').firestore(), 'members/t9'), ask('T', '01088889999'))));
  await t('로그인 방식: 지금 공급자로 저장', ok(setDoc(doc(soc('v1', 'oidc.kakao', '+821012120000').firestore(), 'members/v1'), { ...ask('V', '01012120000'), via: 'oidc.kakao' })));
  await t('로그인 방식: 다른 공급자로 꾸미기 차단', no(setDoc(doc(soc('v2', 'google.com', '+821012120001').firestore(), 'members/v2'), { ...ask('V', '01012120001'), via: 'oidc.kakao' })));
  await t('간편 로그인: 다른 제공자 차단', no(setDoc(doc(X1, 'members/x1'), ask('X', '01011112222'))));
  await t('간편 로그인: 본인 문서 조회, 남의 문서 차단', Promise.all([ok(getDoc(doc(G1, 'members/g1'))), no(getDoc(doc(G1, 'members/k1')))]));
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'memberInvites/invaaaaaaaaaaaaaaaaaaaaa5'), { name: 'G', phone: '01044445555', cars: car, memberNo: 'OC-0005', refCode: 'ABC125', used: false, exp: new Date(Date.now() + 864e5) }));
  const G2 = soc('g2', 'google.com', '+821044445555').firestore();
  await t('간편 로그인: 초대받은 번호로 사용 → 인증', ok(claim(G2, 'g2', 'invaaaaaaaaaaaaaaaaaaaaa5', { email: 'g2@g.com', name: 'G', phone: '01044445555', memberNo: 'OC-0005', refCode: 'ABC125' })));
  await t('간편 로그인: 인증 후 회원 상품 조회', ok(getDocs(collection(G2, 'memberCatalog'))));
  // 일반 회원(v4.10): 누구나 가입, 관심차량·입고 모델만 본인이 저장. 일반 회원은 회원 상품을 못 본다
  const join = (ph, x = {}) => ({ phone: ph, status: 'member', email: '', createdAt: serverTimestamp(), via: 'oidc.kakao', wish: [{ i: 'car000001', p: 4890 }], want: ['Model Y'], ...x });
  const J1 = soc('j1', 'oidc.kakao', '+821030300000').firestore();
  await t('일반 회원: 카카오 + 연결 번호로 가입', ok(setDoc(doc(J1, 'members/j1'), join('01030300000'))));
  await t('일반 회원: 가입하며 스스로 인증 회원 차단', no(setDoc(doc(soc('j2', 'oidc.kakao', '+821030300001').firestore(), 'members/j2'), join('01030300001', { status: 'verified' }))));
  await t('일반 회원: 다른 번호로 가입 차단', no(setDoc(doc(soc('j3', 'oidc.kakao', '+821030300002').firestore(), 'members/j3'), join('01030300009'))));
  await t('일반 회원: 다른 칸(cars) 넣어 가입 차단', no(setDoc(doc(soc('j4', 'oidc.kakao', '+821030300003').firestore(), 'members/j4'), join('01030300003', { cars: car }))));
  await t('일반 회원: 없는 모델 입고 알림 차단', no(setDoc(doc(soc('j5', 'oidc.kakao', '+821030300004').firestore(), 'members/j5'), join('01030300004', { want: ['Cybertruck'] }))));
  await t('일반 회원: 처리방침 판과 함께 가입', ok(setDoc(doc(soc('j6', 'oidc.kakao', '+821030300006').firestore(), 'members/j6'), join('01030300006', { privacyVer: '2026-12-17' }))));
  await t('일반 회원: 본인 탈퇴(문서 삭제)', ok(deleteDoc(doc(soc('j6', 'oidc.kakao', '+821030300006').firestore(), 'members/j6'))));
  await t('일반 회원: 남의 문서 삭제 차단', no(deleteDoc(doc(soc('j7', 'oidc.kakao', '+821030300007').firestore(), 'members/j1'))));
  await t('일반 회원: 가입 경로(src) 함께 저장', ok(setDoc(doc(soc('j8', 'oidc.kakao', '+821030300008').firestore(), 'members/j8'), join('01030300008', { src: { source: 'kakao', medium: 'share' } }))));
  await t('일반 회원: 가입 경로에 다른 칸 차단', no(setDoc(doc(soc('j9', 'oidc.kakao', '+821030300009').firestore(), 'members/j9'), join('01030300009', { src: { source: 'kakao', phone: '010' } }))));
  await t('일반 회원: 관심차량 저장', ok(updateDoc(doc(J1, 'members/j1'), { wish: [{ i: 'car000002', p: 4000 }], want: ['Model 3', 'Model Y'] })));
  await t('일반 회원: 관심차량과 함께 상태 바꾸기 차단', no(updateDoc(doc(J1, 'members/j1'), { wish: [], status: 'verified' })));
  await t('일반 회원: 61대 이상 차단', no(updateDoc(doc(J1, 'members/j1'), { wish: Array.from({ length: 61 }, (_, k) => ({ i: 'c' + k, p: 1 })) })));
  await t('일반 회원: 회원 상품 조회 차단', no(getDocs(collection(J1, 'memberCatalog'))));
  await t('일반 회원: 오너 인증 요청으로 올리기', ok(updateDoc(doc(J1, 'members/j1'), { name: '김', note: '', status: 'pending', requestedAt: serverTimestamp(), via: 'oidc.kakao' })));
  await t('인증 회원: 관심차량 저장', ok(updateDoc(doc(G2, 'members/g2'), { wish: [{ i: 'car000003', p: 5000 }] })));
}
// 계약금 결제: 결제 기록·잠금은 서버만 쓴다. 설정은 관리자만, 테스트 키만
{
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'payments/pt1'), { amount: 1000000, status: 'paid', vehicleId: 'pub' }));
  const PC = env.authenticatedContext('payc'), P = PC.firestore();
  for (const [who, F] of [['비로그인', A], ['고객 계정', P]]) {
    await t(`${who}: 결제 기록 읽기·만들기·금액 변경 차단`, Promise.all([no(getDoc(doc(F, 'payments/pt1'))), no(setDoc(doc(F, 'payments/ptx'), { amount: 1, status: 'paid' })), no(updateDoc(doc(F, 'payments/pt1'), { amount: 1 })), no(deleteDoc(doc(F, 'payments/pt1')))]));
    await t(`${who}: 결제 잠금·횟수 기록 차단`, Promise.all([no(setDoc(doc(F, 'payLocks/pub'), { orderId: 'x', at: 0 })), no(setDoc(doc(F, 'payQuota/x'), { n: 0 }))]));
    await t(`${who}: 결제 설정 차단`, Promise.all([no(getDoc(doc(F, 'appSettings/payment'))), no(setDoc(doc(F, 'appSettings/payment'), { enabled: true, deposit: 1, refundText: '' }))]));
  }
  await t('관리자: 결제 기록 읽기, 쓰기·금액 변경 차단', Promise.all([ok(getDoc(doc(D, 'payments/pt1'))), no(updateDoc(doc(D, 'payments/pt1'), { amount: 1 })), no(setDoc(doc(D, 'payments/pty'), { amount: 1 })), no(getDoc(doc(D, 'payLocks/pub')))]));
  await t('관리자: 결제 설정 저장(테스트 키)', ok(setDoc(doc(D, 'appSettings/payment'), { enabled: true, deposit: 100, refundText: '실차 확인 후 취소 시 환불', clientKey: 'test_gck_docs_Ovk5rk1EwkEbP0W43n07xlzm', updatedAt: serverTimestamp() })));
  await t('관리자: 실결제 키·범위 밖 금액·모르는 항목 차단', Promise.all([no(setDoc(doc(D, 'appSettings/payment'), { enabled: true, deposit: 100, refundText: '', clientKey: 'live_gck_abcdefgh' })), no(setDoc(doc(D, 'appSettings/payment'), { enabled: true, deposit: 0, refundText: '' })), no(setDoc(doc(D, 'appSettings/payment'), { enabled: true, deposit: 1001, refundText: '' })), no(setDoc(doc(D, 'appSettings/payment'), { enabled: true, deposit: 100, refundText: '', secretKey: 'test_gsk_x' }))]));
}
// 대표 프로필의 비공개 원본, 공개 항목과 공개 이미지 축소본을 같은 작업으로 저장한다.
{
  const source = 'representativeProfiles/private', exposed = 'representativeProfiles/public';
  const path = 'representativeProfile/photo_12345678901234567890.jpg';
  const fields = { name: '대표', phone: '010-0000-0000', tone: '담백하게', photoPath: path };
  const publish = (db, visible, publicFields, images = {}) => {
    const batch = writeBatch(db);
    batch.set(doc(db, source), { fields, visible, updatedAt: serverTimestamp() });
    batch.set(doc(db, exposed), { fields: publicFields, images, updatedAt: serverTimestamp() });
    return batch.commit();
  };
  await t('대표 프로필: 원본과 공개본 동시 저장', ok(publish(D, ['name'], { name: fields.name })));
  await t('대표 프로필: 비회원·고객은 공개 항목만 조회', Promise.all([A, env.authenticatedContext('cust').firestore()].map(async db => {
    await no(getDoc(doc(db, source)));
    assert.deepStrictEqual((await getDoc(doc(db, exposed))).data().fields, { name: fields.name });
    await no(publish(db, ['name'], { name: fields.name }));
  })));
  await t('대표 프로필: AI 전용 말투·선택하지 않은 연락처 공개 차단', (async () => {
    await no(publish(D, ['name', 'tone'], { name: fields.name, tone: fields.tone }));
    await no(publish(D, ['name'], { name: fields.name, phone: fields.phone }));
  })());
  await t('대표 프로필: 공개 사진의 원본은 관리자만 조회', (async () => {
    const image = { path, contentType: 'image/jpeg', data: Buffer.from(img).toString('base64') };
    await ok(uploadBytes(ref(adm.storage(), path), img, { contentType: 'image/jpeg' }));
    await no(publish(D, ['photoPath'], { photoPath: path }));
    await ok(publish(D, ['photoPath'], { photoPath: path }, { photoPath: image }));
    await ok(getBytes(ref(adm.storage(), path)));
    await no(getBytes(ref(anon.storage(), path)));
    assert.deepStrictEqual((await getDoc(doc(A, exposed))).data().images.photoPath, image);
    await ok(publish(D, [], {}));
    assert.deepStrictEqual((await getDoc(doc(A, exposed))).data().images, {});
  })());
}
/* ---------- 알림: 푸시 토큰·가격 알림 신청·문자 설정 ---------- */
{
  const B = env.authenticatedContext('boss').firestore(), C = env.authenticatedContext('cust').firestore();
  await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), 'homepageSettings/main'), { formsOpen: true }); });
  const tok = uid => ({ uid, token: 'x'.repeat(40), ua: 'test', at: serverTimestamp() });
  await t('푸시: 관리자 내 기기 등록', ok(setDoc(doc(D, 'pushTokens/t1'), tok('adm'))));
  await t('푸시: 남의 uid로 등록 차단', no(setDoc(doc(D, 'pushTokens/t2'), tok('boss'))));
  await t('푸시: 고객 등록 차단', no(setDoc(doc(C, 'pushTokens/t3'), tok('cust'))));
  await t('푸시: 다른 관리자 토큰 조회 차단', no(getDoc(doc(B, 'pushTokens/t1'))));
  await t('푸시: 내 기기 알림 종류 끄기', ok(updateDoc(doc(D, 'pushTokens/t1'), { off: ['visit', 'sell'], at: serverTimestamp() })));
  await t('푸시: 없는 알림 종류 차단', no(updateDoc(doc(D, 'pushTokens/t1'), { off: ['spam'], at: serverTimestamp() })));
  await t('푸시: 내 토큰 삭제', ok(deleteDoc(doc(D, 'pushTokens/t1'))));
  const pa = (o = {}) => ({ vehicleId: 'pub123', vehicleName: 'Model Y', phone: '01012345678', want: 4000, consent: true, consentVer: '2026-12-01', sid: 's', createdAt: serverTimestamp(), ...o });
  await t('가격 알림: 비로그인 신청', ok(setDoc(doc(A, 'priceAlerts/p1'), pa())));
  await t('가격 알림: 동의 없음 차단', no(setDoc(doc(A, 'priceAlerts/p2'), pa({ consent: false }))));
  await t('가격 알림: 유선 번호 차단', no(setDoc(doc(A, 'priceAlerts/p3'), pa({ phone: '0212345678' }))));
  await t('가격 알림: 서버 필드(sent) 위조 차단', no(setDoc(doc(A, 'priceAlerts/p4'), { ...pa(), sent: 0 })));
  await t('가격 알림: 고객 조회 차단', no(getDoc(doc(A, 'priceAlerts/p1'))));
  await t('가격 알림: 관리자 조회', ok(getDoc(doc(D, 'priceAlerts/p1'))));
  await t('가격 알림: 관리자 중지', ok(updateDoc(doc(D, 'priceAlerts/p1'), { active: false })));
  await t('가격 알림: 관리자 번호 변경 차단', no(updateDoc(doc(D, 'priceAlerts/p1'), { phone: '01099998888' })));
  await env.withSecurityRulesDisabled(async c => { await setDoc(doc(c.firestore(), 'homepageSettings/main'), { formsOpen: false }); });
  await t('가격 알림: 온라인 접수 꺼지면 차단', no(setDoc(doc(A, 'priceAlerts/p5'), pa())));
  const NC = { on: true, from: '0212345678', pfId: '', tpl: { stock: '', price: '' } };
  await t('문자 설정: 대표 저장', ok(setDoc(doc(B, 'appSettings/notify'), NC)));
  await t('문자 설정: 개발자 저장 차단', devNo(setDoc(doc(D, 'appSettings/notify'), NC)));
  await t('문자 설정: 모르는 필드 차단', no(setDoc(doc(B, 'appSettings/notify'), { ...NC, key: 'secret' })));
  await t('발송 기록: 관리자 쓰기 차단', no(setDoc(doc(B, 'notifyLogs/l1'), { status: 'sent' })));
  await t('발송 기록: 관리자 조회', ok(getDocs(collection(D, 'notifyLogs'))));
  const pp = (o = {}) => ({ kind: 'price', token: 't'.repeat(40), vehicleId: 'pub123', vehicleName: 'Model Y', want: 4000, sid: 's', createdAt: serverTimestamp(), ...o });
  await t('고객 푸시: 가격 알림 신청', ok(setDoc(doc(A, 'pushAlerts/a1'), pp())));
  await t('고객 푸시: 입고 알림 신청', ok(setDoc(doc(A, 'pushAlerts/a2'), { kind: 'stock', model: 'Model Y', token: 't'.repeat(40), createdAt: serverTimestamp() })));
  await t('고객 푸시: 모르는 모델 차단', no(setDoc(doc(A, 'pushAlerts/a3'), { kind: 'stock', model: 'Cybertruck', token: 't'.repeat(40), createdAt: serverTimestamp() })));
  await t('고객 푸시: 연락처 필드 차단', no(setDoc(doc(A, 'pushAlerts/a4'), { ...pp(), phone: '01012345678' })));
  await t('고객 푸시: 발송 기록 위조 차단', no(setDoc(doc(A, 'pushAlerts/a5'), { ...pp(), sent: 0 })));
  await t('고객 푸시: 고객 조회 차단', no(getDoc(doc(A, 'pushAlerts/a1'))));
  await t('고객 푸시: 고객 수정 차단', no(updateDoc(doc(A, 'pushAlerts/a1'), { want: 1 })));
  await t('고객 푸시: 관리자 조회', ok(getDoc(doc(D, 'pushAlerts/a1'))));
}
/* ---------- 내 차 판매(휴대전화 인증) 견적 ---------- */
{
  await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'homepageSettings/main'), { formsOpen: true, analytics: true }));
  const NOW = Math.floor(Date.now() / 1000), OLD = NOW - 2 * 3600;
  const ph = (u, n, at = NOW) => env.authenticatedContext(u, { phone_number: n, auth_time: at, firebase: { sign_in_provider: 'phone' } });
  const P1 = ph('p1', '+821012345678'), P2 = ph('p2', '+821099998888'), EM = env.authenticatedContext('p1', { email: 'a@b.c', firebase: { sign_in_provider: 'password' } });
  const F1 = P1.firestore(), F2 = P2.firestore(), id = 'p1_Y2022';
  const Q = (o = {}) => ({ uid: 'p1', phone: '01012345678', status: 'new', car: { model: 'Model Y', trim: 'Long Range AWD', year: '2022', km: '3~6만' }, more: { ap: 'FSD', acc: ['무사고'] }, nMore: 2, purpose: 'sell', want: [], timing: '', ad: false, consentVer: 'v', member: false, photos: 0, authAt: NOW, consentAt: serverTimestamp(), createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...o });
  const L = (o = {}) => ({ type: 'sell', origin: 'web', status: 'new', phone: '01012345678', verified: 'phone', ad: false, detail: { model: 'Model Y', year: '2022', km: '3~6만 km', kind: '판매' }, consent: true, consentVer: 'v', authAt: NOW, consentAt: serverTimestamp(), createdAt: serverTimestamp(), ...o });
  const put = (F, qid, q, l) => { const b = writeBatch(F); b.set(doc(F, 'sellQuotes', qid), q); b.set(doc(F, 'leads', qid), l); return b.commit(); };
  await t('견적: 견적만 단독 생성 차단', no(setDoc(doc(F1, 'sellQuotes', id), Q())));
  await t('견적: 다른 번호로 저장 차단', no(put(F1, id, Q({ phone: '01099998888' }), L({ phone: '01099998888' }))));
  await t('견적: 다른 사람 uid 문서번호 차단', no(put(F1, 'p2_Y2022', Q(), L())));
  await t('견적: 가격·상태 직접 입력 차단', no(put(F1, id, Q({ offer: 3000 }), L())));
  await t('견적: 이메일 로그인(회원)으로 접수 차단', no(put(EM.firestore(), id, Q(), L())));
  await t('견적: 비로그인 접수 차단', no(put(env.unauthenticatedContext().firestore(), id, Q(), L())));
  await t('견적: 2시간 전 인증 세션으로 접수 차단', no(put(ph('p1', '+821012345678', OLD).firestore(), id, Q({ authAt: OLD }), L({ authAt: OLD }))));
  await t('견적: 인증 시각 위조 차단', no(put(F1, id, Q({ authAt: NOW - 5 }), L({ authAt: NOW - 5 }))));
  await t('견적: 동의 시각 없이 접수 차단', (async () => { const q = Q(), l = L(); delete q.consentAt; delete l.consentAt; await no(put(F1, id, q, l)); })());
  await t('견적: 인증 번호로 접수', ok(put(F1, id, Q(), L())));
  await t('견적: 같은 번호·같은 차량 중복 접수 차단', no(put(F1, id, Q(), L())));
  await t('견적: 본인 목록 읽기', ok(getDocs(query(collection(F1, 'sellQuotes'), where('uid', '==', 'p1')))));
  await t('견적: 다른 번호는 읽기 차단', Promise.all([no(getDoc(doc(F2, 'sellQuotes', id))), no(getDocs(query(collection(F2, 'sellQuotes'), where('uid', '==', 'p1'))))]));
  await t('견적: 고객은 상담(leads) 읽기 차단', no(getDoc(doc(F1, 'leads', id))));
  await t('견적: 추가 정보·사진 수·재견적 요청', ok(updateDoc(doc(F1, 'sellQuotes', id), { more: { ap: 'FSD', soh: '92' }, nMore: 2, photos: 2, reqAt: serverTimestamp(), updatedAt: serverTimestamp() })));
  await t('견적: 고객이 제안 가격·상태 변경 차단', Promise.all([no(updateDoc(doc(F1, 'sellQuotes', id), { offer: 9999, updatedAt: serverTimestamp() })), no(updateDoc(doc(F1, 'sellQuotes', id), { status: 'done', updatedAt: serverTimestamp() }))]));
  await t('견적: 사진 수 줄이기·13장 차단', Promise.all([no(updateDoc(doc(F1, 'sellQuotes', id), { photos: 1, updatedAt: serverTimestamp() })), no(updateDoc(doc(F1, 'sellQuotes', id), { photos: 13, updatedAt: serverTimestamp() }))]));
  await t('견적: 허용 외 상세 항목 차단', no(updateDoc(doc(F1, 'sellQuotes', id), { more: { price: '1' }, updatedAt: serverTimestamp() })));
  await t('견적: 다른 번호가 수정 차단', no(updateDoc(doc(F2, 'sellQuotes', id), { nMore: 0, updatedAt: serverTimestamp() })));
  await t('견적 사진: 본인 견적에 올리기', ok(uploadBytes(ref(P1.storage(), `sellQuotes/${id}/0.jpg`), img, { contentType: 'image/jpeg' })));
  await t('견적 사진: 덮어쓰기·12번 이상·다른 번호 차단', Promise.all([no(uploadBytes(ref(P1.storage(), `sellQuotes/${id}/0.jpg`), img, { contentType: 'image/jpeg' })), no(uploadBytes(ref(P1.storage(), `sellQuotes/${id}/12.jpg`), img, { contentType: 'image/jpeg' })), no(uploadBytes(ref(P2.storage(), `sellQuotes/${id}/1.jpg`), img, { contentType: 'image/jpeg' }))]));
  await t('견적 사진: 고객 열람 차단, 관리자 열람', Promise.all([no(getBytes(ref(P1.storage(), `sellQuotes/${id}/0.jpg`))), ok(getBytes(ref(adm.storage(), `sellQuotes/${id}/0.jpg`)))]));
  await t('관리자: 견적 제안·상태 동기화', ok((() => { const b = writeBatch(D); b.update(doc(D, 'sellQuotes', id), { status: 'offer', offer: 3200, validUntil: '2026-12-31', updatedAt: serverTimestamp() }); b.update(doc(D, 'leads', id), { status: 'offer', checked: { km: 41000 } }); return b.commit(); })()));
  await t('관리자: 견적 주인·번호 변경 차단', no(updateDoc(doc(D, 'sellQuotes', id), { uid: 'p2' })));
  await t('견적: 고객이 제안 가격 확인', (async () => { const d = (await getDoc(doc(F1, 'sellQuotes', id))).data(); assert.equal(d.offer, 3200); assert.equal(d.checked, undefined); })());
  await t('견적: 접수 꺼짐이면 새 접수 차단', (async () => { await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'homepageSettings/main'), { formsOpen: false })); await no(put(F2, 'p2_Y2022', Q({ uid: 'p2', phone: '01099998888' }), L({ phone: '01099998888' }))); await env.withSecurityRulesDisabled(c => setDoc(doc(c.firestore(), 'homepageSettings/main'), { formsOpen: true, analytics: true })); })());
  await t('관리자: 접수 삭제', ok((() => { const b = writeBatch(D); b.delete(doc(D, 'sellQuotes', id)); b.delete(doc(D, 'leads', id)); return b.commit(); })()));
}
console.log(`\n통과 ${n}건`, process.exitCode ? '(실패 있음)' : '(전체 통과)');
await env.cleanup(); process.exit();
