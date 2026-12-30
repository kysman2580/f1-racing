import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCircuit } from '../js/circuits.js';
import { BAYS, DEEP, ceilingOf, floorOf, inBay, shut, teamOf } from '../js/old-pits-plan.js';

const { line, edges } = buildCircuit('spa');

test('옛 피트의 칸과 앞마당은 노면 바깥의 오른쪽에 있다', () => {
    for (const k of BAYS) for (const a of [0, 0.5, 1]) for (const e of [-7, 0, DEEP]) {
        const [x, z] = inBay(k, a, e), at = line.locate(x, z);
        assert.ok(at.s > 1550 && at.s < 2400, `칸 ${k}: s ${at.s}`);
        assert.ok(at.lateral > 34, `칸 ${k}이 코스에 너무 가깝다: ${at.lateral.toFixed(1)} (노면 ${edges(at.s)[1]})`);
    }
});
test('이웃한 칸의 바닥이 이어지고, 차가 설 만큼 천장이 높다', () => {
    for (const k of BAYS) {
        for (const e of [0, 10, DEEP]) assert.ok(ceilingOf(k) - floorOf(k, 0.5, e) > 6.5, `칸 ${k}의 천장이 낮다`);
        if (BAYS.includes(k + 1)) for (const e of [-5, 0, 10]) assert.ok(Math.abs(floorOf(k, 1, e) - floorOf(k + 1, 0, e)) < 0.35, `칸 ${k}와 ${k + 1} 사이에 턱이 있다`);
    }
});
test('셔터를 내린 칸과 열린 칸이 섞여 있고, 두 칸이 한 팀이다', () => {
    const open = BAYS.filter(k => !shut(k)).length; assert.ok(open > BAYS.length * 0.5 && open < BAYS.length * 0.8, `열린 칸 ${open}/${BAYS.length}`);
    for (const k of BAYS) assert.ok(teamOf(k, 8) >= 0 && teamOf(k, 8) < 8);
    assert.equal(teamOf(4, 8), teamOf(5, 8)); assert.notEqual(teamOf(5, 8), teamOf(6, 8));
});
