import test from 'node:test';
import assert from 'node:assert/strict';
import { railSpots, runoffSpots } from '../js/board-spots.js';
import { fly, parked, station } from '../js/flight.js';
import { drawShade } from '../js/shade-map.js';

// z 방향으로 뻗은 곧은 코스. heading 0에서 오른쪽은 -x다
const line = { sample: (s, lat = 0, out = {}) => Object.assign(out, { x: -lat, y: 0, z: s, heading: 0 }) };

test('가드레일 광고판은 레일 바로 뒤에서 코스를 본다', () => {
    const spots = railSpots(line, [[0, 100, 1]], x => x < -20 && x > -20.6 ? { y: 1, kind: 'rail' } : null);
    assert.equal(spots.length, 14);
    for (const p of spots) { assert.ok(p.x < -20.6); assert.ok(Math.sin(p.heading) > 0.99); }
});
test('모래밭 광고판은 비스듬한 타이어 벽을 따라 서고, 가드레일에서는 멈춘다', () => {
    const wallAt = (x, z) => { const d = -x - (40 + z * 0.3); return d > 0 && d < 1.5 ? { y: 2, kind: z < 200 ? 'tyres' : 'rail' } : null; };
    const spots = runoffSpots(line, [[0, 300, 1]], wallAt, 1.5);
    assert.ok(spots.length > 8, String(spots.length));
    spots.forEach((p, i) => {
        assert.ok(p.z < 205); assert.ok(-p.x < 40.6 + p.z * 0.3 && -p.x > 38 + p.z * 0.3, '벽 앞면에 붙는다'); assert.ok(Math.sin(p.heading) > 0.9, '코스를 본다');
        if (i) assert.ok(Math.hypot(p.x - spots[i - 1].x, p.z - spots[i - 1].z) > 6.6 * 1.5, '겹치지 않는다');
    });
});
test('헬리콥터는 달리는 차를 따라가며 낮게 내려오지 않는다', () => {
    const target = { x: 0, y: 0, z: 0, heading: 0 }, craft = parked(station(target, 0));
    for (let k = 0; k < 60 * 120; k++) {
        target.z += 200 / 60; fly(craft, station(target, k / 60), target, 1 / 60);
        assert.ok(craft.y > 45, `높이 ${craft.y}`); assert.ok(Math.abs(craft.roll) <= 0.42 && Math.abs(craft.pitch) <= 0.42);
        assert.ok(Math.hypot(craft.x - target.x, craft.z - target.z) < 420, '차에서 멀어졌다');
    }
});
test('다리는 땅에 떨어진 자리에 그늘을 드리운다', () => {
    const area = { x0: 0, x1: 200, z0: 0, z1: 200 }, { data, W, unit } = drawShade([], area, { x: 0, y: 1, z: -1 }, 200, [{ a: { x: 40, z: 60 }, b: { x: 160, z: 60 }, low: 20, high: 24, deep: 5 }]);
    const at = (x, z) => data[Math.round(z / unit) * W + Math.round(x / unit)];
    assert.ok(at(100, 82) < 60); assert.equal(at(100, 60), 255); assert.equal(at(100, 110), 255); assert.equal(at(10, 82), 255);
});
