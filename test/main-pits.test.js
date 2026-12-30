import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCircuit } from '../js/circuits.js';
import { BAY, FROM, FRONT, ROOFS, TEAM_OF, floorAt } from '../js/main-pits-plan.js';

const { line, pits } = buildCircuit('spa'), last = FROM + BAY * 3 * ROOFS.length;

test('본 피트의 차고는 피트 레인 바깥에 있다', () => {
    for (const [x, , z] of pits.path) if (x > FROM && x < last && z < 1960) assert.ok(z < FRONT - 8, `레인이 차고에 너무 가깝다: ${x}, ${z}`);
    for (let x = FROM; x < last; x += 40) assert.ok(line.locate(x, FRONT).lateral > 40);
});
test('차고마다 바닥보다 지붕이 넉넉히 높고, 지붕은 달리는 쪽으로 한 단씩 오른다', () => {
    assert.equal(ROOFS.length, TEAM_OF.length);
    ROOFS.forEach((roof, m) => {
        for (let q = 0; q <= 3; q++) assert.ok(roof - floorAt(FROM + (m * 3 + q) * BAY) > 9, `${m}번째 단이 낮다`);
        if (m) assert.ok(roof > ROOFS[m - 1]);
    });
});
test('정비 칸 앞에는 그 칸을 지휘하는 팀의 차고가 있다', () => {
    pits.boxes.forEach((x, k) => { const m = Math.floor((x - FROM) / BAY / 3), near = [m, Math.floor((x + 8 - FROM) / BAY / 3)]; assert.ok(near.some(q => TEAM_OF[q] === k % 5), `정비 칸 ${k}`); });
});
