import assert from 'node:assert/strict';
import test from 'node:test';
import { beforeTransition } from '../js/ui/motion.js';

function screen(name, offsetTop) {
  const animations = [];
  const list = {
    classList: { add() {}, contains() { return false; } },
    style: {}, offsetTop, scrollTop: 0,
    setAttribute() {}, removeAttribute() {}, querySelectorAll: () => [],
    animate(frames) { animations.push(frames); return {}; },
  };
  const frame = {
    dataset: { screen:name, key:name },
    querySelector: selector => selector === '.screen-scroll' ? list : null,
    append(node) { this.outgoing = node; },
    animate() { assert.fail('Navigation must not translate the toolbar'); },
  };
  return { frame, list, animations };
}

test('push, pop and plan editors animate only the scrollable content', t => {
  const previous = globalThis.matchMedia;
  globalThis.matchMedia = () => ({ matches:false });
  t.after(() => {
    if (previous === undefined) delete globalThis.matchMedia;
    else globalThis.matchMedia = previous;
  });
  const tab = { getBoundingClientRect: () => ({ left:20, width:64 }) };
  for (const [from,to,reverse] of [
    ['machines','machineDetail',false], ['machineDetail','machines',true],
    ['plan','planEdit',false], ['trainingPicker','planEdit',true],
  ]) {
    const old = screen(from, 122);
    const next = screen(to, 64);
    old.list.scrollTop = 265;
    let active = old;
    const root = { querySelector(selector) {
      if (selector === '.phone-frame') return active.frame;
      if (selector === '[aria-current="page"]') return tab;
      return null;
    } };
    const start = beforeTransition(root, to, reverse);
    active = next;
    start();
    assert.equal(next.animations.length, 1);
    assert.ok(next.animations[0].transform);
    if (from === 'machines' || to === 'machines') {
      assert.equal(next.frame.outgoing, old.list);
      assert.equal(old.list.style.top, '122px');
      assert.equal(old.list.scrollTop, 265);
      assert.equal(old.list.inert, true);
      assert.equal(old.animations.length, 1);
    }
  }
});
