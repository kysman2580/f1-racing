import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCircuit } from '../js/circuits.js';
import { sectorShape } from '../js/sector-map.js';

for (const id of ['spa', 'coast']) test(`${id}: 세 구간이 이어져 한 바퀴를 이룬다`, () => {
    const { line, splits } = buildCircuit(id), { parts, box } = sectorShape(line, splits), ends = parts.map(p => { const all = p.path.slice(1).split('L'); return [all[0], all.at(-1), all.length]; });
    assert.equal(parts.length, 3);
    for (let i = 0; i < 3; i++) {
        assert.ok(ends[i][2] > 20, '구간마다 길이가 있다');
        assert.equal(ends[i][1], ends[(i + 1) % 3][0]);
        const [x, z] = parts[i].label;
        assert.ok(x > box[0] && x < box[0] + box[2] && z > box[1] && z < box[1] + box[3], '이름이 그림 안에 있다');
    }
});
