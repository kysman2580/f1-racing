// 비스듬한 판을 계단식 관중석으로 바꾸는 계산. 화면과 상관없는 부분이라 테스트에서도 그대로 쓴다.

export const RISE = 1.08, SEAT = 1.3, SECTION = 26, AISLE = 2; // 단의 높이, 좌석 하나의 폭, 통로까지의 좌석 수, 그 가운데 통로의 폭(좌석 수)
const NEAR = 1e-3;

/** 꼭짓점을 나눠 쓰는 면끼리 묶어, 묶음마다 가장 낮은 높이를 돌려준다. 관중석마다 맨 아랫단이 바닥에서 시작하게 한다 */
function bases(triangles) {
    const parent = triangles.map((_, i) => i), find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; }, seen = new Map(), low = new Map();
    triangles.forEach((t, i) => t.forEach(p => { const key = p.map(v => Math.round(v * 5)).join(); if (seen.has(key)) parent[find(i)] = find(seen.get(key)); else seen.set(key, i); }));
    triangles.forEach((t, i) => low.set(find(i), Math.min(low.get(find(i)) ?? Infinity, ...t.map(p => p[1]))));
    return triangles.map((_, i) => low.get(find(i)));
}

/** 다각형에서 높이 y의 한쪽만 남긴다. keep: 1이면 위, -1이면 아래 */
function cut(shape, y, keep) {
    const out = [];
    shape.forEach((a, i) => {
        const b = shape[(i + 1) % shape.length], da = (a[1] - y) * keep, db = (b[1] - y) * keep;
        if (da >= 0) out.push(a);
        if (da * db < 0) { const t = da / (da - db); out.push(a.map((v, k) => v + (b[k] - v) * t)); }
    });
    return out;
}

/**
 * triangles: [[[x, y, z] × 3]] 비스듬한 면들.
 * 돌려주는 값: faces [{ points, normal, along, up, front, row }] 디딤판과 앞면, places [[x, y, z]] 통로를 뺀 좌석 자리 (앞면의 바로 앞, 아랫단의 바닥 높이)
 */
export function stepsOf(triangles) {
    const faces = [], places = [], known = new Set();
    triangles = triangles.filter(t => { const key = t.map(p => p.map(v => Math.round(v * 20)).join()).sort().join('|'); return !known.has(key) && known.add(key); }); // 앞뒤로 겹친 면은 한 번만
    const base = bases(triangles);
    triangles.forEach((t, i) => {
        const [a, b, c] = t, e = b.map((v, k) => v - a[k]), f = c.map((v, k) => v - a[k]);
        let n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
        if (n[1] < 0) n = n.map(v => -v);
        const flat = Math.hypot(n[0], n[2]); if (flat < NEAR) return;
        const down = [n[0] / flat, 0, n[2] / flat], along = p => p[0] * down[2] - p[2] * down[0]; // 내려가는 쪽, 좌석이 이어지는 쪽의 좌표
        const low = Math.min(a[1], b[1], c[1]), high = Math.max(a[1], b[1], c[1]);
        for (let row = Math.floor((low - base[i]) / RISE + NEAR); base[i] + row * RISE < high - NEAR; row++) {
            const y = base[i] + row * RISE, band = cut(cut(t, y, 1), y + RISE, -1);
            if (band.length < 3) continue;
            faces.push({ points: band.map(p => [p[0], y + RISE, p[2]]), normal: [0, 1, 0], along: band.map(along), up: band.map(p => (p[1] - y) / RISE), front: false, row });
            const edge = band.filter(p => Math.abs(p[1] - y) < 0.01).sort((p, q) => along(p) - along(q)); if (edge.length < 2) continue;
            const l = edge[0], r = edge[edge.length - 1], from = along(l), to = along(r); if (to - from < 0.02) continue;
            faces.push({ points: [[l[0], y, l[2]], [r[0], y, r[2]], [r[0], y + RISE, r[2]], [l[0], y + RISE, l[2]]], normal: down, along: [from, to, to, from], up: [0, 0, 1, 1], front: true, row });
            for (let seat = Math.ceil(from / SEAT - 0.5); (seat + 0.5) * SEAT < to; seat++) {
                if (((seat % SECTION) + SECTION) % SECTION >= SECTION - AISLE || row === 0) continue; // 맨 아랫단의 앞은 난간이다
                const k = ((seat + 0.5) * SEAT - from) / (to - from);
                places.push([l[0] + (r[0] - l[0]) * k + down[0] * 0.55, y, l[2] + (r[2] - l[2]) * k + down[2] * 0.55]);
            }
        }
    });
    return { faces, places };
}

/** 좌석을 얼마나 채울지: 무리 지어 앉아, 꽉 찬 곳과 드문드문한 곳이 생긴다 */
export function fill(places, share, random) {
    const wave = ([x, , z]) => 0.5 + 0.28 * Math.sin(x * 0.11 + Math.sin(z * 0.07) * 2) + 0.22 * Math.sin(z * 0.13 - x * 0.05);
    return places.filter(p => random() < Math.min(0.97, share * (0.66 + 0.68 * wave(p))));
}
