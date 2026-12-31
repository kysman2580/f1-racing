import { picture } from './pit-facade.js';

// 스파 돌집의 벽. 원본은 4.6m마다 되풀이되는 128×128 한 장이라 돌이 잡음처럼 뭉개진다. 창 자리(좌표는 원본의 픽셀)를 지켜 다시 그린다.
const WINDOW = [48, 32, 26, 34], SIZE = 128, COURSES = 18;
const STONES = [[142, 133, 118], [126, 119, 108], [155, 146, 130], [112, 107, 100], [134, 121, 103], [148, 141, 131]];

/** 모서리가 닳은 돌 하나 */
function block(g, random, x, y, w, h) {
    const [r, gr, b] = STONES[random() * STONES.length | 0], lit = 0.86 + random() * 0.24, tone = (k, a = 1) => `rgba(${r * lit * k | 0},${gr * lit * k | 0},${b * lit * k | 0},${a})`;
    const j = () => (random() - 0.5) * 0.7, c = Math.min(w, h) * (0.06 + random() * 0.1);
    const corners = [[x + c, y + j() * 0.5], [x + w - c, y + j() * 0.5], [x + w + j() * 0.4, y + c], [x + w + j() * 0.4, y + h - c], [x + w - c, y + h + j() * 0.5], [x + c, y + h + j() * 0.5], [x + j() * 0.4, y + h - c], [x + j() * 0.4, y + c]];
    const outline = (dx, dy) => { g.beginPath(); corners.forEach(([p, q], i) => g[i ? 'lineTo' : 'moveTo'](p + dx, q + dy)); g.closePath(); };
    g.fillStyle = 'rgba(38,34,29,0.55)'; outline(0.25, 0.45); g.fill(); // 줄눈에 지는 그늘
    const face = g.createLinearGradient(0, y, 0, y + h); face.addColorStop(0, tone(1.12)); face.addColorStop(0.12, tone(1)); face.addColorStop(0.85, tone(0.93)); face.addColorStop(1, tone(0.78)); g.fillStyle = face; outline(0, 0); g.fill();
    g.save(); g.clip();
    for (let i = 0; i < 10; i++) { g.fillStyle = tone(random() < 0.5 ? 0.78 : 1.2, 0.35); g.beginPath(); g.ellipse(x + random() * w, y + random() * h, 0.3 + random() * w * 0.16, 0.2 + random() * h * 0.14, random() * 0.6 - 0.3, 0, 7); g.fill(); }
    g.restore();
}

/** 다듬은 돌: 창 둘레 */
function dressed(g, x, y, w, h) { g.fillStyle = '#6a6358'; g.fillRect(x, y, w, h); g.fillStyle = '#b3a995'; g.fillRect(x + 0.2, y + 0.15, w - 0.4, h - 0.5); g.fillStyle = '#c9bfab'; g.fillRect(x + 0.2, y + 0.15, w - 0.4, 0.35); }

/** 돌벽과 창 한 칸 */
export const stoneWall = (lite, anisotropy) => picture(SIZE, SIZE, lite ? 4 : 8, anisotropy, (g, random) => {
    g.fillStyle = '#7b7265'; g.fillRect(0, 0, SIZE, SIZE);
    for (let i = 0; i < 1400; i++) { g.fillStyle = random() < 0.5 ? 'rgba(255,245,225,0.08)' : 'rgba(20,16,10,0.1)'; g.fillRect(random() * SIZE, random() * SIZE, 0.6, 0.6); }
    const h = SIZE / COURSES;
    for (let row = 0; row < COURSES; row++) {
        const cuts = []; for (let x = 0; x < SIZE - 6;) { const w = 7 + random() * 10; cuts.push([x, Math.min(w, SIZE - x)]); x += w; }
        const last = cuts[cuts.length - 1]; last[1] = SIZE - last[0];
        const shift = random() * SIZE;
        for (const [x, w] of cuts) {
            const at = (x + shift) % SIZE, put = (px, py, pw, ph) => { block(g, random, px, py, pw, ph); };
            const split = w > 13 && random() < 0.35; // 넓은 자리는 얇은 돌 둘을 포갠다
            const lay = px => split ? (put(px + 0.45, row * h + 0.4, w - 0.9, h / 2 - 0.6), put(px + 0.45, row * h + h / 2 + 0.2, w - 0.9, h / 2 - 0.6)) : put(px + 0.45, row * h + 0.4, w - 0.9, h - 0.8);
            lay(at); if (at + w > SIZE) lay(at - SIZE); // 끝에 걸친 돌은 다음 장과 이어진다
        }
    }
    // 창: 다듬은 돌 인방과 창턱, 흰 나무틀, 하늘이 비친 유리
    const [x, y, w, d] = WINDOW;
    dressed(g, x - 2.5, y - 5, w + 5, 5); dressed(g, x - 2.8, y + d, w + 5.6, 3);
    for (let i = 0; i < 4; i++) for (const side of [x - 2.6, x + w]) dressed(g, side, y + i * d / 4, 2.6, d / 4);
    g.fillStyle = '#e4e0d6'; g.fillRect(x, y, w, d);
    const glass = g.createLinearGradient(x, y, x + w * 0.6, y + d); glass.addColorStop(0, '#5d7186'); glass.addColorStop(0.35, '#2b3640'); glass.addColorStop(1, '#141a1f');
    for (const px of [x + 1.3, x + w / 2 + 0.6]) for (const [py, ph] of [[y + 1.3, d * 0.3], [y + d * 0.3 + 2.3, d * 0.7 - 3.6]]) {
        g.fillStyle = glass; g.fillRect(px, py, w / 2 - 1.9, ph); g.fillStyle = 'rgba(0,0,0,0.45)'; g.fillRect(px, py, w / 2 - 1.9, 0.6); g.fillRect(px, py, 0.4, ph);
    }
    g.fillStyle = 'rgba(20,16,12,0.4)'; g.fillRect(x, y, w, 0.8); g.fillRect(x - 2.8, y + d + 3, w + 5.6, 0.9);
});

