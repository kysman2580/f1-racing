// AI로 만든 차 모델을 다듬어 게임용 차로 만든다.
//   node --stack-size=4000 tools/build-car.mjs <원본.glb> <출력.bin> [차체 면 수]
// 원본에서는 차체 곡면만 쓴다(한쪽을 매끈하게 다듬어 좌우 대칭으로). 바퀴, 날개, 헤일로, 거울, 앞 서스펜션은 새로 만든다.
// 좌표: 앞이 -x, 위가 y, 왼쪽이 +z. 차 길이는 약 1.9
import fs from 'node:fs';
import zlib from 'node:zlib';

const [, , source, target] = process.argv;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
/** 점들을 부드럽게 잇는 곡선 (Catmull-Rom) */
function curve(points, t) {
    const n = points.length - 1, x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i, at = k => points[clamp(k, 0, n)];
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f));
}
/** 표 [[x, y], …]에서 값을 부드럽게 읽는다 */
const table = rows => x => { let i = 0; while (i < rows.length - 2 && x > rows[i + 1][0]) i++; const [a, b] = [rows[i], rows[i + 1]]; return mix(a[1], b[1], ease(a[0], b[0], x)); };

// ───────── 메시 도구: { p: [[x,y,z]…], f: [[a,b,c]…], tag: 면마다 재질 번호 } ─────────
const TAG = { paint: 0, carbon: 1, accent: 2, light: 3, metal: 4, dark: 5, lamp: 6, gold: 7 };
const empty = () => ({ p: [], f: [], tag: [] });
function join(...list) { const out = empty(); for (const m of list.flat(9)) { const n = out.p.length; out.p.push(...m.p); for (const f of m.f) out.f.push(f.map(v => v + n)); out.tag.push(...m.tag); } return out; }
const mirror = m => ({ p: m.p.map(([x, y, z]) => [x, y, -z]), f: m.f.map(([a, b, c]) => [a, c, b]), tag: [...m.tag] });
const both = m => join(m, mirror(m));
/** 단면 고리들을 이어 붙인다. 고리의 점 수는 같아야 한다. */
function loft(rings, tag, { closed = true, caps = true, flip = false } = {}) {
    const m = empty(), n = rings[0].length;
    for (const r of rings) m.p.push(...r);
    const face = (a, b, c) => { m.f.push(flip ? [a, c, b] : [a, b, c]); m.tag.push(tag); };
    for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < (closed ? n : n - 1); k++) { const a = i * n + k, b = i * n + (k + 1) % n; face(a, b, a + n); face(b, b + n, a + n); }
    if (caps && closed) for (const [i, turn] of [[0, 1], [rings.length - 1, 0]]) {
        const c = m.p.length, o = i * n, mid = rings[i].reduce((s, p) => add(s, p, 1 / n), [0, 0, 0]);
        m.p.push(mid);
        for (let k = 0; k < n; k++) turn ? face(c, o + (k + 1) % n, o + k) : face(c, o + k, o + (k + 1) % n);
    }
    return m;
}
/** 길을 따라가는 관. size(t) → [좌우 반지름, 위아래 반지름] */
function tube(points, size, tag, steps = 24, sides = 12, up = [0, 1, 0]) {
    const rings = [];
    for (let i = 0; i <= steps; i++) {
        const t = i / steps, p = curve(points, t), d = unit(sub(curve(points, Math.min(1, t + 0.01)), curve(points, Math.max(0, t - 0.01)))), side = unit(cross(d, up)), top = cross(side, d), [a, b] = size(t);
        rings.push(Array.from({ length: sides }, (_, k) => { const w = k / sides * Math.PI * 2; return add(add(p, side, Math.cos(w) * a), top, Math.sin(w) * b); }));
    }
    return loft(rings, tag);
}
/** 날개 단면: 앞이 둥글고 뒤가 뾰족하다. [앞뒤 0~1, 두께 -1~1] */
const FOIL = (() => { const up = [], n = 9; for (let i = 0; i <= n; i++) { const c = (1 - Math.cos(i / n * Math.PI)) / 2; up.push([c, 2.6 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1 * c ** 4)]); } return [...up, ...up.slice(1, -1).reverse().map(([c, t]) => [c, -t * 0.7])]; })();
/** 앞전 a에서 뒷전 b까지, 가운데가 bow만큼 처진 날개 단면을 놓는다. n: 두께 방향 */
function foil(a, b, thick, bow, n) {
    return FOIL.map(([c, t]) => add([0, 1, 2].map(k => mix(a[k], b[k], c)), n, t * thick - bow * 4 * c * (1 - c)));
}
function plate(outline, z, thick, tag) { // x-y 평면의 윤곽을 z(x, y) 곡면 위에 얇은 판으로 세운다
    const n = outline.length, m = empty(), mid = outline.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n], [0, 0]), R = 5;
    for (const side of [1, -1]) {
        const o = m.p.length;
        for (let r = 0; r <= R; r++) for (const [x, y] of outline) { const k = r / R, X = mix(mid[0], x, k), Y = mix(mid[1], y, k); m.p.push([X, Y, z(X, Y) + side * thick / 2]); }
        for (let r = 0; r < R; r++) for (let k = 0; k < n; k++) { const a = o + r * n + k, b = o + r * n + (k + 1) % n; for (const f of [[a, a + n, b], [b, a + n, b + n]]) { m.f.push(side > 0 ? f : [f[0], f[2], f[1]]); m.tag.push(tag); } }
    }
    const a = R * n, b = a + (R + 1) * n;
    for (let k = 0; k < n; k++) { const q = (k + 1) % n; m.f.push([a + k, b + k, a + q], [a + q, b + k, b + q]); m.tag.push(tag, tag); }
    return m;
}
function box(centre, size, tag, round = 0.3) { // 모서리를 살짝 죽인 상자
    const s = Array.from({ length: 20 }, (_, k) => { const w = k / 20 * Math.PI * 2, c = Math.cos(w), d = Math.sin(w), e = 2 / (2 + 10 * (1 - round)); return [Math.sign(c) * Math.abs(c) ** e, Math.sign(d) * Math.abs(d) ** e]; });
    const ring = (x, k) => s.map(([a, b]) => [centre[0] + x * size[0] / 2, centre[1] + b * size[1] / 2 * k, centre[2] + a * size[2] / 2 * k]);
    return loft([ring(-1, 0.86), ring(-0.9, 1), ring(0.9, 1), ring(1, 0.86)], tag, { flip: true });
}

