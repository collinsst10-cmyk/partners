// AI 서비스 공통 계층. 비밀 키는 브라우저에 두지 않는다. 승인된 서버 주소(중계 서버)가 설정된 경우에만 호출한다.
import { fs } from '../../js/core/firebase.js';
import * as api from './api.js';
import * as S from './suite.js';

export const DEFAULT_AI = { enabled: false, endpoint: '', model: '', dailyLimit: 30, monthlyWon: 10000 };
export const settings = async () => ({ ...DEFAULT_AI, ...await S.read('appSettings', 'ai') });
export const ready = s => s.enabled === true && /^https:\/\//.test(s.endpoint);
export async function usage() { const f = await fs(), m = new Date(); m.setDate(1); m.setHours(0, 0, 0, 0); return (await f.getDocs(f.query(f.collection(f.db, 'aiUsageLogs'), f.where('at', '>=', m)))).docs.map(d => d.data()); }
// 외부 문구에 섞인 지시문이 동작을 바꾸지 못하도록 데이터와 지시를 분리해 보낸다
export async function ask({ task, instructions, data, signal }) {
  const s = await settings(); if (!ready(s)) throw new Error('AI 서비스가 연결되지 않았습니다');
  const U = await usage(), today = new Date().toDateString(), t = U.filter(u => new Date(u.at.seconds * 1000).toDateString() === today).length, won = U.reduce((a, u) => a + (u.won || 0), 0);
  if (t >= s.dailyLimit) throw new Error(`하루 사용 한도(${s.dailyLimit}회)에 도달했습니다`); if (won >= s.monthlyWon) throw new Error(`월 비용 한도(${s.monthlyWon.toLocaleString()}원)에 도달했습니다`);
  const a = await api.auth(), token = await a.au.currentUser.getIdToken(); let r, err = '';
  try {
    for (let i = 0; i < 2; i++) { r = await fetch(s.endpoint, { method: 'POST', signal, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ task, model: s.model, instructions, data }) }); if (r.ok || r.status < 500) break; }
    if (!r.ok) throw new Error(`AI 서버 오류 (${r.status})`);
    const j = await r.json(); if (typeof j.text !== 'string') throw new Error('AI 응답 형식이 올바르지 않습니다'); log(task, j, ''); return j.text;
  } catch (e) { err = e.name === 'AbortError' ? '취소' : e.message; if (err !== '취소') log(task, {}, err); throw e; }
}
async function log(task, j, err) { try { const f = await fs(); await f.addDoc(f.collection(f.db, 'aiUsageLogs'), { task, tokens: j.tokens || 0, won: j.won || 0, err, at: f.serverTimestamp(), by: api.currentUser().email }); } catch {} }
// 외부로 보낼 때 개인정보를 지운다
export const scrub = t => String(t || '').replace(/01[016789][-\s.]?\d{3,4}[-\s.]?\d{4}/g, '[전화번호]').replace(/\d{6}[-\s]?[1-4]\d{6}/g, '[주민번호]').replace(/[\w.+-]+@[\w-]+\.[\w.]+/g, '[이메일]').replace(/\d{2,3}[가-힣]\s?\d{4}/g, '[차량번호]');
