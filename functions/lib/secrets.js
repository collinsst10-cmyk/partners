// API 키 보관. 운영은 Google Secret Manager, 테스트 서버는 메모리
import { MarketError } from './errors.js';
// 비밀 이름: {용도}-{업체}-key (시장분석 market-encarapi-key, AI ai-openai-key)

export function secretManager(project, { fetch = globalThis.fetch, prefix = 'market' } = {}) {
  const id = provider => `${prefix}-${provider}-key`;
  const base = `https://secretmanager.googleapis.com/v1/projects/${project}/secrets`;
  let tok = null;
  async function token() {
    if (tok && tok.exp > Date.now()) return tok.v;
    const r = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', { headers: { 'Metadata-Flavor': 'Google' } });
    if (!r.ok) throw new MarketError('secret-setup', '서버 계정을 확인하지 못했습니다.');
    const j = await r.json(); tok = { v: j.access_token, exp: Date.now() + (j.expires_in - 60) * 1000 };
    return tok.v;
  }
  async function call(path, method = 'GET', body) {
    const r = await fetch(base + path, { method, headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    if (r.status === 404) return null;
    if (!r.ok) throw new MarketError('secret-setup', `비밀 저장소 설정이 필요합니다(${r.status}). SETUP.md의 시장분석 순서를 확인해 주세요.`);
    return r.json();
  }
  async function versions(p) {
    const out = []; let next = '';
    do { const j = await call(`/${id(p)}/versions?pageSize=100&filter=${encodeURIComponent('state:ENABLED')}${next ? `&pageToken=${next}` : ''}`); out.push(...(j?.versions || [])); next = j?.nextPageToken || ''; } while (next);
    return out;
  }
  const num = v => +v.name.split('/').pop();
  const destroy = (p, n) => call(`/${id(p)}/versions/${n}:destroy`, 'POST', {});
  return {
    has: async p => (await versions(p)).length > 0,
    async get(p) {
      const v = await versions(p); if (!v.length) return null;
      const j = await call(`/${id(p)}/versions/${Math.max(...v.map(num))}:access`);
      return j ? Buffer.from(j.payload.data, 'base64').toString('utf8') : null;
    },
    async set(p, key) {
      const old = await versions(p);
      const j = await call(`/${id(p)}:addVersion`, 'POST', { payload: { data: Buffer.from(key, 'utf8').toString('base64') } });
      if (!j) throw new MarketError('secret-setup', '비밀 저장소에 키 보관함이 없습니다. SETUP.md의 시장분석 순서를 확인해 주세요.');
      for (const v of old) await destroy(p, num(v));
    },
    async remove(p) { for (const v of await versions(p)) await destroy(p, num(v)); },
  };
}
export function memorySecrets() {
  const m = new Map();
  return { has: async p => m.has(p), get: async p => m.get(p) ?? null, set: async (p, k) => { m.set(p, k); }, remove: async p => { m.delete(p); } };
}