// ───────── 원본에서 차체 떼어 내기 ─────────
function readGlb(file) {
    const b = fs.readFileSync(file), length = b.readUInt32LE(12), json = JSON.parse(b.toString('utf8', 20, 20 + length)), bin = b.subarray(28 + length);
    const read = i => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType], n = a.count * { SCALAR: 1, VEC3: 3 }[a.type]; const at = (v.byteOffset || 0) + (a.byteOffset || 0); return new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + n * T.BYTES_PER_ELEMENT)); };
    const prim = json.meshes[0].primitives[0], p = read(prim.attributes.POSITION), i = read(prim.indices), m = empty();
    for (let k = 0; k < p.length; k += 3) m.p.push([p[k], p[k + 1], p[k + 2]]);
    for (let k = 0; k < i.length; k += 3) { m.f.push([i[k], i[k + 1], i[k + 2]]); m.tag.push(0); }
    return m;
}
/** field > 0인 쪽만 남기고, 경계에 걸친 면은 정확히 잘라 낸다. */
function clip(m, field) {
    const v = m.p.map(field), out = { p: [...m.p], f: [], tag: [] }, cut = new Map();
    const edge = (a, b) => {
        const key = a < b ? a + '_' + b : b + '_' + a;
        if (!cut.has(key)) {
            let lo = m.p[v[a] > 0 ? a : b], hi = m.p[v[a] > 0 ? b : a];
            for (let i = 0; i < 14; i++) { const mid = lo.map((q, k) => (q + hi[k]) / 2); if (field(mid) > 0) lo = mid; else hi = mid; }
            cut.set(key, out.p.push(lo) - 1);
        }
        return cut.get(key);
    };
    m.f.forEach((f, i) => {
        const keep = f.filter(k => v[k] > 0).length, put = (...t) => { out.f.push(t); out.tag.push(m.tag[i]); };
        if (keep === 3) return put(...f);
        if (!keep) return;
        const s = keep === 1 ? f.findIndex(k => v[k] > 0) : f.findIndex(k => v[k] <= 0), a = f[s], b = f[(s + 1) % 3], c = f[(s + 2) % 3];
        if (keep === 1) put(a, edge(a, b), edge(a, c));
        else { const e = edge(a, b), g = edge(a, c); put(e, b, c); put(e, c, g); }
    });
    return tidy(out);
}
function tidy(m) {
    const map = new Map(), out = { p: [], f: [], tag: [] };
    m.f.forEach((f, i) => { if (f[0] === f[1] || f[1] === f[2] || f[0] === f[2]) return; out.f.push(f.map(k => { if (!map.has(k)) map.set(k, out.p.push(m.p[k]) - 1); return map.get(k); })); out.tag.push(m.tag[i]); });
    return out;
}
function dropCrumbs(m, least) {
    const up = m.p.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    for (const [a, b, c] of m.f) { up[root(a)] = root(b); up[root(b)] = root(c); }
    const size = new Map(); for (const f of m.f) { const r = root(f[0]); size.set(r, (size.get(r) || 0) + 1); }
    const keep = m.f.map(f => size.get(root(f[0])) >= least);
    return tidy({ p: m.p, f: m.f.filter((_, i) => keep[i]), tag: m.tag.filter((_, i) => keep[i]) });
}
/** 부피를 지키며 잔물결만 편다 (Taubin). held(점 번호)는 움직이지 않는다. */
function relax(m, rounds, held) {
    const near = m.p.map(() => new Set());
    for (const [a, b, c] of m.f) { near[a].add(b).add(c); near[b].add(a).add(c); near[c].add(a).add(b); }
    const list = near.map(s => [...s]), still = m.p.map((p, i) => held(p, i));
    for (let r = 0; r < rounds * 2; r++) {
        const k = r % 2 ? -0.53 : 0.5;
        m.p = m.p.map((p, i) => { if (still[i] === true) return p; const s = [0, 0, 0]; for (const j of list[i]) for (let q = 0; q < 3; q++) s[q] += m.p[j][q]; const n = list[i].length; const v = p.map((x, q) => x + (s[q] / n - x) * k); if (still[i] === 'flat') v[2] = 0; return v; });
    }
    return m;
}
function edgePoints(m) {
    const count = new Map(); for (const f of m.f) for (let k = 0; k < 3; k++) { const a = f[k], b = f[(k + 1) % 3], key = a < b ? a * 1e6 + b : b * 1e6 + a; count.set(key, (count.get(key) || 0) + 1); }
    const s = new Set(); for (const [key, n] of count) if (n === 1) { s.add(Math.floor(key / 1e6)); s.add(key % 1e6); } return s;
}

