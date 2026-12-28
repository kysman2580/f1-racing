// 차를 만드는 도구 모음: 메시 다루기, 깎기, 다듬기, 면 줄이기, 음영. tools/build-car.mjs와 tools/cars/*.mjs가 쓴다.
import fs from 'node:fs';

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); };
/** 점들을 부드럽게 잇는 곡선 (Catmull-Rom) */
export function curve(points, t) {
    const n = points.length - 1, x = clamp(t) * n, i = Math.min(n - 1, Math.floor(x)), f = x - i, at = k => points[clamp(k, 0, n)];
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    return b.map((_, k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * f + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * f * f + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * f * f * f));
}
/** 표 [[x, y], …]에서 값을 부드럽게 읽는다 */
export const table = rows => x => { let i = 0; while (i < rows.length - 2 && x > rows[i + 1][0]) i++; const [a, b] = [rows[i], rows[i + 1]]; return mix(a[1], b[1], ease(a[0], b[0], x)); };

// ───────── 메시 도구: { p: [[x,y,z]…], f: [[a,b,c]…], tag: 면마다 재질 번호 } ─────────
export const TAG = { paint: 0, carbon: 1, accent: 2, light: 3, metal: 4, dark: 5, lamp: 6, gold: 7, glass: 8 };
export const empty = () => ({ p: [], f: [], tag: [] });
export function join(...list) { const out = empty(); for (const m of list.flat(9)) { const n = out.p.length; out.p.push(...m.p); for (const f of m.f) out.f.push(f.map(v => v + n)); out.tag.push(...m.tag); } return out; }
export const mirror = m => ({ p: m.p.map(([x, y, z]) => [x, y, -z]), f: m.f.map(([a, b, c]) => [a, c, b]), tag: [...m.tag] });
export const both = m => join(m, mirror(m));
/** 단면 고리들을 이어 붙인다. 고리의 점 수는 같아야 한다. */
export function loft(rings, tag, { closed = true, caps = true, flip = false } = {}) {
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
export function tube(points, size, tag, steps = 24, sides = 12, up = [0, 1, 0]) {
    const rings = [];
    for (let i = 0; i <= steps; i++) {
        const t = i / steps, p = curve(points, t), d = unit(sub(curve(points, Math.min(1, t + 0.01)), curve(points, Math.max(0, t - 0.01)))), side = unit(cross(d, up)), top = cross(side, d), [a, b] = size(t);
        rings.push(Array.from({ length: sides }, (_, k) => { const w = k / sides * Math.PI * 2; return add(add(p, side, Math.cos(w) * a), top, Math.sin(w) * b); }));
    }
    return loft(rings, tag);
}
/** 날개 단면: 앞이 둥글고 뒤가 뾰족하다. [앞뒤 0~1, 두께 -1~1] */
export const FOIL = (() => { const up = [], n = 9; for (let i = 0; i <= n; i++) { const c = (1 - Math.cos(i / n * Math.PI)) / 2; up.push([c, 2.6 * (0.2969 * Math.sqrt(c) - 0.126 * c - 0.3516 * c * c + 0.2843 * c ** 3 - 0.1 * c ** 4)]); } return [...up, ...up.slice(1, -1).reverse().map(([c, t]) => [c, -t * 0.7])]; })();
/** 앞전 a에서 뒷전 b까지, 가운데가 bow만큼 처진 날개 단면을 놓는다. n: 두께 방향 */
export function foil(a, b, thick, bow, n) {
    return FOIL.map(([c, t]) => add([0, 1, 2].map(k => mix(a[k], b[k], c)), n, t * thick - bow * 4 * c * (1 - c)));
}
export function plate(outline, z, thick, tag) { // x-y 평면의 윤곽을 z(x, y) 곡면 위에 얇은 판으로 세운다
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
export function box(centre, size, tag, round = 0.3) { // 모서리를 살짝 죽인 상자
    const s = Array.from({ length: 20 }, (_, k) => { const w = k / 20 * Math.PI * 2, c = Math.cos(w), d = Math.sin(w), e = 2 / (2 + 10 * (1 - round)); return [Math.sign(c) * Math.abs(c) ** e, Math.sign(d) * Math.abs(d) ** e]; });
    const ring = (x, k) => s.map(([a, b]) => [centre[0] + x * size[0] / 2, centre[1] + b * size[1] / 2 * k, centre[2] + a * size[2] / 2 * k]);
    return loft([ring(-1, 0.86), ring(-0.9, 1), ring(0.9, 1), ring(1, 0.86)], tag, { flip: true });
}

// ───────── 원본에서 차체 떼어 내기 ─────────
export function readGlb(file) {
    const b = fs.readFileSync(file), length = b.readUInt32LE(12), json = JSON.parse(b.toString('utf8', 20, 20 + length)), bin = b.subarray(28 + length);
    const read = i => { const a = json.accessors[i], v = json.bufferViews[a.bufferView], T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array }[a.componentType], n = a.count * { SCALAR: 1, VEC3: 3 }[a.type]; const at = (v.byteOffset || 0) + (a.byteOffset || 0); return new T(bin.buffer.slice(bin.byteOffset + at, bin.byteOffset + at + n * T.BYTES_PER_ELEMENT)); };
    const prim = json.meshes[0].primitives[0], p = read(prim.attributes.POSITION), i = read(prim.indices), m = empty();
    for (let k = 0; k < p.length; k += 3) m.p.push([p[k], p[k + 1], p[k + 2]]);
    for (let k = 0; k < i.length; k += 3) { m.f.push([i[k], i[k + 1], i[k + 2]]); m.tag.push(0); }
    return m;
}
/** field > 0인 쪽만 남기고, 경계에 걸친 면은 정확히 잘라 낸다. */
export function clip(m, field) {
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
export function tidy(m) {
    const map = new Map(), out = { p: [], f: [], tag: [] };
    m.f.forEach((f, i) => { if (f[0] === f[1] || f[1] === f[2] || f[0] === f[2]) return; out.f.push(f.map(k => { if (!map.has(k)) map.set(k, out.p.push(m.p[k]) - 1); return map.get(k); })); out.tag.push(m.tag[i]); });
    return out;
}
export function dropCrumbs(m, least) {
    const up = m.p.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; };
    for (const [a, b, c] of m.f) { up[root(a)] = root(b); up[root(b)] = root(c); }
    const size = new Map(); for (const f of m.f) { const r = root(f[0]); size.set(r, (size.get(r) || 0) + 1); }
    const keep = m.f.map(f => size.get(root(f[0])) >= least);
    return tidy({ p: m.p, f: m.f.filter((_, i) => keep[i]), tag: m.tag.filter((_, i) => keep[i]) });
}
/** 부피를 지키며 잔물결만 편다 (Taubin). held(점 번호)는 움직이지 않는다. */
export function relax(m, rounds, held) {
    const near = m.p.map(() => new Set());
    for (const [a, b, c] of m.f) { near[a].add(b).add(c); near[b].add(a).add(c); near[c].add(a).add(b); }
    const list = near.map(s => [...s]), still = m.p.map((p, i) => held(p, i));
    for (let r = 0; r < rounds * 2; r++) {
        const k = r % 2 ? -0.53 : 0.5;
        m.p = m.p.map((p, i) => { if (still[i] === true) return p; const s = [0, 0, 0]; for (const j of list[i]) for (let q = 0; q < 3; q++) s[q] += m.p[j][q]; const n = list[i].length; const v = p.map((x, q) => x + (s[q] / n - x) * k); if (still[i] === 'flat') v[2] = 0; return v; });
    }
    return m;
}
export function edgePoints(m) {
    const count = new Map(); for (const f of m.f) for (let k = 0; k < 3; k++) { const a = f[k], b = f[(k + 1) % 3], key = a < b ? a * 1e6 + b : b * 1e6 + a; count.set(key, (count.get(key) || 0) + 1); }
    const s = new Set(); for (const [key, n] of count) if (n === 1) { s.add(Math.floor(key / 1e6)); s.add(key % 1e6); } return s;
}

/** 구멍 둘레에서 가운데로 고리를 좁혀 가며 막을 치고, 비눗막처럼 팽팽하게 편다 */
function fillHole(m, loop, mid) {
    const n = loop.length, far = loop.reduce((s, i) => s + Math.hypot(...sub(m.p[i], mid)), 0) / n, K = n < 8 ? 1 : Math.max(1, Math.min(10, Math.round(far / 0.005)));
    const rings = [loop]; for (let k = 1; k < K; k++) rings.push(loop.map(i => m.p.push(m.p[i].map((v, q) => mix(v, mid[q], k / K))) - 1));
    const c = m.p.push(mid) - 1, face = (...f) => { m.f.push(f); m.tag.push(0); };
    for (let r = 0; r < 120; r++) {
        for (let k = 1; k < K; k++) for (let i = 0; i < n; i++) { const near = [rings[k - 1][i], k + 1 < K ? rings[k + 1][i] : c, rings[k][(i + 1) % n], rings[k][(i + n - 1) % n]].map(j => m.p[j]); m.p[rings[k][i]] = [0, 1, 2].map(q => (near[0][q] + near[1][q] + near[2][q] + near[3][q]) / 4); }
        if (K > 1) m.p[c] = rings[K - 1].reduce((s, i) => add(s, m.p[i], 1 / n), [0, 0, 0]);
    }
    for (let k = 0; k < K; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (k + 1 < K) { face(rings[k][i], rings[k][j], rings[k + 1][i]); face(rings[k][j], rings[k + 1][j], rings[k + 1][i]); } else face(rings[k][i], rings[k][j], c); }
}
/** 잘린 가장자리의 톱니를 가장자리를 따라 편다 */
export function smoothRim(m, rounds = 8) {
    const count = new Map(); for (const f of m.f) for (let k = 0; k < 3; k++) { const a = Math.min(f[k], f[(k + 1) % 3]), b = Math.max(f[k], f[(k + 1) % 3]), key = a * 1e6 + b; count.set(key, (count.get(key) || 0) + 1); }
    const near = new Map(); for (const [key, n] of count) if (n === 1) { const a = Math.floor(key / 1e6), b = key % 1e6; for (const [p, q] of [[a, b], [b, a]]) near.set(p, [...(near.get(p) || []), q]); }
    for (let r = 0; r < rounds * 2; r++) { const k = r % 2 ? -0.53 : 0.5, next = []; for (const [i, list] of near) if (list.length === 2 && m.p[i][2] > 1e-5) next.push([i, m.p[i].map((v, q) => v + ((m.p[list[0]][q] + m.p[list[1]][q]) / 2 - v) * k)]); for (const [i, p] of next) m.p[i] = p; }
}
/** 네모나게 끊긴 코끝을 둥글린다. tip에서 가장 많이, from에서 0 */
export function roundNose(m, tip, from, y, least = 0.35) {
    for (const p of m.p) if (p[0] < from) { const t = clamp((from - p[0]) / (from - tip)), s = Math.max(least, Math.sqrt(1 - (t * 0.97) ** 2.6)); p[1] = y + (p[1] - y) * s; p[2] *= s; }
}
/** 잘라 낸 자리에 남은 구멍을 가운데 점으로 모아 메운다. */
export function capHoles(m, open = () => false) { // open(가운데 점)이 참인 구멍은 그대로 둔다
    const next = new Map(), seen = new Set();
    for (const f of m.f) for (let k = 0; k < 3; k++) seen.add(f[k] * 1e6 + f[(k + 1) % 3]);
    for (const f of m.f) for (let k = 0; k < 3; k++) { const a = f[k], b = f[(k + 1) % 3]; if (!seen.has(b * 1e6 + a)) next.set(b, a); }
    while (next.size) {
        const [start] = next.keys(), loop = [];
        for (let at = start; next.has(at);) { loop.push(at); const to = next.get(at); next.delete(at); at = to; }
        if (loop.length < 3) continue;
        const mid = loop.reduce((s, i) => add(s, m.p[i], 1 / loop.length), [0, 0, 0]);
        if (open(mid, loop.length)) continue;
        fillHole(m, loop, mid);
    }
    return m;
}

export const outside = (lo, hi) => p => Math.max(...[0, 1, 2].map(k => Math.max(lo[k] - p[k], p[k] - hi[k])));
// ───────── 면 줄이기 (이차 오차) ─────────
/** 평평한 곳의 면부터 합쳐 most개까지 줄인다. */
export function simplify(m, most) {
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
// ───────── 법선, 가려짐, 저장 ─────────
/** 각이 진 모서리에서는 점을 나눠 또렷하게, 나머지는 매끈하게 */
export function finish(m, crease) {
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
export function tree(list) {
    const t = list.flatMap(m => m.f.map(f => f.map(k => m.p[k]))), lo = t.map(v => [0, 1, 2].map(k => Math.min(v[0][k], v[1][k], v[2][k]))), hi = t.map(v => [0, 1, 2].map(k => Math.max(v[0][k], v[1][k], v[2][k])));
    const build = ids => {
        const a = [0, 1, 2].map(k => { let m = 1e9; for (const i of ids) m = Math.min(m, lo[i][k]); return m; }), b = [0, 1, 2].map(k => { let m = -1e9; for (const i of ids) m = Math.max(m, hi[i][k]); return m; });
        if (ids.length <= 6) return { a, b, t: ids.map(i => { const [p, q, r] = t[i]; return [p, sub(q, p), sub(r, p)]; }) };
        const s = b.map((v, k) => v - a[k]), k = s.indexOf(Math.max(...s)); ids.sort((x, y) => lo[x][k] + hi[x][k] - lo[y][k] - hi[y][k]);
        const mid = ids.length >> 1; return { a, b, l: build(ids.slice(0, mid)), r: build(ids.slice(mid)) };
    };
    return build(t.map((_, i) => i));
}
// 바로 앞(0.003)의 겹친 면은 무시한다. 눌러 편 자리에 면이 두 겹이라 서로 그늘을 드리워 얼룩이 생긴다
export function blocked(root, o, d, far) {
    const inv = d.map(v => 1 / (v || 1e-9)), stack = [root];
    while (stack.length) {
        const n = stack.pop(); let near = 1e-5, end = far;
        for (let k = 0; k < 3; k++) { const p = (n.a[k] - o[k]) * inv[k], q = (n.b[k] - o[k]) * inv[k]; near = Math.max(near, Math.min(p, q)); end = Math.min(end, Math.max(p, q)); }
        if (near > end) continue;
        if (n.l) { stack.push(n.l, n.r); continue; }
        for (const [p, e, g] of n.t) { const h = cross(d, g), det = dot(e, h); if (Math.abs(det) < 1e-12) continue; const s = sub(o, p), u = dot(s, h) / det; if (u < 0 || u > 1) continue; const q = cross(s, e), v = dot(d, q) / det; if (v < 0 || u + v > 1) continue; const at = dot(g, q) / det; if (at > 0.003 && at < far) return at; }
    }
    return 0;
}

// ───────── 돌출부 깎기 ─────────
/**
 * 차체에서 축 방향으로 삐져나온 가는 것(서스펜션 막대, 안테나, 거울 받침)을 찾아 깎고 자리를 둘레 곡면으로 메운다.
 * axis: 1이면 위에서, 2면 옆에서 본다. from~to: 살필 상자. wide: [가로, 세로] 이보다 가는 것만 깎는다 (0이면 그 방향은 안 본다)
 */
export function shave(m, axis, from, to, wide, { rise = 0.008, grow = 0.012, copy = 0 } = {}) {
    const [u, v] = axis === 2 ? [0, 1] : [0, 2], step = 0.003, margin = Math.max(...wide) + 0.02;
    const lo = [from[u] - margin, from[v] - margin], nu = Math.ceil((to[u] + margin - lo[0]) / step) + 1, nv = Math.ceil((to[v] + margin - lo[1]) / step) + 1;
    const high = new Float32Array(nu * nv).fill(-1);
    for (const f of m.f) {
        const [a, b, c] = f.map(i => m.p[i]), A = [a, b, c].map(p => [(p[u] - lo[0]) / step, (p[v] - lo[1]) / step, p[axis]]);
        if (Math.max(...A.map(q => q[2])) > to[axis]) continue;
        const area = (A[1][0] - A[0][0]) * (A[2][1] - A[0][1]) - (A[2][0] - A[0][0]) * (A[1][1] - A[0][1]); if (Math.abs(area) < 1e-9) continue;
        const i0 = Math.max(0, Math.ceil(Math.min(...A.map(q => q[0])))), i1 = Math.min(nu - 1, Math.floor(Math.max(...A.map(q => q[0])))), j0 = Math.max(0, Math.ceil(Math.min(...A.map(q => q[1])))), j1 = Math.min(nv - 1, Math.floor(Math.max(...A.map(q => q[1]))));
        for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
            const s = ((A[2][1] - A[0][1]) * (i - A[0][0]) - (A[2][0] - A[0][0]) * (j - A[0][1])) / area, t = ((A[1][0] - A[0][0]) * (j - A[0][1]) - (A[1][1] - A[0][1]) * (i - A[0][0])) / area;
            if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue;
            const h = A[0][2] + (A[1][2] - A[0][2]) * s + (A[2][2] - A[0][2]) * t; if (h > high[j * nu + i]) high[j * nu + i] = h;
        }
    }
    const slide = (src, half, along, pick) => { const out = src.slice(); if (half < 1) return out; for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { let best = src[j * nu + i]; for (let k = -half; k <= half; k++) { const x = along ? i : i + k, y = along ? j + k : j; if (x < 0 || y < 0 || x >= nu || y >= nv) continue; best = pick(best, src[y * nu + x]); } out[j * nu + i] = best; } return out; };
    const [hu, hv] = wide.map(w => Math.round(w / 2 / step));
    let base = null; // 방향마다 따로 열어 보고 더 많이 깎이는 쪽을 쓴다
    for (const [h, along] of [[hu, false], [hv, true]]) { if (!h) continue; const o = slide(slide(high, h, along, Math.min), h, along, Math.max); base = base ? base.map((q, i) => Math.min(q, o[i])) : o; }
    let mask = high.map((h, i) => h - base[i] > rise ? 1 : 0);
    mask = slide(slide(mask, Math.round(grow / step), false, Math.max), Math.round(grow / step), true, Math.max);
    const fill = high.slice(); for (let i = 0; i < fill.length; i++) if (mask[i]) fill[i] = Math.max(0, base[i]);
    // copy: 둘레를 잇는 대신 앞(-1)이나 뒤(1)의 높이를 그대로 끌어온다
    if (copy) for (let j = 0; j < nv; j++) { let last = -1; for (let k = 0; k < nu; k++) { const i = j * nu + (copy > 0 ? nu - 1 - k : k); if (!mask[i]) last = high[i]; else fill[i] = last; } }
    else for (let r = 0; r < 500; r++) for (let j = 1; j < nv - 1; j++) for (let i = 1; i < nu - 1; i++) { const k = j * nu + i; if (!mask[k]) continue; let s = 0, n = 0; for (const q of [k - 1, k + 1, k - nu, k + nu]) if (mask[q] || high[q] > -1) { s += fill[q]; n++; } if (n) fill[k] = s / n; }
    const read = (g, p) => { const x = clamp((p[u] - lo[0]) / step, 0, nu - 1.001), y = clamp((p[v] - lo[1]) / step, 0, nv - 1.001), i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, k = j * nu + i; return (g[k] * (1 - a) + g[k + 1] * a) * (1 - b) + (g[k + nu] * (1 - a) + g[k + nu + 1] * a) * b; };
    const away = outside(from, to), GAP = 0.0022;
    const out = clip(m, p => { const o = away(p); if (o > 0) return o; const k = read(mask, p); return Math.max(o, k > 0.5 ? read(fill, p) + GAP - p[axis] : 0.01 * (0.5 - k) + 1e-6); });
    for (const p of out.p) if (away(p) <= 0 && read(mask, p) > 0.5) p[axis] = Math.min(p[axis], read(fill, p) + 0.0004);
    return out;
}
/** 상자 안에서 limit(점)보다 바깥으로 나온 것을 잘라 내고 뿌리를 눌러 편다 */
export function trim(m, axis, from, to, limit) {
    const away = outside(from, to), out = clip(m, p => Math.max(away(p), limit(p) + 0.003 - p[axis]));
    for (const p of out.p) if (away(p) <= 0) p[axis] = Math.min(p[axis], limit(p) + 0.0006);
    return out;
}
/** 상자들을 통째로 지운다 */
export const cut = (m, ...boxes) => boxes.reduce((s, b) => clip(s, typeof b === 'function' ? b : outside(...b)), m);
/** 자리와 재질이 같은 점을 하나로 합친다 */
export function weld(m) {
    const seen = new Map(), out = { p: [], f: [], tag: [] };
    m.f.forEach((f, i) => { const g = f.map(v => { const key = m.p[v].map(q => Math.round(q * 1e5)).join() + '|' + m.tag[i]; if (!seen.has(key)) seen.set(key, out.p.push(m.p[v]) - 1); return seen.get(key); }); if (g[0] !== g[1] && g[1] !== g[2] && g[0] !== g[2]) { out.f.push(g); out.tag.push(m.tag[i]); } });
    return out;
}
/** 재질이 달라도 자리가 같은 점은 하나로 잇는다. 이어진 가장자리는 면을 줄여도 벌어지지 않는다 */
export function sew(m) {
    const seen = new Map(), out = empty();
    m.f.forEach((f, i) => { const g = f.map(v => { const key = m.p[v].map(q => Math.round(q * 1e5)).join(); if (!seen.has(key)) seen.set(key, out.p.push(m.p[v]) - 1); return seen.get(key); }); if (g[0] !== g[1] && g[1] !== g[2] && g[0] !== g[2]) { out.f.push(g); out.tag.push(m.tag[i]); } });
    return out;
}
/** 덩어리마다 부피를 재어 안팎이 뒤집힌 것을 바로잡는다. 뒤집힌 부품은 속이 보이고 그늘도 거꾸로 져서 새까맣다 */
export function outward(m) {
    const up = m.p.map((_, i) => i), root = i => { while (up[i] !== i) i = up[i] = up[up[i]]; return i; }, sum = new Map();
    for (const [a, b, c] of m.f) { up[root(a)] = root(b); up[root(b)] = root(c); }
    for (const [a, b, c] of m.f) { const r = root(a), o = m.p[r], [p, q, s] = [a, b, c].map(k => sub(m.p[k], o)); sum.set(r, (sum.get(r) || 0) + dot(p, cross(q, s))); }
    let turned = 0; const f = m.f.map(t => sum.get(root(t[0])) < 0 ? (turned++, [t[0], t[2], t[1]]) : t);
    console.log('뒤집힌 면', turned, '/', m.f.length);
    return { p: m.p, f, tag: m.tag };
}
