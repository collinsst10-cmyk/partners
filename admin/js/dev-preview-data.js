import { newVehicle } from '../../js/core/model.js';

export const SAMPLE_ID = 'previewhighland';
export const SAMPLE_Y = 'previewmodely', SAMPLE_YJ = 'previewmodelyj'; // 대표 직접 점검 탑뷰(Model Y 구형·주니퍼) 확인용

export function sampleDetail(state, id = SAMPLE_ID) {
  if (state === 'empty') return {};
  const full = state === 'complete', yj = id === SAMPLE_YJ, y = id === SAMPLE_Y || yj;
  const asset = path => new URL(`../../${path}`, import.meta.url).href;
  const video = asset('admin/preview-fixtures/highland.webm');
  const day = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  const vehicle = Object.assign(newVehicle(), {
    id: SAMPLE_ID, model: 'Model 3', trim: 'Highland Long Range', year: 2024, firstReg: '2024-05-15',
    km: 24500, price: 3890, status: 'available', drive: '사륜(AWD)', extColor: '화이트', intColor: '블랙',
    dealerNote: '출퇴근부터 장거리까지 두루 타기 좋은 하이랜드입니다.',
    intro: full ? '조용한 실내와 편안한 승차감이 좋았습니다. 평소 고속도로를 자주 타는 분께 추천합니다.' : '',
    videoUrl: full ? video : '', videoTitle: '하이랜드 외관·실내 예시 영상',
  });
  if (y) Object.assign(vehicle, { id, model: 'Model Y', trim: 'Long Range', year: yj ? 2025 : 2022, firstReg: yj ? '2025-06-10' : '2022-03-10', km: 41200, price: 4350, dealerNote: '가족과 함께 타기 좋은 Model Y입니다.', videoTitle: '외관·실내 예시 영상' });
  Object.assign(vehicle.condition, { options: full ? '통풍 시트\n프리미엄 오디오\n2열 디스플레이\n열선 스티어링 휠' : '통풍 시트' });
  if (full) {
    for (const field of ['accident', 'frame', 'insurance', 'flood', 'total', 'usage']) vehicle.condition[field] = { v: 'none', note: '가상 점검 자료 기준' };
    Object.assign(vehicle.ev, { soh: 96, sohDate: day, range: 455, warranty: '2032년 5월까지 (가상)' });
    Object.assign(vehicle.tesla, { hw: 'HW4', ap: 'basic' });
    Object.assign(vehicle.legal, { owners: 1, region: '경남', histSrc: '가상 차량 이력', histAt: day, inspectionNo: '예시-2024-001' });
  }
  const media = [[y ? 'assets/lineup/model-y.webp' : 'assets/lineup/model-3.webp', '외관', 'f45', '외관 참고 이미지'], ...(full ? [['assets/opt/white.webp', '실내', 'seatf', '실내 참고 이미지']] : [])].map(([path, category, shot, note]) => {
    const url = asset(path);
    return { s: url, m: url, l: url, w: 1080, h: 810, actual: false, category, shot, note };
  });
  return {
    vehicle, media, home: { brandName: 'PARTNERS', formsOpen: true, askLive: false, analytics: false },
    dealer: { name: '예시', title: '대표', photoUrl: asset('assets/brand/partners-mascot.webp') },
    fixture: { booking: { on: true, days: [0, 1, 2, 3, 4, 5, 6], from: '10:00', to: '18:00', lead: 1, horizon: 21, step: 60 }, video },
    value: full ? { asOf: day, n: 8, med: 4080, lo: 3790, hi: 4320, kind: 'ask', sources: ['가상 시세 자료'] } : null,
    report: full ? { published: true, checkedAt: day, summary: '충전과 주행은 양호하고, 앞 범퍼 하단에 생활 흠집이 있습니다.', items: {
      battery: { s: 'ok', note: 'SOH 96%' }, exterior: { s: 'note', note: '앞 범퍼 하단 생활 흠집' },
      charging: { s: 'ok' }, interior: { s: 'ok' }, driving: { s: 'ok' }, electronics: { s: 'ok' }, tire: { s: 'fair' }, software: { s: 'ok' },
    }, ...(y ? { checker: '예시 대표', summary: '배터리와 충전은 양호합니다. 앞 범퍼 하단 생활 흠집과 앞 타이어 마모는 미리 알려 드립니다.',
      items: { battery: { s: 'ok', note: 'SOH 96%' }, charging: { s: 'ok', note: '완속·급속 정상' }, exterior: { s: 'note', note: '앞 범퍼 하단 생활 흠집' }, interior: { s: 'ok', note: '생활감 적음' },
        driving: { s: 'ok', note: '소음·진동 없음' }, electronics: { s: 'ok' }, tire: { s: 'fair', note: '앞 타이어 마모 진행' }, software: { s: 'unknown' } },
      marks: [{ view: 'front', x: 34, y: 78, kind: 'scratch', note: '앞 범퍼 하단, 약 3cm', mid: '' }], battery: { method: '차량 진단 화면', cond: '완충 후 측정', doc: '', note: '' } } : {}) } : y ? { published: true, checkedAt: day, checker: '예시 대표', items: { battery: { s: 'ok', note: 'SOH 96%' }, exterior: { s: 'note', note: '앞 범퍼 하단 생활 흠집' } } } : null,
    docs: full ? [{ id: 'preview-inspection', kind: '성능·상태점검기록부', title: '성능·상태점검 예시', date: day, url: asset('admin/preview-fixtures/inspection.svg') }] : [],
  };
}