/** 잘라 낸 자리에 남은 구멍을 가운데 점으로 모아 메운다. */
function capHoles(m) {
    const next = new Map(), seen = new Set();
    for (const f of m.f) for (let k = 0; k < 3; k++) seen.add(f[k] * 1e6 + f[(k + 1) % 3]);
    for (const f of m.f) for (let k = 0; k < 3; k++) { const a = f[k], b = f[(k + 1) % 3]; if (!seen.has(b * 1e6 + a)) next.set(b, a); }
    while (next.size) {
        const [start] = next.keys(), loop = [];
        for (let at = start; next.has(at);) { loop.push(at); const to = next.get(at); next.delete(at); at = to; }
        if (loop.length < 3) continue;
        const c = m.p.push(loop.reduce((s, i) => add(s, m.p[i], 1 / loop.length), [0, 0, 0])) - 1;
        loop.forEach((v, i) => { m.f.push([v, loop[(i + 1) % loop.length], c]); m.tag.push(0); });
    }
    return m;
}

const outside = (lo, hi) => p => Math.max(...[0, 1, 2].map(k => Math.max(lo[k] - p[k], p[k] - hi[k])));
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
let body = clip(readGlb(source), p => p[2]);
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
{ const rim = edgePoints(body); relax(body, 9, (p, i) => p[2] < 1e-5 ? 'flat' : rim.has(i)); }
{ // 반쪽을 뒤집어 붙이고 가운데 이음매의 점을 하나로 합친다
    const n = body.p.length, map = body.p.map((p, i) => p[2] < 1e-5 ? i : -1), other = empty();
    other.p = body.p.map(([x, y, z]) => [x, y, -z]);
    body = tidy({ p: [...body.p, ...other.p], f: [...body.f, ...body.f.map(([a, b, c]) => [a, c, b].map(k => map[k] >= 0 ? k : k + n))], tag: [...body.tag, ...body.tag] });
}
capHoles(body);
console.log('차체', body.f.length);

