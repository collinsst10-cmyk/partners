// SNS 토큰 서버 측 암호화(v5.100). AES-256-GCM. 키는 Secret Manager(biz-sns-crypt-key)에만 있고, 암호문은 서버 전용 컬렉션(snsTokens)에 둔다.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

const VER = 1;
// 키 보관함이 비어 있으면 처음 한 번 서버가 만든다(사람이 키 값을 다루지 않게)
export function sealer(secrets, name = 'sns-crypt') {
  let key = null;
  async function k() {
    if (key) return key;
    let raw = await secrets.get(name);
    if (!raw) { raw = randomBytes(32).toString('base64'); await secrets.set(name, raw); raw = await secrets.get(name) || raw; }
    const b = Buffer.from(raw, 'base64'); if (b.length !== 32) throw new Error('SNS 암호화 키 형식이 올바르지 않습니다.');
    return (key = b);
  }
  return {
    async seal(obj) {
      const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', await k(), iv);
      const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final()]);
      return { v: VER, iv: iv.toString('base64'), ct: ct.toString('base64'), tag: c.getAuthTag().toString('base64') };
    },
    async open(box) {
      if (!box?.ct || box.v !== VER) return null;
      const d = createDecipheriv('aes-256-gcm', await k(), Buffer.from(box.iv, 'base64'));
      d.setAuthTag(Buffer.from(box.tag, 'base64'));
      return JSON.parse(Buffer.concat([d.update(Buffer.from(box.ct, 'base64')), d.final()]).toString('utf8'));
    },
  };
}
