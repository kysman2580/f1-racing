// 차마다 골라 쓰는 정밀 부품: 날개, 서스펜션, 헤일로, 거울, 등, 바퀴
import { TAG, add, both, box, curve, ease, foil, join, loft, mix, plate, table, tube, unit } from './car-kit.mjs';

/** 날개 판 하나. at(w)는 가운데에서 w만큼 떨어진 곳의 [앞전 x, y, 뒷전 x, y] */
export function blade({ span, inner = 0, at, thick = 0.005, bow = 0.004, tag = TAG.carbon, steps = 30 }) {
    const rings = [], from = inner ? inner : -span;
    for (let k = 0; k <= steps; k++) {
        const z = mix(from, span, k / steps), [x0, y0, x1, y1] = at(Math.abs(z)), d = unit([x1 - x0, y1 - y0, 0]);
        rings.push(foil([x0, y0, z], [x1, y1, z], thick, bow, [-d[1], d[0], 0]));
    }
    const m = loft(rings, tag, { flip: true });
    return inner ? both(m) : m;
}
/** 여러 장이 겹친 앞날개. front·back·low·high: 가운데에서의 거리별 앞전 x, 뒷전 x, 앞전 y, 뒷전 y */
export function frontWing({ front, back, low, high, span, inner = 0.05, slots, thick = 0.0042, props = [] }) {
    const T = [front, back, low, high].map(table), at = (w, s, i = 0) => [mix(T[0](w), T[1](w), s), mix(T[2](w), T[3](w), s ** 1.5) + i * 0.0034];
    const list = slots.map(([a, b, tag], i) => blade({ span, inner: i ? inner : 0, tag, thick: i ? thick : thick * 1.45, bow: i ? 0.003 : 0.004, steps: i ? 22 : 44, at: w => [...at(w, a, i), ...at(w, b, i)] }));
    for (const z of props) { const line = [0.3, 0.45, 0.6, 0.75, 0.9].map(s => { const [x, y] = at(z, s); return [x, y + 0.006]; }); list.push(both(plate([...line, ...line.map(([x, y]) => [x - 0.002, y + 0.0085]).reverse()], () => z, 0.0022, TAG.carbon))); }
    return list;
}
/** 납작한 막대. 좌우 두 개 */
export const rod = (a, b, wide = 0.0105, thin = 0.0032, tag = TAG.carbon) => both(tube([a, a.map((v, k) => mix(v, b[k], 0.5)), b], t => [wide * (1 - 0.15 * Math.sin(t * Math.PI)), thin], tag, 10, 14));
/** 위아래 삼각 팔과 밀대. 몸쪽 점: [x, y, z] 네 개와 밀대 */
export function suspension(w, side, { up, low, push, steer, wide = 0.0105, thin = 0.0032, tag }) {
    const z = w.inner + 0.006, r = w.r * 0.42;
    [up, low, [push], [steer]] = [up, low, [push], [steer]].map(l => l.map(p => p && side(p[0], p[1], w.inner - 0.01)));
    return [
        rod(up[0], [w.x - 0.006, w.y + r, z], wide, thin, tag), rod(up[1], [w.x + 0.009, w.y + r, z], wide, thin, tag),
        rod(low[0], [w.x - 0.007, w.y - r * 0.9, z], wide, thin, tag), rod(low[1], [w.x + 0.01, w.y - r * 0.9, z], wide, thin, tag),
        ...(push ? [rod(push, [w.x + 0.003, w.y - r * 0.6, z - 0.004], 0.0055, 0.0055, tag)] : []),
        ...(steer ? [rod(steer, [w.x + (steer[0] < w.x ? -0.045 : 0.045), w.y + 0.02, z], wide * 0.65, 0.0028, tag)] : []),
    ];
}
/** 바퀴 안쪽의 브레이크 덕트 */
export function duct(w, size = 0.64) {
    const q = w.r * size, rings = [[0.25, -0.02], [0.87, -0.02], [0.97, -0.012], [1, 0.006], [0.92, 0.02], [0.25, 0.022]].map(([r, z]) => Array.from({ length: 36 }, (_, k) => { const a = k / 36 * Math.PI * 2; return [w.x + Math.cos(a) * r * q, w.y + Math.sin(a) * r * q, w.inner + z]; }));
    return both(loft(rings, TAG.dark, { flip: true }));
}
/** 거울: 둥근 껍데기, 유리, 받침 */
export function wingMirror([x, y, z], foot, { wide = 0.033, high = 0.0125, tag = TAG.accent } = {}) {
    const shell = []; for (let k = 0; k <= 10; k++) { const t = k / 10, s = Math.sqrt(Math.max(0.02, 1 - (1 - t) ** 2.4)); shell.push(Array.from({ length: 24 }, (_, j) => { const w = j / 24 * Math.PI * 2, c = Math.cos(w), d = Math.sin(w), e = 0.6; return [x - 0.016 + t * 0.03, y + Math.sign(d) * Math.abs(d) ** e * high * s, z + Math.sign(c) * Math.abs(c) ** e * wide * s]; })); }
    return [both(loft(shell, tag)), both(box([x + 0.0148, y, z], [0.002, high * 1.64, wide * 1.73], TAG.metal)), ...foot.map(f => both(tube([f, f.map((v, k) => mix(v, [x, y - high * 0.8, z][k], 0.55) + (k === 1 ? 0.002 : 0)), [x, y - high * 0.85, mix(f[2], z, 0.8)]], () => [0.0072, 0.0022], TAG.carbon, 8, 10, [0, 0, 1])))];
}
/** 공기 흡입구 위의 카메라 */
export function topCamera([x, y], wide = 0.053) {
    const cam = []; for (let k = 0; k <= 20; k++) { const z = mix(-wide, wide, k / 20), e = Math.sqrt(Math.max(0.05, 1 - (Math.abs(z) / (wide + 0.0005)) ** 6)); cam.push(foil([x - 0.025, y, z], [x + 0.025, y + 0.002, z], 0.0085 * e, 0, [0, 1, 0])); }
    return [loft(cam, TAG.carbon, { flip: true }), tube([[x + 0.003, y - 0.03, 0], [x + 0.001, y - 0.014, 0], [x, y, 0]], () => [0.0045, 0.012], TAG.carbon, 6, 14, [1, 0, 0])];
}
/** 뒤쪽 충격 흡수부와 빨간 등 */
export function tail({ from, to, y, wide = 0.026, high = 0.03, tag = TAG.carbon, lamp = true }) {
    const rings = []; for (let k = 0; k <= 10; k++) { const t = k / 10, s = mix(1.35, 0.9, t) * (k === 10 ? 0.92 : 1); rings.push(Array.from({ length: 24 }, (_, j) => { const w = j / 24 * Math.PI * 2, c = Math.cos(w), d = Math.sin(w), e = 0.55; return [mix(from, to, t), y + Math.sign(d) * Math.abs(d) ** e * high * s, Math.sign(c) * Math.abs(c) ** e * wide * s]; })); }
    const list = [loft(rings, tag)];
    if (lamp) { list.push(box([to + 0.002, y, 0], [0.012, high * 1.25, wide * 1.15], TAG.dark)); for (let a = 0; a < 5; a++) for (let b = 0; b < 3; b++) list.push(box([to + 0.0085, y + (a - 2) * high * 0.215, (b - 1) * wide * 0.32], [0.002, high * 0.15, wide * 0.24], TAG.lamp, 0.5)); }
    return list;
}
/** 바닥 뒤쪽의 디퓨저: 올라가는 판과 세로 칸막이 */
export function diffuser({ from, to, low, high, wide, fins = 4 }) {
    const at = t => mix(low, high, t ** 1.35), rings = [];
    for (let k = 0; k <= 12; k++) { const t = k / 12, x = mix(from, to, t), y = at(t); rings.push([[x, y, -wide], [x, y, wide], [x, y + 0.004, wide], [x, y + 0.004, -wide]]); }
    const list = [loft(rings, TAG.carbon)];
    for (let k = 0; k < fins; k++) { const z = wide * (1 - k / (fins - 0.3)), edge = [0, 0.25, 0.5, 0.75, 1].map(t => [mix(from, to, t), at(t) + 0.002]); list.push(both(plate([...edge, [to - 0.004, low + (k ? 0.006 : 0)], [mix(from, to, 0.5), low], [from, low]], () => z, 0.003, k ? TAG.carbon : TAG.accent))); }
    return list;
}
/** 머리를 지키는 고리와 가운데 기둥. dx, dy: 조종석에 맞춰 옮기는 거리 */
export function halo({ dx = 0, dy = 0, tag = TAG.carbon } = {}) {
    const at = ([x, y, z]) => [x + dx, y + dy, z], ring = [[0.172, 0.022, 0.084], [0.13, 0.057, 0.0935], [0.08, 0.0725, 0.102], [0.0, 0.092, 0.109], [-0.07, 0.106, 0.096], [-0.122, 0.114, 0.056], [-0.142, 0.1165, 0]].map(at);
    const whole = [...ring, ...ring.slice(0, -1).reverse().map(([x, y, z]) => [x, y, -z])];
    return [
        tube(whole, t => { const e = Math.abs(t - 0.5) * 2; return [0.0105 + 0.003 * ease(0.8, 1, e), 0.0088 + 0.004 * ease(0.8, 1, e)]; }, tag, 72, 18),
        tube([[-0.138, 0.114, 0], [-0.165, 0.098, 0], [-0.2, 0.07, 0], [-0.245, 0.034, 0]].map(at), t => [0.0055 + 0.002 * t, 0.0105 + 0.004 * t], tag, 16, 16),
    ];
}
/** 둥근 핸들 */
export function steeringRing([x, y], r, lean = 0.3, tag = TAG.dark) {
    const pts = Array.from({ length: 13 }, (_, k) => { const a = k / 12 * Math.PI * 2; return [x + Math.sin(a) * r * lean, y + Math.sin(a) * r, Math.cos(a) * r]; });
    return [tube(pts, () => [0.004, 0.004], tag, 48, 10, [1, 0, 0]), ...[0, 1, 2].map(k => { const a = Math.PI / 2 + k * Math.PI * 2 / 3, e = [x + Math.sin(a) * r * lean, y + Math.sin(a) * r, Math.cos(a) * r]; return tube([[x + 0.004, y, 0], e.map((v, i) => (v + [x + 0.004, y, 0][i]) / 2), e], () => [0.004, 0.0016], TAG.metal, 6, 8, [1, 0, 0]); })];
}
/** 자유로운 곡면 유리: 아래 테두리와 위 테두리를 잇는다 (양면, 얇은 두께) */
export function pane(low, high, thick = 0.002, tag = TAG.glass, n = 40, rows = 8) {
    const front = [], back = [];
    for (let r = 0; r <= rows; r++) { const t = r / rows, line = Array.from({ length: n + 1 }, (_, k) => { const a = curve(low, k / n), b = curve(high, k / n); return a.map((v, i) => mix(v, b[i], t)); }); front.push(line); back.push(line.map(p => add(p, unit([p[0] - 0.1, 0, p[2]]), -thick))); }
    return join(loft(front, tag, { closed: false, caps: false }), loft(back, tag, { closed: false, caps: false, flip: true }));
}