// ───────── 새로 만드는 부품 ─────────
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
const FRONT = { x: -0.518, y: -0.083, r: 0.1195, inner: 0.206, outer: 0.353 }, REAR = { x: 0.712, y: -0.083, r: 0.1195, inner: 0.19, outer: 0.37 };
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

// ───────── 바퀴 (원점에 하나씩 만들고 게임에서 돌린다) ─────────
function lathe(profile, tag, sides, holes) { // profile: [반지름, z]
    return loft(profile.map(([r, z]) => Array.from({ length: sides }, (_, k) => { const a = k / sides * Math.PI * 2; return [Math.cos(a) * r, Math.sin(a) * r, z]; })), tag, { caps: false });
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
const wheels = [FRONT, REAR].map(wheel);

// ───────── 면 줄이기 (이차 오차) ─────────
/** 평평한 곳의 면부터 합쳐 most개까지 줄인다. */
function simplify(m, most) {
    const p = m.p.map(v => [...v]), f = m.f.map(v => [...v]), alive = f.map(() => true), around = p.map(() => new Set()), Q = p.map(() => new Float64Array(10)), version = new Uint32Array(p.length);
    f.forEach((t, i) => {
        const n = cross(sub(p[t[1]], p[t[0]]), sub(p[t[2]], p[t[0]])), area = Math.hypot(...n); if (area < 1e-16) { alive[i] = false; return; }
        const [a, b, c] = n.map(v => v / area), d = -(a * p[t[0]][0] + b * p[t[0]][1] + c * p[t[0]][2]), q = [a * a, a * b, a * c, a * d, b * b, b * c, b * d, c * c, c * d, d * d];
        for (const v of t) { around[v].add(i); for (let k = 0; k < 10; k++) Q[v][k] += q[k] * area; }
    });
    const cost = (q, [x, y, z]) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
    const heap = []; // [값, a, b, 자리, a 판, b 판]
    const push = e => { let i = heap.push(e) - 1; while (i) { const u = i - 1 >> 1; if (heap[u][0] <= e[0]) break; heap[i] = heap[u]; i = u; } heap[i] = e; };
    const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[i] = heap[c]; i = c; } heap[i] = e; } return top; };
    const offer = (a, b) => { const q = Q[a].map((v, k) => v + Q[b][k]), mid = p[a].map((v, k) => (v + p[b][k]) / 2); let best = null; for (const at of [p[a], p[b], mid]) { const c = Math.max(0, cost(q, at)) + 1e-13 * Math.hypot(...sub(p[a], p[b])); if (!best || c < best[0]) best = [c, at]; } push([best[0], a, b, [...best[1]], version[a], version[b]]); };
    const edges = new Set(); for (const t of f) for (let k = 0; k < 3; k++) { const a = Math.min(t[k], t[(k + 1) % 3]), b = Math.max(t[k], t[(k + 1) % 3]); edges.add(a * 1e6 + b); }
    for (const e of edges) offer(Math.floor(e / 1e6), e % 1e6);
    let left = alive.filter(Boolean).length;
    while (left > most && heap.length) {
        const [, a, b, at, va, vb] = pop();
        if (version[a] !== va || version[b] !== vb) continue;
        // 면이 뒤집히거나 접히면 건너뛴다
        const near = v => { const s = new Set(); for (const i of around[v]) for (const k of f[i]) if (k !== v) s.add(k); return s; }, na = near(a), nb = near(b); let common = 0; for (const v of na) if (nb.has(v)) common++;
        if (common > 2) continue;
        const flips = (v, w) => { for (const i of around[v]) { const t = f[i]; if (t.includes(w)) continue; const before = cross(sub(p[t[1]], p[t[0]]), sub(p[t[2]], p[t[0]])), g = t.map(k => k === v ? at : p[k]), after = cross(sub(g[1], g[0]), sub(g[2], g[0])); if (dot(before, after) < 0.35 * Math.hypot(...before) * Math.hypot(...after)) return true; } return false; };
        if (flips(a, b) || flips(b, a)) continue;
        p[a] = at; for (let k = 0; k < 10; k++) Q[a][k] += Q[b][k];
        for (const i of around[b]) { const t = f[i]; if (t.includes(a)) { alive[i] = false; left--; for (const k of t) if (k !== b) around[k].delete(i); } else { t[t.indexOf(b)] = a; around[a].add(i); } }
        around[b].clear(); version[a]++; version[b]++;
        for (const v of near(a)) offer(Math.min(a, v), Math.max(a, v));
    }
    return tidy({ p, f: f.filter((_, i) => alive[i]), tag: m.tag.filter((_, i) => alive[i]) });
}
body = simplify(body, Number(process.argv[4]) || 70000);

