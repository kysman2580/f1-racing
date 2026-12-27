// 해안의 관람 데크 하나: 널을 깐 바닥, 널판을 두른 받침, 계단, 난간, 천막, 바와 탁자, 전구 줄.
// spot(옆으로, 뒤로, 위로) → 월드 좌표. 뒤로 +는 코스에서 멀어지는 쪽이다.

export const DECK = 34, DEEP = 15; // 길이와 깊이
const WARM = [1, 0.7, 0.36], STEEL = 0.55, TENTS = [-11.3, 0, 11.3];
const TABLES = [[-14.6, 0.6], [-5.6, 1.2], [5.7, 0.4], [14.4, 1.4]], BAR = 5.3; // 탁자 자리와, 바가 시작되는 깊이

/** drop: 바닥에서 가장 낮은 땅까지의 깊이 */
export function buildDeck({ wood, cloth, lamp, pool, spot, turn, random, tint, drop, lite }) {
    const box = (a, b, up, long, tall, deep, shade) => { const [x, y, z] = spot(a, b, up); wood.box(x, y, z, deep, tall, long, turn, shade); };
    const plank = (light = 1) => { const v = light * (0.8 + random() * 0.4); return [0.36 * v, 0.25 * v, 0.155 * v]; };
    const L = DECK / 2, D = DEEP / 2;

    // 받침: 어두운 속을 기둥과 가로 널판이 두른다. 널판 사이로 틈이 보인다
    box(0, 0, -drop, DECK - 1, drop - 0.3, DEEP - 1, 0.03);
    const rows = Math.min(lite ? 6 : 14, Math.ceil((drop - 0.4) / 0.62)), tall = (drop - 0.4) / rows;
    for (let k = 0; k < rows; k++) {
        const up = -0.4 - (k + 1) * tall;
        for (const side of [-1, 1]) { box(0, side * (D - 0.3), up, DECK - 0.4, tall * 0.84, 0.16, plank(0.8)); box(side * (L - 0.3), 0, up, 0.16, tall * 0.84, DEEP - 0.4, plank(0.8)); }
    }
    for (let k = 0; k <= 8; k++) box((k / 8 - 0.5) * (DECK - 0.4), -D + 0.12, -drop, 0.4, drop - 0.24, 0.3, plank(0.55));
    // 바닥 널과 앞 테두리
    const boards = lite ? 8 : 12; for (let k = 0; k < boards; k++) box(0, (k + 0.5) / boards * DEEP - D, -0.24, DECK + 0.3, 0.24, DEEP / boards - 0.06, plank(1.25));
    box(0, -D - 0.1, -0.42, DECK + 0.4, 0.46, 0.14, 0.12);
    if (!lite) for (let k = 0; k < 12; k++) lamp(...spot((k + 0.5) / 12 * DECK - L, -D - 0.25, -0.55), 0.9, WARM); // 테두리 밑의 간접등
    // 옆으로 내려가는 계단
    const steps = Math.ceil(drop / 0.55); for (let k = 1; k < steps; k++) box(L + k * 0.8 - 0.3, 3.4, -k * 0.55 - 0.24, 0.86, 0.24, 3.6, plank(1.1));
    for (const b of [1.6, 5.2]) wood.rod(spot(L, b, -0.5), spot(L + steps * 0.8, b, -steps * 0.55 - 0.3), 0.12, 0.18);

    // 난간: 기둥, 손잡이, 쇠줄. 계단 쪽은 비워 둔다
    const rail = (a0, b0, a1, b1, n) => {
        for (let k = 0; k <= n; k++) { const t = k / n, a = a0 + (a1 - a0) * t, b = b0 + (b1 - b0) * t; wood.rod(spot(a, b), spot(a, b, 1.7), 0.06, STEEL); }
        wood.rod(spot(a0, b0, 1.74), spot(a1, b1, 1.74), 0.1, plank(1.5));
        for (const up of lite ? [0.9] : [0.4, 0.8, 1.2]) wood.rod(spot(a0, b0, up), spot(a1, b1, up), 0.025, STEEL);
    };
    rail(-L + 0.1, -D + 0.3, L - 0.1, -D + 0.3, 12); rail(-L + 0.1, -D + 0.3, -L + 0.1, D - 0.2, 5); rail(L - 0.1, -D + 0.3, L - 0.1, 1.4, 3);

    // 천막: 가운데가 솟은 지붕. 한 면을 세 폭으로 나누어 가운데 폭에 색을 넣는다
    const stripe = tint.map(v => 0.12 + v * 0.55), W = 5, B = 2.4;
    for (const mid of TENTS) {
        const corners = [[-W, -W], [W, -W], [W, W], [-W, W]].map(([a, b]) => [mid + a, B + b]);
        corners.forEach(([a, b], k) => {
            const [a1, b1] = corners[(k + 1) % 4];
            wood.rod(spot(a, b), spot(a, b, 6.4), 0.13, 0.75); wood.rod(spot(a, b, 6.3), spot(a1, b1, 6.3), 0.08, 0.6);
            box(a, b, 0, 0.7, 0.12, 0.7, 0.3); // 기둥 받침
            for (let q = 0; q < 3; q++) {
                const shade = q === 1 ? stripe : [0.86, 0.85, 0.82], edge = t => [a + (a1 - a) * t, b + (b1 - b) * t], [p0, p1] = [edge(q / 3), edge((q + 1) / 3)], rim = [p0, p1].map(p => cloth.point(...spot(...p, 6.4), 0, 0, shade)), hem = [p0, p1].map(p => cloth.point(...spot(...p, 5.5), 0, 0, shade));
                const waist = [p0, p1].map(([x, z]) => cloth.point(...spot(mid + (x - mid) * 0.35, B + (z - B) * 0.35, 8.1), 0, 0, shade)), top = cloth.point(...spot(mid, B, 10.4), 0, 0, shade);
                cloth.quad(hem[0], hem[1], rim[0], rim[1]); cloth.quad(rim[0], rim[1], waist[0], waist[1]); cloth.i.push(waist[0], waist[1], top);
            }
        });
        const [x, y, z] = spot(mid, B); pool(x, y + 1, z, 9, WARM, 0.95); lamp(...spot(mid, B, 5.6), 6, WARM);
        // 바: 천막 색을 두른 카운터와, 병이 늘어선 선반
        box(mid, BAR + 0.5, 0, 7, 1.75, 0.9, stripe.map(v => v * 0.5)); box(mid, BAR + 0.4, 1.75, 7.4, 0.14, 1.3, plank(1.7));
        box(mid, D - 0.35, 0, 7, 3.6, 0.3, plank(0.7));
        for (const up of [1.9, 2.8]) { box(mid, D - 0.65, up, 6.6, 0.08, 0.5, plank(1.5)); if (!lite) for (let k = 0; k < 9; k++) { const v = 0.12 + random() * 0.3; box(mid - 3 + k * 0.74, D - 0.65, up + 0.08, 0.15, 0.4 + random() * 0.25, 0.15, [[v, v * 1.6, v * 0.7], [v * 2.2, v, v * 0.4], [v * 1.6, v * 1.7, v * 1.8]][Math.floor(random() * 3)]); } }
    }
    for (const [a, b] of TABLES) { box(a, b, 0, 0.8, 0.08, 0.8, 0.12); box(a, b, 0, 0.12, 1.6, 0.12, 0.3); box(a, b, 1.6, 1.25, 0.1, 1.25, plank(1.7)); for (const e of [-0.3, 0.25]) box(a + e, b + e * 0.8, 1.7, 0.13, 0.28, 0.13, [0.6, 0.45, 0.2]); }

    // 천막 앞에 늘어진 전구 줄. 양 끝과 천막 사이의 기둥이 받친다
    const front = -D + 0.8, bulb = k => { const t = k / 27; return spot((t - 0.5) * (DECK - 1), front, 7.2 - Math.sin(t * 3 % 1 * Math.PI) * 1.3); };
    for (let k = 0; k <= 27; k++) { lamp(...bulb(k), 1.5, k % 2 ? WARM : tint); if (k) wood.rod(bulb(k - 1), bulb(k), 0.03, 0.08); if (k % 9 === 0) wood.rod(spot((k / 27 - 0.5) * (DECK - 1), front), bulb(k), 0.08, 0.3); }

    // 사람들은 난간 쪽에 몰리고, 탁자와 바는 비켜 선다
    const people = [];
    for (let i = 0; i < (lite ? 26 : 60); i++) { const a = (random() - 0.5) * (DECK - 2), b = -D + 1 + random() ** 1.7 * (BAR - 1.4 + D - 1); if (TABLES.every(([x, z]) => Math.hypot(a - x, b - z) > 1.1)) people.push([...spot(a, b, 0.05), 1.6]); }
    return people;
}
