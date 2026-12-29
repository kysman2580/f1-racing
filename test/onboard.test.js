import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { motors, Rumble } from '../js/rumble.js';
import { MIRRORS, SEAT, WHEELS, roofCamera } from '../js/seat.js';
import { glance, reach } from '../js/views.js';

const CARS = { kysman: 'y10', tcrWhite: 'sf', redBlack: 'wave', white: 'y00', green: 'indy', electric: 'fe', turbo: 'y80', classic: 'y60' };

test('핸들과 거울의 자리는 차를 만든 값과 같다', () => {
    for (const [id, file] of Object.entries(CARS)) {
        assert.ok(SEAT[id] && WHEELS[id] && MIRRORS[id], id);
        const [forward, height, pitch] = roofCamera(id); assert.ok(forward < SEAT[id][0] && height > SEAT[id][1] + SEAT[id][2] && pitch < 0, '카메라는 헬멧 뒤 위에서 내려다본다');
        const made = fs.readFileSync(new URL(`../tools/cars/${file}.mjs`, import.meta.url), 'utf8'), ring = made.match(/steeringRing\(\[(-?[\d.]+), (-?[\d.]+)\]/), pane = made.match(/wingMirror\(\[(-?[\d.]+), (-?[\d.]+), (-?[\d.]+)\]/);
        if (ring) assert.deepEqual(WHEELS[id], ring.slice(1).map(Number), id);
        if (pane) assert.deepEqual(MIRRORS[id].slice(0, 3), pane.slice(1).map(Number), id);
    }
});
test('코너는 꺾이는 쪽을 미리 보고, 거꾸로 달릴 때는 보지 않는다', () => {
    assert.ok(glance(-0.3, 0, 0) > 0.29); // 방향이 줄어드는 쪽이 오른쪽
    assert.ok(glance(0.3, 0, 0) < -0.29);
    assert.equal(glance(1, 0, Math.PI), 0);
    assert.ok(Math.abs(glance(Math.PI - 0.1, -Math.PI + 0.1, -Math.PI + 0.1) - 0.2) < 1e-9, '방향이 한 바퀴 넘어가도 이어진다');
    assert.equal(glance(-2, 0, 0), 0.5);
});
test('벽이 막으면 바로 당기고 트이면 천천히 물러난다', () => {
    assert.ok(1 - reach(1, 0.5) > (reach(0.5, 1) - 0.5) * 5);
    let k = 1; for (let i = 0; i < 20; i++) k = reach(k, 0.4); assert.ok(k < 0.41);
});
test('진동은 0과 1 사이이고, 곧게 달릴 때는 거의 없다', () => {
    const calm = { speed: 2, rough: 0, slide: 0, hit: 0, jolt: 0 };
    assert.ok(Math.max(...motors(calm)) < 0.02);
    assert.ok(motors({ ...calm, rough: 0.6 })[1] > 0.4);
    for (const v of motors({ speed: 3.3, rough: 1, slide: 1, hit: 1, jolt: 1 })) assert.ok(v >= 0 && v <= 1);
});
test('연석을 벗어나면 진동이 멈추고, 패드가 없어도 된다', () => {
    const sent = [], motor = { playEffect: (_, o) => (sent.push(o), Promise.resolve()), reset: () => (sent.push('stop'), Promise.resolve()) }, taps = [], state = { speed: 2, rough: 0.6, slide: 0, hit: 0, jolt: 0 };
    const rumble = new Rumble(() => ({ vibrationActuator: motor }), ms => taps.push(ms));
    for (let t = 0; t < 600; t += 16) rumble.step(t, state);
    assert.ok(sent.length >= 6 && sent.length <= 7 && taps.length === sent.length, '1초에 열 번 남짓');
    for (let t = 600; t < 900; t += 16) rumble.step(t, { ...state, rough: 0 });
    assert.equal(sent.filter(s => s === 'stop').length, 1);
    new Rumble(() => undefined, () => {}).step(0, state);
});