// ───────── 법선, 가려짐, 저장 ─────────
/** 각이 진 모서리에서는 점을 나눠 또렷하게, 나머지는 매끈하게 */
function finish(m, crease) {
    const normal = m.f.map(([a, b, c]) => cross(sub(m.p[b], m.p[a]), sub(m.p[c], m.p[a]))), flat = normal.map(unit), around = m.p.map(() => []), limit = Math.cos(crease);
    // 자리가 같은 점끼리는 함께 본다
    const spots = new Map(), spot = m.p.map(p => { const k = p.map(v => Math.round(v * 2e5)).join(); if (!spots.has(k)) spots.set(k, spots.size); return spots.get(k); });
    for (let i = 0; i < m.f.length; i++) for (const k of new Set(m.f[i].map(v => spot[v]))) around[k].push(i);
    const out = { p: [], n: [], tag: [], f: [] }, seen = new Map();
    m.f.forEach((f, i) => {
        if (!(Math.hypot(...normal[i]) > 1e-14)) return;
        out.f.push(f.map(v => {
            let s = [0, 0, 0];
            for (const j of around[spot[v]]) if (m.tag[j] === m.tag[i] && dot(flat[i], flat[j]) > limit) s = add(s, normal[j]);
            s = unit(s);
            const key = spot[v] + '|' + m.tag[i] + '|' + s.map(q => Math.round(q * 60)).join();
            if (!seen.has(key)) { seen.set(key, out.p.push(m.p[v]) - 1); out.n.push(s); out.tag.push(m.tag[i]); }
            return seen.get(key);
        }));
    });
    return out;
}
/** 삼각형 상자 나무 */
function tree(list) {
    const t = list.flatMap(m => m.f.map(f => f.map(k => m.p[k]))), lo = t.map(v => [0, 1, 2].map(k => Math.min(v[0][k], v[1][k], v[2][k]))), hi = t.map(v => [0, 1, 2].map(k => Math.max(v[0][k], v[1][k], v[2][k])));
    const build = ids => {
        const a = [0, 1, 2].map(k => { let m = 1e9; for (const i of ids) m = Math.min(m, lo[i][k]); return m; }), b = [0, 1, 2].map(k => { let m = -1e9; for (const i of ids) m = Math.max(m, hi[i][k]); return m; });
        if (ids.length <= 6) return { a, b, t: ids.map(i => { const [p, q, r] = t[i]; return [p, sub(q, p), sub(r, p)]; }) };
        const s = b.map((v, k) => v - a[k]), k = s.indexOf(Math.max(...s)); ids.sort((x, y) => lo[x][k] + hi[x][k] - lo[y][k] - hi[y][k]);
        const mid = ids.length >> 1; return { a, b, l: build(ids.slice(0, mid)), r: build(ids.slice(mid)) };
    };
    return build(t.map((_, i) => i));
}
function blocked(root, o, d, far) {
    const inv = d.map(v => 1 / (v || 1e-9)), stack = [root];
    while (stack.length) {
        const n = stack.pop(); let near = 1e-5, end = far;
        for (let k = 0; k < 3; k++) { const p = (n.a[k] - o[k]) * inv[k], q = (n.b[k] - o[k]) * inv[k]; near = Math.max(near, Math.min(p, q)); end = Math.min(end, Math.max(p, q)); }
        if (near > end) continue;
        if (n.l) { stack.push(n.l, n.r); continue; }
        for (const [p, e, g] of n.t) { const h = cross(d, g), det = dot(e, h); if (Math.abs(det) < 1e-12) continue; const s = sub(o, p), u = dot(s, h) / det; if (u < 0 || u > 1) continue; const q = cross(s, e), v = dot(d, q) / det; if (v < 0 || u + v > 1) continue; const at = dot(g, q) / det; if (at > 1e-4 && at < far) return at; }
    }
    return 0;
}
const moved = (m, w, side) => ({ p: m.p.map(([x, y, z]) => [x + w.x, y + w.y, (z + w.inner) * side]), f: m.f });
const done = { body: finish(body, 0.9), parts: finish(join(parts), 0.75), front: finish(wheels[0], 0.6), rear: finish(wheels[1], 0.6) };
const ground = { p: [[-3, -0.2025, -3], [3, -0.2025, -3], [0, -0.2025, 5]], f: [[0, 1, 2]] };
const scene = tree([done.body, done.parts, ...[1, -1].flatMap(s => [moved(done.front, FRONT, s), moved(done.rear, REAR, s)]), ground]);
const RAYS = Array.from({ length: 28 }, (_, i) => { const u = (i + 0.5) / 28, a = i * 2.399963, r = Math.sqrt(u); return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)]; });
function shade(m, place = p => p) {
    const raw = m.p.map((q, i) => { const n = m.n[i], p = add(place(q), n, 0.0012), s = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), t = cross(n, s); let open = 0; for (const [a, b, c] of RAYS) { const at = blocked(scene, p, unit([0, 1, 2].map(k => s[k] * a + t[k] * b + n[k] * c)), 0.34); open += at ? Math.min(1, at / 0.34) ** 0.8 * 0.75 : 1; } return open / RAYS.length; });
    const sum = [...raw], count = raw.map(() => 1); for (const f of m.f) for (let k = 0; k < 3; k++) { const a = f[k], b = f[(k + 1) % 3]; sum[a] += raw[b]; count[a]++; sum[b] += raw[a]; count[b]++; }
    m.open = sum.map((v, i) => v / count[i]);
}
shade(done.body); shade(done.parts);
for (const [m, w] of [[done.front, FRONT], [done.rear, REAR]]) { shade(m, p => p); m.open = m.p.map(([x, y, z]) => { const r = Math.hypot(x, y) / w.r; return r > 0.66 ? 1 : 0.45 + 0.55 * ease(0.62, 0.86, z / (w.outer - w.inner)); }); }

