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

// 결승선을 넘은 차는 300쯤에서 멈춘다. 여유를 두어 900까지 본다
test('결과 창이 떠 있는 동안 카메라는 벽 안쪽에서 내 차를 가까이 본다', async () => {
    const { buildCircuit } = await import('../js/circuits.js');
    for (const id of ['spa', 'coast']) {
        const { line } = buildCircuit(id), camera = { position: { set(...at) { this.at = at; } }, lookAt() {}, fov: 60, updateProjectionMatrix() {} }, director = new Director(camera);
        for (let s = 0; s < 900; s += 20) for (const share of [-0.9, 0, 0.9]) {
            const mid = line.sample(s, 0, {}), me = { ...line.sample(s, share * (share < 0 ? mid.left : mid.right) - Math.sign(share) * 2, {}) };
            director.play({ kind: 'result', line, shift: 3 });
            for (let i = 0; i < 40; i++) {
                assert.ok(director.step(1, me));
                const [x, , z] = camera.position.at, at = line.locate(x, z), here = line.sample(at.s, 0, {}), far = Math.hypot(x - me.x, z - me.z);
                assert.ok(at.lateral < here.right - 0.5 && at.lateral > -here.left + 0.5, `벽 밖 s ${s}`);
                assert.ok(far > 5 && far < 16, `거리 ${far} s ${s}`);
            }
        }
    }
});
