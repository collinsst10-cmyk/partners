// CONTENT STUDIO AI QUALITY DIRECTOR(v4.80) 순수 계산: 완성물을 100점 기준으로 점검한다(9개 항목, 무료, AI·서버 호출 없음).
// 내부 개선용 점검이다. 조회수·성공 확률이 아니다. 규칙으로 확인할 수 없는 것(화면의 완성도, 목소리의 자연스러움, 사실 여부)은
// 확인한 척하지 않고 basis 'part'(일부만 자동 확인)·'none'(평가 안 됨)으로 남겨 사람이 보게 한다.
import { VIDEO, chars } from './cs-board.js';

// 배점은 docs/CINEMA_ENGINE.md C09(사용자 지정)
export const RUBRIC = [['topic', '주제 흥미도', 15], ['open', '오프닝 흡입력', 15], ['visual', '시각적 완성도', 20], ['motion', '모션 디자인', 10], ['flow', '편집 및 전개', 10], ['audio', '음향 품질', 10], ['caps', '자막 디자인', 5], ['fact', '정보 정확성', 10], ['fit', '플랫폼 적합성', 5]];
export const BASIS = { ai: '기획 때 AI 의견', rule: '자동 확인', part: '일부만 자동 확인', none: '평가 안 됨' };
const GREET = /^(안녕하세요|여러분|오늘은|이번 영상|반갑습니다)/;

