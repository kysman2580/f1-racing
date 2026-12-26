import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCircuit } from '../js/circuits.js';
import { sowVerge } from '../js/sow.js';
import { VERGES, VERGE_STEP } from '../js/verge-map.js';

for (const id of ['spa', 'coast']) test(`${id}: 풀은 노면 밖, 땅 높이에서 자란다`, () => {
    const { line } = buildCircuit(id), map = VERGES[id];
    assert.equal(map.length / 2, Math.ceil(line.length / VERGE_STEP), '레이싱 라인이 바뀌었으면 tools/measure-verge.mjs를 다시 돌린다');
    let seed = 5;
    const tufts = sowVerge(line, map, VERGE_STEP, { share: 0.1, random: () => (seed = seed * 16807 % 2147483647) / 2147483647 });
    assert.ok(tufts.length > 3000);
    for (const t of tufts) {
        assert.ok([t.x, t.y, t.z, t.size].every(Number.isFinite));
        assert.ok(t.size < 1.7);
        assert.ok(Math.abs(t.y - line.sample(t.s, 0, {}).y) < 14, `높이 ${t.y}`);
    }
});
