import test from 'node:test';
import assert from 'node:assert/strict';
import { mendForest } from '../js/forest-edge.js';

// 폭 10, 높이 4인 벽 두 칸. 마지막 칸은 삼각형이 한 장 빠졌다. z가 위쪽
const position = [0, 0, 0, 0, 0, 4, 10, 0, 0, 10, 0, 4, 20, 0, 0, 20, 0, 4], uv = [0, -1, 0, -2, 1, -1, 1, -2, 2, -1, 2, -2], up = [0, 0, 1];

test('온전한 벽은 건드리지 않는다', () => {
    const whole = mendForest(position, uv, [0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5], up);
    assert.equal(whole.mended.length, 0); assert.equal(whole.position.length, 0);
});
test('빠진 삼각형이 위쪽이든 아래쪽이든, 끝은 땅속으로 내려가고 나무 그림은 잘리지 않는다', () => {
    for (const last of [[2, 4, 3], [2, 5, 3]]) {
        const { index, mended, position: extra, uv: at } = mendForest(position, uv, [0, 2, 1, 1, 2, 3, ...last], up);
        assert.equal(mended.length, 1); assert.equal(index.length, 12);
        const heights = [extra[2], extra[5]].sort((a, b) => a - b);
        assert.ok(heights[0] < -2 && heights[1] > 0 && heights[1] < 2, `끝의 높이 ${heights}`);
        assert.ok(Math.abs(heights[1] - heights[0] - 4) < 1e-9, '그림이 눌렸다');
        assert.deepEqual([at[1], at[3]].sort(), [-1, -2].sort());
    }
});
