import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCircuit } from '../js/circuits.js';
import { wallDistance } from '../js/coast-path.js';
import { follow, onPark, SITES } from '../js/park-plan.js';

const { centre } = buildCircuit('coast').path, [left, right] = wallDistance(centre), n = centre.length;
/** 방호벽 너머로 얼마나 떨어져 있는가. 코스 쪽이면 음수 */
function beyond(x, z) {
    let best = Infinity, i = 0; centre.forEach((c, k) => { const d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < best) { best = d; i = k; } });
    const c = centre[i], lat = (z - c.z) * c.fx - (x - c.x) * c.fz;
    return Math.sqrt(best) - (lat < 0 ? left : right)[i];
}
const corners = ([x, z, w, d, turn]) => [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].map(([a, e]) => [x + a * w / 2 * Math.cos(turn) + e * d / 2 * Math.sin(turn), z - a * w / 2 * Math.sin(turn) + e * d / 2 * Math.cos(turn)]);

test('안쪽의 길과 마당은 모두 방호벽 뒤에 있다', () => {
    for (const site of SITES) {
        for (const w of [...(site.walks || []), ...(site.roads || [])]) for (const p of follow(w.at)) assert.ok(beyond(p.x, p.z) > w.wide / 2 + 3, `길 ${Math.round(p.x)}, ${Math.round(p.z)}: ${beyond(p.x, p.z).toFixed(1)}`);
        for (const pad of site.pads || []) for (const [x, z] of corners(pad)) assert.ok(beyond(x, z) > 3, `마당 ${Math.round(x)}, ${Math.round(z)}: ${beyond(x, z).toFixed(1)}`);
        for (const [kind, from, to, side, out] of site.edges || []) { assert.ok(out >= 3 && from < to && to < n * 8, kind); for (let s = from; s < to; s += 8) assert.ok((side < 0 ? left : right)[Math.floor(s / 8)] > 25, `${kind} ${s}: 피트나 콘크리트 벽`); }
    }
});
test('차와 건물은 마당 위에 서고 서로 겹치지 않는다', () => {
    const size = { uplink: 8, tow: 7.5, trailer: 7.5, crate: 5.5, cabin: 5, post: 4, loader: 5, van: 4, medic: 4, tower: 1.5, tyres: 1.5, cones: 1, power: 3, mast: 1 }, half = { uplink: 2, tow: 2, trailer: 2, crate: 2, cabin: 2.2, post: 3, loader: 2, van: 1.5, medic: 1.5, power: 1.4 };
    for (const site of SITES) {
        const things = (site.things || []).map(([kind, x, z, turn]) => ({ kind, x, z, points: Array.from({ length: 9 }, (_, k) => { const e = (k / 4 - 1) * Math.max(0, size[kind] - (half[kind] || 1)); return [x + Math.sin(turn) * e, z + Math.cos(turn) * e]; }), r: half[kind] || 1 }));
        things.forEach((t, i) => {
            assert.ok(size[t.kind], t.kind); assert.ok(onPark(t.x, t.z), `${t.kind}이 마당 밖에 있다`);
            for (const o of things.slice(i + 1)) for (const a of t.points) for (const b of o.points) assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > t.r + o.r - 0.4, `${t.kind}과 ${o.kind}이 겹친다 (${Math.round(t.x)}, ${Math.round(t.z)})`);
        });
    }
});
