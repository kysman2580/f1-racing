import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCircuit } from '../js/circuits.js';
import { AIRacers } from '../js/ai-racers.js';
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
        assert.ok(turns / race.cars.length / seconds < 0.8, `한 대가 1초에 ${(turns / race.cars.length / seconds).toFixed(2)}번`);
    });
}

test('스파의 코스 점은 반올림한 오차 안에서만 옮긴다', () => {
    const { points } = buildCircuit('spa').line;
    points.forEach((p, i) => { for (const k of [0, 2]) assert.ok(Math.abs(p[k] - TRACK_PATH[i][k]) <= 0.0501); });
});

/** 눈에 띄게(20cm 넘게) 갔다가 돌아온 횟수 */
function zigzag() {
    let end = null, way = 0, count = 0;
    return { add(v) { if (end === null) end = v; else if (way >= 0 && v > end || way <= 0 && v < end) { way ||= Math.sign(v - end); end = v; } else if (Math.abs(v - end) > 0.55) { count++; way = Math.sign(v - end); end = v; } }, get count() { return count; } };
}

test('내가 조금씩 흔들려도 뒤차들이 따라 흔들리지 않는다', t => {
    const { line } = buildCircuit('spa'), dt = 1 / 60; let count = 0, seconds = 0;
    for (const seed of [47, 11, 90, 5]) {
        t.mock.method(Math, 'random', randomFrom(seed));
        const race = new AIRacers(line, 'normal'), me = { progress: 3300, lateral: 0, speed: 174, halfWidth: 1.6, me: true }, paths = [0, 1, 2, 3].map(zigzag);
        race.cars.forEach((c, i) => Object.assign(c, { progress: 3300 - [20, 30, 45, 60, 80, 100, 120, 140, 160][i], lane: 0, lateral: [2.5, -2.5, 1, -1, 2, 0, 0, 0, 0][i], speed: 174, view: null }));
        for (let time = 0; time < 9; time += dt, seconds += dt * 4) { me.progress += me.speed * dt; me.lateral = 1.2 * Math.sin(time * 5); race.step(dt, 20, me, Infinity); paths.forEach((p, i) => p.add(race.cars[i].view.lat)); }
        count += paths.reduce((sum, p) => sum + p.count, 0);
    }
    assert.ok(count / seconds < 0.55, `한 대가 1초에 ${(count / seconds).toFixed(2)}번`);
});
