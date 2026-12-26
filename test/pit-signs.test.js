import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCircuit } from '../js/circuits.js';
import { PitLane } from '../js/pit-lane.js';
import { METRES, pitBoards, pitDistance, pitEntry } from '../js/pit-signs.js';

for (const id of ['spa', 'coast']) test(id + ': 피트 안내는 입구 앞에서 줄어들다가 입구를 지나면 꺼진다', () => {
    const { line, pits } = buildCircuit(id), lane = new PitLane(line, pits), entry = pitEntry(line, lane), at = back => pitDistance(line, entry, line.wrap(entry.fork - back / METRES));
    assert.equal(at(400), null); assert.equal(at(200), 200); assert.equal(at(95), 100); assert.equal(at(-5), 0);
    assert.equal(pitDistance(line, entry, line.wrap(entry.gate + 5)), null);
    // 바닥 화살표는 모두 갈라진 피트 길 위에 있고, 따라가면 피트에 들어가진다
    assert.ok(entry.marks.length >= 3); for (const m of entry.marks) assert.ok(line.locate(m.x, m.z).lateral > 0);
    const last = lane.sample(lane.atX(pits.gate.x[pits.dir > 0 ? 0 : 1]) + 2); assert.ok(lane.entryAt(last.x, last.z));
    assert.deepEqual(pitBoards(line, entry).map(b => b[1]), ['pit200', 'pit100', 'pit']);
});