// P: 프로젝트, bk: 보드 키, vid: 완성 영상 정보(P.video[bk]) 또는 null → { items[{k,label,max,score,basis,notes[{t,fix,i}],human}], total, max, human[] }
export function quality(P, bk, vid = null) {
  const b = (P.plan?.boards || []).find(z => z.k === bk) || (P.plan?.boards || [])[0], video = b ? VIDEO(b.k) : false, L = b ? (video ? b.scenes : b.pages) || [] : [];
  const out = {}, mk = (k, basis, human = '') => (out[k] = { score: RUBRIC.find(r => r[0] === k)[2], basis, notes: [], human });
  const cut = (k, n, t, fix = '', i = null) => { const o = out[k]; o.score = Math.max(0, o.score - n); o.notes.push({ t, fix, i }); };
  const none = (k, t) => { out[k] = { score: null, basis: 'none', notes: [{ t, fix: '', i: null }], human: '' }; };
  const text = x => `${x?.sub || x?.head || ''}${x?.say || ''}`;

  // 1 주제: 규칙으로는 알 수 없다. 기획 단계의 AI 의견(대중성·호기심·공유·차별성)이 있으면 그것만 옮긴다
  const sc = P.idea?.score, keys = ['pop', 'cur', 'share', 'diff'].filter(k => +sc?.[k] >= 1);
  if (keys.length) { mk('topic', 'ai', '실제로 흥미로운 주제인지는 직접 판단해 주세요'); out.topic.score = Math.round(keys.reduce((a, k) => a + Math.min(5, +sc[k]), 0) / (keys.length * 5) * 15); }
  else none('topic', '기획 때 받은 평가가 없어요');

  if (!L.length) { for (const [k] of RUBRIC.slice(1)) none(k, '제작 기획이 아직 없어요'); return sum(out); }
  const h = L[0], last = L[L.length - 1], tot = video ? L.reduce((a, x) => a + (+x.dur || 0), 0) : 0;

  // 2 오프닝
  mk('open', 'rule');
  if (!text(h).trim()) cut('open', 15, '첫 장면에 글자도 말도 없어요', '첫 장면 다시 쓰기', 0);
  else {
    if (GREET.test(String(h.say || h.sub || h.head || '').trim())) cut('open', 5, '인사·소개로 시작해요. 바로 핵심으로 들어가야 해요', '첫 장면을 질문이나 숫자로 시작하게', 0);
    if (!/[?？\d]/.test(text(h))) cut('open', 4, '첫 문장에 질문이나 숫자가 없어요', '첫 장면을 질문이나 숫자로 시작하게', 0);
    if (chars(h.sub || h.head) > 16) cut('open', 3, '첫 화면 글자가 길어요(16자 넘음)', '첫 장면 자막 짧게', 0);
    if (video && +h.dur > 3 && !h.say) cut('open', 3, `첫 장면이 ${h.dur}초예요. 3초 안에 핵심이 보여야 해요`, '첫 장면을 3초로', 0);
  }

  // 3 전개
  mk('flow', 'rule');
  if (L.length < 3) cut('flow', 4, `${video ? '장면' : '장'}이 ${L.length}개뿐이에요`);
  if (!['ending', 'cta'].includes(last.role) && L.length > 1) cut('flow', 3, '마지막에 마무리가 없어요', '', L.length - 1);
  if (video) {
    const long = L.findIndex(x => +x.dur > 8); if (long >= 0) cut('flow', 2, `${long + 1}번 장면이 8초를 넘어요`, `${long + 1}번 장면 5초로`, long);
    const over = L.map((x, i) => x.say && chars(x.say) > Math.max(1, +x.dur || 1) * 7.5 && !vid?.audio ? i : -1).filter(i => i >= 0);
    over.slice(0, 2).forEach(i => cut('flow', 2, `${i + 1}번 장면: 말이 장면 길이보다 길어요`, `${i + 1}번 장면 말을 짧게`, i));
  }

  // 모션: 장면 구성의 변화만 안다. 움직임이 자연스러운지는 사람이 본다
  if (!video) none('motion', '이미지 콘텐츠예요');
  else if (!vid) none('motion', '아직 완성 영상이 없어요');
  else {
    mk('motion', 'part', '움직임과 전환이 자연스러운지는 직접 봐 주세요');
    if (L.length >= 4 && new Set(L.map(x => +x.dur)).size === 1) cut('motion', 3, '모든 장면 길이가 같아 단조로워요');
    if (L.length >= 4 && new Set(L.map(x => x.vis)).size === 1) cut('motion', 3, '모든 장면이 같은 연출이에요');
    for (let i = 2; i < L.length; i++) if (L[i].vis === L[i - 1].vis && L[i].vis === L[i - 2].vis && L.length >= 5 && new Set(L.map(x => x.vis)).size > 1) { cut('motion', 2, `${i - 1}~${i + 1}번 장면이 같은 연출로 이어져요`, '', i); break; }
  }

  // 4 시각: 파일·자동 검사 결과만 안다. 보기 좋은지는 사람이 본다
  if (video && !vid) none('visual', '아직 완성 영상이 없어요');
  else {
    mk('visual', 'part', '화면이 자연스럽고 보기 좋은지는 직접 봐 주세요');
    const failed = L.map((x, i) => x.asset?.failed ? i : -1).filter(i => i >= 0);
    failed.slice(0, 2).forEach(i => cut('visual', 4, `${i + 1}번: AI 이미지를 만들지 못해 그래픽으로 대신했어요`, '', i));
    (vid?.qc?.notes || []).filter(n => !/오디오|음량|무음/.test(n)).slice(0, 2).forEach(n => cut('visual', 4, `자동 검사: ${n}`));
    if (!video && L.some(x => !x.head)) cut('visual', 5, '핵심 문구가 빈 장이 있어요', '', L.findIndex(x => !x.head));
  }

  // 5 음성·음향: 길이·음량·무음 구간만 안다. 발음과 자연스러움은 사람이 듣는다
  if (!video) none('audio', '이미지 콘텐츠예요');
  else if (!vid) none('audio', '아직 완성 영상이 없어요');
  else {
    mk('audio', 'part', '발음과 말투가 자연스러운지는 직접 들어 주세요');
    const need = +vid.voiceNeed || L.filter(x => String(x.say || '').trim()).length, got = +vid.voiced || 0;
    if (need && !vid.audio) cut('audio', 6, '음성 없이 만들었어요');
    else if (need && got < need) cut('audio', 3, `음성이 ${need}장면 중 ${got}장면에만 들어갔어요`);
    (vid.qc?.notes || []).filter(n => /오디오|음량|무음/.test(n)).slice(0, 2).forEach(n => cut('audio', 2, `자동 검사: ${n}`));
    if (!vid.music) cut('audio', 1, '배경음악 없이 만들었어요(등록된 음악 없음)');
  }

  // 6 자막
  mk('caps', 'rule');
  const longCap = L.map((x, i) => chars(x.sub || x.head) > (video ? 18 : 22) ? i : -1).filter(i => i >= 0);
  longCap.slice(0, 2).forEach(i => cut('caps', 1, `${i + 1}번: 화면 글자가 길어요`, `${i + 1}번 ${video ? '장면 자막' : '장 문구'} 짧게`, i));
  if (video) { const bare = L.filter(x => x.say && !x.sub).length; if (bare) cut('caps', Math.min(2, bare), `말은 있는데 화면 글자가 없는 장면 ${bare}개`); if (vid && L.some(x => x.say) && !vid.caps) cut('caps', 3, '완성 영상에 자막이 없어요'); }

  // 7 정확성: '확인 필요' 표시가 남았는지만 안다. 사실 자체는 사람이 확인한다
  mk('fact', 'part', '숫자·사실이 맞는지는 출처로 직접 확인해 주세요');
  const need = [...(P.plan?.boards || [])].flatMap(z => (VIDEO(z.k) ? z.scenes : z.pages) || []).filter(x => x.fact === 'need').length;
  if (need) cut('fact', Math.min(10, need * 4), `사실 확인이 남은 곳 ${need}개`);

  // 8 플랫폼
  mk('fit', 'rule');
  if (video && b.k === 'vert') { if (tot > 90) cut('fit', 2, `세로 영상이 ${tot}초예요. Reels 권장 길이(90초)를 넘어요`); else if (tot < 7) cut('fit', 2, `영상이 ${tot}초로 너무 짧아요`); }
  if (video && vid?.dur && tot && vid.dur > tot * 1.15) cut('flow', 3, `완성 영상이 ${Math.round(vid.dur)}초로 계획(${tot}초)보다 길어요. 말이 길어 장면이 늘어났어요`, '말을 짧게');
  if (video && vid && ((b.k === 'vert' && (vid.w !== 1080 || vid.h !== 1920)) || vid.qc?.ok === false)) cut('fit', 2, '영상 규격 자동 검사에서 걸린 것이 있어요');
  if (!video && b.k === 'carousel' && (L.length < 2 || L.length > 10)) cut('fit', 2, `카드가 ${L.length}장이에요(2~10장 권장)`);
  if (!(P.outs || []).length) cut('fit', 1, '올릴 곳이 정해지지 않았어요');
  return sum(out);
}

function sum(out) {
  const items = RUBRIC.map(([k, label, max]) => ({ k, label, max, ...out[k] })), done = items.filter(x => x.score != null);
  return { items, total: done.reduce((a, x) => a + x.score, 0), max: done.reduce((a, x) => a + x.max, 0), human: items.filter(x => x.human).map(x => x.human), skipped: items.filter(x => x.score == null).map(x => x.label) };
}
// 무료로 바로 고칠 수 있는 제안(수정 요청 문장)만 모은다. 유료 재생성은 넣지 않는다
export const freeFixes = Q => [...new Set(Q.items.flatMap(x => x.notes).map(n => n.fix).filter(f => f && /초로|짧게/.test(f) && !/자막 짧게|말을 짧게|문구 짧게/.test(f)))];
