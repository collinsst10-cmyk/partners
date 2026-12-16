// 휴대폰 뒤로 버튼: 열린 창(시트·전체 화면)을 먼저 닫고, 앱 밖으로 나가지 않게 한다. 고객 화면·업무앱 공통
const framed = window.parent !== window; // 관리자 미리보기 프레임 안에서는 기록을 건드리지 않는다
let seq = 0, leaving = false;
// 다른 화면으로 가는 링크를 누른 경우에는 남은 기록을 지우지 않는다(뒤로 가기가 이동을 취소하지 않게)
if (!framed) {
  document.addEventListener('click', e => { const a = e.target.closest?.('a[href]'); if (a && !a.target && !a.hasAttribute('download') && a.href.split('#')[0] !== location.href.split('#')[0]) { leaving = true; setTimeout(() => { leaving = false; }, 1500); } }, true);
  addEventListener('pageshow', () => { leaving = false; });
}

/* 창을 열 때 부른다. 휴대폰 뒤로 버튼을 누르면 close()가 불린다.
   화면의 닫기 버튼으로 닫았을 때는 돌려준 함수를 불러 남은 기록을 지운다(창 안 링크로 이동했으면 그대로 둔다) */
export function onBack(close) {
  if (framed) return () => {};
  const id = ++seq, base = history.state && typeof history.state === 'object' ? history.state : {};
  history.pushState({ ...base, backId: id }, '');
  let done = false;
  // 겹쳐 연 창은 위의 것부터 닫힌다(기록 번호가 내 번호보다 작아지면 닫는다)
  const pop = () => { if (done || (history.state?.backId ?? 0) >= id) return; done = true; removeEventListener('popstate', pop); close(); };
  addEventListener('popstate', pop);
  return () => {
    if (done) return; done = true; removeEventListener('popstate', pop);
    setTimeout(() => { if (!leaving && history.state?.backId === id) history.back(); }, 0);
  };
}

/* 모든 <dialog> 창(showModal)에 적용. 직접 기록을 다루는 창은 data-nohist 로 뺀다.
   뒤로 버튼은 Esc와 같게 처리한다(창마다 정한 닫기 동작·애니메이션을 그대로 쓴다) */
if (!framed && window.HTMLDialogElement && !HTMLDialogElement.prototype.showModal._back) {
  const show = HTMLDialogElement.prototype.showModal;
  const patched = function () {
    show.call(this);
    if ('nohist' in this.dataset) return;
    const release = onBack(() => { if (!this.open) return; if (this.dispatchEvent(new Event('cancel', { cancelable: true }))) this.close(); });
    this.addEventListener('close', release, { once: true });
  };
  patched._back = true;
  HTMLDialogElement.prototype.showModal = patched;
}
