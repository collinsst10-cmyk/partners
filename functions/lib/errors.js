// 화면에 그대로 보여도 되는 오류. 문구에 API 키나 외부 응답 원문을 넣지 않는다
const TYPES = {
  'bad-request': 'invalid-argument', 'no-key': 'failed-precondition', 'not-ready': 'failed-precondition', 'policy': 'failed-precondition',
  'secret-setup': 'failed-precondition', 'quota': 'resource-exhausted', 'rate-limited': 'resource-exhausted',
  'bad-key': 'failed-precondition', 'upstream': 'unavailable', 'timeout': 'unavailable', 'format': 'unavailable',
};
export class MarketError extends Error {
  constructor(code, message) { super(message); this.code = code; this.grpc = TYPES[code] || 'internal'; }
}
