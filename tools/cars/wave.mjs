// 빨강 차: 요즘 F1 규격의 앞뒤 날개와 헤일로
import { TAG, add, both, box, clamp, clip, curve, dropCrumbs, ease, foil, join, loft, mix, outside, plate, sub, table, tube, unit } from '../car-kit.mjs';

const FRONT = { x: -0.518, y: -0.083, r: 0.1195, inner: 0.206, outer: 0.353 }, REAR = { x: 0.712, y: -0.083, r: 0.1195, inner: 0.19, outer: 0.37 };
const lathe = (profile, tag, sides) => loft(profile.map(([r, z]) => Array.from({ length: sides }, (_, k) => { const a = k / sides * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, z]; })), tag, { caps: false });
const noseHalf = table([[-0.95, 0.044], [-0.7, 0.05], [-0.6, 0.053], [-0.5, 0.058], [-0.38, 0.071]]);
const REMOVE = [
    p => Math.max(outside([-0.68, -1, 0], [-0.372, 1, 1])(p), noseHalf(p[0]) - p[2]),       // 앞바퀴와 앞 서스펜션
    p => Math.max(outside([-1, -1, 0], [-0.672, 1, 1])(p), noseHalf(p[0]) - p[2]),          // 앞날개
    outside([-1, -1, -1], [-0.69, -0.142, 1]),
    outside([0.585, -1, 0.186], [0.85, 1, 1]),                                              // 뒷바퀴
    outside([0.645, 0.012, -1], [1, 1, 1]), outside([0.77, -0.042, -1], [1, 1, 1]), outside([0.78, -0.075, 0.1], [1, 1, 1]), // 뒷날개
    outside([-0.236, 0.048, -1], [0.052, 1, 1]), outside([0.03, 0.074, 0.05], [0.13, 1, 1]), // 헤일로
    outside([-0.235, 0.028, 0.092], [-0.115, 1, 1]),                                         // 거울
    p => Math.max(0.012 - p[1], 0.6 - p[0] - 0.9 * p[1]) , // 엔진 덮개 끝을 비스듬히 자른다
    outside([0.06, 0.171, -1], [0.17, 1, 1]),                                                // 카메라
];

function carve(body) {
    for (const remove of REMOVE) body = clip(body, remove);
    body = dropCrumbs(body, 400);
    const ridge = table([[-0.7, -0.028], [-0.55, 0.004], [-0.4, 0.024], [-0.24, 0.043]]); // 코 위에 돋은 안테나와 혹을 눌러 없앤다
    for (const p of body.p) if (p[0] < -0.24 && p[1] > ridge(p[0])) p[1] = mix(ridge(p[0]), p[1], 0.05);
    for (const p of body.p) {
        // 코 옆에 남은 막대 뿌리와, 헤일로 다리가 붙어 있던 혹을 눌러 편다
        if (p[0] > -0.67 && p[0] < -0.374) p[2] = Math.min(p[2], noseHalf(p[0]) - 0.0065 + 0.05 * Math.max(0, p[2] - noseHalf(p[0]) + 0.0065));
        const top = 0.05 + 0.1 * Math.max(0, p[0] - 0.02), k = ease(-0.03, 0.02, p[0]) * ease(0.21, 0.14, p[0]) * ease(0.05, 0.062, p[2]);
        if (p[1] > top) p[1] = mix(p[1], top + 0.12 * (p[1] - top), k);
    }
    return body;
}

