// 차체를 원본 없이 단면 곡선으로 새로 그리는 도구. 자리마다의 높이와 폭만 적으면 그 사이를 매끈하게 잇는다.
import { TAG, clip, loft, outward } from './car-kit.mjs';

/** 표 [[x, y], …]를 출렁이지 않고 잇는다 (단조 3차 곡선) */
export function smoothTable(rows) {
    const n = rows.length, d = [], m = [];
    for (let i = 0; i < n - 1; i++) d.push((rows[i + 1][1] - rows[i][1]) / (rows[i + 1][0] - rows[i][0]));
    for (let i = 0; i < n; i++) m.push(i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i]));
    return x => {
        let i = 0; while (i < n - 2 && x > rows[i + 1][0]) i++;
        const h = rows[i + 1][0] - rows[i][0], t = Math.max(0, Math.min(1, (x - rows[i][0]) / h)), u = 1 - t;
        return (1 + 2 * t) * u * u * rows[i][1] + t * u * u * h * m[i] + t * t * (3 - 2 * t) * rows[i + 1][1] - t * t * u * h * m[i + 1];
    };
}
/** 단면: 가운데 (y, z)에서 위로 top, 아래로 bottom, 옆으로 wide. et·eb는 모서리의 각진 정도(2는 타원, 클수록 네모) */
export function section({ x, y, z = 0, top, bottom, wide, inner = wide, et = 2.4, eb = 3 }, sides = 96) {
    return Array.from({ length: sides }, (_, k) => {
        const a = k / sides * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), e = 2 / (s > 0 ? et : eb), p = (v, q) => Math.sign(v) * Math.abs(v) ** q;
        return [x, y + p(s, e) * (s > 0 ? top - y : y - bottom), z + p(c, e) * (c > 0 ? wide : inner)];
    });
}
/**
 * 앞에서 뒤로 단면을 이어 붙인 덩어리. rows: [x, 윗면 높이, 아랫면 높이, 반폭, 가장 넓은 높이, et, eb]
 * 옆으로 비켜난 덩어리는 [.., 안쪽 z]를 하나 더 적는다. round: 앞뒤 끝을 둥글리는 길이
 */
