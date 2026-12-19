// AI CENTER 작업(v5.30). 기존 작업표(ai/tasks.js)에 더해 서버 함수에 등록한다(functions/index.js).
import { AiError } from '../ai/errors.js';
import { directorTask } from './storyboard.js';

const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
export const CENTER_TASKS = {
  // 같은 입력 모델 비교(MODEL HUB). 대표가 넣은 질문 하나를 그대로 보낸다. 결과는 비교 기록에만 남고 어디에도 자동 반영되지 않는다
  ac_compare: { budget: 'admin', maxIn: 2200, maxOut: 1500, cacheSec: 0,
    build: d => ({ instructions: 'PARTNERS(테슬라 중고차 전문 판매) 업무를 돕는다. 한국어로 간결하게 답한다. 모르는 사실은 지어내지 않고 "확인 필요"라고 쓴다.', data: { q: str(d?.q, 2000) } }) },
  // AI DIRECTOR(PHASE 11): 콘셉트·Hook·장면별 연출·프롬프트·CTA를 구조화(JSON). 실제 매물 영상이면 차량을 바꾸는 연출을 서버가 걸러 낸다
  cs_direct: directorTask(AiError),
};
