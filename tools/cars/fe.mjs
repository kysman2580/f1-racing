// 보라 차: 바퀴를 덮은 전기 포뮬러
import { TAG, both, box, cut, dropCrumbs, loft, plate, shave } from '../car-kit.mjs';
import { blade, duct, frontWing, rod, suspension, tail, steeringRing, wheel, wingMirror } from '../car-parts.mjs';

const ground = -0.21, front = { x: -0.481, y: ground + 0.13, r: 0.13, inner: 0.252, outer: 0.378 }, rear = { x: 0.69, y: ground + 0.121, r: 0.121, inner: 0.232, outer: 0.392 };
const bore = (w, r, z) => p => Math.max(Math.hypot(p[0] - w.x, p[1] - w.y) - r, z - p[2]); // 바퀴가 들어갈 원통

function carve(m) {
    m = cut(m, bore(front, 0.1365, 0.222), bore(rear, 0.1285, 0.2), [[-1, -1, -1], [-0.79, -0.108, 1]], [[-1, -1, -1], [-0.615, -0.112, 0.262]], [[-0.2, 0.046, 0.1], [-0.12, 1, 1]], [[-0.85, -0.2, 0.11], [-0.6, -0.055, 0.235]]);
    m = shave(m, 2, [-0.6, -0.16, 0.02], [-0.34, 1, 0.235], [0, 0.05]);
    m = shave(m, 1, [-0.21, 0, 0.085], [-0.11, 1, 0.21], [0.06, 0.05], { rise: 0.005 });
    m = shave(m, 2, [0.6, -0.12, 0.02], [0.86, 0.02, 0.21], [0, 0.04]);
    return dropCrumbs(m, 300);
}
/** 바퀴 자리의 안쪽 벽 */
function liner(w, r, from, to) {
    const ring = (q, z) => Array.from({ length: 56 }, (_, k) => { const a = mix(-0.35, Math.PI + 0.35, k / 55); return [w.x + Math.cos(a) * q, w.y + Math.sin(a) * q, z]; }), mix = (a, b, t) => a + (b - a) * t;
    return both(loft([ring(r, to), ring(r, from), ring(0.05, from)], TAG.dark, { closed: false, caps: false, flip: false }));
}
const parts = side => [
    frontWing({ span: 0.3, front: [[0, -0.885], [0.05, -0.883], [0.3, -0.835]], back: [[0, -0.775], [0.06, -0.755], [0.3, -0.7]], low: [[0, -0.152], [0.3, -0.166]], high: [[0, -0.146], [0.06, -0.14], [0.16, -0.112], [0.3, -0.12]], inner: 0.06, slots: [[0, 0.56, TAG.carbon], [0.54, 1, TAG.accent]], props: [0.12, 0.2] }),
    both(plate([[-0.86, -0.17], [-0.855, -0.14], [-0.8, -0.115], [-0.7, -0.085], [-0.66, -0.09], [-0.655, -0.17]], x => 0.3 + 0.02 * Math.max(0, x + 0.86), 0.0045, TAG.accent)),
    both(plate([[-0.86, -0.152], [-0.84, -0.1], [-0.76, -0.1], [-0.77, -0.148]], () => 0.024, 0.006, TAG.carbon)),
    liner(front, 0.136, 0.238, 0.372), liner(rear, 0.128, 0.214, 0.385),
    tail({ from: 0.8, to: 0.925, y: -0.075, wide: 0.02, high: 0.024 }),
    wingMirror([-0.165, 0.062, 0.15], [[-0.165, 0.03, 0.105]], { wide: 0.031, high: 0.0125 }), steeringRing([-0.075, 0.045], 0.026),
    suspension(front, side, { up: [[-0.56, -0.02, 0.09], [-0.4, -0.012, 0.12]], low: [[-0.56, -0.115, 0.07], [-0.39, -0.12, 0.1]], push: [-0.47, 0.005, 0.1], steer: [-0.565, -0.06, 0.08] }),
    suspension(rear, side, { up: [[0.61, -0.06, 0.1], [0.77, -0.06, 0.07]], low: [[0.61, -0.12, 0.1], [0.77, -0.12, 0.07]] }), duct(front, 0.66), duct(rear, 0.66),
    both(box([0, -0.2, 0.0], [0.001, 0.001, 0.001], TAG.dark)),
];
const inBore = (c, w) => Math.hypot(c[0] - w.x, c[1] - w.y) < 0.12 && Math.abs(c[2]) > 0.2;
export default { front, rear, ground, carve, parts, open: c => inBore(c, front) || inBore(c, rear), wheels: [front, rear].map(w => wheel(w, { style: 'star', bead: 0.655, count: 10 })) };
