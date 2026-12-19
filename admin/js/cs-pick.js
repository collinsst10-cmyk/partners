// 제작 스타일·예산 고르기(v5.70, CONTENT STUDIO 2.0 AI CREATE 2단계). 아이디어·추천에서 '제작'을 누르면 바로 시작하지 않고
// 비용대 3개(LITE 테스트용 · PRO · MASTER)를 먼저 보여 주고, 고르면 그 안의 세부 선택지가 뜬다. 자주 쓰는 PRO·MASTER를 크게 둔다.
// 고른 뒤에도 실제 시작 전에 비용 확인 창이 한 번 더 뜬다(LITE = 기존 make 흐름, PRO·MASTER = 장면 스튜디오의 장면별 견적).
import { $, $$, html, num } from '../../js/core/util.js';
import { modal } from './ui.js';
import * as C from './cs-config.js';
import { estimate } from './cs-visual.js';

const won = n => n == null ? '확인 전' : `${num(Math.round(n))}원`;
// PRO·MASTER: 하루 3,000원·월 30,000원 기본 한도와 따로 쓰는 '고품질 전용 예산'으로만 만든다(대표가 켜기 전엔 잠김).
// '부터' = 30초 전 장면 AI·1회 생성 기준 공식 단가(2026-12-19 확인, 환율 1,450원 가정): Veo 3.1 1080p 소리 없이 $0.20/s ≈ 8,700원,
// Kling 3.0 4K $0.42/s ≈ 18,300원(둘 비교 ≈ 36,600원), Seedance 2.5 1080p $1.164/s ≈ 50,600원. cap = 이 영상 상한(서버가 막는다)
export const HQ = [
  { k: 'pro1', g: 'pro', l: '1080p', d: 'Veo 3.1 · Kling 3.0 · 장면 전부 AI 영상', from: 8700, cap: 30000, mode: 'CINEMATIC' },
  { k: 'pro2', g: 'pro', l: '4K', d: 'Kling 3.0 4K · 장면 전부 AI 영상', from: 18300, cap: 60000, mode: 'SIGNATURE' },
  { k: 'mas1', g: 'master', l: '4K · 두 AI 비교', d: '장면마다 AI 둘을 만들어 더 나은 쪽을 채택', from: 36600, cap: 100000, mode: 'SIGNATURE' },
  { k: 'mas2', g: 'master', l: 'Seedance 2.5', d: '최상급 모델 · 레퍼런스로 차 모양 고정 · 비교 후 채택', from: 50600, cap: 150000, mode: 'SIGNATURE' },
];
export const GROUPS = [
  { g: 'pro', l: 'PRO', d: '실제로 올릴 고품질 영상', big: 1 },
  { g: 'master', l: 'MASTER', d: '브랜드 필름 · 최고급 연출', big: 1 },
  { g: 'lite', l: 'LITE', d: '테스트용 · 하루 한도 안' },
];
// r: { type, title, ... }(createFrom 입력). 돌려줌: { tier } | { studio: true, mode?, capWon?, hq? } | null(취소)
// opt.g: 첫 화면에서 고른 비용대(pro·master·lite)를 미리 선택
export function pickPlan(r, set_, info, opt = {}) {
  return new Promise(done => {
    let out = null; const type = r.type || 'guide', listing = !!r.v || C.TYPES[type]?.vis?.includes('real');
    const def = C.tierOf(set_.tier) && set_.tier !== 'custom' ? set_.tier : 'standard';
    const lite = C.TIERS.filter(t => t[0] !== 'custom').map(([k, l, , d]) => { const e = estimate(type, info, set_, k); return { k, g: 'lite', l, d: C.TIER_HINT[k] || d, est: e.total, cap: set_.tiers?.[k] || C.tierOf(k)[2] }; });
    const opts = [...HQ, ...lite], groups = listing ? GROUPS.filter(x => x.g === 'lite') : GROUPS;
    const range = g => { const o = opts.filter(x => x.g === g), lo = Math.min(...o.map(x => x.from ?? x.est ?? x.cap)), hi = Math.max(...o.map(x => x.cap)); return g === 'lite' ? `최대 ${won(hi)}` : `${won(lo)}부터 · 상한 ${won(hi)}`; };
    let g = listing ? 'lite' : groups.some(x => x.g === opt.g) ? opt.g : 'pro', pick = g === 'lite' ? def : opts.find(x => x.g === g).k;
    const d = modal(html`<div class="modal__in csk"><h2>어떻게 만들까요?</h2><p class="muted csk-t">${r.title || ''}${listing ? ' · 실제 매물이라 AI 영상 없이 만들어요' : ''}</p>
      <div class="csk-gs" role="radiogroup" aria-label="비용대">${groups.map(x => html`<button type="button" role="radio" class="${x.big ? 'is-big' : ''}" aria-checked="${x.g === g}" data-g="${x.g}"><b>${x.l}</b><small>${x.d}</small><em>${range(x.g)}</em></button>`)}</div>
      <div class="csk-det" id="cskdet"></div>
      <div class="modal__btns"><button class="btn" type="button" data-close>취소</button><button class="btn btn--main" type="button" id="cskgo" autofocus>이 방식으로 계속</button></div></div>`, 'modal--lg csk-modal');
    const det = () => {
      const o = opts.filter(x => x.g === g), hq = g !== 'lite';
      $('#cskdet', d).innerHTML = String(html`<div class="csk-grid csk-grid--${o.length}" role="radiogroup" aria-label="세부 선택">${o.map(c => html`<button type="button" role="radio" aria-checked="${c.k === pick}" data-k="${c.k}"><b>${c.l}</b><small>${c.d}</small><span><i>${hq ? '30초 기준' : '예상 최대'}</i><em>${hq ? `${won(c.from)}부터` : won(c.est)}</em></span><u>상한 ${won(c.cap)}${!hq && c.k === def ? ' · 평소 설정' : ''}</u></button>`)}</div>
        <p class="muted csk-n">${hq ? '고품질 전용 예산(기본 한도와 따로)으로 만들어요. 대표가 AI 설정 › 예산 관리에서 열어야 하고, 장면마다 견적을 확인한 뒤에만 만들어요.' : '계속을 누르면 만들기 전에 예상 비용을 한 번 더 확인해요.'}</p>`);
      $$('[data-k]', $('#cskdet', d)).forEach(b => b.onclick = () => { pick = b.dataset.k; $$('[data-k]', d).forEach(x => x.setAttribute('aria-checked', x === b)); });
    };
    $$('[data-g]', d).forEach(b => b.onclick = () => { if (g === b.dataset.g) return; g = b.dataset.g; pick = g === 'lite' ? def : opts.find(x => x.g === g).k; $$('[data-g]', d).forEach(x => x.setAttribute('aria-checked', x === b)); det(); });
    det();
    $('#cskgo', d).onclick = () => { const h = HQ.find(x => x.k === pick); out = h ? { studio: true, mode: h.mode, capWon: h.cap, hq: h.k } : { tier: pick }; d.close(); };
    d.addEventListener('close', () => done(out));
  });
}
