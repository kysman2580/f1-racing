import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCircuit } from '../js/circuits.js';
import { findCorners, nextCorner } from '../js/corners.js';

test('스파의 첫 코너는 오른쪽 헤어핀이고, 코너는 순서대로 겹치지 않는다', () => {
    const { line } = buildCircuit('spa'), corners = findCorners(line);
    assert.ok(corners.length >= 12 && corners.length <= 24, `${corners.length}개`);
    assert.ok(corners[0].turn > 2, `${corners[0].turn}`);
    for (let i = 1; i < corners.length; i++) assert.ok(corners[i].start >= corners[i - 1].end);
});

for (const id of ['spa', 'coast']) test(`${id}: 다음 코너까지의 거리는 다가갈수록 줄고, 한 바퀴를 넘어 이어진다`, () => {
    const { line } = buildCircuit(id), corners = findCorners(line); let before = nextCorner(line, corners, 0);
    for (let s = 5; s < line.length * 1.2; s += 5) {
        const now = nextCorner(line, corners, line.wrap(s));
        if (now.corner === before.corner) assert.ok(now.far <= before.far, `s ${s}`);
        before = now;
    }
    assert.ok(Math.abs(corners.reduce((sum, c) => sum + c.turn, 0)) > Math.PI, '모두 더하면 한 바퀴 가까이 돈다');
});
