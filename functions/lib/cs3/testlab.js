// CONTENT STUDIO 3.0 실제 비교 테스트 준비(v5.140, PHASE 16). 유료 실행 없이 테스트 프로젝트·장면·견적만 만든다.
// 생성은 장면 스튜디오의 MODEL ARENA(견적 → 대표 승인 → 예약 → 제출)로만 한다. 여기 견적은 공식 단가 × 길이(최대 비용, 재생성 제외).
import { estimateCost, validateInput } from '../cs2/adapters.js';

const sc = (id, title, secs, prompt, o = {}) => ({ id, title, secs, gen: 'ai_video', prompt, cam: o.cam || 'wide', move: o.move || 'orbit', lens: o.lens || '35mm', light: o.light || 'studio key light', goal: o.goal || '', genWhy: o.genWhy || '실촬영으로 만들 수 없는 연출', say: o.say || '', ...o });
export const TESTS = {
  A: { name: 'TEST A · 실사 자동차 광고', kind: 'brand', ratio: '16:9', res: '1080p', what: '흰색 전기 SUV · 검은 스튜디오 · 헤드라이트 점등 · 전면→측면 카메라 이동 · 외형·휠 유지', check: ['look', 'wheel', 'lamp'],
    scenes: [sc('a1', '헤드라이트 점등', 5, 'A white electric SUV in a pitch-black studio, headlights switch on, slow push-in from the front, glossy reflections on the floor, no logos', { cam: 'medium', move: 'push', goal: '첫 2초 Hook: 빛이 켜지는 순간' }),
      sc('a2', '전면에서 측면으로', 8, 'Camera orbits from the front to the side of the same white electric SUV, wheels keep the same design, soft rim light, black studio, no logos', { move: 'orbit', goal: '차 비율과 휠 디자인을 보여 줌' })] },
  B: { name: 'TEST B · 자동차 액션', kind: 'brand', ratio: '16:9', res: '1080p', what: '두 차량 주행 · 차선·바퀴·속도·물리 · 동적 카메라 추적', check: ['grip', 'drive', 'wheel'],
    scenes: [sc('b1', '나란히 달리기', 6, 'Two electric sedans, one white and one black, drive side by side on a wet coastal highway at dusk, tracking shot, wheels rotate correctly, tires grip the road, spray from tires, no logos', { cam: 'tracking', move: 'pan', lens: '50mm', light: 'dusk', physics: 'water spray', goal: '속도감' }),
      sc('b2', '코너 추월', 6, 'The white sedan overtakes in a sweeping curve, camera follows low behind, realistic weight transfer and body roll, lane markings stay straight, no logos', { cam: 'low', move: 'handheld', lens: '24mm', goal: '반전: 추월' })] },
  C: { name: 'TEST C · 차 배틀 애니메이션', kind: 'battle', ratio: '9:16', res: '1080p', what: '같은 캐릭터·차량 유지 · 등장·대결·반전·결말 · 장면 연결', check: ['keep', 'look'],
    scenes: ['등장', '대결', '반전', '결말'].map((t, i) => sc(`c${i + 1}`, t, 5, `Stylized 3D animation, two cute electric cars as characters (white compact SUV with round eyes, grey sedan), scene: ${['they arrive in a snowy arena', 'they race through icy wind', 'the SUV keeps its battery warm and pulls ahead', 'they shake mirrors as friends'][i]}, same character design every scene, no real brand logos`, { cam: i % 2 ? 'tracking' : 'wide', move: i % 2 ? 'pan' : 'push', light: 'cold blue', goal: ['등장', '긴장', '반전', '보상'][i] })) },
  D: { name: 'TEST D · 한국어 AI 음성', kind: 'guide', voice: true, what: '같은 대사로 성우 비교 · FSD·kWh·주행거리·가격 발음 · 자연스러움·실제 길이', text: '이 모델 Y는 FSD 하드웨어 포를 갖췄고, 배터리 75kWh로 한 번 충전에 약 450km를 달려요. 가격은 4,290만 원이에요.' },
  E: { name: 'TEST E · 30초 완성본', kind: 'guide', ratio: '9:16', res: '1080p', what: '기획 → 음성 → 영상 → 편집 → 검수 → 채널별 내보내기 · 제작비·시간·품질 기록', full: true,
    scenes: [sc('e1', 'Hook', 3, 'Close-up of a frosted electric car windshield at dawn, defrost lines melting, no logos', { cam: 'close', move: 'push', goal: 'Hook' }), sc('e2', '핵심 1', 6, 'Electric SUV parked in a snowy garage, charging cable connected, warm light, no logos', { goal: '정보' }),
      { id: 'e3', title: '핵심 2(그래픽)', secs: 8, gen: 'motion', goal: '숫자 정보는 그래픽', genWhy: '' }, sc('e4', '보상', 6, 'Electric SUV drives out onto a clean snowy road at sunrise, tracking shot, no logos', { cam: 'tracking', move: 'pan', goal: '보상' }), { id: 'e5', title: 'CTA', secs: 4, gen: 'motion', goal: '상담 연결', genWhy: '' }] },
};
// 테스트별 견적: 쓸 수 있는 모델(usable)과 공식 단가는 있지만 아직 못 쓰는 모델을 나눠 보인다. maxWon = 모델별 최대(쓸 수 있는 것 중) 합계가 아니라 '모델 1개로 전부 만들 때'의 최댓값
export function quoteTest(T, list, fx = 1450) {
  if (T.voice) {
    const v = list.filter(m => m.kind === 'voice' && !m.mock && m.price).map(m => ({ key: m.key, label: m.label, usable: m.usable, why: m.why, won: estimateCost(m, { text: T.text }, fx)?.won ?? null, low: !!m.lowQuality }));
    return { kind: 'voice', rows: v, maxWon: Math.max(0, ...v.filter(r => r.usable && r.won).map(r => r.won)), sumWon: v.filter(r => r.usable && r.won).reduce((a, r) => a + r.won, 0) };
  }
  const ai = (T.scenes || []).filter(s => s.gen === 'ai_video'), secs = ai.reduce((a, s) => a + s.secs, 0);
  const rows = list.filter(m => m.kind === 'video' && !m.mock && !m.candidate).map(m => {
    const bad = ai.flatMap(s => validateInput(m, { prompt: s.prompt, res: T.res, ratio: T.ratio, secs: s.secs, start: m.ratios?.includes('image') ? {} : null })), uniq = [...new Set(bad)];
    const won = uniq.length ? null : ai.reduce((a, s) => { const c = estimateCost(m, { res: T.res, secs: s.secs }, fx); return c && a != null ? a + c.won : null; }, 0);
    return { key: m.key, label: m.label, provider: m.provider, usable: !!m.usable, why: m.usable ? '' : m.why, fit: !uniq.length, bad: uniq.slice(0, 2).join(' · '), won, needsStart: !!m.ratios?.includes('image') };
  }).filter(r => r.fit || r.usable).sort((a, b) => (b.usable - a.usable) || ((a.won ?? 1e12) - (b.won ?? 1e12)));
  const ok = rows.filter(r => r.usable && r.won != null);
  return { kind: 'video', secs, scenes: ai.length, rows, maxWon: ok.length ? Math.max(...ok.map(r => r.won)) : null, top3Won: ok.slice(0, 3).reduce((a, r) => a + r.won, 0) || null };
}
