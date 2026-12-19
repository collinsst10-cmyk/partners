// CONTENT STUDIO 3.0 모델 재조사(v5.140, PHASE 01). 공식 개발자 문서·가격표에서 확인한 값만 적는다(확인 날짜 = checked).
// - price: 실제 과금 계산에 쓰는 해상도별 USD/초. 해상도별 단가가 공식 표에 없으면 null → 비용 계산 불가 → 실행 불가(자동 결제 금지)
// - priceRef: 비교 참고용 표시 단가(해상도 미확인 등). 견적·결제에는 쓰지 않는다
// - minWon 대신 min: 공급자의 최소 과금 단위({ credits, usdPerCredit } 또는 { secs })
// - gen: 생성 방식(t2v 글→영상, i2v 이미지→영상, r2v 참고 자료→영상, v2v 영상→영상, mt 동작 옮기기). 같은 family+gen만 공급자 비교
// - access: api(공식 API 확인) | apply(접근 신청 필요) | web(웹 전용) | unknown(미확인)
// - noAdapter: 요청 형식을 공식 문서로 끝까지 확인하지 못해 연결 코드가 없음 → 목록·비교에만 보이고 실행 불가
// 모든 모델은 꺼진 채로 들어간다(registry.usable: 관리자 상태 inactive). 실제 호출 기록 전에는 '미검증'.
const D = '2026-12-19';
const RW = 'https://docs.dev.runwayml.com/guides/pricing/', HF = 'https://open.higgsfield.ai/pricing?tab=videos', BP = 'https://ai.byteplus.com/ark/region:ap-southeast-1/docs/model-pricing?lang=en';
const rw = cr => Object.fromEntries(Object.entries(cr).map(([k, v]) => [k, +(v * 0.01).toFixed(4)])); // Runway 1 credit = $0.01(공식)
const base = { kind: 'video', tasks: ['video'], commercial: 'unchecked', checked: D };

export const PROVIDERS3 = {
  runway: { name: 'Runway API', secret: 'runway', doc: 'https://docs.dev.runwayml.com', checked: D, auth: 'Authorization: Bearer · X-Runway-Version', signup: 'https://dev.runwayml.com', price: RW, note: '여러 회사 모델(Kling·Seedance·Veo·Wan·Hailuo)을 한 곳에서 판매. 1 credit = $0.01' },
  byteplus: { name: 'BytePlus ModelArk', secret: 'byteplus', doc: 'https://docs.byteplus.com/en/docs/ModelArk', checked: D, auth: 'Authorization: Bearer', signup: 'https://console.byteplus.com/ark', price: BP, note: 'Seedance 개발사(ByteDance) 공식 API. 한국 계정·지역 이용 조건 미확인' },
  alibaba: { name: 'Alibaba Model Studio', secret: 'alibaba', doc: 'https://help.aliyun.com/en/model-studio/video-generate-edit-model/', checked: D, auth: 'Authorization: Bearer', signup: 'https://modelstudio.console.alibabacloud.com', note: 'Wan·HappyWan 개발사 공식 API. 단가는 문서 본문에 없음(미확인)' },
  luma: { name: 'Luma AI', secret: 'luma', doc: 'https://lumalabs.ai/api', checked: D, auth: 'Authorization: Bearer', signup: 'https://lumalabs.ai/api', price: 'https://lumalabs.ai/api/pricing', note: '가격표 단위(credit) 환산 기준이 문서에서 서로 달라 단가 미확인' },
};

