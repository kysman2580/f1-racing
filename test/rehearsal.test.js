import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Rehearsal } from '../js/rehearsal.js';

const node = (extra = {}) => { const o = { visible: true, layers: { mask: 1 }, frustumCulled: true, children: [], parent: null, updateWorldMatrix() {}, ...extra };
    o.traverse = f => { f(o); o.children.forEach(c => c.traverse(f)); }; o.traverseVisible = f => { if (o.visible) { f(o); o.children.forEach(c => c.traverseVisible(f)); } }; o.add = c => { c.parent = o; o.children.push(c); return c; }; return o; };
const mesh = (extra = {}) => node({ geometry: { attributes: { position: { array: new Float32Array(30) } }, index: null, drawRange: { start: 0, count: Infinity } }, material: {}, ...extra });
function stage() {
    const scene = node({ autoUpdate: true }), light = scene.add(node({ isLight: true })), camera = { layers: { mask: 1 } }, drawn = [];
    const seen = (o, on) => on && o.visible && (o.children.forEach(c => seen(c, true)), o.material && o.layers.mask & camera.layers.mask && drawn.push(o));
    const renderer = { autoClear: true, shadowMap: { autoUpdate: true }, getRenderTarget: () => null, setRenderTarget() {}, setScissor() {}, setScissorTest() {}, render() { seen(scene, true); } };
    return { scene, light, camera, drawn, renderer, rehearsal: new Rehearsal(renderer) };
}

test('꺼져 있던 것도 모두 한 번씩 그려 보고, 상태를 그대로 되돌린다', async () => {
    const s = stage(), hidden = s.scene.add(node({ visible: false })), parts = Array.from({ length: 23 }, () => hidden.add(mesh())), shown = s.scene.add(mesh());
    let done = false; s.rehearsal.add(s.scene, s.camera, [hidden]).then(() => { done = true; });
    let steps = 0; while (s.rehearsal.jobs.length) { s.rehearsal.step(-1); steps++; }
    await null; assert.ok(done); assert.equal(steps, 3); // 한 번에 다 그리지 않고 나눈다
    assert.deepEqual(new Set(s.drawn), new Set(parts)); assert.equal(s.drawn.length, 23);
    assert.equal(hidden.visible, false); assert.ok(shown.visible && s.renderer.autoClear && s.renderer.shadowMap.autoUpdate && s.scene.autoUpdate);
    for (const o of [...parts, shown, s.light, s.camera]) assert.equal(o.layers.mask, 1);
    assert.ok(parts.every(o => o.frustumCulled));
});
test('이미 해 본 것은 다시 하지 않고, 그사이 치워진 것은 건너뛴다', async () => {
    const s = stage(), a = s.scene.add(mesh()), away = mesh();
    await Promise.all([s.rehearsal.add(s.scene, s.camera, [a, away]), s.rehearsal.finish()]); assert.deepEqual(s.drawn, [a]);
    await s.rehearsal.add(s.scene, s.camera, [a]); assert.equal(s.rehearsal.jobs.length, 0);
});
