/** 풀밭 지도에서 풀포기의 자리를 뽑는다: [{ s, x, y, z, size, tone }] */
export function sowVerge(line, map, step, { share = 1, random }) {
    const tufts = [], p = {}, n = map.length / 2;
    for (let i = 0; i < n; i++) for (const k of [0, 1]) {
        const a = map[i * 2 + k], b = map[(i + 1) % n * 2 + k];
        // 폭이나 높이가 갑자기 바뀌는 곳은 샛길 어귀다
        if (!a || !b || Math.abs(a[0] - b[0]) > 25 || Math.abs(a[1] - b[1]) > 50 || Math.abs(a[2] - b[2]) > 12) continue;
        const side = k ? 1 : -1, put = (t, u, size) => {
            const [from, to, y0, y1, y2] = a.map((v, q) => (v + (b[q] - v) * t) / 10), d = from + (to - from) * u, s = (i + t) * step;
            line.sample(s, side * d, p);
            tufts.push({ s, x: p.x, y: (u < 0.5 ? y0 + (y1 - y0) * u * 2 : y1 + (y2 - y1) * (u * 2 - 1)) - 0.03, z: p.z, size, tone: random() });
        };
        const wide = (a[1] - a[0]) / 10, many = q => { const v = q * share; return Math.floor(v) + (random() < v % 1 ? 1 : 0); };
        for (let q = many(9); q--;) put(random(), Math.min(1, random() ** 2 * 1.6 / wide), 0.24 + random() * 0.24);          // 노면 가장자리
        for (let q = many(Math.min(30, wide * 2.2)); q--;) put(random(), random(), 0.24 + random() ** 3 * 0.5);                 // 풀밭
        for (let q = many(9); q--;) put(random(), Math.max(0, 1 - random() ** 1.5 * 1.7 / wide), 0.5 + random() ** 2 * 0.9);      // 가드레일 밑
    }
    return tufts;
}
