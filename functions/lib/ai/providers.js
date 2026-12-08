// AI 공급자 어댑터. 요청 만들기와 응답 읽기만 한다(키·비용·한도는 service.js)
// 새 공급자는 같은 모양(id, name, base, verified, request, parse)으로 추가하고 PROVIDERS에 등록한다
import { AiError } from './errors.js';

const img = s => { const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(s || ''); if (!m) throw new AiError('bad-request', '이미지 형식을 확인해 주세요(JPG, PNG, WebP).'); return { type: m[1], data: m[2] }; };

export const openai = {
  id: 'openai', name: 'OpenAI', base: 'https://api.openai.com', verified: true,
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

// Claude(Messages API). 구조만 맞춰 두었고 실제 키로는 아직 확인하지 않았다(verified: false)
export const claude = {
  id: 'claude', name: 'Claude', base: 'https://api.anthropic.com', verified: false,
  request({ key, model, instructions, text, images = [], maxOut, json }) {
    const content = [...images.map(s => { const m = img(s); return { type: 'image', source: { type: 'base64', media_type: m.type, data: m.data } }; }), { type: 'text', text: json ? `${text}\n\n다음 JSON 스키마에 맞는 JSON만 출력한다:\n${JSON.stringify(json.schema)}` : text }];
    return { path: '/v1/messages', headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' }, body: { model, system: instructions, max_tokens: maxOut, messages: [{ role: 'user', content }] } };
  },
  parse(j) {
    return { text: (j?.content || []).filter(c => c?.type === 'text').map(c => c.text).join(''), inTok: +j?.usage?.input_tokens || 0, outTok: +j?.usage?.output_tokens || 0, cut: j?.stop_reason === 'max_tokens' };
  },
};

export const PROVIDERS = { openai, claude };
export const providerOf = id => Object.hasOwn(PROVIDERS, id) ? PROVIDERS[id] : null;