const parts = [];
{ // 앞날개: 틈을 두고 겹친 네 장의 판
    const front = table([[0, -0.948], [0.05, -0.944], [0.33, -0.868]]), back = table([[0, -0.752], [0.06, -0.738], [0.2, -0.722], [0.33, -0.712]]);
    const low = table([[0, -0.15], [0.07, -0.156], [0.33, -0.163]]), high = table([[0, -0.092], [0.07, -0.088], [0.18, -0.078], [0.26, -0.096], [0.33, -0.122]]);
    const SLOTS = [[0, 0.4, TAG.accent], [0.385, 0.62, TAG.carbon], [0.605, 0.82, TAG.carbon], [0.805, 1, TAG.accent]];
    SLOTS.forEach(([a, b, tag], i) => {
        const rings = [], from = i ? 0.05 : -0.334, steps = i ? 22 : 44;
        for (let k = 0; k <= steps; k++) {
            const z = mix(from, 0.334, k / steps), w = Math.abs(z), at = s => [mix(front(w), back(w), s), mix(low(w), high(w), s ** 1.55) + i * 0.0035, z];
            const p = at(a), q = at(b), d = unit(sub(q, p));
            rings.push(foil(p, q, i ? 0.0042 : 0.0062, i ? 0.003 : 0.004, [-d[1], d[0], 0]));
        }
        const m = loft(rings, tag, { flip: true });
        parts.push(i ? both(m) : m);
    });
    const outer = (x, y) => 0.3345 + 0.016 * ease(-0.86, -0.7, x) + 0.05 * Math.max(0, -0.135 - y) - 0.02 * ease(-0.12, -0.04, y);
    const shape = [[-0.888, -0.166], [-0.884, -0.146], [-0.862, -0.118], [-0.832, -0.084], [-0.796, -0.058], [-0.755, -0.045], [-0.712, -0.041], [-0.693, -0.042], [-0.6905, -0.05], [-0.69, -0.1], [-0.69, -0.166], [-0.74, -0.1675], [-0.8, -0.168], [-0.85, -0.1675]];
    parts.push(both(plate(shape, outer, 0.0042, TAG.accent)));
    // 옆판 바깥의 작은 날개와 아래쪽 발판
    const fin = []; for (let k = 0; k <= 12; k++) { const t = k / 12, x = mix(-0.84, -0.692, t), y = -0.132 + 0.036 * t * t, z = outer(x, y); fin.push([[x, y, z], [x, y + 0.0035, z], [x + 0.002, y + 0.004, z + 0.026 * Math.sin(Math.PI * (0.25 + 0.6 * t))], [x + 0.002, y + 0.0005, z + 0.026 * Math.sin(Math.PI * (0.25 + 0.6 * t))]]); }
    parts.push(both(loft(fin, TAG.carbon)));
    const foot = []; for (let k = 0; k <= 12; k++) { const t = k / 12, x = mix(-0.885, -0.692, t), z = outer(x, -0.166); foot.push([[x, -0.1675, z - 0.006], [x, -0.1645, z - 0.006], [x, -0.1655, z + 0.018 * ease(0, 0.5, t)], [x, -0.1685, z + 0.018 * ease(0, 0.5, t)]]); }
    parts.push(both(loft(foot, TAG.carbon)));
    for (const z of [0.105, 0.185, 0.265]) { // 판 사이를 잡아 주는 작은 받침
        const w = z, line = [0.33, 0.45, 0.6, 0.75, 0.88].map(s => [mix(front(w), back(w), s), mix(low(w), high(w), s ** 1.55) + 0.006]);
        const outline = [...line, ...line.map(([x, y]) => [x - 0.002, y + 0.0085]).reverse()];
        parts.push(both(plate(outline, () => z, 0.0022, TAG.carbon)));
    }
    // 코끝을 덮는 둥근 마개
    const cap = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * Math.PI / 2, s = Math.cos(a), x = -0.918 - 0.02 * Math.sin(a); cap.push(Array.from({ length: 24 }, (_, j) => { const w = j / 24 * Math.PI * 2, c = Math.cos(w), d = Math.sin(w), e = 0.55; return [x, -0.134 + Math.sign(d) * Math.abs(d) ** e * 0.0165 * Math.max(0.05, s), Math.sign(c) * Math.abs(c) ** e * 0.041 * Math.max(0.05, s)]; })); }
    parts.push(loft(cap, TAG.paint, { flip: false }));
}
{ // 뒷날개: 끝이 둥글게 말려 옆판으로 이어진다
    const path = [[0, 0.1], [0.05, 0.1], [0.1, 0.1], [0.142, 0.099], [0.172, 0.093], [0.192, 0.077], [0.2, 0.052]];
    const wing = (x0, x1, y0, y1, thick, bow, tag, lift) => {
        const rings = [], n = 26, reach = lift < 0 ? 0.8 : 0.95;
        for (let k = -n; k <= n; k++) {
            const t = Math.abs(k) / n * reach, s = Math.sign(k) || 1, [z, y] = curve(path, t), a = curve(path, Math.max(0, t - 0.02)), b = curve(path, Math.min(1, t + 0.02)), d = unit([0, b[1] - a[1], b[0] - a[0]]), up = [0, d[2], -d[1]];
            const N = [0, up[1], up[2] * s], p = [x0 + 0.012 * t * t, y, z * s], place = (x, h) => add([x + 0.012 * t * t, y, z * s], N, h);
            rings.push(foil(place(x0, y0 + lift), place(x1, y1 + lift), thick, bow, N));
        }
        return loft(rings, tag, { flip: true });
    };
    parts.push(wing(0.752, 0.845, 0.006, 0.004, 0.0072, 0.011, TAG.carbon, 0), wing(0.832, 0.9, 0.0085, 0.036, 0.005, 0.004, TAG.accent, -0.0001));
    const lean = (x, y) => 0.2 - 0.034 * ease(0.03, -0.06, y);
    const side = [[0.76, 0.06], [0.79, 0.075], [0.85, 0.082], [0.93, 0.086], [0.944, 0.082], [0.946, 0.06], [0.945, 0], [0.942, -0.04], [0.932, -0.052], [0.9, -0.053], [0.86, -0.053], [0.842, -0.045], [0.828, -0.012], [0.805, 0.03]];
    parts.push(both(plate(side, lean, 0.0044, TAG.light)));
    // 옆판 뒤쪽 세로 홈
    for (let k = 0; k < 4; k++) parts.push(both(plate([[0.91, -0.03 + k * 0.014], [0.941, -0.028 + k * 0.014], [0.941, -0.0255 + k * 0.014], [0.91, -0.0275 + k * 0.014]], (x, y) => lean(x, y) + 0.0024, 0.0012, TAG.dark)));
    // 위에서 잡는 기둥과 날개를 여는 장치
    parts.push(both(tube([[0.655, 0.0, 0.017], [0.7, 0.05, 0.018], [0.735, 0.105, 0.018], [0.765, 0.13, 0.018], [0.795, 0.122, 0.018], [0.806, 0.1, 0.018]], t => [0.0032, 0.0085 - 0.003 * t], TAG.carbon, 26, 12, [0, 0, 1].reverse())));
    parts.push(box([0.832, 0.123, 0], [0.05, 0.013, 0.013], TAG.carbon));
    for (const [y, x0] of [[-0.018, 0.79], [0.004, 0.822]]) { const r = []; for (let k = 0; k <= 24; k++) { const z = mix(-0.168, 0.168, k / 24), h = 0.012 * (1 - (z / 0.168) ** 2); r.push(foil([x0, y + h, z], [x0 + 0.055, y + 0.018 + h, z], 0.004, 0.004, [0, 1, 0])); } parts.push(loft(r, TAG.carbon, { flip: true })); }
    // 뒤쪽 빨간 등
    parts.push(box([0.938, -0.03, 0], [0.018, 0.036, 0.026], TAG.dark));
    for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) parts.push(box([0.9475, -0.043 + a * 0.0065, (b - 1) * 0.0072], [0.002, 0.0046, 0.0054], TAG.lamp, 0.5));
}
{ // 헤일로와 가운데 기둥
    const ring = [[0.172, 0.022, 0.084], [0.13, 0.057, 0.0935], [0.08, 0.0725, 0.102], [0.0, 0.092, 0.109], [-0.07, 0.106, 0.096], [-0.122, 0.114, 0.056], [-0.142, 0.1165, 0]];
    const whole = [...ring, ...ring.slice(0, -1).reverse().map(([x, y, z]) => [x, y, -z])];
    parts.push(tube(whole, t => { const e = Math.abs(t - 0.5) * 2; return [0.0105 + 0.003 * ease(0.8, 1, e), 0.0088 + 0.004 * ease(0.8, 1, e)]; }, TAG.carbon, 72, 18));
    parts.push(tube([[-0.138, 0.114, 0], [-0.165, 0.098, 0], [-0.2, 0.07, 0], [-0.245, 0.034, 0]], t => [0.0055 + 0.002 * t, 0.0105 + 0.004 * t], TAG.carbon, 16, 16));
}
{ // 거울, 카메라, 안테나, 코 옆 카메라
    const shell = []; for (let k = 0; k <= 10; k++) { const t = k / 10, s = Math.sqrt(Math.max(0.02, 1 - (1 - t) ** 2.4)); shell.push(Array.from({ length: 24 }, (_, j) => { const w = j / 24 * Math.PI * 2, c = Math.cos(w), d = Math.sin(w), e = 0.6; return [-0.186 + t * 0.03, 0.062 + Math.sign(d) * Math.abs(d) ** e * 0.0125 * s, 0.188 + Math.sign(c) * Math.abs(c) ** e * 0.033 * s]; })); }
    parts.push(both(loft(shell, TAG.accent, { flip: false })), both(box([-0.1552, 0.062, 0.188], [0.002, 0.0205, 0.057], TAG.metal)));
    parts.push(both(tube([[-0.17, 0.016, 0.135], [-0.172, 0.034, 0.15], [-0.171, 0.05, 0.172]], () => [0.0075, 0.0022], TAG.carbon, 8, 10, [1, 0, 0].reverse())), both(tube([[-0.168, 0.012, 0.2], [-0.17, 0.034, 0.203], [-0.171, 0.051, 0.2]], () => [0.0075, 0.0022], TAG.carbon, 8, 10, [0, 0, 1])));
    parts.push(tube([[0.112, 0.165, 0], [0.11, 0.18, 0], [0.108, 0.193, 0]], () => [0.0045, 0.012], TAG.carbon, 6, 14, [1, 0, 0]));
    const cam = []; for (let k = 0; k <= 20; k++) { const z = mix(-0.053, 0.053, k / 20), e = Math.sqrt(Math.max(0.05, 1 - (Math.abs(z) / 0.0535) ** 6)); cam.push(foil([0.084, 0.196, z], [0.134, 0.198, z], 0.0085 * e, 0, [0, 1, 0])); }
    parts.push(loft(cam, TAG.carbon, { flip: true }));
    parts.push(tube([[-0.505, 0.008, 0], [-0.504, 0.03, 0], [-0.503, 0.05, 0]], () => [0.0011, 0.0011], TAG.dark, 4, 6, [1, 0, 0]), box([-0.503, 0.05, 0], [0.012, 0.0016, 0.005], TAG.dark));
}
{ // 앞 서스펜션: 납작한 막대들
    const bar = (a, b, wide = 0.0105, thin = 0.0032) => both(tube([a, a.map((v, k) => mix(v, b[k], 0.5)), b], t => [wide * (1 - 0.15 * Math.sin(t * Math.PI)), thin], TAG.carbon, 10, 14));
    parts.push(bar([-0.56, -0.012, 0.04], [-0.523, -0.032, 0.212]), bar([-0.4, -0.02, 0.05], [-0.508, -0.032, 0.212]), bar([-0.565, -0.098, 0.03], [-0.525, -0.128, 0.212]), bar([-0.4, -0.1, 0.045], [-0.508, -0.128, 0.212]));
    parts.push(bar([-0.5, 0.0, 0.045], [-0.515, -0.115, 0.205], 0.0055, 0.0055), bar([-0.578, -0.05, 0.04], [-0.565, -0.064, 0.212], 0.007, 0.0028));
    // 브레이크 덕트와 바퀴 위 가림판
    for (const w of [FRONT, REAR]) {
        const rings = [[0.02, -0.022], [0.066, -0.022], [0.074, -0.014], [0.076, 0.006], [0.07, 0.02], [0.02, 0.022]].map(([r, z]) => Array.from({ length: 36 }, (_, k) => { const a = k / 36 * Math.PI * 2; return [w.x + Math.cos(a) * r, w.y + Math.sin(a) * r, w.inner + z]; }));
        parts.push(both(loft(rings, TAG.dark, { flip: true })));
    }
    parts.push(both(box([-0.592, -0.075, 0.196], [0.03, 0.05, 0.022], TAG.carbon)));
    const guard = []; for (let k = 0; k <= 18; k++) { const t = k / 18, a = mix(1.72, 0.52, t), wide = 0.052 * Math.sqrt(Math.sin(Math.PI * clamp(t * 0.9 + 0.07))), r = 0.1275 + 0.003 * Math.sin(t * 3); const at = (z, q) => [FRONT.x + Math.cos(a) * q, FRONT.y + Math.sin(a) * q, z]; guard.push([at(0.205, r - 0.004), at(0.205, r), at(0.205 + wide, r + 0.004), at(0.205 + wide, r + 0.0015)]); }
    parts.push(both(loft(guard, TAG.carbon)), both(tube([[-0.528, 0.0, 0.2], [-0.524, 0.025, 0.2], [-0.515, 0.043, 0.206]], () => [0.012, 0.0024], TAG.carbon, 6, 10, [0, 0, 1])));
}

