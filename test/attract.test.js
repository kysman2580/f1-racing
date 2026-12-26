import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Broadcast } from '../js/attract.js';
import { buildCircuit } from '../js/circuits.js';
import { ShowRace } from '../js/menu-scene.js';

const randomFrom = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

// 첫 화면을 4분 동안 돌려 보며, 카메라가 차를 뚫거나 길을 벗어나거나 빈 화면을 비추지 않는지 본다
for (const id of ['spa', 'coast']) for (const seed of [11, 47, 90]) test(`${id} ${seed}: 첫 화면의 중계가 깨지지 않는다`, t => {
    t.mock.method(Math, 'random', randomFrom(seed));
    const circuit = buildCircuit(id), { line } = circuit, racers = new ShowRace(line), show = new Broadcast(line, circuit), dt = 1 / 30, shots = [];
    show.begin(racers); racers.settle(1);
    let bad = 0, frames = 0;
    for (let t = 0; t < 240; t += dt) {
        racers.run(dt); const { from, to, fov, cut, car, kind } = show.step(dt, racers); frames++;
        if (cut) shots.push({ kind, time: 0 }); shots.at(-1).time += dt;
        assert.ok([from.x, from.y, from.z, to.x, to.y, to.z, fov].every(Number.isFinite), kind);
        const at = line.locate(from.x, from.z), [left, right] = circuit.edges(at.s);
        assert.ok(at.lateral > -left - 5 && at.lateral < right + 5, `${kind}: 길에서 벗어남 ${at.lateral}`);
        assert.ok(from.y > line.points[at.index][1] + 0.3, `${kind}: 땅에 묻힘`);
        if (['post', 'kerb', 'crane'].includes(kind)) assert.ok(at.lateral < -left || at.lateral > right, `${kind}: 도로 위에 섰다`);
        const near = Math.min(...racers.cars.filter(c => kind !== 'onboard' || c !== car).map(c => Math.hypot(c.pose.x - from.x, c.pose.y - from.y, c.pose.z - from.z)));
        if (near < 4.5) bad++;
        assert.ok(Math.hypot(car.pose.x - from.x, car.pose.z - from.z) < 540, `${kind}: 차가 너무 멀다`);
    }
    assert.ok(bad < frames * 0.002, `차가 화면을 덮은 프레임 ${bad}`);
    const kinds = new Set(shots.map(s => s.kind)), short = shots.filter(s => s.time < 1).length;
    if (process.env.SHOW) console.log(id, seed, shots.length, short, bad, shots.filter(s => s.time < 1).map(s => s.kind + s.time.toFixed(1)).join(' '));
    assert.ok(kinds.size >= 6, [...kinds].join()); assert.ok(short <= shots.length * 0.05, `너무 짧은 장면 ${short}/${shots.length}`);
});
