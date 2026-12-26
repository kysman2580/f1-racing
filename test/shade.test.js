import test from 'node:test';
import assert from 'node:assert/strict';
import { drawShade } from '../js/shade-map.js';
import { SPA_TREES } from '../js/spa-trees.js';

const area = { x0: 0, x1: 400, z0: 0, z1: 200 }, sun = { x: -0.6, y: 0.8, z: 0 };
const at = (shade, x, z) => shade.data[Math.round(z / shade.unit) * shade.W + Math.round(x / shade.unit)];

test('나무 그림자는 해의 반대쪽으로 눕는다', () => {
    const shade = drawShade([{ x: 200, z: 100, height: 60, wide: 24 }], area, sun, 400);
    assert.ok(at(shade, 220, 100) < 40, '해 반대쪽은 그늘');
    assert.equal(at(shade, 170, 100), 255, '해 쪽은 양지');
    assert.equal(at(shade, 270, 100), 255, '키보다 먼 곳은 양지');
});

test('지도 밖의 나무가 있어도 넘치지 않는다', () => {
    const shade = drawShade([{ x: -10, z: -10, height: 60, wide: 24 }, { x: 405, z: 199, height: 60, wide: 24 }], area, sun, 400);
    assert.equal(shade.data.length, shade.W * shade.H);
    assert.equal(at(shade, 200, 100), 255);
});

test('더 심은 나무의 자리가 온전하다', () => {
    assert.ok(SPA_TREES.length > 1000);
    for (const t of SPA_TREES) assert.ok(t.length === 4 && t.every(Number.isFinite) && t[3] > 20 && t[3] < 70, String(t));
});
