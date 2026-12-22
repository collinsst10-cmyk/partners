import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../js/core/page-loading.js', import.meta.url), 'utf8').replace(/^import .*\n/m, ''); // press.js는 브라우저 전용

function fixture(start = 0) {
  let now = start, next = 0, reloads = 0, Loader; const ghosts = [];
  const timers = new Map();
  const context = vm.createContext({
    HTMLElement: class {
      dataset = {};
      firstElementChild = { hidden: true };
      lastElementChild = { hidden: true };
      button = {};
      getAttribute(n) { return n === 'layout' ? this.layout ?? null : this.started ?? null; }
      hasAttribute(n) { return n === 'route' && this.started != null; }
      getBoundingClientRect() { return { top: 64, left: 0, width: 390, height: 700 }; }
      querySelector() { return this.button; }
    },
    customElements: { define(name, type) { assert.equal(name, 'partners-loading'); Loader = type; } },
    performance: { now: () => now },
    location: { pathname: '/admin/', reload() { reloads++; } }, // 화면 이동 대기(고객 화면 전용)는 이 시험의 대상이 아니다
    document: { readyState: 'loading', documentElement: { classList: { add() {}, remove() {} } }, querySelector: () => null, body: { appendChild(g) { ghosts.push(g); } }, createElement: () => { const g = { classList: { add(c) { g.out = c; } }, setAttribute() {}, style: {}, remove() { g.gone = true; } }; return g; } },
    addEventListener() {},
    matchMedia: () => ({ matches: false }),
    setTimeout(run, delay) { timers.set(++next, { run, at: now + delay }); return next; },
    clearTimeout(id) { timers.delete(id); },
  });
  vm.runInContext(source.replaceAll('export function', 'function').replaceAll('import.meta.url', '"http://localhost/js/core/page-loading.js"'), context); // vm은 모듈이 아니라 import.meta가 없다
  const loader = new Loader();
  return {
    loader, timers, ghosts, withPageDeadline: context.withPageDeadline,
    get reloads() { return reloads; },
    advance(ms) {
      const target = now + ms;
      while (true) {
        const [id, timer] = [...timers].sort(([, a], [, b]) => a.at - b.at)[0] || [];
        if (!timer || timer.at > target) break;
        now = timer.at;
        timers.delete(id);
        timer.run();
      }
      now = target;
    },
  };
}

test('fast page never shows the loader and disconnect cancels both timers', () => {
  const f = fixture();
  f.loader.connectedCallback();
  f.advance(199);
  assert.equal(f.loader.firstElementChild.hidden, true);
  f.loader.disconnectedCallback();
  assert.equal(f.timers.size, 0);
  f.advance(20000);
  assert.equal(f.loader.dataset.state, undefined);
});

test('route uses the original start time, then exposes retry on timeout', () => {
  const f = fixture(120);
  f.loader.started = '30';
  f.loader.connectedCallback();
  f.advance(109);
  assert.equal(f.loader.dataset.state, undefined);
  f.advance(1);
  assert.equal(f.loader.dataset.state, 'loading');
  f.advance(20000);
  assert.equal(f.loader.firstElementChild.hidden, true);
  assert.equal(f.loader.lastElementChild.hidden, false);
  assert.equal(f.loader.dataset.state, 'error');
  f.loader.button.onclick();
  assert.equal(f.reloads, 1);
});

test('route deadline settles immediately on success and rejects stalled work', async () => {
  const f = fixture();
  assert.equal(await f.withPageDeadline(Promise.resolve('ready')), 'ready');
  assert.equal(f.timers.size, 0);
  const pending = assert.rejects(f.withPageDeadline(new Promise(() => {})), /시간이 초과/);
  f.advance(20000);
  await pending;
  assert.equal(f.timers.size, 0);
});

test('member loader, once shown, stays at least 600ms then fades out', () => {
  const f = fixture();
  f.loader.layout = 'member';
  f.loader.connectedCallback();
  f.advance(250);
  assert.equal(f.loader.dataset.state, 'loading');
  f.loader.disconnectedCallback();
  assert.equal(f.ghosts.length, 1);
  f.advance(549);
  assert.equal(f.ghosts[0].out, undefined);
  f.advance(1);
  assert.equal(f.ghosts[0].out, 'is-out');
  f.advance(400);
  assert.equal(f.ghosts[0].gone, true);
});
