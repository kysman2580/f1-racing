/** 관중 한 사람을 캔버스에 그린다. 화면에는 작게 나오지만 피트월과 난간 옆은 바로 앞을 지나간다. */
const SHIRTS = ['#a3262a', '#d9d8d2', '#28477f', '#b98a2e', '#3b6148', '#23252b', '#a8542c', '#66707c', '#8fa3b5', '#46393a'];
const TROUSERS = ['#2b3444', '#1d1f24', '#6d6450', '#3d4a5e', '#4a4038'];
const SKINS = ['#d9a583', '#b57d58', '#7c5137', '#e2b595', '#96643f'];
const HAIR = ['#1b1512', '#2e2018', '#5a3f28', '#8a6a42', '#77736e'];
const LENSES = ['#15181d', '#2a1d16', '#1b2a3a'];

/** 색을 밝게(+) 또는 어둡게(-) */
export function tone(hex, amount) {
    const n = parseInt(hex.slice(1), 16), f = 1 + amount;
    return `rgb(${[n >> 16, n >> 8 & 255, n & 255].map(v => Math.min(255, v * f) | 0)})`;
}

/** 생김새와 옷. 자세와 상관없이 정해, 같은 사람이 팔을 들어도 옷이 바뀌지 않는다 */
export function looksOf(seed) {
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647, pick = list => list[random() * list.length | 0], chance = p => random() < p;
    for (let i = 0; i < 3; i++) random();
    const skin = pick(SKINS), shirt = pick(SHIRTS), long = chance(0.4), top = ['tee', 'tee', 'polo', 'hoodie', 'jacket', 'jacket'][random() * 6 | 0];
    let inner = pick(SHIRTS); if (inner === shirt) inner = shirt === '#d9d8d2' ? '#23252b' : '#d9d8d2';
    return {
        skin, shirt, inner, top, long, trousers: pick(TROUSERS), hair: pick(HAIR), build: 0.88 + random() * 0.24, lens: pick(LENSES),
        cap: chance(0.42), glasses: chance(0.3), ears: chance(0.16), beard: !long && chance(0.4), shorts: top !== 'jacket' && chance(0.3),
        sleeves: top === 'hoodie' || top === 'jacket', stripe: chance(0.5), folded: chance(0.35), bag: chance(0.22), lean: (random() - 0.5) * 5, capColour: chance(0.5) ? shirt : '#23252b', canopy: pick(SHIRTS), random
    };
}

/**
 * x: 가운데, y: 칸 위쪽 (칸은 128x256, 발은 252). 빛은 왼쪽 위에서 온다.
 * pose: 'rest' 쉬는 자세, 'cheer' 두 팔을 든 자세, 'phone' 휴대폰으로 찍는 자세
 */
