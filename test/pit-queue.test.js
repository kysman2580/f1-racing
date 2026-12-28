import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AIRacers, openGrid } from '../js/ai-racers.js';
import { overlap } from '../js/car-contact.js';
import { buildCircuit } from '../js/circuits.js';
import { Forecast } from '../js/forecast.js';
import { PitLane } from '../js/pit-lane.js';
import { seeded } from './seeded.js';

const DT = 1 / 60, body = (pose, halfWidth = 1.97) => ({ x: pose.x, z: pose.z, heading: pose.heading, halfWidth });
const hit = (a, b) => (overlap(a, b)?.depth ?? 0) > 0.15;

for (const id of ['spa', 'coast']) {
    const { line, pits } = buildCircuit(id), lane = new PitLane(line, pits);

    /** 피트 길만 달리게 한다. cars: start()에 줄 값. guest: 길에 서 있는 플레이어 */
    const drive = (cars, guest = null, seconds = 90) => {
        const runs = cars.map(c => lane.start(c)), left = new Map(), waited = runs.map(() => 0);
        for (let t = 0; t < seconds && left.size < runs.length; t += DT) {
            for (const [i, run] of runs.entries()) {
                if (left.has(run)) continue;
                lane.step(DT, run, [...runs.filter(r => !left.has(r)), ...(guest ? [guest] : [])], { top: 130 });
                if (run.speed < 1 && !(run.stage === 'stop' && run.timer > 0)) waited[i] += DT;
                if (run.d >= lane.length - 0.5) left.set(run, t);
            }
            const seen = runs.filter(r => !left.has(r)).map(r => body(lane.pose(r)));
            if (guest) seen.push(body(lane.sample(guest.d, guest.lateral)));
            for (let i = 1; i < seen.length; i++) for (let j = 0; j < i; j++) assert.ok(!hit(seen[i], seen[j]), `${t.toFixed(1)}초에 겹침`);
        }
        assert.equal(left.size, runs.length, '나오지 못한 차가 있다');
        return { waited, out: runs.map(r => left.get(r)) };
    };

    test(`${id}: 같은 칸을 쓰는 두 대는 앞뒤로 서서 차례로 타이어를 간다`, () => {
        const { waited, out } = drive([{ d: 30, speed: 130, box: 1 }, { d: 10, speed: 130, box: 1 }]);
        assert.ok(out[1] > out[0] + 2 && out[1] < out[0] + 6, `${out}`);
        assert.ok(waited[1] < 4);
    });
    test(`${id}: 아홉 대가 줄지어 들어와도 겹치지 않고 모두 나온다`, () => {
        const boxes = [0, 1, 3, 4, 5, 0, 1, 3, 4], { waited } = drive([8, 3, 6, 0, 5, 2, 7, 1, 4].map((n, i) => ({ d: 110 - i * 12, lateral: i % 2 ? -5 : 0, speed: 130, box: boxes[n] })));
        assert.ok(Math.max(...waited) < 9, `${waited.map(w => w.toFixed(1))}`);
    });
    test(`${id}: 피트 길에 세워 둔 플레이어의 차는 돌아서 지나간다`, () => {
        for (const d of [lane.limitFrom - 60, lane.release + 20]) {
            const { waited } = drive([1, 3, 4, 5].map((box, i) => ({ d: 45 - i * 14, speed: 130, box })), { d, lateral: 0.5, speed: 0, left: 1e4, manual: true, stage: 'road' });
            assert.ok(Math.max(...waited) < 7, `${waited.map(w => w.toFixed(1))}`);
        }
    });
    test(`${id}: 정비 칸의 크루는 한 번에 한 대만 맡는다`, () => {
        const [first, second] = [lane.start({ d: 30, speed: 0, box: 1 }), lane.start({ d: 10, speed: 0, box: 1 })];
        assert.deepEqual([first, second].map(r => PitLane.served(r, [first, second])), [true, false]);
        first.d = first.box + 20;
        assert.ok(PitLane.served(second, [first, second]));
    });

    test(`${id}: 비가 예고돼 여러 대가 함께 들어가도 AI끼리 겹치지 않고 모두 완주한다`, t => {
        const random = Math.random; t.after(() => { Math.random = random; });
        let shared = 0;
        for (const seed of [3, 8, 13]) {
            Math.random = seeded(seed);
            const racers = new AIRacers(line, 'normal', openGrid(9), lane), sky = racers.sky = new Forecast('mixed', 5), distance = 5 * line.length, out = new Map(), still = new Map();
            let time = 0;
            for (; time < 1200 && racers.cars.some(c => c.finishTime === null); time += DT) {
                sky.step(DT, Math.max(...racers.cars.map(c => c.progress)) / distance);
                racers.wet = sky.road;
                racers.step(DT, time, { progress: -1e6, lateral: 1e3, speed: 0, halfWidth: 0 }, distance);
                for (const c of racers.cars) {
                    if (!c.pit) { still.delete(c); continue; }
                    out.set(c, time);
                    if (c.speed < 1 && !(c.pit.stage === 'stop' && c.pit.timer > 0)) still.set(c, (still.get(c) || 0) + DT);
                    assert.ok((still.get(c) || 0) < 8, `${c.name}이(가) 피트에서 너무 오래 기다림`);
                    if (racers.cars.some(o => o !== c && o.pit?.box === c.pit.box)) shared++;
                }
                const near = c => c.pit || time - (out.get(c) ?? -9) < 3;
                racers.cars.forEach((a, i) => racers.cars.slice(0, i).forEach(b => {
                    if (near(a) || near(b)) assert.ok(!hit(body(a.pose, a.halfWidth), body(b.pose, b.halfWidth)), `${seed}: ${time.toFixed(1)}초에 ${a.name}과 ${b.name}이 겹침`);
                }));
            }
            assert.ok(racers.cars.every(c => c.finishTime !== null));
        }
        assert.ok(shared > 0, '정비 칸을 나눠 쓴 일이 없어 검사가 비었다');
    });
}
