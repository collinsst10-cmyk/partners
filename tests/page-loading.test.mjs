import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../js/core/page-loading.js', import.meta.url), 'utf8').replace(/^import .*\n/m, ''); // press.js는 브라우저 전용

function fixture(start = 0) {
  let now = start, next = 0, reloads = 0, Loader;
  const timers = new Map();
  const context = vm.createContext({
    HTMLElement: class {
      dataset = {};
      firstElementChild = { hidden: true };
      lastElementChild = { hidden: true };
      button = {};
      getAttribute() { return this.started ?? null; }
      querySelector() { return this.button; }
    },
    customElements: { define(name, type) { assert.equal(name, 'partners-loading'); Loader = type; } },
    performance: { now: () => now },
    location: { reload() { reloads++; } },
    setTimeout(run, delay) { timers.set(++next, { run, at: now + delay }); return next; },
    clearTimeout(id) { timers.delete(id); },
  });
  vm.runInContext(source.replace('export function', 'function'), context);
  const loader = new Loader();
  return {
    loader, timers, withPageDeadline: context.withPageDeadline,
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
