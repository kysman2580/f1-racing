// 차고의 카메라: 오르막에 선 차도 화면에서는 반듯해야 한다.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildCircuit } from '../js/circuits.js';

globalThis.matchMedia ||= () => ({ matches: true });
globalThis.window ||= { innerWidth: 1366, innerHeight: 700 };
const { MenuScene } = await import('../js/menu-scene.js');

for (const id of ['spa', 'coast']) test(id + ': 차고 카메라의 위쪽은 노면에 직각이고, 쓰고 나면 되돌린다', () => {
    const circuit = buildCircuit(id), { line, start } = circuit, seen = {};
    const camera = { up: { v: [0, 1, 0], set(...v) { this.v = v; } }, position: { set(...v) { seen.from = v; } }, lookAt(...to) { seen.to = to; seen.up = camera.up.v; }, setViewOffset() {} };
    const scene = new MenuScene(line, camera, () => ({ openings: circuit.openings, edges: circuit.edges, ground: () => null, facing: start.rotation }));
    const at = line.locate(start.x, start.z), { y, slope } = line.sample(at.s, 0, {}), road = [Math.sin(start.rotation), slope, Math.cos(start.rotation)];
    for (const angle of [0, 1, 2, 3, 4, 5, 6]) {
        scene.angle = angle; scene.showroom(0, { x: start.x, y, z: start.z }, 0.28);
        assert.ok(Math.abs(seen.up.reduce((sum, v, i) => sum + v * road[i], 0)) < 1e-3, '노면에 직각이 아니다'); assert.ok(Math.abs(Math.hypot(...seen.up) - 1) < 1e-6);
        assert.ok(seen.from[1] - y > 1.5, '카메라가 너무 낮다'); assert.deepEqual(camera.up.v, [0, 1, 0]);
    }
});
