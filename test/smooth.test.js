import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCircuit } from '../js/circuits.js';
import { ShowRace } from '../js/menu-scene.js';
import { TRACK_PATH } from '../js/track-path.js';

const randomFrom = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

for (const id of ['spa', 'coast']) {
    test(`${id}: 화면 간격이 0초여도 차가 사라지지 않는다`, () => {
        const race = new ShowRace(buildCircuit(id).line); race.run(1 / 60); race.run(0); race.run(1 / 60);
        for (const c of race.cars) assert.ok([c.progress, c.lateral, c.speed, c.pose.x, c.pose.z, c.pose.heading].every(Number.isFinite));
    });
    test(`${id}: 달리는 차가 좌우로 왔다 갔다 하지 않는다`, t => {
        t.mock.method(Math, 'random', randomFrom(47));
        const race = new ShowRace(buildCircuit(id).line), dt = 1 / 60, was = race.cars.map(() => 0); let turns = 0, seconds = 0;
        race.settle(3);
        for (; seconds < 60; seconds += dt) {
            const before = race.cars.map(c => c.view.lat); race.run(dt);
            race.cars.forEach((c, i) => { const v = (c.view.lat - before[i]) / dt; if (Math.abs(v) < 0.15) return; if (was[i] && Math.sign(v) !== Math.sign(was[i])) turns++; was[i] = v; });
        }
        assert.ok(turns / race.cars.length / seconds < 0.45, `한 대가 1초에 ${(turns / race.cars.length / seconds).toFixed(2)}번`);
    });
}

test('스파의 코스 점은 반올림한 오차 안에서만 옮긴다', () => {
    const { points } = buildCircuit('spa').line;
    points.forEach((p, i) => { for (const k of [0, 2]) assert.ok(Math.abs(p[k] - TRACK_PATH[i][k]) <= 0.0501); });
});
