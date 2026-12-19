// 화면에 그대로 보여도 되는 오류. 문구에 키나 공급자 응답 원문을 넣지 않는다
const TYPES = {
  'bad-request': 'invalid-argument', 'denied': 'permission-denied', 'off': 'failed-precondition', 'no-key': 'failed-precondition', 'setup': 'failed-precondition',
  'secret-setup': 'failed-precondition', 'stopped': 'failed-precondition', 'approval': 'failed-precondition', 'bad-key': 'failed-precondition', 'quota': 'resource-exhausted', 'busy': 'resource-exhausted', 'rate-limited': 'resource-exhausted',
  'upstream': 'unavailable', 'timeout': 'unavailable', 'format': 'unavailable',
};
export class AiError extends Error {
  constructor(code, message) { super(message); this.code = code; this.grpc = TYPES[code] || 'internal'; }
}
