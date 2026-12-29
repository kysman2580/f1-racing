import test from 'node:test';
import assert from 'node:assert/strict';
import { FEW, nearestLamps } from '../js/nearest-lamps.js';

const course = Array.from({ length: 60 }, (_, i) => ({ x: i % 2 ? 24 : -24, y: 24, z: i * 62 }));
const fresh = () => Array.from({ length: FEW }, () => ({ lamp: null, power: 0 }));

test('가장 가까운 조명탑 셋을 가까운 순서로 고른다', () => {
    const near = nearestLamps(course, 3, 640, fresh()), far = l => Math.hypot(l.x - 3, l.z - 640);
    const want = [...course].sort((a, b) => far(a) - far(b)).slice(0, FEW);
    assert.deepEqual(near.map(n => n.lamp), want);
    assert.ok(near.every(n => n.power >= 0 && n.power <= 1));
});

test('달리는 동안 등이 바뀌어도 어느 등의 밝기도 튀지 않는다', () => {
    let before = null;
    for (let z = 300; z < 900; z += 0.5) {
        const now = new Map(nearestLamps(course, 5, z, fresh()).map(n => [n.lamp, n.power]));
        if (before) for (const lamp of new Set([...now.keys(), ...before.keys()])) assert.ok(Math.abs((now.get(lamp) || 0) - (before.get(lamp) || 0)) < 0.03, `z ${z}`);
        before = now;
    }
});

test('조명탑이 모자라도 멈추지 않는다', () => {
    const near = nearestLamps(course.slice(0, 1), 0, 0, fresh());
    assert.equal(near[0].lamp, course[0]); assert.ok(near.slice(1).every(n => n.lamp === null && n.power === 0));
});