// ───────── 바퀴 (원점에 하나씩 만들고 게임에서 돌린다) ─────────
const lathe = (profile, tag, sides) => loft(profile.map(([r, z]) => Array.from({ length: sides }, (_, k) => { const a = k / sides * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, z]; })), tag, { caps: false });
const smooth = (pts, n) => Array.from({ length: n + 1 }, (_, i) => curve(pts, i / n));
/** 살 하나씩 돌려 세운다. depth(t): 안쪽에서 바깥으로 갈 때의 앞면 높이, half(t): 반폭 */
function spokes({ count, from, to, twist = 0, depth, half, tag, thick = 0.009, phase = 0 }) {
    const list = [];
    for (let k = 0; k < count; k++) {
        const rings = [];
        for (let i = 0; i <= 10; i++) { const t = i / 10, q = mix(from, to, t), a = (k + phase) / count * Math.PI * 2 + twist * t, h = depth(t), w = half(t), at = (s, z) => [Math.cos(a) * q - Math.sin(a) * s, Math.sin(a) * q + Math.cos(a) * s, z]; rings.push([at(-w, h - thick), at(-w, h - 0.0012), at(-w * 0.7, h), at(w * 0.7, h), at(w, h - 0.0012), at(w, h - thick)]); }
        list.push(loft(rings, tag, { caps: false, flip: true }));
    }
    return list;
}
/** style: cover(현대식 덮개), star(가는 살), mesh(그물), dish(깊은 접시와 구멍), mag(굵은 다섯 살과 귀 달린 너트) */
export function wheel({ r, inner, outer }, { style = 'cover', bead: ratio = 0.655, grooves = 0, count = 10, rimTag = TAG.accent } = {}) {
    const w = outer - inner, bead = r * ratio, S = 72, list = [];
    const face = []; for (let k = 0; k <= 6; k++) face.push([r, w * mix(0.16, 0.84, k / 6)]);
    const shoulder = [[bead, w * 0.09], [r * mix(ratio, 1, 0.19), w * 0.02], [r * mix(ratio, 1, 0.5), 0], [r * 0.93, w * 0.022], [r * 0.985, w * 0.075]];
    const side = smooth([...shoulder, [r, w * 0.16]], 16), other = side.map(([q, z]) => [q, w - z]).reverse();
    const middle = [];
    if (grooves) for (let k = 0; k < grooves; k++) { const c = w * mix(0.16, 0.84, (k + 0.5) / grooves), g = w * 0.018; middle.push([r, c - g * 1.3], [r - 0.0035, c - g], [r - 0.0035, c + g], [r, c + g * 1.3]); }
    else middle.push(...face.slice(1, -1));
    list.push(lathe([...side, ...middle, ...other.slice(0, -1), [bead, w * 0.92]], TAG.dark, S));
    const lip = (dip = 0.8) => lathe([[bead, w * 0.92], [bead * 0.99, w * 0.94], [bead * 0.965, w * 0.942], [bead * 0.94, w * 0.925], [bead * 0.925, w * 0.86], [bead * 0.915, w * dip]], TAG.metal, S);
    const barrel = to => lathe([[bead * 0.915, w * to], [bead * 0.9, w * 0.3], [bead * 0.88, w * 0.12]], rimTag, S);
    const disc = (q, z) => [lathe([[bead * 0.2, w * z], [bead * q, w * z], [bead * q, w * (z - 0.09)], [bead * 0.2, w * (z - 0.09)]], TAG.carbon, 48)];
    const nut = (z, size = 1, tag = TAG.gold) => loft([[0.0115, 0], [0.0115, 0.1], [0.0095, 0.115], [0.0045, 0.118], [0.004, 0.09], [0.0001, 0.085]].map(([q, h]) => Array.from({ length: 24 }, (_, k) => { const a = k / 24 * Math.PI * 2, hex = 1 + 0.05 * Math.cos(a * 6); return [Math.cos(a) * q * hex * size, Math.sin(a) * q * hex * size, z * w + h * w]; })), tag, { caps: false });
    list.push(lathe([[bead, w * 0.09], [bead * 0.94, w * 0.1], [bead * 0.9, w * 0.14], [bead * 0.2, w * 0.16]], TAG.dark, 40)); // 안쪽
    if (style === 'cover') {
        list.push(lip(), lathe(smooth([[bead * 0.915, w * 0.8], [bead * 0.86, w * 0.835], [bead * 0.74, w * 0.85], [bead * 0.6, w * 0.835], [bead * 0.47, w * 0.77], [bead * 0.36, w * 0.7], [bead * 0.28, w * 0.68]], 24), TAG.carbon, S));
        list.push(...spokes({ count, from: bead * 0.34, to: bead * 0.9, twist: -0.42, depth: t => mix(0.725, 0.868, ease(0, 0.7, t)) * w - 0.004 * ease(0.8, 1, t), half: t => mix(0.0032, 0.0062, t), tag: rimTag }));
        list.push(lathe(smooth([[bead * 0.3, w * 0.67], [bead * 0.29, w * 0.76], [bead * 0.24, w * 0.785], [bead * 0.17, w * 0.79]], 8), TAG.metal, 40), nut(0.77));
    } else if (style === 'star') {
        list.push(lip(0.78), barrel(0.78), ...disc(0.74, 0.52));
        list.push(...spokes({ count, from: bead * 0.2, to: bead * 0.925, depth: t => mix(0.7, 0.86, ease(0, 0.9, t)) * w, half: t => mix(0.0075, 0.0036, ease(0, 0.6, t)) + 0.004 * ease(0.82, 1, t), tag: rimTag, thick: 0.012 }));
        list.push(lathe(smooth([[bead * 0.3, w * 0.6], [bead * 0.29, w * 0.7], [bead * 0.24, w * 0.725], [bead * 0.15, w * 0.73]], 8), rimTag, 40), nut(0.72));
    } else if (style === 'mesh') {
        list.push(lip(0.7), barrel(0.7), ...disc(0.74, 0.42));
        for (const s of [1, -1]) list.push(...spokes({ count, from: bead * 0.26, to: bead * 0.92, twist: s * 0.36, depth: t => mix(0.52, 0.72, ease(0, 1, t)) * w + s * 0.0006, half: () => 0.0027, tag: rimTag }));
        list.push(lathe(smooth([[bead * 0.34, w * 0.42], [bead * 0.33, w * 0.53], [bead * 0.27, w * 0.56], [bead * 0.15, w * 0.565]], 8), rimTag, 40), nut(0.55, 1.15));
        for (let k = 0; k < count; k++) { const a = k / count * Math.PI * 2, q = bead * 0.935; list.push({ ...box([Math.cos(a) * q, Math.sin(a) * q, w * 0.74], [0.004, 0.004, 0.004], TAG.metal, 0.9) }); }
    } else if (style === 'dish') {
        list.push(lip(0.55), lathe(smooth([[bead * 0.915, w * 0.55], [bead * 0.88, w * 0.44], [bead * 0.78, w * 0.4], [bead * 0.6, w * 0.42], [bead * 0.4, w * 0.5], [bead * 0.3, w * 0.52], [bead * 0.16, w * 0.52]], 28), rimTag, S));
        for (let k = 0; k < count; k++) { const a = k / count * Math.PI * 2, q = bead * 0.68, c = [Math.cos(a) * q, Math.sin(a) * q]; list.push(loft([[0.009, 0.424], [0.0085, 0.428], [0.0001, 0.428]].map(([s, z]) => Array.from({ length: 18 }, (_, j) => { const b = j / 18 * Math.PI * 2; return [c[0] + Math.cos(b) * s * r / 0.13, c[1] + Math.sin(b) * s * r / 0.13, z * w]; })), TAG.dark, { caps: false })); }
        list.push(nut(0.5, 1.5));
    } else if (style === 'mag') {
        list.push(lip(0.6), barrel(0.6), ...disc(0.7, 0.36));
        list.push(...spokes({ count: 5, from: bead * 0.18, to: bead * 0.93, depth: t => mix(0.62, 0.7, Math.sin(t * Math.PI)) * w, half: t => mix(0.014, 0.0105, Math.sin(t * Math.PI)) * r / 0.15 + 0.008 * ease(0.75, 1, t), tag: TAG.metal, thick: 0.014 }));
        list.push(lathe(smooth([[bead * 0.33, w * 0.5], [bead * 0.31, w * 0.64], [bead * 0.24, w * 0.67], [bead * 0.12, w * 0.68]], 8), TAG.metal, 40), nut(0.66, 1.3, TAG.metal));
        for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2, ear = []; for (let i = 0; i <= 6; i++) { const t = i / 6, q = mix(0.006, 0.036, t), s = mix(0.008, 0.0045, t); ear.push([[-s, 0.68 * w], [-s, 0.68 * w + 0.008 + 0.006 * t], [s, 0.68 * w + 0.008 + 0.006 * t], [s, 0.68 * w]].map(([o, z]) => [Math.cos(a) * q - Math.sin(a) * o, Math.sin(a) * q + Math.cos(a) * o, z])); } list.push(loft(ear, TAG.metal, { flip: true })); }
    }
    return join(list);
}
