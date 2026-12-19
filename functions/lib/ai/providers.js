// AI 공급자 어댑터. 요청 만들기와 응답 읽기만 한다(키·비용·한도는 service.js)
// 새 공급자는 같은 모양(id, name, base, verified, request, parse)으로 추가하고 PROVIDERS에 등록한다
import { AiError } from './errors.js';

const img = s => { const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(s || ''); if (!m) throw new AiError('bad-request', '이미지 형식을 확인해 주세요(JPG, PNG, WebP).'); return { type: m[1], data: m[2] }; };

export const openai = {
  id: 'openai', name: 'OpenAI', base: 'https://api.openai.com', verified: true,
  // 추론 모델(Astra)은 생각 토큰이 출력 한도에 포함된다 → 여유(pad)를 더해 응답이 끊기지 않게 하고, 추론 강도는 low로(문서상 low~max만 지원, minimal 없음)
  pad: model => /astra/.test(model) ? 8000 : 0,
  effort: (model, e) => /astra/.test(model) ? (['low', 'medium', 'high'].includes(e) ? e : 'low') : e,
  // Responses API. store:false로 대화 내용을 공급자 쪽에 남기지 않게 요청한다
  request({ key, model, instructions, text, images = [], maxOut, json, effort }) {
    const content = [{ type: 'input_text', text }, ...images.map(s => (img(s), { type: 'input_image', image_url: s, detail: 'high' }))];
    const body = { model, instructions, input: [{ role: 'user', content }], max_output_tokens: maxOut, store: false };
    if (effort) body.reasoning = { effort };
    if (json) body.text = { format: { type: 'json_schema', name: json.name, schema: json.schema, strict: true } };
    return { path: '/v1/responses', headers: { authorization: `Bearer ${key}`, 'content-type': 'application/json' }, body };
  },
  parse(j) {
    const text = typeof j?.output_text === 'string' ? j.output_text : (j?.output || []).flatMap(o => o?.content || []).filter(c => c?.type === 'output_text').map(c => c.text).join('');
    return { text, inTok: +j?.usage?.input_tokens || 0, outTok: +j?.usage?.output_tokens || 0, cut: j?.status === 'incomplete' };
  },
};

// Claude(Messages API, API 버전 2026-10-21). 키를 등록한 뒤 관리자 '연결 확인'으로 실제 응답을 확인한다
// 짧은 작업이라 생각(thinking)을 끌 수 있는 모델은 끈다: Haiku 5.5는 disabled, Sonnet 5.5는 between_tools(도구가 없으면 생각 없음)
// 끌 수 없는 모델(Opus 5.5 등)은 생각 토큰 여유(pad)를 더해 최대 비용을 예약한다
const NO_THINK = { 'claude-haiku-5-5': { type: 'disabled' }, 'claude-sonnet-5-5': { type: 'between_tools' } };
export const claude = {
  id: 'claude', name: 'Claude', base: 'https://api.anthropic.com', verified: false,
  pad: model => Object.hasOwn(NO_THINK, model) ? 0 : 4000,
  request({ key, model, instructions, text, images = [], maxOut, json, effort, tools }) {
    const content = [...images.map(s => { const m = img(s); return { type: 'image', source: { type: 'base64', media_type: m.type, data: m.data } }; }), { type: 'text', text }];
    const body = { model, system: instructions, max_tokens: maxOut, messages: [{ role: 'user', content }] }, oc = {};
    if (tools?.length) body.tools = tools; // 서버 도구(웹 검색, v5.110). 결과는 같은 응답 안에 온다
    if (['low', 'medium', 'high'].includes(effort)) oc.effort = effort;
    if (json) oc.format = { type: 'json_schema', schema: json.schema };
    if (Object.keys(oc).length) body.output_config = oc;
    if (Object.hasOwn(NO_THINK, model)) body.thinking = NO_THINK[model];
    return { path: '/v1/messages', headers: { 'x-api-key': key, 'anthropic-version': '2026-10-21', 'content-type': 'application/json' }, body };
  },
  parse(j) {
    const u = j?.usage || {};
    return { text: (j?.content || []).filter(c => c?.type === 'text').map(c => c.text).join(''), inTok: (+u.input_tokens || 0) + (+u.cache_creation_input_tokens || 0) + (+u.cache_read_input_tokens || 0), outTok: +u.output_tokens || 0, cut: j?.stop_reason === 'max_tokens', refusal: j?.stop_reason === 'refusal',
      blocks: Array.isArray(j?.content) ? j.content : [], searches: +u.server_tool_use?.web_search_requests || 0 };
  },
  // 서버 도구가 반복 한도에 닿으면(pause_turn) 받은 내용을 그대로 붙여 이어서 요청한다. 컨테이너(동적 필터링)는 같은 것을 쓴다
  resume(req, j) {
    const body = { ...req.body, messages: [...req.body.messages, { role: 'assistant', content: j.content }] };
    if (j.container?.id) body.container = j.container.id;
    return { ...req, body };
  },
  // 이어서 받은 응답들을 하나로(내용은 이어 붙이고 사용량은 더한다)
  merge(list) {
    const last = list[list.length - 1], u = k => list.reduce((a, j) => a + (+j?.usage?.[k] || 0), 0);
    return { ...last, content: list.flatMap(j => j?.content || []), usage: { input_tokens: u('input_tokens'), output_tokens: u('output_tokens'), cache_creation_input_tokens: u('cache_creation_input_tokens'), cache_read_input_tokens: u('cache_read_input_tokens'), server_tool_use: { web_search_requests: list.reduce((a, j) => a + (+j?.usage?.server_tool_use?.web_search_requests || 0), 0) } } };
  },
};

export const PROVIDERS = { openai, claude };
export const providerOf = id => Object.hasOwn(PROVIDERS, id) ? PROVIDERS[id] : null;
