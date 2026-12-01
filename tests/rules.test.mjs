// 보안 규칙 테스트. 실행: tests/README.md 참고
import { initializeTestEnvironment, assertSucceeds as ok, assertFails as no } from '@firebase/rules-unit-testing';
import { readFileSync } from 'node:fs';
import { doc, getDoc, setDoc, updateDoc, deleteDoc, collection, query, where, getDocs, writeBatch, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytes, getBytes, deleteObject, listAll } from 'firebase/storage';
import assert from 'node:assert';
const R = process.env.ROOT;
const env = await initializeTestEnvironment({ projectId: 'demo-partners',
  firestore: { rules: readFileSync(R + '/firestore.rules', 'utf8'), host: '127.0.0.1', port: 8080 },
  storage: { rules: readFileSync(R + '/storage.rules', 'utf8'), host: '127.0.0.1', port: 9199 } });
await env.clearFirestore();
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
await t('관리자: 이미지 외 업로드 차단', no(uploadBytes(ref(adm.storage(), 'vehicles/hid/a.html'), img, { contentType: 'text/html' })));
await t('관리자: 신규는 비공개로만 생성', no(setDoc(doc(D, 'vehicles/n1'), V({ published: true }))));
await t('관리자: 신규 생성', ok(setDoc(doc(D, 'vehicles/n1'), V())));
await t('관리자: 공개 문서에 메모 저장 차단', no(updateDoc(doc(D, 'vehicles/n1'), { memo: 'x', rev: 2 })));
await t('관리자: 오래된 수정본 저장 차단', no(updateDoc(doc(D, 'vehicles/n1'), { price: 9, rev: 1 })));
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
console.log(`\n통과 ${n}건`, process.exitCode ? '(실패 있음)' : '(전체 통과)');
await env.cleanup(); process.exit();
