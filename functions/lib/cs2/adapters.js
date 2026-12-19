// CONTENT STUDIO 2.0 PROVIDER ADAPTER(v5.70). 모든 공급자가 같은 모양을 따른다:
// capabilities · estimateCost · validateInput · submitJob · getJobStatus · cancelJob(지원 시) · downloadResult · normalizeError
// 사용량(usage)은 결과에 담아 돌려주고, 기록·정산은 budget.js가 한다. 키는 key()로 서버에서만 꺼낸다(브라우저 직접 호출 없음).
// 요청 모양은 각 공급자 공식 문서 기준(registry.js PROVIDERS.doc). 실제 호출로 확인하기 전까지 화면에는 '실제 호출 미검증'으로 보인다.

export class AdapterError extends Error {
  // code: auth | input | billing | rate | blocked | upstream | unknown | unsupported
  // free: 과금되지 않은 것이 확실함, retry: 자동 재시도 가능(과금이 불명확하면 false)
  constructor(code, msg, { free = false, retry = false, status = 0 } = {}) { super(msg); this.code = code; this.free = free; this.retry = retry; this.status = status; }
}
// HTTP 오류 → 공통 오류. 4xx(429 제외)는 만들어지지 않은 것(과금 없음), 그 밖은 과금 여부를 알 수 없다
export function normalizeError(e) {
  if (e instanceof AdapterError) return e;
  const st = +e?.status || 0;
  if (st === 401 || st === 403) return new AdapterError('auth', '키가 맞지 않거나 권한이 없습니다.', { free: true, status: st });
  if (st === 402) return new AdapterError('billing', '공급자 계정의 잔액·결제를 확인해 주세요.', { free: true, status: st });
  if (st === 429) return new AdapterError('rate', '요청이 많아 잠시 뒤 다시 해야 합니다.', { free: true, retry: true, status: st });
  if (st >= 400 && st < 500) return new AdapterError('input', `요청 형식 오류(${st})`, { free: true, status: st });
  if (e?.name === 'TimeoutError' || e?.name === 'AbortError') return new AdapterError('unknown', '응답 시간 초과(과금 여부 확인 필요)', { status: st });
  return new AdapterError(st ? 'upstream' : 'unknown', st ? `공급자 오류(${st})` : '연결 오류(과금 여부 확인 필요)', { status: st });
}
const httpErr = async r => { const e = new Error(`http ${r.status}`); e.status = r.status; return normalizeError(e); };

// 비용: 과금 단위 × 양. 해상도별 단가가 없으면 null(계산 불가 → 실행 불가)
export function estimateCost(m, input = {}, fx = 1450) {
  const p = m?.price; if (!p) return null;
  let usd = null;
  if (p.unit === 'sec') { const u = p.usd[input.res] ?? (Object.keys(p.usd).length === 1 ? Object.values(p.usd)[0] : null); if (u != null) usd = u * (+input.secs || 0); }
  else if (p.unit === 'kchar') usd = p.usd.any * Math.ceil(String(input.text || '').length) / 1000;
  else if (p.unit === 'min') usd = p.usd.any * (+input.secs || 0) / 60;
  else if (p.unit === 'image') usd = p.usd.any * Math.max(1, +input.count || 1);
  else if (p.unit === 'mtok') usd = (p.usd.in * (+input.inTok || 0) + p.usd.out * (+input.outTok || 0)) / 1e6;
  if (usd == null || !Number.isFinite(usd)) return null;
  const won = Math.max(1, Math.ceil(usd * fx));
  return { usd: +usd.toFixed(4), won, max: won }; // 단가표 기준이라 최대 = 예상(재생성은 따로 계산)
}
// 모델 표가 말하는 지원 범위
export function capabilities(m) {
  return { kind: m.kind, inputs: m.inputs || [], res: m.res || [], ratios: m.ratios || [], secs: m.secs || null, refs: m.refs?.images || 0, refForm: m.refs?.form || '', start: !!m.frames?.start, end: !!m.frames?.end, lastFrame: !!m.frames?.last, audio: !!m.audio, timing: m.timing || '', dict: !!m.dict, controls: m.controls || [] };
}
// 입력 확인: 지원하지 않는 해상도·비율·길이·참고 이미지 수는 고치지 않고 오류로 돌려준다(몰래 낮추지 않는다)
export function validateInput(m, x = {}) {
  const c = capabilities(m), err = [];
  if (m.kind === 'video') {
    if (!String(x.prompt || '').trim()) err.push('장면 묘사가 없습니다.');
    if (c.res.length && !c.res.includes(x.res)) err.push(`해상도 ${x.res || '-'} 미지원(${c.res.join('·')})`);
    if (c.ratios.length && !c.ratios.includes('image') && !c.ratios.includes(x.ratio)) err.push(`비율 ${x.ratio || '-'} 미지원`);
    if (c.ratios.includes('image') && !x.start) err.push('이 모델은 시작 이미지가 필요합니다(비율도 이미지를 따름).');
    if (c.secs) { const s = +x.secs; if (!(s >= c.secs.min && s <= c.secs.max) || (c.secs.steps && !c.secs.steps.includes(s))) err.push(`길이 ${s || '-'}초 미지원(${c.secs.steps ? c.secs.steps.join('·') : `${c.secs.min}~${c.secs.max}`}초)`); }
    if ((x.refs || []).length > c.refs) err.push(`참고 이미지는 ${c.refs}장까지`);
    if (x.start && !c.start && !c.ratios.includes('image')) err.push('시작 프레임 미지원');
    if (x.end && !c.end) err.push('마지막 프레임 지정 미지원');
    if ((x.videoRefs || []).length) err.push('참고 영상 입력은 과금 방식이 달라 아직 쓰지 않습니다.');
  }
  if (m.kind === 'voice' && !String(x.text || '').trim()) err.push('읽을 글이 없습니다.');
  if (m.kind === 'voice' && !x.voice) err.push('목소리를 고르지 않았습니다.');
  return err;
}

