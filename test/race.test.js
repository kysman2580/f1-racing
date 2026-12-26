import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AIRacers, openGrid } from '../js/ai-racers.js';
import { buildCircuit } from '../js/circuits.js';
import { PIT_GAP, PIT_WALL, pitEdge } from '../js/coast-path.js';
import { PitLane } from '../js/pit-lane.js';
import { RaceControl } from '../js/race-control.js';
import { SPA_EDGES } from '../js/spa-edges.js';
import { COMPOUNDS, Tyres } from '../js/tyres.js';

const NOBODY = { progress: -1e6, lateral: 0, speed: 0, halfWidth: 2, me: true };
for (const id of ['spa', 'coast']) {
    const circuit = buildCircuit(id), { line, pits } = circuit;

    test(`${id}: 섹터와 광고판 자리가 코스 안에 순서대로 있다`, () => {
        const cuts = circuit.splits.map(l => line.locate(l.point.x, l.point.z).s);
        assert.ok(0 < cuts[0] && cuts[0] < cuts[1] && cuts[1] < line.length);
        for (const [from, to, side] of circuit.boards) assert.ok(from < to && to < line.length && Math.abs(side) === 1);
        for (let s = 0; s < line.length; s += 50) assert.ok(circuit.edges(s).every(v => v > 1.5 && v < 60), `노면 폭 ${s}`);
    });

    test(`${id}: 피트 길이 본선에서 갈라져 본선으로 이어진다`, () => {
        const lane = new PitLane(line, pits), start = lane.sample(0), end = lane.sample(lane.length), out = line.sample(pits.exit, 4);
        assert.ok(Math.abs(line.locate(start.x, start.z).lateral) < 8);
        assert.ok(Math.hypot(end.x - out.x, end.z - out.z) < 1.5, '합류 지점이 어긋남');
        assert.ok(lane.limitFrom < lane.boxes[0] && lane.boxes.at(-1) < lane.limitTo && lane.limitTo < lane.release && lane.release < lane.length);
        assert.ok(lane.boxes.every((d, i) => !i || d > lane.boxes[i - 1]));
    });

    test(`${id}: 피트스톱은 제한 속도를 지키고 타이어를 한 번 간다`, () => {
        const lane = new PitLane(line, pits), run = lane.start({ d: 0, speed: 120, box: 2 });
        let fitted = 0, seconds = 0;
        for (; run.d < lane.length - 1 && seconds < 120; seconds += 1 / 60) {
            if (lane.step(1 / 60, run, [], { top: 130, accel: 36 })) fitted++;
            if (run.d > lane.limitFrom + 1 && run.d < lane.limitTo) assert.ok(run.speed <= 48.5, `과속 ${run.speed}`);
        }
        assert.equal(fitted, 1);
        assert.ok(seconds < 60, `피트가 너무 길다: ${seconds}`);
    });

    for (const count of [5, 9]) test(`${id}: AI ${count}대가 5랩을 완주하고, 피트에 들르고, 순간 이동하지 않는다`, () => {
        const racers = new AIRacers(line, 'normal', openGrid(count), new PitLane(line, pits)), distance = 5 * line.length, last = new Map();
        let t = 0, stops = 0;
        for (; t < 900 && racers.cars.some(c => c.finishTime === null); t += 1 / 60) {
            racers.step(1 / 60, t, NOBODY, distance);
            stops += racers.events.filter(e => e.type === 'pit').length;
            for (const c of racers.cars) {
                const p = last.get(c), { x, z } = c.pose;
                if (p) assert.ok(Math.hypot(x - p.x, z - p.z) < 5, `${c.name}이(가) ${Math.hypot(x - p.x, z - p.z).toFixed(1)}만큼 튐`);
                last.set(c, { x, z });
            }
        }
        assert.ok(racers.cars.every(c => c.finishTime !== null), '완주하지 못한 차가 있다');
        assert.equal(racers.cars.length, count);
        assert.ok(stops >= 1);
    });

    test(`${id}: 스핀한 차는 황색기를 부르고 다시 달린다`, () => {
        const racers = new AIRacers(line, 'normal'), car = racers.cars[0];
        let t = 0;
        for (; t < 25; t += 1 / 60) racers.step(1 / 60, t, NOBODY, 1e9);
        for (const c of racers.cars) c.spin = null;
        racers.startSpin(car);
        racers.step(1 / 60, t, NOBODY, 1e9);
        assert.equal(racers.incidents[0].racer, car);
        assert.ok(racers.underYellow(line.wrap(car.progress - 200)) && !racers.underYellow(line.wrap(car.progress + 500)));
        for (let k = 0; k < 60 * 20 && car.spin; k++) racers.step(1 / 60, t += 1 / 60, NOBODY, 1e9);
        assert.equal(car.spin, null);
        assert.equal(car.yaw, 0);
    });
}

test('해안: 피트 길은 바깥벽과 피트 벽에서 떨어져 있다', () => {
    for (const [x, , z] of buildCircuit('coast').pits.path) {
        if (x < PIT_GAP[0] && x > PIT_GAP[1]) assert.ok(pitEdge(x) + z > 9, `바깥벽 ${x}`);
        if (x <= PIT_WALL[0] && x >= PIT_WALL[1]) assert.ok(-z - 18.3 > 9, `피트 벽 ${x}`);
    }
});
test('스파의 노면 폭은 레이싱 라인의 점마다 하나씩 있다', () => assert.equal(SPA_EDGES.length, buildCircuit('spa').line.count));
test('마지막 랩도 베스트 랩에 들어간다', () => {
    const control = new RaceControl({ length: 1000 }, [300, 600]), me = { me: true, name: 'ME' };
    control.lap(me, 61.5);
    assert.equal(control.myBestLap, 61.5);
    assert.equal(control.fastest.key, 'me');
});
test('타이어는 닳을수록 덜 붙고, 부드러울수록 빨리 닳는다', () => {
    const soft = new Tyres('soft'), fresh = soft.grip;
    soft.roll(2);
    assert.ok(soft.grip < fresh);
    assert.ok(COMPOUNDS.soft.life < COMPOUNDS.medium.life && COMPOUNDS.medium.life < COMPOUNDS.hard.life);
});
test('출발 자리는 두 줄 모두 길 안에 있다', () => {
    for (const id of ['spa', 'coast']) {
        const { line } = buildCircuit(id);
        for (let ahead = 0; ahead <= 5; ahead++) { const lateral = line.gridLateral(ahead), { left, right } = line.sample(ahead * 16, 0, {}); assert.ok(lateral > -left + 3 && lateral < right - 3, `${id} ${ahead}: ${lateral}`); }
        assert.equal(Math.abs(line.gridLateral(1) - line.gridLateral(0)), 10);
    }
});
