import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCircuit } from '../js/circuits.js';
import { Director, FINALE_SECONDS, INTRO_SECONDS } from '../js/director.js';

const camera = () => ({ fov: 60, position: { set(...p) { this.at = p; } }, lookAt(...p) { this.to = p; }, updateProjectionMatrix() {} });
for (const id of ['spa', 'coast']) test(`${id}: 소개와 결승 장면의 카메라가 땅 위, 코스 근처에 있다`, () => {
    const { line } = buildCircuit(id), start = line.sample(0, 0, {}), me = { x: start.x, y: start.y, z: start.z, heading: start.heading };
    for (const [kind, seconds] of [['intro', INTRO_SECONDS], ['finale', FINALE_SECONDS]]) {
        const cam = camera(), director = new Director(cam);
        director.play({ kind, line, front: 80, s: 0 });
        for (let t = 0; t < seconds - 0.1; t += 0.05) {
            assert.ok(director.step(0.05, me), `${kind} ${t.toFixed(1)}초에 끊김`);
            const [x, y, z] = cam.position.at, near = line.locate(x, z);
            assert.ok([x, y, z, ...cam.to].every(Number.isFinite));
            assert.ok(Math.abs(near.lateral) < 16, `${kind}: 코스에서 ${near.lateral.toFixed(0)}`);
            assert.ok(y > line.sample(near.s, 0, {}).y + 0.5, `${kind}: 땅에 묻힘`);
        }
    }
});
test('소개가 끝나면 한 번만 알린다', () => {
    let done = 0;
    const { line } = buildCircuit('coast'), director = new Director(camera());
    director.play({ kind: 'intro', line, front: 80, done: () => done++ });
    for (let t = 0; t < 10; t += 0.1) director.step(0.1, { x: 0, y: 1, z: 0, heading: 0 });
    assert.equal(done, 1);
    assert.equal(director.scene, null);
});

test('결과 창이 떠 있는 동안 카메라는 끝나지 않고 내 차를 가까이에서 본다', () => {
    const camera = { position: { set(...at) { this.at = at; } }, lookAt() {}, fov: 60, updateProjectionMatrix() {} }, director = new Director(camera), me = { x: 10, y: 2, z: -5, heading: 0.7 };
    for (const side of [1, -1]) {
        director.play({ kind: 'result', side, shift: 3 });
        for (let i = 0; i < 6000; i++) { assert.ok(director.step(1 / 60, me)); const [x, y, z] = camera.position.at, far = Math.hypot(x - me.x, z - me.z); assert.ok(far > 10 && far < 13 && y > me.y); }
    }
});