const CLOTHES = ['#3d4c5e', '#8c8a84', '#7a2f2c', '#c9c4b8', '#2e3a33', '#59606b', '#a08a5c'], SKIN = ['#c49a7c', '#a87d60', '#8a6248', '#d1aa8c'];
/** 천막 관람실의 앞면 한 칸(3×2.7m): 흰 기둥, 유리, 안에 서 있는 손님들, 난간 */
export const hospitality = (lite, anisotropy) => picture(64, 32, lite ? 6 : 12, anisotropy, (g, random) => {
    const inside = g.createLinearGradient(0, 2, 0, 30); inside.addColorStop(0, '#8a7f6e'); inside.addColorStop(0.35, '#4d4840'); inside.addColorStop(1, '#2b2926'); g.fillStyle = inside; g.fillRect(0, 0, 64, 32);
    g.fillStyle = '#ffe9c0'; for (const x of [11, 25, 39, 53]) { g.fillRect(x - 1.6, 3.6, 3.2, 0.7); } // 천장 등
    g.fillStyle = '#5c5348'; g.fillRect(3, 11, 58, 0.4);
    for (let at = 8; at < 58; at += 11 + random() * 7) {
        const x = 0; g.save(); g.translate(at, 0); g.scale(1.85, 1); // 그림은 2:1인데 붙는 자리는 거의 정사각형이다
        const y = 10.5 + random() * 2.2, s = 1 + random() * 0.12, shirt = CLOTHES[random() * CLOTHES.length | 0];
        g.fillStyle = shirt; g.beginPath(); g.moveTo(x - 2.5 * s, 32); g.lineTo(x - 2.5 * s, y + 4.6); g.quadraticCurveTo(x - 2.3 * s, y + 3, x - 0.8, y + 2.7); g.lineTo(x + 0.8, y + 2.7); g.quadraticCurveTo(x + 2.3 * s, y + 3, x + 2.5 * s, y + 4.6); g.lineTo(x + 2.5 * s, 32); g.fill();
        g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x + 0.8, y + 3.4, 1.5, 20);
        g.fillStyle = SKIN[random() * SKIN.length | 0]; g.beginPath(); g.ellipse(x, y + 1.1, 1.05, 1.45, 0, 0, 7); g.fill(); g.fillRect(x - 0.5, y + 2, 1, 1);
        g.fillStyle = ['#2a211b', '#5b4630', '#7d776e', '#18181a'][random() * 4 | 0]; g.beginPath(); g.ellipse(x, y + 0.5, 1.15, 1.05, 0, Math.PI, 0); g.fill();
        g.restore();
    }
    // 유리: 하늘이 비스듬히 비친다
    const sky = g.createLinearGradient(0, 3, 0, 26); sky.addColorStop(0, 'rgba(176,200,222,0.36)'); sky.addColorStop(1, 'rgba(120,140,155,0.12)'); g.fillStyle = sky; g.fillRect(0, 2, 64, 26);
    g.fillStyle = 'rgba(255,255,255,0.1)'; for (const x of [14, 46]) { g.beginPath(); g.moveTo(x, 2); g.lineTo(x + 5, 2); g.lineTo(x - 3, 27); g.lineTo(x - 8, 27); g.fill(); }
    const bar = (x, y, w, h) => { g.fillStyle = '#e6e6e2'; g.fillRect(x, y, w, h); g.fillStyle = 'rgba(0,0,0,0.25)'; if (w > h) g.fillRect(x, y + h - 0.25, w, 0.35); else g.fillRect(x + w - 0.25, y, 0.35, h); };
    for (const x of [21, 42.4]) bar(x, 2, 0.8, 26);
    bar(0, 0, 64, 2.6); g.fillStyle = 'rgba(0,0,0,0.28)'; g.fillRect(0, 2.6, 64, 0.8);
    g.fillStyle = '#d3d3ce'; g.fillRect(0, 28, 64, 4); g.fillStyle = '#8f908c'; g.fillRect(0, 31.2, 64, 0.8);
    bar(0, 20.4, 64, 0.7); bar(0, 24, 64, 0.35); // 난간
    bar(0, 0, 1.5, 32); bar(62.5, 0, 1.5, 32);
});
