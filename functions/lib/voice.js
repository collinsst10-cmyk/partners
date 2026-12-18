// 홍보 만들기 AI 음성(v4.65): 쇼츠 내레이션 글을 한국어 음성(MP3)으로 만든다.
// Google Cloud Text-to-Speech(서비스 계정 토큰, 키 없음). 목소리·속도는 환경 변수로 바꿀 수 있다. 저장하지 않고 돌려주기만 한다
export const VOICES = { m: process.env.VOICE_M || 'ko-KR-Neural2-C', f: process.env.VOICE_F || 'ko-KR-Neural2-A' };
const RATE = +(process.env.VOICE_RATE || 1.08);

async function token(fetch) {
  const r = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', { headers: { 'Metadata-Flavor': 'Google' } });
  if (!r.ok) throw new Error(`token ${r.status}`);
  return (await r.json()).access_token;
}
// 글자 정리: 링크·전화번호·이모지는 읽지 않는다
export const speakable = t => String(t || '').replace(/https?:\/\/\S+/g, '').replace(/\d{2,3}-\d{3,4}-\d{4}/g, '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}#]/gu, '').replace(/[ \t]+/g, ' ').trim().slice(0, 600);

// 돌려주는 값: { data: base64 MP3, mime }
export async function synth({ project, text, who = 'm', fetch = globalThis.fetch }) {
  const r = await fetch('https://texttospeech.googleapis.com/v1/text:synthesize', {
    method: 'POST',
    headers: { Authorization: `Bearer ${await token(fetch)}`, 'Content-Type': 'application/json', 'x-goog-user-project': project },
    body: JSON.stringify({ input: { text }, voice: { languageCode: 'ko-KR', name: VOICES[who] || VOICES.m }, audioConfig: { audioEncoding: 'MP3', speakingRate: RATE } }),
  });
  if (!r.ok) { const e = new Error(`tts ${r.status}`); e.status = r.status; e.body = (await r.text()).slice(0, 300); throw e; }
  const a = (await r.json()).audioContent;
  if (!a) throw new Error('no-audio');
  return { data: a, mime: 'audio/mpeg' };
}
