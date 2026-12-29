import test from 'node:test';
import assert from 'node:assert/strict';
import { wheelspin } from '../js/launch.js';

test('출발 전에는 헛돌지 않고, 출발하면 곧바로 세게 헛돈다', () => {
    assert.equal(wheelspin(-0.2, 0), 0);
    assert.ok(wheelspin(0.1, 2) > 0.9);
});
test('빨라질수록 줄어 달리는 중에는 헛돌지 않는다', () => {
    let last = 2;
    for (let speed = 0; speed <= 60; speed += 5) { const now = wheelspin(1, speed); assert.ok(now <= last); last = now; }
    assert.equal(last, 0);
});
test('젖은 노면에서는 더 빨라질 때까지 헛돈다', () => assert.ok(wheelspin(1, 40, 1) > wheelspin(1, 40, 0)));
test('벽에 막혀 느려도 계속 헛돌지는 않는다', () => assert.equal(wheelspin(4.5, 0), 0));