const J = (fetch, url, o = {}) => fetch(url, { ...o, signal: AbortSignal.timeout(o.ms || 60e3) });

// ── fal.ai 큐(공식: queue.fal.run, Authorization: Key, IN_QUEUE·IN_PROGRESS·COMPLETED, 상태·결과·취소 주소는 제출 응답의 주소를 쓴다) ──
function falBody(m, x) {
  if (m.family === 'seedance-2.5') return { prompt: x.prompt, task: 'reference', image_urls: (x.refs || []).map(r => r.url), duration: String(x.secs), resolution: x.res, aspect_ratio: x.ratio, generate_audio: !!x.audio, return_last_frame: !!x.wantLast, ...(x.seed != null ? { seed: x.seed } : {}) };
  if (m.family === 'kling-v3') return { prompt: x.prompt, start_image_url: x.start?.url, ...(x.end ? { end_image_url: x.end.url } : {}), duration: String(x.secs), generate_audio: !!x.audio, ...((x.refs || []).length ? { elements: [{ frontal_image_url: x.refs[0].url, reference_image_urls: x.refs.slice(1).map(r => r.url) }] } : {}) };
  // v5.140 Kling 4.5 Preview(공식 llms.txt): start_image_url·end_image_url·duration(3~45)·resolution(480p 초안 | 1080p)
  if (m.family === 'kling-4.5-preview') return { prompt: x.prompt, ...(x.start ? { start_image_url: x.start.url } : {}), ...(x.end ? { end_image_url: x.end.url } : {}), duration: +x.secs, resolution: x.res };
  if (m.family === 'kling-o3-4k') return { prompt: x.prompt, image_url: x.start?.url, ...(x.end ? { end_image_url: x.end.url } : {}), duration: String(x.secs), generate_audio: !!x.audio };
  return { prompt: x.prompt };
}
// v5.140 Higgsfield 요청 본문(공식 API reference: Seedance 2.5 r2v = prompt·duration·resolution·aspect_ratio·generate_audio·image_urls / Kling 4.5 = prompt·duration·resolution·draft)
export function hfBody(m, x) {
  if (m.family === 'seedance-2.5') return { prompt: x.prompt, duration: +x.secs, resolution: x.res, aspect_ratio: x.ratio, generate_audio: !!x.audio, ...((x.refs || []).length ? { image_urls: x.refs.slice(0, 9).map(r => r.url) } : {}) };
  if (m.family === 'kling-4.5-preview') return { prompt: x.prompt, duration: +x.secs, resolution: x.res, ...(x.ratio ? { aspect_ratio: x.ratio } : {}), draft: x.res === '480p' };
  return { prompt: x.prompt };
}
export function falAdapter({ fetch = globalThis.fetch, key }) {
  const H = async () => { const k = await key(); if (!k) throw new AdapterError('auth', 'fal.ai 키 미등록', { free: true }); return { Authorization: `Key ${k}`, 'Content-Type': 'application/json' }; };
  return {
    id: 'fal', cancel: true,
    async submitJob(m, x) {
      let r; try { r = await J(fetch, `https://queue.fal.run/${m.api}`, { method: 'POST', headers: await H(), body: JSON.stringify(falBody(m, x)) }); } catch (e) { throw normalizeError(e); }
      if (!r.ok) throw await httpErr(r);
      const j = await r.json(); if (!j.request_id) throw new AdapterError('unknown', '작업 번호를 받지 못함');
      return { jobId: j.request_id, urls: { status: j.status_url, result: j.response_url, cancel: j.cancel_url } };
    },
    async getJobStatus(m, job) {
      const r = await J(fetch, job.urls.status, { headers: await H(), ms: 20e3 }); if (!r.ok) throw await httpErr(r);
      const s = (await r.json()).status;
      if (s === 'IN_QUEUE') return { state: 'queued' }; if (s === 'IN_PROGRESS') return { state: 'running' };
      if (s !== 'COMPLETED') return { state: 'running' };
      const o = await J(fetch, job.urls.result, { headers: await H(), ms: 20e3 });
      if (!o.ok) return { state: 'failed', billed: 'unknown', err: `결과 ${o.status}` };
      const j = await o.json();
      return j.video?.url ? { state: 'done', billed: 'yes', out: { url: j.video.url, last: j.last_frame?.url || '', seed: j.seed ?? null } } : { state: 'failed', billed: 'unknown', err: '영상 없음' };
    },
    async cancelJob(m, job) { const r = await J(fetch, job.urls.cancel, { method: 'PUT', headers: await H(), ms: 20e3 }); return r.ok; },
  };
}
// ── Higgsfield(공식: api.higgsfield.ai, Authorization: Key {id}:{secret}, Idempotency-Key, queued·in_progress·completed·failed·nsfw·canceled) ──
export function higgsfieldAdapter({ fetch = globalThis.fetch, key }) {
  const H = async extra => { const k = await key(); if (!k || !/^[^:\s]+:[^:\s]+$/.test(k)) throw new AdapterError('auth', 'Higgsfield 키(ID:비밀) 미등록', { free: true }); return { Authorization: `Key ${k}`, 'Content-Type': 'application/json', ...extra }; };
  return {
    id: 'higgsfield', cancel: true,
    async submitJob(m, x, { idem } = {}) {
      let r; try { r = await J(fetch, `https://api.higgsfield.ai/${m.api}`, { method: 'POST', headers: await H(idem ? { 'Idempotency-Key': idem } : {}), body: JSON.stringify(hfBody(m, x)) }); } catch (e) { throw normalizeError(e); }
      if (!r.ok) throw await httpErr(r);
      const j = await r.json(); if (!j.request_id) throw new AdapterError('unknown', '작업 번호를 받지 못함');
      return { jobId: j.request_id, urls: { status: j.status_url || `https://api.higgsfield.ai/requests/${j.request_id}/status`, cancel: j.cancel_url || `https://api.higgsfield.ai/requests/${j.request_id}/cancel` } };
    },
    async getJobStatus(m, job) {
      const r = await J(fetch, job.urls.status, { headers: await H(), ms: 20e3 }); if (!r.ok) throw await httpErr(r);
      const j = await r.json();
      if (j.status === 'queued') return { state: 'queued' }; if (j.status === 'in_progress') return { state: 'running' };
      if (j.status === 'completed') { const url = j.video?.url || j.images?.[0]?.url || j.audio?.url || ''; return url ? { state: 'done', billed: 'yes', out: { url, expires: j.expires_at || '' } } : { state: 'failed', billed: 'unknown', err: '결과 주소 없음' }; }
      if (j.status === 'nsfw') return { state: 'blocked', billed: 'unknown', err: '공급자 안전 기준으로 걸러짐' };
      if (j.status === 'canceled') return { state: 'canceled', billed: 'no' };
      return { state: 'failed', billed: 'unknown', err: '생성 실패' };
    },
    // 대기 중일 때만 취소(202). 이미 시작했으면 400 → false
    async cancelJob(m, job) { const r = await J(fetch, job.urls.cancel, { method: 'POST', headers: await H(), ms: 20e3 }); return r.status === 202 || r.ok; },
  };
}
// ── Replicate(공식: POST /v1/models/{owner}/{name}/predictions, Bearer, urls.get·urls.cancel) — 등록된 모델 없음(경로만 준비) ──
export function replicateAdapter({ fetch = globalThis.fetch, key }) {
  const H = async () => { const k = await key(); if (!k) throw new AdapterError('auth', 'Replicate 키 미등록', { free: true }); return { Authorization: `Bearer ${k}`, 'Content-Type': 'application/json' }; };
  return {
    id: 'replicate', cancel: true,
    async submitJob(m, x) {
      let r; try { r = await J(fetch, `https://api.replicate.com/v1/models/${m.api}/predictions`, { method: 'POST', headers: await H(), body: JSON.stringify({ input: x.input || { prompt: x.prompt } }) }); } catch (e) { throw normalizeError(e); }
      if (!r.ok) throw await httpErr(r);
      const j = await r.json(); return { jobId: j.id, urls: { status: j.urls?.get || `https://api.replicate.com/v1/predictions/${j.id}`, cancel: j.urls?.cancel || `https://api.replicate.com/v1/predictions/${j.id}/cancel` } };
    },
    async getJobStatus(m, job) {
      const r = await J(fetch, job.urls.status, { headers: await H(), ms: 20e3 }); if (!r.ok) throw await httpErr(r);
      const j = await r.json(), url = Array.isArray(j.output) ? j.output[0] : typeof j.output === 'string' ? j.output : j.output?.url;
      if (['starting', 'processing'].includes(j.status)) return { state: 'running' };
      if (['succeeded', 'successful'].includes(j.status)) return url ? { state: 'done', billed: 'yes', out: { url } } : { state: 'failed', billed: 'unknown', err: '결과 없음' };
      if (j.status === 'canceled') return { state: 'canceled', billed: 'unknown' };
      return { state: 'failed', billed: 'unknown', err: '생성 실패' };
    },
    async cancelJob(m, job) { const r = await J(fetch, job.urls.cancel, { method: 'POST', headers: await H(), ms: 20e3 }); return r.ok; },
  };
}
// ── ElevenLabs 음성(공식: POST /v1/text-to-speech/{voice_id}/with-timestamps → audio_base64 + 글자별 시각). 동기 호출 ──
export function elevenAdapter({ fetch = globalThis.fetch, key }) {
  const H = async () => { const k = await key(); if (!k) throw new AdapterError('auth', 'ElevenLabs 키 미등록', { free: true }); return { 'xi-api-key': k, 'Content-Type': 'application/json' }; };
  return {
    id: 'elevenlabs', cancel: false, sync: true,
    async submitJob(m, x) {
      const vs = x.settings || {}, body = { text: x.text, model_id: m.api, output_format: 'mp3_44100_128',
        voice_settings: Object.fromEntries(Object.entries({ stability: vs.stability, similarity_boost: vs.similarity, style: vs.style, speed: vs.speed, use_speaker_boost: true }).filter(([, v]) => v != null)),
        ...((x.dict || []).length ? { pronunciation_dictionary_locators: x.dict.slice(0, 3).map(d => ({ pronunciation_dictionary_id: d.id, ...(d.version ? { version_id: d.version } : {}) })) } : {}),
        ...(x.prev ? { previous_text: x.prev.slice(0, 1000) } : {}), ...(x.next ? { next_text: x.next.slice(0, 1000) } : {}), ...(x.seed != null ? { seed: x.seed } : {}) };
      let r; try { r = await J(fetch, `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(x.voice)}/with-timestamps`, { method: 'POST', headers: await H(), body: JSON.stringify(body), ms: 90e3 }); } catch (e) { throw normalizeError(e); }
      if (!r.ok) throw await httpErr(r);
      const j = await r.json(); if (!j.audio_base64) throw new AdapterError('unknown', '음성이 비어 있음');
      const a = j.alignment || {}, ends = a.character_end_times_seconds || [];
      return { jobId: '', done: { state: 'done', billed: 'yes', out: { bytes: Buffer.from(j.audio_base64, 'base64'), mime: 'audio/mpeg', dur: ends.length ? +ends[ends.length - 1] : 0, align: { chars: a.characters || [], s: a.character_start_times_seconds || [], e: ends } }, usage: { chars: x.text.length } } };
    },
  };
}
// ── 기존 Google Veo(content-motion.js veoVideo) 감싸기: start/poll 그대로 ──
export function veoAdapter({ veo }) {
  return {
    id: 'google', cancel: false,
    async submitJob(m, x) { try { return { jobId: await veo(m.api).start({ prompt: x.prompt, ratio: x.ratio, secs: x.secs, res: x.res, refs: x.refs || [] }), urls: {} }; } catch (e) { throw e.free ? new AdapterError('input', e.message, { free: true }) : normalizeError(e); } },
    async getJobStatus(m, job) { const r = await veo(m.api).poll(job.jobId); if (!r.done) return { state: 'running' }; return r.bytes ? { state: 'done', billed: 'yes', out: { bytes: r.bytes, mime: 'video/mp4' } } : { state: 'blocked', billed: 'unknown', err: r.err || '걸러짐' }; },
  };
}
// ── 기존 타입캐스트(content-audio.js typecastTts) 감싸기 ──
export function typecastAdapter({ tcast }) {
  return {
    id: 'typecast', cancel: false, sync: true,
    async submitJob(m, x) { try { const r = await tcast().synth({ text: x.text, voice: x.voice, rate: x.settings?.speed || 1, prev: x.prev || '', next: x.next || '' }); return { jobId: '', done: { state: 'done', billed: 'yes', out: { bytes: r.bytes, mime: 'audio/wav', dur: 0 }, usage: { chars: x.text.length } } }; } catch (e) { throw e.free ? new AdapterError('input', e.message, { free: true }) : normalizeError(e); } },
  };
}
// ── 시험용(Mock): 외부 호출 없음, 비용 0. 두 번째 상태 조회에서 끝난다 ──
export function mockAdapter() {
  return {
    id: 'mock', cancel: true,
    async submitJob(m, x) { if (/\bfail\b/.test(x.prompt || '')) throw new AdapterError('input', '시험 실패', { free: true }); return { jobId: `mock_${m.api}_${Date.now().toString(36)}`, urls: {} }; },
    // 상태를 저장하지 않는다: 저장된 작업의 조회 횟수(polled)로 두 번째 조회에서 끝낸다(서버 함수 요청마다 새로 만들어져도 같은 결과)
    async getJobStatus(m, job) { return (+job.polled || 0) < 1 ? { state: 'running' } : { state: 'done', billed: 'no', out: { mock: true, url: '', secs: job.input?.secs || 0 } }; },
    async cancelJob() { return true; },
  };
}
// 결과 내려받기: 주소면 받아서 바이트로(공급자 주소는 만료되므로 받자마자 Storage에 옮긴다)
export async function downloadResult(out, { fetch = globalThis.fetch, max = 800e6 } = {}) {
  if (out?.bytes) return { bytes: out.bytes, mime: out.mime || 'application/octet-stream' };
  if (!out?.url || !/^https:\/\//.test(out.url)) throw new AdapterError('input', '결과 주소 없음', { free: true });
  const r = await J(fetch, out.url, { ms: 120e3 }); if (!r.ok) throw await httpErr(r);
  const len = +r.headers.get('content-length') || 0; if (len > max) throw new AdapterError('input', '결과 파일이 너무 큼', { free: true });
  return { bytes: Buffer.from(await r.arrayBuffer()), mime: r.headers.get('content-type') || 'video/mp4' };
}
// 공급자 → 어댑터. deps: { fetch, keys(공급자) → 키, veo, tcast }
export function adapterFor(provider, deps = {}) {
  const key = () => deps.keys?.(provider);
  return ({ fal: () => falAdapter({ fetch: deps.fetch, key }), higgsfield: () => higgsfieldAdapter({ fetch: deps.fetch, key }), replicate: () => replicateAdapter({ fetch: deps.fetch, key }),
    elevenlabs: () => elevenAdapter({ fetch: deps.fetch, key }), google: () => deps.veo ? veoAdapter({ veo: deps.veo }) : null, typecast: () => deps.tcast ? typecastAdapter({ tcast: deps.tcast }) : null, mock: () => deps.mock || mockAdapter() })[provider]?.() || null;
}