export function drawPerson(g, x, y, pose, seed, umbrella) {
    const L = looksOf(seed), { skin, shirt, build, random } = L, w = 22.5 * build, hips = L.lean;
    g.save(); g.translate(x, y); g.lineCap = g.lineJoin = 'round';
    const across = (x0, x1, colour, lit = 0.2, dark = -0.46) => { const f = g.createLinearGradient(x0, 0, x1, 0); f.addColorStop(0, tone(colour, lit * 0.4)); f.addColorStop(0.28, tone(colour, lit)); f.addColorStop(0.62, tone(colour, -0.1)); f.addColorStop(1, tone(colour, dark)); return f; };
    const shape = (colour, ...points) => { g.fillStyle = colour; g.beginPath(); g.moveTo(...points[0]); for (const p of points.slice(1)) p.length === 2 ? g.lineTo(...p) : p.length === 4 ? g.quadraticCurveTo(...p) : g.bezierCurveTo(...p); g.closePath(); g.fill(); };
    const line = (colour, width, ...points) => { g.strokeStyle = colour; g.lineWidth = width; g.beginPath(); g.moveTo(...points[0]); for (const p of points.slice(1)) p.length === 2 ? g.lineTo(...p) : g.quadraticCurveTo(...p); g.stroke(); };
    const oval = (colour, cx, cy, rx, ry, from = 0, to = 7) => { g.fillStyle = colour; g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, from, to); g.fill(); };
    /** 끝으로 갈수록 가늘어지는 팔다리. 마디마다 좌우로 빛이 지나간다 */
    const limb = (a, b, ra, rb, colour, dim = 0) => {
        const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, nx = -dy / d, ny = dx / d, side = nx < 0 ? 1 : -1;
        const f = g.createLinearGradient(a[0] + nx * ra * side, a[1] + ny * ra * side, a[0] - nx * ra * side, a[1] - ny * ra * side);
        f.addColorStop(0, tone(colour, -0.14 + dim)); f.addColorStop(0.3, tone(colour, 0.2 + dim)); f.addColorStop(1, tone(colour, -0.48 + dim));
        g.fillStyle = f; g.beginPath(); const at = Math.atan2(ny, nx);
        g.arc(a[0], a[1], ra, at, at + Math.PI); g.arc(b[0], b[1], rb, at + Math.PI, at + Math.PI * 2); g.closePath(); g.fill();
    };

    // 다리: 한쪽에 무게를 싣고 선다
    for (const side of [1, -1]) {
        const hip = [side * 7.6 * build + hips * 0.5, 158], knee = [side * 9.2 * build + hips * 0.2, 203], foot = [side * 10.5 * build - hips * 0.3, 242], dim = side > 0 ? -0.14 : 0;
        if (L.shorts) { limb(knee, foot, 6 * build, 4.4, skin, dim); limb([foot[0], 236], foot, 4.9, 4.9, '#d9d8d2', dim); limb(hip, [knee[0], 200], 10 * build, 9.4 * build, L.trousers, dim); }
        else { limb(knee, foot, 7.4 * build, 6.2 * build, L.trousers, dim); limb(hip, knee, 10 * build, 7.6 * build, L.trousers, dim); line('rgba(0,0,0,0.22)', 1.3, [knee[0] - 5, 201], [knee[0], 205, knee[0] + 5, 202]); }
        const toe = foot[0] + side * 2.5;
        oval(side > 0 ? '#1b1c20' : '#2b2d33', toe, 247, 8, 5); g.fillStyle = '#c9c7c0'; g.fillRect(toe - 7, 249.6, 14, 1.8);
    }

    const arm = L.sleeves ? shirt : skin;
    const drawArm = side => {
        const shoulder = [side * (w - 5.5), 93], dim = side > 0 ? -0.16 : 0;
        let elbow, hand;
        if (pose === 'cheer') { elbow = [side * (w + 9), 68 - random() * 6]; hand = [side * (w + 3 + random() * 9), 31 + random() * 8]; }
        else if (pose === 'phone') { elbow = [side * (w + 1), 117]; hand = [side * 8.5, 75]; }
        else if (L.folded) { elbow = [side * (w + 2), 125]; hand = [-side * 10, 119 + side * 3]; }
        else { elbow = [side * (w + 3.5), 125]; hand = [side * (w + 1), 158]; }
        const wrist = [elbow[0] + (hand[0] - elbow[0]) * 0.88, elbow[1] + (hand[1] - elbow[1]) * 0.88];
        limb(elbow, wrist, 5 * build, L.sleeves ? 4.4 : 3.3, arm, dim);
        if (L.sleeves) limb(wrist, wrist, 4.6, 4.6, shirt, dim - 0.2);
        oval(tone(skin, side < 0 ? 0.06 : -0.16), hand[0], hand[1], 4.1, 5.2);
        if (pose === 'cheer') for (let f = -1.5; f < 2; f++) line(tone(skin, side < 0 ? 0.02 : -0.2), 1.9, [hand[0] + f * 1.8, hand[1] - 2], [hand[0] + f * 2.5, hand[1] - 8.5 + Math.abs(f)]);
        if (L.sleeves) limb(shoulder, elbow, 7.4 * build, 5.4 * build, shirt, dim);
        else { limb(shoulder, elbow, 6 * build, 4.9 * build, skin, dim); limb(shoulder, [shoulder[0] + (elbow[0] - shoulder[0]) * 0.62, shoulder[1] + (elbow[1] - shoulder[1]) * 0.62], 7.6 * build, 7.4 * build, shirt, dim); }
    };
    if (pose === 'cheer') { drawArm(1); drawArm(-1); }

    // 목은 몸통보다 먼저: 옷깃이 목을 덮는다. 긴 머리는 목 뒤로 내려온다
    if (L.long) shape(across(-15, 15, L.hair, 0.12, -0.4), [-12.5, 54], [-15, 72, -14, 90], [-6, 94], [6, 94], [14, 90], [15, 72, 12.5, 54]);
    shape(across(-6, 6, skin, -0.2, -0.55), [-5.4, 68], [5.4, 68], [5.8, 82], [9, 87], [-9, 87], [-5.8, 82]);

    // 몸통
    const hem = L.top === 'hoodie' ? 164 : 168, body = [[-7, 80.5], [-w + 2, 83.5, -w, 95], [-w * 0.9, 118, -w * 0.86 + hips * 0.3, 132], [-w * 0.88 + hips * 0.5, hem], [hips * 0.5, hem + 4, w * 0.88 + hips * 0.5, hem], [w * 0.86 + hips * 0.3, 132], [w * 0.9, 118, w, 95], [w - 2, 83.5, 7, 80.5], [0, 89, -7, 80.5]];
    shape(across(-w, w, shirt), ...body);
    g.save(); g.clip();
    const fall = g.createLinearGradient(0, 80, 0, 170); fall.addColorStop(0, 'rgba(255,255,255,0.08)'); fall.addColorStop(0.35, 'rgba(0,0,0,0)'); fall.addColorStop(1, 'rgba(0,0,0,0.28)'); g.fillStyle = fall; g.fillRect(-w - 2, 78, w * 2 + 4, 100);
    if (L.stripe && !L.sleeves) { g.globalAlpha = 0.86; g.fillStyle = across(-w, w, L.inner); g.fillRect(-w - 2, 104, w * 2 + 4, 11); g.globalAlpha = 1; }
    for (let i = 0; i < 7; i++) { // 겨드랑이와 허리에서 가운데로 당겨지는 주름
        const side = i % 2 ? 1 : -1, fy = 100 + i * 9 + random() * 6, from = side * w * (0.82 - random() * 0.2), to = side * w * (0.1 + random() * 0.25);
        line('rgba(0,0,0,0.17)', 2.2, [from, fy], [(from + to) / 2, fy + 6, to, fy + 5]); line('rgba(255,255,255,0.08)', 1.5, [from, fy + 2.4], [(from + to) / 2, fy + 8, to, fy + 7]);
    }
    if (L.top === 'jacket') {
        shape(across(-7, 7, L.inner, 0.05, -0.3), [-10, 79], [10, 79], [7, 104, 0, 127], [-7, 104, -10, 79]);
        line('rgba(0,0,0,0.5)', 1.6, [0, 126], [hips * 0.5, 172]); line(tone(shirt, 0.25), 1, [-1.2, 128], [-1.4 + hips * 0.5, 172]);
        line('rgba(0,0,0,0.35)', 1.5, [-w * 0.66, 142], [-w * 0.36, 150]); line('rgba(0,0,0,0.35)', 1.5, [w * 0.66, 142], [w * 0.36, 150]);
    } else if (L.top === 'hoodie') {
        line('rgba(0,0,0,0.3)', 1.5, [-11, 160], [-9, 139], [9, 139], [11, 160]); g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(-w - 2, 159, w * 2 + 4, 2);
    } else if (!L.stripe) oval(tone(L.inner, 0), -w * 0.42, 101, 3.6, 2.6);
    g.restore();
    if (L.top === 'hoodie') { line(tone(shirt, -0.32), 5.5, [-9, 82], [0, 93, 9, 82]); line(tone(shirt, 0.06), 3, [-9.5, 81], [0, 91, 8, 81.5]); line('#d9d8d2', 1.2, [-3.4, 90], [-3.8, 102]); line('#d9d8d2', 1.2, [3.4, 90], [3.6, 100]); }
    else if (L.top === 'polo' || L.top === 'jacket') { const c = L.top === 'polo' ? L.inner : shirt; shape(tone(c, 0.14), [-8, 78.5], [-1, 88], [-6.5, 93], [-11, 83]); shape(tone(c, -0.24), [8, 78.5], [1, 88], [6.5, 93], [11, 83]); if (L.top === 'polo') line('rgba(0,0,0,0.4)', 1.3, [0, 88], [0, 100]); }
    else line(tone(shirt, -0.34), 2, [-7.4, 81], [0, 90, 7.4, 81]);
    if (L.bag) { line('#1c1a18', 3.2, [-w * 0.7, 85], [w * 0.78, 152]); shape(across(w * 0.5, w + 9, '#2c2a28'), [w * 0.55, 146], [w + 7, 146], [w + 8, 168], [w * 0.5, 168]); }
    if (pose !== 'cheer') { drawArm(1); drawArm(-1); }

    // 머리: 턱이 좁은 얼굴, 귀, 그늘진 눈
    for (const side of [-1, 1]) oval(tone(skin, side < 0 ? -0.1 : -0.4), side * 11.2, 61, 2.3, 3.8);
    const face = g.createRadialGradient(-4.5, 54, 2, 0, 60, 19); face.addColorStop(0, tone(skin, 0.17)); face.addColorStop(0.55, skin); face.addColorStop(1, tone(skin, -0.44));
    const jaw = [[-11.2, 55], [-11, 66, -7.5, 71.5], [0, 78.5, 7.5, 71.5], [11, 66, 11.2, 55], [11, 43, 0, 42.5], [-11, 43, -11.2, 55]];
    shape(face, ...jaw);
    if (L.beard) { g.globalAlpha = 0.82; shape(tone(L.hair, 0.05), [-11, 61], [-11, 67, -7.6, 72], [0, 79.5, 7.6, 72], [11, 67, 11, 61], [8, 66.4, 4.5, 65.6], [0, 64.6, -4.5, 65.6], [-8, 66.4, -11, 61]); g.globalAlpha = 1; }
    for (const side of [-1, 1]) {
        oval('rgba(60,28,16,0.26)', side * 4.7, 58, 3.3, 2.3); oval('rgba(238,232,226,0.85)', side * 4.7, 58.4, 2.1, 1.15); oval('#1d1410', side * 4.6, 58.4, 1.15, 1.25);
        line(tone(L.hair, -0.1), 1.4, [side * 2.6, 54.9], [side * 5, 53.5, side * 7.4, 55]);
    }
    shape('rgba(50,20,10,0.24)', [0.6, 57], [3, 65], [-0.6, 65.6], [1, 62]); line('rgba(255,235,215,0.3)', 1.1, [-0.6, 57.5], [-0.8, 63]);
    if (pose === 'cheer') { shape('#4b1614', [-4, 68], [0, 67.4, 4, 68], [3, 73.4, 0, 73.4], [-3, 73.4, -4, 68]); g.fillStyle = '#eee8e0'; g.fillRect(-2.9, 68, 5.8, 1.4); }
    else line('rgba(110,40,34,0.75)', 1.5, [-3.2, 69.2], [0, 70.4, 3.2, 68.9]);

    if (L.glasses) { // 둥근 렌즈 두 개와 코걸이, 하늘이 비친 줄
        for (const side of [-1, 1]) {
            shape(L.lens, [side * 1.2, 56], [side * 9, 55.2], [side * 9.6, 59.5, side * 6.6, 61.8], [side * 2, 62.4, side * 1.2, 56]);
            line('rgba(190,214,235,0.6)', 1, [side * 5 - 2.4, 57.3], [side * 5 + 0.6, 57]); line('rgba(20,20,22,0.8)', 1.1, [side * 9, 56.4], [side * 11.4, 58]);
        }
        line('#15181d', 1.1, [-1.4, 56.6], [0, 55.8, 1.4, 56.6]);
    }
    if (L.cap) {
        const c = across(-13, 13, L.capColour, 0.26);
        shape(c, [-12.4, 53], [-13, 38.5, 0, 38], [13, 38.5, 12.4, 53], [0, 49.5, -12.4, 53]);
        line('rgba(0,0,0,0.25)', 1, [0, 38.4], [0, 50]); oval(tone(L.inner, 0.05), 0, 45.4, 3.2, 2.4);
        oval('rgba(30,14,8,0.34)', 0, 54.5, 10.8, 2.7); // 챙의 그늘
        shape(tone(L.capColour, -0.22), [-12.6, 52.6], [0, 46.6, 12.6, 52.6], [9, 56.6, 0, 55.6], [-9, 56.6, -12.6, 52.6]); line(tone(L.capColour, 0.3), 0.9, [-11.5, 51.8], [0, 46.9, 11.5, 51.8]);
        for (const side of [-1, 1]) shape(tone(L.hair, -0.1), [side * 11.6, 52.5], [side * 12.4, 53], [side * 11.9, 60], [side * 10.4, 59]);
    } else {
        const c = across(-13, 13, L.hair, 0.38, -0.3);
        if (L.long) { shape(c, [-12.6, 72], [-15, 40, 0, 38.5], [15, 40, 12.6, 72], [11.4, 55, 2, 47.5], [-8, 51, -12.6, 72]); }
        else shape(c, [-12.1, 59], [-14.6, 40, 0, 38.8], [14.6, 40, 12.1, 59], [10.8, 53], [8, 48, 0, 49.5], [-7, 48, -10.8, 53]);
        for (let i = -2; i < 3; i++) line(i < 0 ? 'rgba(255,235,210,0.14)' : 'rgba(0,0,0,0.18)', 1, [i * 3.6, 40.6 + Math.abs(i)], [i * 4.6, 44, i * 4.9, 48.4]);
    }
    if (L.ears) { // 귀마개
        line('#16181c', 2.6, [-12.6, 57], [-14, 36.5, 0, 36], [14, 36.5, 12.6, 57]); for (const side of [-1, 1]) { oval('#16181c', side * 12.8, 60, 3.5, 6); oval(side < 0 ? L.inner : tone(L.inner, -0.35), side * 13.6, 60, 1.8, 4); }
    }
    if (pose === 'phone') {
        g.fillStyle = '#15171b'; g.beginPath(); g.roundRect(-9.5, 64.5, 19, 10.5, 2); g.fill(); g.strokeStyle = '#4a505a'; g.lineWidth = 0.8; g.stroke();
        oval('#39485a', -6, 67.8, 1.5, 1.5); oval('#39485a', -6, 71.8, 1.5, 1.5);
        for (const side of [-1, 1]) for (let f = 0; f < 3; f++) oval(tone(skin, side < 0 ? 0.04 : -0.18), side * 8.7, 67 + f * 3, 2.3, 1.5);
    }
    if (umbrella) {
        line('#15161a', 2.2, [14, 128], [4, 12]);
        const f = g.createLinearGradient(-58, 0, 58, 44); f.addColorStop(0, tone(L.canopy, 0.3)); f.addColorStop(0.55, L.canopy); f.addColorStop(1, tone(L.canopy, -0.5));
        const ribs = []; for (let k = 3; k > -3; k--) ribs.push([k * 20 - 10, 32, (k - 1) * 20, 42]);
        shape(f, [-60, 42], [-46, 5, 0, 3], [46, 5, 60, 42], ...ribs);
        for (const k of [-40, -20, 0, 20, 40]) line('rgba(0,0,0,0.24)', 1.2, [0, 3], [k * 0.85, 14, k, 40]);
    }
    g.restore();
}
