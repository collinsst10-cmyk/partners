// 회원 MY TESLA 첫 화면용 '스튜디오 사진': 회원이 산 차의 대표 사진에서 차는 그대로 두고 배경만 어두운 스튜디오로 바꾼다.
// Vertex AI Gemini 이미지 모델(서비스 계정 토큰, 키 없음). 모델·위치는 환경 변수로 바꿀 수 있다
const MODEL = process.env.STUDIO_MODEL || 'gemini-2.5-flash-image';
const LOC = process.env.STUDIO_LOCATION || 'global';
export const PROMPT = [
  'Edit this photo of a Tesla car for a premium owner app.',
  'Keep the car itself exactly as it is: same body, color, paint reflections, wheels, lights, angle, size and position in the frame. Do not redraw or restyle the car.',
  'Remove everything else (buildings, walls, other cars, people, signs, parking lot) and place the car in a dark minimalist photo studio:',
  'near-black seamless background, glossy dark floor with a soft natural reflection under the car, subtle warm rim light along the roof line, cinematic and calm.',
  'Replace the license plate with a clean plain dark plate without any characters.',
  'No text, no logos, no watermark. Keep the original aspect ratio.',
].join(' ');

async function token(fetch) {
  const r = await fetch('http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token', { headers: { 'Metadata-Flavor': 'Google' } });
  if (!r.ok) throw new Error(`token ${r.status}`);
  return (await r.json()).access_token;
}

// image: base64 JPEG(브라우저가 보낸 대표 사진). 돌려주는 값: { data: base64, mime }
export async function studioPhoto({ project, image, fetch = globalThis.fetch }) {
  const host = LOC === 'global' ? 'aiplatform.googleapis.com' : `${LOC}-aiplatform.googleapis.com`;
  const url = `https://${host}/v1/projects/${project}/locations/${LOC}/publishers/google/models/${MODEL}:generateContent`;
  const r = await fetch(url, {
    method: 'POST',
    headers: { Authorization: `Bearer ${await token(fetch)}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ inlineData: { mimeType: 'image/jpeg', data: image } }, { text: PROMPT }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'], temperature: 0.4 },
    }),
  });
  if (!r.ok) { const e = new Error(`vertex ${r.status}`); e.status = r.status; e.body = (await r.text()).slice(0, 300); throw e; }
  const parts = (await r.json()).candidates?.[0]?.content?.parts || [];
  const p = parts.find(x => x.inlineData?.data);
  if (!p) throw new Error('no-image');
  return { data: p.inlineData.data, mime: p.inlineData.mimeType || 'image/png' };
}