export const NEW3 = [
  // ── fal.ai(기존 연결, 큐 API) ──
  { ...base, key: 'fal:kling-4.5p-i2v', family: 'kling-4.5-preview', gen: 'i2v', provider: 'fal', api: 'kling/v4.5-preview/image-to-video', version: '4.5 Preview', label: 'Kling 4.5 Preview 이미지→영상', preview: true, access: 'api',
    inputs: ['text', 'image'], res: ['480p', '1080p'], ratios: [], secs: { min: 3, max: 45 }, refs: { images: 0 }, frames: { start: true, end: true, last: false }, audio: false, native: { '480p': 'draft', '1080p': 'native' },
    price: { unit: 'sec', usd: { '480p': 0.049, '1080p': 0.197 } }, priceSrc: 'https://fal.ai/models/kling/v4.5-preview/image-to-video/llms.txt', note: '480p 초안 → 14일 안에 1080p로 확정(확정도 초당 $0.197 별도). 출력 비율은 시작 이미지를 따름' },
  { ...base, key: 'fal:kling-4.5p-t2v', family: 'kling-4.5-preview', gen: 't2v', provider: 'fal', api: 'kling/v4.5-preview/text-to-video', version: '4.5 Preview', label: 'Kling 4.5 Preview 글→영상', preview: true, access: 'api',
    inputs: ['text'], res: ['480p', '1080p'], ratios: [], secs: { min: 3, max: 45 }, refs: { images: 0 }, frames: { start: false, end: false, last: false }, audio: false, native: { '480p': 'draft', '1080p': 'native' },
    price: { unit: 'sec', usd: { '480p': 0.049, '1080p': 0.197 } }, priceSrc: 'https://fal.ai/models/kling/v4.5-preview/text-to-video/llms.txt', note: '비율 선택 항목은 공식 문서에서 확인 못 함' },
  { ...base, key: 'fal:kling-o3-4k-i2v', family: 'kling-o3-4k', gen: 'i2v', provider: 'fal', api: 'fal-ai/kling-video/o3/4k/image-to-video', version: 'O3 4K', label: 'Kling O3 4K 이미지→영상', access: 'api',
    inputs: ['text', 'image'], res: ['4k'], ratios: ['image'], secs: { min: 3, max: 15 }, refs: { images: 0 }, frames: { start: true, end: true, last: false }, audio: true, native: { '4k': 'native' },
    price: { unit: 'sec', usd: { '4k': 0.42 } }, priceSrc: 'https://fal.ai/models/fal-ai/kling-video/o3/4k/image-to-video/llms.txt', note: '소리 있어도 같은 값. 싱가포르 서버만 지원(공식 문서)' },
  // ── Higgsfield(기존 연결, 인증 Key id:secret, 상태 GET /requests/{id}/status) ──
  { ...base, key: 'higgsfield:kling-4.5p-t2v', family: 'kling-4.5-preview', gen: 't2v', provider: 'higgsfield', api: 'kling-video/v4.5-preview/text-to-video', version: '4.5 Preview', label: 'Kling 4.5 Preview 글→영상', preview: true, access: 'api',
    inputs: ['text'], res: ['480p', '1080p'], ratios: [], secs: { min: 3, max: 45 }, refs: { images: 0 }, frames: { start: false, end: false, last: false }, audio: false, native: { '480p': 'draft', '1080p': 'native' },
    price: { unit: 'sec', usd: { '480p': 0.049, '1080p': 0.197 } }, priceSrc: 'https://open.higgsfield.ai/models/kling-video/v4.5-preview/text-to-video/playground', note: '16:9 외 비율은 공식 예시에 없음(요청 시 오류면 과금 없음). draft=true면 480p 초안' },
  { ...base, key: 'higgsfield:seedance-2.5-r2v', family: 'seedance-2.5', gen: 'r2v', provider: 'higgsfield', api: 'bytedance/seedance-2.5/reference-to-video', version: '2.5', label: 'Seedance 2.5 참고 자료→영상', access: 'api',
    inputs: ['text', 'image', 'video', 'audio'], res: ['480p', '720p', '1080p'], ratios: ['16:9', '4:3', '1:1', '3:4', '9:16', '21:9'], secs: { min: 4, max: 30 }, refs: { images: 9, form: 'list' }, frames: { start: false, end: false, last: false }, audio: true,
    price: null, priceRef: { usd: 0.206, note: '가격표의 Seedance 2.5 표시 단가(해상도 구분 없음, 최대 할인 $0.144)' }, priceSrc: HF, note: '해상도별 단가 미확인 → 견적·실행 불가. 참고 이미지 개수 상한은 문서에 없어 9장까지만 보냄' },
  ...[['seedance-2.5-t2v', 'seedance-2.5', 't2v', 'bytedance/seedance-2.5/text-to-video', 'Seedance 2.5 글→영상', 0.206, '4~30초, 1080p까지'],
    ['seedance-2.0-t2v', 'seedance-2.0', 't2v', 'bytedance/seedance-2.0/text-to-video', 'Seedance 2.0 글→영상', 0.141, '4~15초, 4K까지'],
    ['kling-4.0-t2v', 'kling-4.0', 't2v', 'kling-video/v4.0/text-to-video', 'Kling 4.0 글→영상', 0.094, '3~30초, 1080p까지'],
    ['kling-3.0-4k-t2v', 'kling-v3', 't2v', 'kling-video/v3.0/4k/text-to-video', 'Kling 3.0 글→영상', 0.084, '3~15초'],
    ['wan-3.0-prime-i2v', 'wan-3.0-prime', 'i2v', 'alibaba/wan-3.0-prime/image-to-video', 'Wan 3.0 Prime 이미지→영상', 0.068, '2~30초, 1080p까지'],
    ['wan-3.0-i2v', 'wan-3.0', 'i2v', 'alibaba/wan-3.0/image-to-video', 'Wan 3.0 이미지→영상', 0.05, '2~30초, 1080p까지'],
    ['genjutsu-mt', 'genjutsu', 'mt', 'higgsfield/genjutsu/motion-transfer/v1.0', 'Higgsfield Genjutsu 동작 옮기기', 0.318, '1080p까지']]
    .map(([k, f, g, api, l, usd, n]) => ({ ...base, key: `higgsfield:${k}`, family: f, gen: g, provider: 'higgsfield', api, label: l, access: 'api', price: null, priceRef: { usd, note: '가격표 표시 단가(해상도별 아님)' }, priceSrc: HF, noAdapter: true, note: `${n}. 요청 항목(API reference) 확인 전 → 연결 코드 없음` })),
  // ── Runway API(새 공급자, 연결 코드 없음: 단가 비교용) ──
  ...[['kling_4_5', 'kling-4.5-preview', { '480p': 6.6, '1080p': 24.6 }, { credits: 20, at: '480p 3초' }, 'Kling 4.5'],
    ['seedance2_6', 'seedance-2.6', { '720p': 32, '1080p': 72, '4k': 117 }, { credits: 128 }, 'Seedance 2.6'],
    ['seedance2_5', 'seedance-2.5', { '480p': 20, '720p': 30, '1080p': 68, '4k': 110 }, { credits: 80 }, 'Seedance 2.5'],
    ['veo3.1', 'veo-3.1', { '1080p': 20 }, null, 'Veo 3.1(소리 없이, 소리 포함 초당 40 credits)'],
    ['happywan', 'happywan', { '480p': 5, '720p': 10, '1080p': 20 }, null, 'HappyWan'],
    ['happywan_prime', 'happywan-prime', { '480p': 6.8, '720p': 14, '1080p': 28, '4k': 51 }, null, 'HappyWan Prime(4K HDR 초당 59)'],
    ['wan3', 'wan-3.0', { '480p': 5, '720p': 10, '1080p': 20 }, null, 'Wan 3.0'],
    ['hailuo3', 'hailuo-3', { '768p': 10, '2k': 15 }, null, 'Hailuo 3'],
    ['kling3.0_4k', 'kling-v3', { '4k': 43 }, null, 'Kling 3.0 4K'],
    ['gen4.5', 'runway-gen-4.5', { any: 12 }, null, 'Runway Gen-4.5']]
    .map(([api, f, cr, min, l]) => ({ ...base, key: `runway:${api.replace(/\./g, '-')}`, family: f, gen: '?', provider: 'runway', api, label: `${l} (Runway)`, access: 'api', res: Object.keys(cr).filter(r => r !== 'any'),
      price: { unit: 'sec', usd: rw(cr) }, min: min ? { credits: min.credits, usdPerCredit: 0.01, at: min.at || '' } : null, priceSrc: RW, noAdapter: true, note: '공식 단가 확인. 생성 방식·요청 형식은 API reference 확인 뒤 연결' })),
  // ── BytePlus ModelArk(Seedance 공식, 연결 코드 없음) ──
  ...[['dreamina-seedance-2-6-261215', 'seedance-2.6', { '720p': 0.253, '1080p': 0.622, '4k': 1.011 }, 'Seedance 2.6'],
    ['dreamina-seedance-2-6-flash-261215', 'seedance-2.6-flash', { '720p': 0.102, '1080p': 0.204 }, 'Seedance 2.6 Flash'],
    ['dreamina-seedance-2-5-260628', 'seedance-2.5', { '480p': 0.103, '720p': 0.231, '1080p': 0.569, '4k': 0.914 }, 'Seedance 2.5']]
    .map(([api, f, usd, l]) => ({ ...base, key: `byteplus:${f}`, family: f, gen: '?', provider: 'byteplus', api, label: `${l} (BytePlus)`, access: 'api', res: Object.keys(usd), price: { unit: 'sec', usd }, priceSrc: BP, noAdapter: true,
      note: '영상 입력 없이 16:9 기준 공식 단가. 참고 영상을 넣으면 토큰 과금·최소 소비량. 한국 이용 조건 미확인' })),
  // ── Alibaba Model Studio(HappyWan·Wan 공식, 단가 미확인) ──
  ...[['happywan', 'happywan', 'HappyWan', '480P~1080P, 45초까지, 소리 생성'], ['happywan-prime', 'happywan-prime', 'HappyWan Prime', '480P~1080P, 45초까지'], ['wan3.0-video', 'wan-3.0', 'Wan 3.0', '480P~1080P, 2~30초, 소리 켜기']]
    .map(([api, f, l, n]) => ({ ...base, key: `alibaba:${api.replace(/\./g, '-')}`, family: f, gen: '?', provider: 'alibaba', api, label: `${l} (Alibaba)`, access: 'api', price: null, priceSrc: '', noAdapter: true, note: `${n}. 단가 미확인` })),
  { ...base, key: 'luma:ray-3.2', family: 'luma-ray-3.2', gen: '?', provider: 'luma', api: 'ray-3.2', label: 'Luma Ray 3.2', access: 'api', res: ['540p', '720p', '1080p'], price: null, priceSrc: 'https://lumalabs.ai/api/pricing', noAdapter: true, note: '5초 1080p 400 credits(HDR 2배). credit→USD 환산이 문서에서 일치하지 않아 단가 미확인' },
];
// 기존 레지스트리 모델에 생성 방식·확인 날짜를 붙인다(같은 family 비교용)
export const GEN_OF = { 'fal:seedance-2.5-r2v': 'r2v', 'fal:kling-v3-4k-i2v': 'i2v' };
// 공식 API가 없거나 확인 못 한 모델: 외부 제작 후 결과 파일을 직접 가져오는 수동 연계(MANUAL)만
export const MANUAL = [
  { key: 'manual:web', label: '웹에서 만든 영상 가져오기', note: '공식 API가 없는 모델(웹 전용)은 그 사이트에서 만들고 파일을 올린다. 비용은 대표가 직접 적고, 상업 이용 조건을 함께 기록한다' },
];
