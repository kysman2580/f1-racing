// 다듬은 생울타리: 잎이 빽빽한 몸통에, 모서리와 옆면을 따라 잎이 삐져나온 띠를 둘러 윤곽이 매끈하지 않게 한다.
// 그림의 아래 3/4은 빈틈없는 잎, 위 1/4은 띠에 쓰는 성긴 가지다. 둘 다 가로로 이어진다.
const DENSE = 0.74, FRINGE = 0.77, REPEAT = 5.2;
// 몸통의 단면 [옆, 위]와 그 자리의 밝기, 그림의 세로 자리. 아래와 안쪽일수록 그늘진다
const BODY = [[-1.02, -0.6, 0.3, 0], [-1.08, 0.7, 0.55, 0.3], [-1.02, 1.8, 0.95, 0.56], [-0.72, 2.2, 1.35, 0.68], [0, 2.27, 1.5, 0.5], [0.72, 2.2, 1.35, 0.68], [1.02, 1.8, 0.95, 0.56], [1.08, 0.7, 0.55, 0.3], [1.02, -0.6, 0.3, 0]];
// 잎 띠 [옆, 위, 뻗는 쪽(옆, 위), 길이, 밝기]
const TUFTS = [[-0.95, 0.5, -0.75, 0.65, 0.5, 0.75], [-0.95, 1.2, -0.7, 0.7, 0.5, 0.95], [-0.86, 1.8, -0.6, 0.8, 0.55, 1.25], [-0.5, 2.1, -0.25, 0.97, 0.46, 1.6], [0.1, 2.15, 0.12, 0.99, 0.42, 1.7], [0.5, 2.1, 0.25, 0.97, 0.46, 1.6], [0.86, 1.8, 0.6, 0.8, 0.55, 1.25], [0.95, 1.2, 0.7, 0.7, 0.5, 0.95], [0.95, 0.5, 0.75, 0.65, 0.5, 0.75]];

/** row: 가운데 줄의 점 { x, z, 옆을 보는 ox, oz } */
export function growHedge(pile, row, ground, high, random, lite) {
    const last = row.length - 1, tufts = lite ? TUFTS.filter((_, k) => k % 2 === 0) : TUFTS; let u = random(), body = null, fringe = null;
    row.forEach((p, r) => {
        if (r) u += Math.hypot(p.x - row[r - 1].x, p.z - row[r - 1].z) / REPEAT;
        const base = ground(p.x, p.z), end = r && r < last ? 1 : 0.86, wave = 1 + 0.03 * Math.sin(r * 1.7) + (random() - 0.5) * 0.05, tone = 0.86 + random() * 0.28;
        const at = (o, up, v, shade, shift = 0) => pile.point(p.x + p.ox * o * end, base + up * (up > 0 ? high * wave * (0.4 + 0.6 * end) : 1), p.z + p.oz * o * end, u + shift, v, [shade * tone, shade * tone, shade * tone * 0.92]);
        const ring = BODY.map(([o, up, shade, v]) => at(o + (random() - 0.5) * 0.1, up, v * DENSE / 0.7, shade));
        const tips = tufts.map(([o, up, side, rise, long, shade], k) => { const l = long * (0.75 + random() * 0.5); return [at(o, up, FRINGE, shade * 0.7, k * 0.37), at(o + side * l, up + rise * l / high, 0.995, shade, k * 0.37)]; });
        if (body) { for (let k = 0; k < BODY.length - 1; k++) pile.quad(body[k], body[k + 1], ring[k], ring[k + 1]); tips.forEach((t, k) => pile.quad(...fringe[k], ...t)); }
        // 양 끝을 막는다
        if (!r || r === last) { const cap = BODY.map(([o, up, shade, v]) => at(o, up, v * DENSE / 0.7, shade * 0.85, o / REPEAT)); for (let k = 1; k < cap.length - 1; k++) pile.i.push(cap[0], cap[k], cap[k + 1]); }
        body = ring; fringe = tips;
    });
}

export function drawHedge(g, w, h) {
    let seed = 71; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647, floor = h * (1 - DENSE - 0.005), unit = w / 1024;
    /** 잎 하나. 가장자리를 넘으면 반대쪽에도 그려 이어지게 한다 */
    const leaf = (x, y, long, turn, v, warm) => {
        const V = v * 1.2, paint = `rgb(${(66 + 26 * warm) * V},${88 * V},${(38 - 8 * warm) * V})`, wide = long * 0.3;
        for (const over of x < long ? [0, w] : x > w - long ? [0, -w] : [0]) {
            g.save(); g.translate(x + over, y); g.rotate(turn); g.fillStyle = paint; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(long * 0.45, -wide * 1.5, long, 0); g.quadraticCurveTo(long * 0.45, wide * 1.5, 0, 0); g.fill();
            g.strokeStyle = `rgba(190,205,130,${0.22 * v})`; g.lineWidth = Math.max(0.6, 1.3 * unit); g.beginPath(); g.moveTo(long * 0.08, 0); g.lineTo(long * 0.9, 0); g.stroke(); g.restore();
        }
    };
    g.clearRect(0, 0, w, h); g.fillStyle = '#12180b'; g.fillRect(0, floor, w, h - floor);
    // 안쪽의 어두운 잎부터 바깥의 밝은 잎까지 겹쳐 쌓는다
    g.save(); g.beginPath(); g.rect(0, floor, w, h - floor); g.clip();
    for (const [count, v] of [[1500, 0.38], [1500, 0.62], [1300, 0.92], [420, 1.3]]) for (let i = 0; i < count; i++) leaf(r() * w, floor + r() * (h - floor), (17 + r() * 13) * unit, r() * 6.283, v * (0.8 + r() * 0.4), r() * r());
    g.restore();
    // 띠: 아래는 빽빽하고 위로 갈수록 성기다. 키가 저마다 다르다
    const foot = h * (1 - FRINGE), room = foot * 0.97;
    for (let i = 0; i < 150; i++) {
        const x = i / 150 * w + r() * 8 * unit, tall = room * (0.3 + 0.62 * r() * (0.6 + 0.4 * Math.sin(i * 0.6))), lean = (r() - 0.5) * 0.7;
        for (let y = 0; y < tall; y += 8 * unit) { const t = y / room; leaf((x + lean * y + w) % w, foot - y, (15 + r() * 10) * unit * (1 - t * 0.3), -Math.PI / 2 + (r() - 0.5) * 2.3, (0.6 + 0.6 * t) * (0.8 + r() * 0.4), r() * r()); }
    }
}