function wheel({ r, inner, outer }) {
    const w = outer - inner, bead = r * 0.655, S = 72, smooth = (pts, n) => Array.from({ length: n + 1 }, (_, i) => curve(pts, i / n)), list = [];
    list.push(lathe(smooth([[bead, w * 0.09], [r * 0.72, w * 0.02], [r * 0.83, 0], [r * 0.93, w * 0.022], [r * 0.985, w * 0.075], [r, w * 0.16], [r, w * 0.5], [r, w * 0.84], [r * 0.985, w * 0.925], [r * 0.93, w * 0.978], [r * 0.83, w], [r * 0.72, w * 0.985], [bead, w * 0.92]], 40), TAG.dark, S)); // 타이어
    list.push(lathe([[bead, w * 0.92], [bead * 0.99, w * 0.94], [bead * 0.965, w * 0.942], [bead * 0.94, w * 0.925], [bead * 0.925, w * 0.86], [bead * 0.915, w * 0.8]], TAG.metal, S)); // 림 테두리
    // 덮개: 바깥은 얕게, 가운데로 갈수록 깊게 들어간 접시
    list.push(lathe(smooth([[bead * 0.915, w * 0.8], [bead * 0.86, w * 0.835], [bead * 0.74, w * 0.85], [bead * 0.6, w * 0.835], [bead * 0.47, w * 0.77], [bead * 0.36, w * 0.7], [bead * 0.28, w * 0.68]], 24), TAG.carbon, S));
    for (let k = 0; k < 10; k++) { // 덮개의 살: 바람개비처럼 비스듬한 날
        const a0 = k / 10 * Math.PI * 2, rings = [];
        for (let i = 0; i <= 8; i++) { const t = i / 8, q = mix(bead * 0.34, bead * 0.9, t), a = a0 + 0.34 * t * t, h = mix(0.715, 0.862, ease(0, 0.7, t)) * w - 0.004 * ease(0.8, 1, t), half = mix(0.0036, 0.0052, t); const at = (s, z) => [Math.cos(a) * q - Math.sin(a) * s, Math.sin(a) * q + Math.cos(a) * s, z]; rings.push([at(-half * 1.5, h - 0.006), at(-half, h + 0.0022), at(half, h + 0.0022), at(half * 1.5, h - 0.006)]); }
        list.push(loft(rings, TAG.accent, { caps: false, flip: true }));
    }
    list.push(lathe(smooth([[bead * 0.3, w * 0.67], [bead * 0.29, w * 0.76], [bead * 0.24, w * 0.785], [bead * 0.17, w * 0.79]], 8), TAG.metal, 40));
    const nut = [[0.0115, 0.77], [0.0115, 0.87], [0.0095, 0.885], [0.0045, 0.888], [0.004, 0.86], [0.0001, 0.855]].map(([q, z]) => Array.from({ length: 24 }, (_, k) => { const a = k / 24 * Math.PI * 2, hex = 1 + 0.05 * Math.cos(a * 6); return [Math.cos(a) * q * hex, Math.sin(a) * q * hex, z * w]; }));
    list.push(loft(nut, TAG.gold, { caps: false }));
    list.push(lathe([[bead, w * 0.09], [bead * 0.94, w * 0.1], [bead * 0.9, w * 0.3], [bead * 0.4, w * 0.32]], TAG.dark, 40)); // 안쪽
    return join(list);
}

export default { front: FRONT, rear: REAR, ground: -0.2025, carve, parts, wheels: [FRONT, REAR].map(wheel) };
