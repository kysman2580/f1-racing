import test from 'node:test';
import assert from 'node:assert/strict';
import { MarkRing } from '../js/mark-ring.js';

const run = (ring, key, from, to, strength) => { for (let z = from; z <= to; z++) ring.lay(key, 0, 0, z, 0, strength); };
const dark = ring => Array.from({ length: ring.count * 4 }, (_, i) => ring.look[i * 3 + 1]);

test('자국은 서서히 짙어지고 정한 짙기를 넘지 않는다', () => {
    const ring = new MarkRing(100); run(ring, 'a', 0, 20, 0.6);
    assert.equal(ring.look[1], 0); assert.ok(Math.abs(Math.max(...dark(ring)) - 0.6) < 1e-6); assert.equal(ring.made, 40);
});
test('끝은 옅어져 사라진다', () => {
    const ring = new MarkRing(100); run(ring, 'a', 0, 20, 1); ring.lift('a');
    assert.equal(ring.look[39 * 12 + 10], 0); assert.equal(ring.look[20 * 12 + 1], 1); assert.ok(ring.look[37 * 12 + 1] < 0.6);
});
test('멀리 떨어진 자리와는 이어 긋지 않는다', () => {
    const ring = new MarkRing(100); ring.lay('a', 0, 0, 0, 0); ring.lay('a', 0, 0, 500, 0);
    assert.equal(ring.made, 0);
});
test('끊긴 뒤 늦게 정리해도 덮어쓴 다른 자국은 건드리지 않는다', () => {
    const ring = new MarkRing(20); run(ring, 'a', 0, 5, 1); run(ring, 'b', 0, 30, 1); const before = dark(ring); ring.lift('a');
    assert.deepEqual(dark(ring), before);
});