export function hull(rows, { stations = 150, sides = 96, round = [0.02, 0.02], tag = TAG.paint, smooth = 10 } = {}) {
    const from = rows[0][0], to = rows.at(-1)[0], T = [1, 2, 3, 4, 5, 6, 7].map(c => rows[0][c] === undefined ? null : smoothTable(rows.map(r => [r[0], r[c]])));
    const xs = []; for (let k = 0; k <= stations; k++) { const t = k / stations; xs.push(from + (to - from) * t); }
    let V = xs.map(x => T.map(f => f && f(x)));
    for (let r = 0; r < smooth; r++) V = V.map((v, i) => i < 2 || i > V.length - 3 ? v : v.map((q, c) => q === null ? null : q * 0.5 + (V[i - 1][c] + V[i + 1][c]) * 0.25));
    const rings = [], ring = (x, v, s) => { const [top, bottom, out, y, et = 2.4, eb = 3, inner] = v, z = inner == null ? 0 : (out + inner) / 2, half = inner == null ? out : (out - inner) / 2; return section({ x, y, z, top: y + (top - y) * s, bottom: y - (y - bottom) * s, wide: half * s, et: et ?? 2.4, eb: eb ?? 3 }, sides); };
    const cap = [0.02, 0.18, 0.36, 0.53, 0.68, 0.8, 0.9, 0.97];
    if (round[0]) for (const s of cap) rings.push(ring(from - round[0] * Math.sqrt(1 - s * s), V[0], s));
    V.forEach((v, i) => rings.push(ring(xs[i], v, 1)));
    if (round[1]) for (const s of [...cap].reverse()) rings.push(ring(to + round[1] * Math.sqrt(1 - s * s), V.at(-1), s));
    return loft(rings, tag, { flip: true });
}
/** 곡면에 구멍을 뚫고 테두리를 말아 넣은 뒤 안벽과 바닥을 댄다. keep(점) > 0인 쪽을 남긴다. steps: [안쪽으로, 위로, 재질] */
export function well(m, keep, floor, steps = [[0.001, 0.0035, 0], [0.0045, 0.0045, 0], [0.008, 0.002, 0], [0.009, -0.006, 0]]) {
    const out = clip(m, keep), used = new Set(), next = new Map();
    for (const f of out.f) for (let k = 0; k < 3; k++) used.add(f[k] * 1e6 + f[(k + 1) % 3]);
    for (const f of out.f) for (let k = 0; k < 3; k++) { const a = f[k], b = f[(k + 1) % 3]; if (!used.has(b * 1e6 + a)) next.set(a, b); }
    let loop = [];
    while (next.size) { const list = [], [start] = next.keys(); for (let at = start; next.has(at);) { list.push(at); const to = next.get(at); next.delete(at); at = to; } if (list.length > loop.length) loop = list; }
    const n = loop.length, mid = [0, 2].map(k => loop.reduce((s, i) => s + out.p[i][k], 0) / n), face = (tag, ...f) => { out.f.push(f); out.tag.push(tag); };
    const rim = loop.map(i => [...out.p[i]]), way = rim.map((p, i) => { const a = rim[(i + n - 2) % n], b = rim[(i + 2) % n], t = [b[0] - a[0], b[2] - a[2]], l = Math.hypot(...t) || 1, q = [-t[1] / l, t[0] / l]; return q[0] * (mid[0] - p[0]) + q[1] * (mid[1] - p[2]) < 0 ? [-q[0], -q[1]] : q; });
    let last = loop;
    const wall = [...steps, [0.0095, -0.012, TAG.dark], [0.0095, null, TAG.dark]];
    for (const [far, up, tag] of wall) {
        const row = rim.map((p, i) => out.p.push([p[0] + way[i][0] * far, up === null ? floor : p[1] + up, p[2] + way[i][1] * far]) - 1);
        for (let i = 0; i < n; i++) { const j = (i + 1) % n; face(tag, last[j], last[i], row[i]); face(tag, last[j], row[i], row[j]); }
        last = row;
    }
    const c = out.p.push([mid[0], floor, mid[1]]) - 1; for (let i = 0; i < n; i++) face(TAG.dark, last[(i + 1) % n], last[i], c);
    return out;
}
/** 덩어리의 앞면을 입구로 만든다: 테두리를 말아 넣고 안쪽 깊이(deep)까지 좁아지는 어두운 통로. face: section의 값, thick: 테두리 두께 */
export function mouth(face, deep, thick = 0.007, tag = TAG.paint, sides = 96) {
    const at = (x, s) => section({ ...face, x, top: face.top - s, bottom: face.bottom + s, wide: face.wide - s, inner: (face.inner ?? face.wide) - s }, sides);
    const lip = [0, 0.25, 0.5, 0.75, 1].map(t => at(face.x - thick * 0.6 * Math.sin(t * Math.PI), thick * t));
    const m = loft([...lip].reverse(), tag, { caps: false, flip: true }), hole = loft([at(face.x + deep, thick + deep * 0.12), at(face.x + 0.004, thick), at(face.x, thick)], TAG.dark, { caps: false, flip: true });
    const n = hole.p.length, c = [face.x + deep, (face.top + face.bottom) / 2, face.z ?? 0]; hole.p.push(c); for (let k = 0; k < sides; k++) { hole.f.push([n, k, (k + 1) % sides]); hole.tag.push(TAG.dark); }
    return [m, hole];
}
/** 앞면의 막음을 떼어 입구를 낸다 */
export const open = m => { const at = Math.min(...m.p.map(p => p[0])) + 1e-6, keep = m.f.map(f => !f.every(k => m.p[k][0] < at)); return { p: m.p, f: m.f.filter((_, i) => keep[i]), tag: m.tag.filter((_, i) => keep[i]) }; };
/** 바닥판. rows: [x, 반폭] */
export function floorPlate(rows, low, high, tag = TAG.carbon) {
    const w = smoothTable(rows), rings = [], from = rows[0][0], to = rows.at(-1)[0], r = (high - low) / 2;
    for (let k = 0; k <= 70; k++) { const x = from + (to - from) * k / 70, z = w(x); rings.push([[x, high, 0], [x, high, -z * 0.5], [x, high, -z + r], [x, high - r * 0.6, -z], [x, low + r * 0.4, -z], [x, low, -z + r], [x, low, 0], [x, low, z - r], [x, low + r * 0.4, z], [x, high - r * 0.6, z], [x, high, z - r], [x, high, z * 0.5]].reverse()); }
    return loft(rings, tag, { flip: true });
}
/** 바퀴 위를 감싸는 덮개. from·to: 앞에서 뒤로 훑는 각도(뒤가 0, 위가 π/2), flare: 앞뒤 끝이 바퀴에서 벌어지는 만큼 */
export function fender(w, { from, to, inner, outer, flare = [0, 0], tag = TAG.paint, steps = 64, sides = 40 }) {
    const rings = [], mid = (inner + outer) / 2, half = (outer - inner) / 2;
    for (let k = 0; k <= steps; k++) {
        const t = k / steps, a = from + (to - from) * t, end = Math.min(1, Math.sin(Math.PI * Math.min(1, Math.max(0, t))) ** 0.35 + 0.02), r = w.r + 0.024 + flare[0] * (1 - t) ** 3 + flare[1] * t ** 3, thick = 0.0125 * end + 0.0015, wide = half * (0.55 + 0.45 * end);
        rings.push(Array.from({ length: sides }, (_, j) => {
            const b = j / sides * Math.PI * 2, c = Math.cos(b), s = Math.sin(b), z = Math.sign(c) * Math.abs(c) ** 0.45 * wide, lift = Math.sign(s) * Math.abs(s) ** 0.7 * thick - 0.012 * (z / half) ** 4; // 양옆이 살짝 말려 내려온다
            return [w.x + Math.cos(a) * (r + lift), w.y + Math.sin(a) * (r + lift), mid + z];
        }));
    }
    return outward(loft(rings, tag), false);
}
