import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCircuit } from '../js/circuits.js';
import { outsideOfCorners, straightBoards } from '../js/coast-path.js';

const { centre } = buildCircuit('coast').path;
test('전광판은 코너 바깥쪽에만, 코너마다 선다', () => {
    const [left, right] = [-1, 1].map(side => outsideOfCorners(centre, side));
    centre.forEach((c, i) => { if (Math.abs(c.bend) > 0.0036) assert.ok((c.bend > 0 ? left : right)[i] >= 0, `${i * 8}: 바깥쪽이 비었다`); });
    const share = [...left, ...right].filter(v => v >= 0).length / centre.length;
    assert.ok(share > 0.1 && share < 0.45, String(share));
});
test('관중석 앞은 비워 둔다', () => {
    const [from] = [outsideOfCorners(centre, -1).findIndex(v => v >= 0) * 8], marks = outsideOfCorners(centre, -1, [[from, from + 100, -1]]);
    for (let s = from; s < from + 100; s += 8) assert.equal(marks[s / 8], -1);
});
test('광고 전광판은 곧은 길에만, 막힌 곳을 피해 선다', () => {
    const shut = i => i > 200 && i < 260, sides = [-1, 1].map(side => straightBoards(centre, side, shut));
    for (const marks of sides) marks.forEach((v, i) => { if (v >= 0) assert.ok(Math.abs(centre[i].bend) < 0.0016 && !shut(i), `${i * 8}: 세우면 안 되는 곳이다`); });
    const share = sides.flat().filter(v => v >= 0).length / centre.length / 2;
    assert.ok(share > 0.06 && share < 0.4, String(share));
    assert.equal(new Set(sides.flat().filter(v => v >= 0)).size, 5);
});
