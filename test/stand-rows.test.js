import test from 'node:test';
import assert from 'node:assert/strict';
import { AISLE, RISE, SEAT, SECTION, fill, stepsOf } from '../js/stand-rows.js';

// 가로 100, 깊이 20, 높이 10인 경사판. 앞(z=0)이 낮다
const LOW = -7.3, slope = [[[0, LOW, 0], [100, LOW, 0], [100, LOW + 10, 20]], [[0, LOW, 0], [100, LOW + 10, 20], [0, LOW + 10, 20]]];

test('단마다 앞면과 평평한 디딤판이 생기고, 맨 아랫단은 바닥에서 시작한다', () => {
    const { faces } = stepsOf(slope), fronts = faces.filter(f => f.front), rows = new Set(fronts.map(f => f.row));
    assert.equal(rows.size, Math.ceil(10 / RISE));
    assert.equal(Math.min(...fronts.flatMap(f => f.points.map(p => p[1]))), LOW);
    for (const f of faces) assert.ok(f.front ? f.normal[2] < -0.99 : new Set(f.points.map(p => p[1].toFixed(6))).size === 1);
});

test('이웃한 면의 앞면은 겹치거나 비지 않고 이어진다', () => {
    const { faces } = stepsOf(slope);
    for (let row = 0; row < 9; row++) {
        const long = faces.filter(f => f.front && f.row === row).reduce((sum, f) => sum + Math.abs(f.along[1] - f.along[0]), 0);
        assert.ok(Math.abs(long - 100) < 0.1, `${row}단 ${long}`);
    }
});

test('좌석은 칸마다 하나이고 통로는 비어 있다', () => {
    const { places } = stepsOf(slope), cells = places.map(([x, y]) => [Math.round((y - LOW) / RISE), x]);
    assert.ok(places.length > 400);
    for (let row = 1; row < 9; row++) {
        const xs = cells.filter(c => c[0] === row).map(c => c[1]).sort((a, b) => a - b), gaps = xs.slice(1).map((x, i) => x - xs[i]);
        assert.ok(gaps.every(g => Math.abs(g - SEAT) < 0.01 || Math.abs(g - SEAT * (AISLE + 1)) < 0.01), '간격은 좌석 하나 또는 통로뿐');
        assert.ok(gaps.filter(g => g > SEAT * 1.5).length >= Math.floor(100 / (SEAT * SECTION)), `${row}단의 통로 수`);
    }
});

test('앞뒤로 겹친 면을 두 번 세지 않고, 평평한 면은 건너뛴다', () => {
    const back = slope.map(([a, b, c]) => [c, b, a]);
    assert.equal(stepsOf([...slope, ...back]).places.length, stepsOf(slope).places.length);
    assert.equal(stepsOf([[[0, 0, 0], [10, 0, 0], [0, 0, 10]]]).faces.length, 0);
});

test('채우는 비율이 높을수록 많이 앉는다', () => {
    let seed = 5; const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647, { places } = stepsOf(slope);
    const few = fill(places, 0.45, random).length / places.length, many = fill(places, 0.86, random).length / places.length;
    assert.ok(few > 0.3 && few < 0.6 && many > 0.72 && many < 0.95, `${few} ${many}`);
});
