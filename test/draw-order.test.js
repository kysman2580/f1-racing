import test from 'node:test';
import assert from 'node:assert/strict';
import { drawNearFirst } from '../js/draw-order.js';

const mesh = (name, transparent, renderOrder = 0) => ({ isMesh: true, name: '', renderOrder, material: { name, transparent } });
const order = (...list) => { drawNearFirst({ traverse: f => list.forEach(f) }); return list.map(m => m.renderOrder); };

test('반투명한 바닥은 유리보다 먼저 그려 창문을 덮지 않는다', () => {
    const [ground, verge, glass] = order(mesh('Meshesroadroadrold0021Mtl', true), mesh('Meshesgbrmgbrmbx0041Mtl', true), mesh('Meshesbldgobjgar2apx1Mtl', true));
    assert.ok(ground < glass && verge < glass);
});
test('불투명한 것은 벽, 노면, 풀밭 순서이고 미리 정한 차례는 건드리지 않는다', () => {
    const [wall, road, turf, set] = order(mesh('Meshesgrdrlfbx', false), mesh('Meshesroadroad1x', false), mesh('Meshesgrassx', false), mesh('Meshesroadroadrold0021Mtl', true, 3));
    assert.ok(wall < road && road < turf); assert.equal(set, 3);
});