const SCALE = 0.00004, chunks = [], names = ['body', 'parts', 'front', 'rear'], head = [names.length];
for (const name of names) {
    const m = done[name], n = m.p.length, position = new Int16Array(n * 3 + n % 2), normal = new Int8Array(n * 4), info = new Uint8Array(n * 4), index = new Uint32Array(m.f.flat());
    m.p.forEach((p, i) => { for (let k = 0; k < 3; k++) { position[i * 3 + k] = Math.round(p[k] / SCALE); normal[i * 4 + k] = Math.round(m.n[i][k] * 127); } info[i * 4] = Math.round(clamp(m.open[i]) * 255); info[i * 4 + 1] = m.tag[i]; });
    head.push(n, index.length);
    // 색인은 앞 값과의 차이로 적으면 훨씬 잘 눌린다
    const delta = new Int32Array(index.length); for (let i = 0, last = 0; i < index.length; i++) { delta[i] = index[i] - last; last = index[i]; }
    chunks.push(...[position, normal, info, delta].map(a => Buffer.from(a.buffer)));
    console.log(name, n, m.f.length);
}
const file = zlib.gzipSync(Buffer.concat([Buffer.from(new Uint32Array(head).buffer), ...chunks]), { level: 9 });
fs.writeFileSync(target, file);
console.log('크기', file.length);
