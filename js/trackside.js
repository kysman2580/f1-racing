import * as THREE from 'three';
import { NIGHT, lampLit } from './track-look.js';
import { Pile, canvasMap, paint } from './pile.js';
import { signSpot } from './board-spots.js';

// 트랙 옆 소품: 제동 거리판, 진행 요원 초소, 카메라 탑, 대형 전광판, 광고 다리. 모두 방호벽 너머에 서고 충돌은 없다.
// 어느 서킷에서나 쓴다. spot(s, 쪽) → 방호벽 바로 뒤의 자리 { x, y, z, heading(코스 진행 방향) }, 세울 수 없으면 null

const FONT = '"Titillium Web", "Arial Black", sans-serif';
const METAL = [0.2, 0.215, 0.235], DARK = [0.05, 0.055, 0.065], ORANGE = [0.78, 0.2, 0.03], PALE = [0.62, 0.64, 0.66];

/** 크게 감속하는 코너: [{ s: 핸들을 꺾기 시작하는 곳, side: 코너 바깥쪽 }] */
export function brakingCorners(line) {
    const v = line.speedProfile({ top: 200, corner: 0.6, brake: 52 }), n = line.count, found = [];
    const heading = s => line.sample(s, 0, {}).heading, turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
    for (let i = 0; i < n; i++) {
        let least = true; for (let d = -9; d <= 9; d++) if (v[(i + d + n) % n] < v[i] || d < 0 && v[(i + d + n) % n] === v[i]) { least = false; break; }
        if (!least) continue;
        let k = i, top = v[i]; while (line.wrap(line.dist[i] - line.dist[(k - 1 + n) % n]) < 700 && v[(k - 1 + n) % n] >= top) { k = (k - 1 + n) % n; top = v[k]; }
        if (top < v[i] * 1.55) continue;
        k = i; while (v[(k - 1 + n) % n] < v[i] * 1.12) k = (k - 1 + n) % n;
        const s = line.dist[k];
        found.push({ s, side: Math.sign(turn(heading(s - 20), heading(s + 90))) || 1, drop: top / v[i] }); // heading이 늘면 왼쪽으로 돈다: 바깥은 오른쪽(+1)
    }
    return found;
}

/** 한 장에 모은 표지판 그림. 자리: 이름 → [x, y, 폭, 높이] (1024×1024) */
const PLACES = { 150: [0, 0, 192, 160], 100: [192, 0, 192, 160], 50: [384, 0, 192, 160], light: [576, 0, 160, 160], a: [0, 160, 1024, 112], b: [0, 272, 1024, 112], c: [0, 384, 1024, 112], d: [0, 496, 1024, 112], e: [0, 608, 1024, 112], pit200: [0, 724, 256, 208], pit100: [260, 724, 256, 208], pit: [520, 724, 256, 208], drs: [736, 0, 288, 160] };
const BRAKE_WIDE = 4.5, PIT_WIDE = 6.3;
function drawSigns(g) {
    for (const text of ['150', '100', '50']) {
        const [x, y, w, h] = PLACES[text]; g.fillStyle = '#eceeef'; g.fillRect(x, y, w, h); g.fillStyle = '#111317'; g.fillRect(x, y + h - 22, w, 22);
        g.font = `900 104px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + w / 2, y + 74, w - 16);
    }
    for (const [key, note] of [['pit200', '200 m'], ['pit100', '100 m'], ['pit', '']]) {
        const [x, y, w, h] = PLACES[key], a = note ? y + 158 : y + 150, l = note ? x + 172 : x + 48, r = note ? x + 236 : x + 208, k = note ? 7 : 12;
        g.fillStyle = '#0b4fae'; g.fillRect(x, y, w, h); g.strokeStyle = '#fff'; g.lineWidth = 7; g.strokeRect(x + 9, y + 9, w - 18, h - 18);
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `900 108px ${FONT}`; g.fillText('PIT', x + w / 2, y + 74, w - 40);
        g.font = `900 54px ${FONT}`; g.fillText(note, x + 92, a, 140);
        g.beginPath(); g.moveTo(l, a - k); g.lineTo(r - k * 3, a - k); g.lineTo(r - k * 3, a - k * 3); g.lineTo(r, a); g.lineTo(r - k * 3, a + k * 3); g.lineTo(r - k * 3, a + k); g.lineTo(l, a + k); g.fill();
    }
    { const [x, y, w, h] = PLACES.drs; g.fillStyle = '#eceef0'; g.fillRect(x, y, w, h); g.fillStyle = '#0d0f12'; g.font = `900 118px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('DRS', x + w / 2, y + h / 2 + 8, w - 40); }
    { const [x, y, w, h] = PLACES.light; g.fillStyle = '#06080a'; g.fillRect(x, y, w, h); for (let r = 0; r < 12; r++) for (let k = 0; k < 12; k++) { g.fillStyle = '#19d85c'; g.beginPath(); g.arc(x + 14 + k * 12, y + 14 + r * 12, 4.4, 0, 7); g.fill(); } }
    for (const [key, text, back, ink] of [['a', 'LATE BRAKE CLUB', '#c8161d', '#fff'], ['b', 'PITWALL RADIO', '#10357c', '#fff'], ['c', 'RACE.KYSMAN', '#0d0f13', '#ff3a2f'], ['d', 'SECTOR PURPLE', '#5c2a9d', '#fff'], ['e', 'FULL SEND', '#157a48', '#fff']]) {
        const [x, y, w, h] = PLACES[key]; g.fillStyle = back; g.fillRect(x, y, w, h); g.fillStyle = ink; g.globalAlpha = 0.12; for (let k = -1; k < 11; k++) { g.beginPath(); g.moveTo(k * 104, y + h); g.lineTo(k * 104 + 56, y); g.lineTo(k * 104 + 92, y); g.lineTo(k * 104 + 36, y + h); g.fill(); }
        g.globalAlpha = 1; g.font = `italic 900 84px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x + w / 2, y + h / 2 + 4, w - 60);
    }
}

/** 순위와 차 위치를 보여주는 전광판 화면 */
class LiveScreen {
    constructor(line, name, lite) {
        const canvas = document.createElement('canvas'), k = lite ? 0.5 : 1; canvas.width = 768 * k; canvas.height = 432 * k;
        this.g = canvas.getContext('2d'); this.g.scale(k, k); this.name = name; this.line = line; this.due = 0;
        this.map = new THREE.CanvasTexture(canvas); this.map.encoding = THREE.sRGBEncoding; this.map.anisotropy = 4;
        const xs = line.points.map(p => p[0]), zs = line.points.map(p => p[2]), x0 = Math.min(...xs), z0 = Math.min(...zs), size = Math.min(330 / (Math.max(...xs) - x0), 270 / (Math.max(...zs) - z0));
        this.put = p => [412 + (p.x - x0) * size, 110 + (p.z - z0) * size]; this.path = line.points.map(p => this.put({ x: p[0], z: p[2] }));
        this.draw([], '');
    }
    /** rows: [{ name, colour, x, z, me }] 순위 순서 */
    draw(rows, note) {
        const { g } = this; g.fillStyle = '#070a10'; g.fillRect(0, 0, 768, 432); g.fillStyle = '#e01f26'; g.fillRect(0, 0, 768, 66);
        g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillStyle = '#fff'; g.font = `italic 900 36px ${FONT}`; g.fillText(this.name, 24, 35, 500); g.textAlign = 'right'; g.fillText(note, 744, 35, 220); g.textAlign = 'left';
        rows.slice(0, 6).forEach((r, i) => { const y = 84 + i * 57; g.fillStyle = r.me ? '#f2f3f5' : '#151b26'; g.fillRect(20, y, 352, 50); g.fillStyle = r.colour; g.fillRect(74, y + 8, 8, 34); g.fillStyle = r.me ? '#0b0d12' : '#fff'; g.font = `700 34px ${FONT}`; g.fillText(i + 1, 36, y + 27); g.fillText(r.name, 96, y + 27, 262); });
        g.lineJoin = 'round'; g.beginPath(); this.path.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.closePath(); g.lineWidth = 9; g.strokeStyle = '#3b4658'; g.stroke(); g.lineWidth = 4; g.strokeStyle = '#eef1f5'; g.stroke();
        for (const r of [...rows].reverse()) { const [x, y] = this.put(r); g.fillStyle = r.colour; g.strokeStyle = '#fff'; g.lineWidth = r.me ? 4 : 0.01; g.beginPath(); g.arc(x, y, r.me ? 11 : 9, 0, 7); g.fill(); if (r.me) g.stroke(); }
        this.map.needsUpdate = true;
    }
}

/** 피트 레인 바닥의 PIT 글자와 화살표. ground(x, z) → 노면 높이 */
export function paintPitMarks(marks, ground, anisotropy) {
    const pile = new Pile(), W = 5.2, L = 13, N = 5;
    for (const { x, z, heading } of marks) {
        const c = Math.cos(heading), s = Math.sin(heading), ids = [];
        for (let k = 0; k <= N; k++) for (const a of [1, -1]) { const e = (k / N - 0.5) * L, px = x + a * W / 2 * c + e * s, pz = z - a * W / 2 * s + e * c, y = ground(px, pz); if (y === null) break; ids.push(pile.point(px, y + 0.06, pz, a > 0 ? 0 : 1, k / N)); }
        if (ids.length === (N + 1) * 2) for (let k = 0; k < N; k++) pile.quad(ids[k * 2], ids[k * 2 + 1], ids[k * 2 + 2], ids[k * 2 + 3]);
    }
    const map = canvasMap(256, 640, g => {
        g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.beginPath(); g.moveTo(128, 20); g.lineTo(212, 170); g.lineTo(154, 170); g.lineTo(154, 330); g.lineTo(102, 330); g.lineTo(102, 170); g.lineTo(44, 170); g.fill();
        g.translate(128, 490); g.scale(1, 2.1); g.font = `900 120px ${FONT}`; g.fillText('PIT', 0, 0, 236);
    }, anisotropy);
    const mesh = pile.mesh(lampLit(paint('pitmark', { map, transparent: true, opacity: 0.86, depthWrite: false, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })));
    mesh.receiveShadow = true; mesh.renderOrder = 2; return mesh;
}

/** 달려오는 차를 보고 서는 표지판: [{ s, side, label, width, x, y, z, heading }]. posts: 피해야 할 조명탑 */
export function signsOf(line, spot, pits, posts) {
    const signs = [], put = (s, side, label, width) => { const p = signSpot(spot, line.wrap(s), side, width, posts); if (p) signs.push({ ...p, side, label, width }); };
    for (const { s, side } of brakingCorners(line)) for (const [label, metres] of [['150', 150], ['100', 100], ['50', 50]]) put(s - metres / 0.371, side, label, BRAKE_WIDE);
    for (const [s, label] of pits) put(s, 1, label, PIT_WIDE);
    return signs;
}

/** 풀밭에 서는 판의 자리를 서킷 모델에서 읽는다: 네 점짜리 판마다 { x, y(아랫변), z, wide, heading(판이 바라보는 방향) } */
export function platesOf(mesh, line) {
    const { position } = mesh.geometry.attributes, v = new THREE.Vector3(), plates = [];
    for (let i = 0; i + 3 < position.count; i += 4) {
        const c = [0, 1, 2, 3].map(k => v.fromBufferAttribute(position, i + k).applyMatrix4(mesh.matrixWorld).clone()).sort((a, b) => a.y - b.y), [a, b] = c;
        const x = (a.x + b.x) / 2, z = (a.z + b.z) / 2, at = line.locate(x, z), wide = Math.hypot(a.x - b.x, a.z - b.z);
        let heading = Math.atan2(-(b.z - a.z), b.x - a.x); if (Math.cos(heading - line.sample(at.s, 0, {}).heading) < 0) heading += Math.PI; // stand의 앞은 코스가 뻗은 쪽
        plates.push({ x, y: (a.y + b.y) / 2, z, wide, heading });
    }
    return plates;
}

/** signs: signsOf가 정한 표지판, plates: 풀밭에 서는 DRS 판의 자리(y는 땅), posts: 조명탑 */
export function buildTrackside(line, spot, { name, signs: boards = [], plates = [], posts = [], screens = [], bridges = [], anisotropy, lite }) {
    const group = new THREE.Group(), props = new Pile(), signs = new Pile(), lights = [], slabs = [], shown = [], live = new LiveScreen(line, name, lite), screenPile = new Pile();
    /** p에 서서 heading을 보는 자리. (왼쪽 a, 위 b, 앞 e) → 월드 좌표 */
    const stand = (p, heading) => {
        const c = Math.cos(heading), s = Math.sin(heading), at = (a, b, e) => [p.x + a * c + e * s, p.y + b, p.z - a * s + e * c];
        return {
            at, box: (a, b, e, w, h, d, shade) => props.box(...at(a, b, e), w, h, d, heading, shade), rod: (a, b, r, shade = METAL) => props.rod(at(...a), at(...b), r, shade),
            /** 뒤(-앞)를 보는 판 */
            panel(pile, a, b, e, w, h, [x, y, pw, ph], size = 1024) { const q = [[1, 0], [-1, 0], [1, 1], [-1, 1]].map(([i, j]) => pile.point(...at(a + i * w / 2, b + j * h, e), (x + (i < 0 ? pw : 0)) / size, 1 - (y + (j ? 0 : ph)) / size)); pile.quad(...q); },
        };
    };

    const corners = brakingCorners(line);
    for (const { s, side } of corners) {
        // 코너 바깥의 카메라 탑: 비계와 난간, 코스를 겨눈 카메라
        const p = spot(s + 60, side); if (!p) continue;
        const q = line.sample(s + 60, 0, {}), away = Math.hypot(p.x - q.x, p.z - q.z), out = { x: p.x + (p.x - q.x) / away * 5, y: p.y, z: p.z + (p.z - q.z) / away * 5 }, back = line.sample(s - 160, 0, {});
        const f = stand(out, Math.atan2(back.x - out.x, back.z - out.z)), H = 11, w = 1.7;
        for (const [a, e] of [[-w, -w], [w, -w], [-w, w], [w, w]]) f.rod([a, -6, e], [a, H + 2, e], 0.09);
        for (let k = 0; k < 4; k++) { const y0 = -1 + k * 3, y1 = y0 + 3, z = k % 2 ? 1 : -1; for (const e of [-w, w]) { f.rod([-w * z, y0, e], [w * z, y1, e], 0.05); f.rod([e, y0, w * z], [e, y1, -w * z], 0.05); f.rod([-w, y1, e], [w, y1, e], 0.05); f.rod([e, y1, -w], [e, y1, w], 0.05); } }
        f.box(0, H, 0, 4, 0.2, 4, PALE); for (const e of [-w, w]) { f.rod([-w, H + 1.9, e], [w, H + 1.9, e], 0.06, ORANGE); f.rod([e, H + 1.9, -w], [e, H + 1.9, w], 0.06, ORANGE); }
        f.rod([0, H, 0.6], [0, H + 2.5, 0.6], 0.12, DARK); f.box(0, H + 2.4, 0.8, 0.8, 0.95, 1.9, DARK); f.box(0, H + 2.5, 2.2, 0.62, 0.7, 1.1, METAL); f.box(0, H + 3.4, 1.0, 0.5, 0.35, 0.8, ORANGE);
    }

    // 제동 거리판과 피트 입구 표지판
    for (const p of boards) {
        const f = stand(p, p.heading);
        if (p.width === PIT_WIDE) { for (const a of [-1.9, 1.9]) f.box(a, -4, 0.2, 0.2, 7.4, 0.2, METAL); f.box(0, 2.3, 0.18, PIT_WIDE, 5.2, 0.12, DARK); f.panel(signs, 0, 2.4, 0.1, 6.15, 5, PLACES[p.label]); }
        else { for (const a of [-1.2, 1.2]) f.box(a, -4, 0.2, 0.16, 5.9, 0.16, METAL); f.box(0, 1.7, 0.18, BRAKE_WIDE, 3.7, 0.12, DARK); f.panel(signs, 0, 1.75, 0.1, 4.4, 3.6, PLACES[p.label]); }
    }

    // 레일 앞 풀밭의 DRS 판: 테두리, 두 기둥, 뒤로 버티는 다리와 받침
    for (const p of plates) {
        const f = stand(p, p.heading), B = 1.15, H = 3.2, a = p.wide * 0.32;
        for (const x of [-a, a]) {
            f.box(x, -0.7, 0.24, 0.24, B + H + 0.4, 0.24, METAL); f.rod([x, B + H * 0.55, 0.3], [x, 0, 2.3], 0.09);
            f.box(x, -0.4, 0.24, 0.8, 0.52, 0.8, PALE); f.box(x, -0.4, 2.3, 0.6, 0.5, 0.6, PALE);
        }
        f.box(0, B, 0.12, p.wide, H, 0.14, DARK); f.panel(signs, 0, B + 0.12, 0.03, p.wide - 0.24, H - 0.24, PLACES.drs);
    }

    // 진행 요원 초소: 주황색 지붕의 단과 초록 신호판
    const count = Math.round(line.length / 1000);
    for (let i = 0; i < count; i++) {
        let p = null, s = (i + 0.45) * line.length / count - 25; for (let k = 0; k < 6 && !p; k++) { s += 25; p = spot(s, i % 2 ? 1 : -1) || spot(s, i % 2 ? -1 : 1); }
        if (!p) continue;
        const side = Math.sign(line.locate(p.x, p.z).lateral) || 1, f = stand(p, p.heading), a = -side * 2.6; // 코스에서 멀어지는 쪽이 +/-
        f.box(a, -4, 0, 4, 5.2, 5.4, METAL); f.box(a, 1.2, 0, 4.2, 0.18, 5.6, PALE);
        for (const [x, e] of [[-1.9, -2.6], [1.9, -2.6], [-1.9, 2.6], [1.9, 2.6]]) f.box(a + x, 1.2, e, 0.14, 3.3, 0.14, PALE);
        f.box(a, 4.5, 0, 4.9, 0.22, 6.2, ORANGE); f.box(a, 4.15, 0, 4.7, 0.35, 6, ORANGE); f.box(a - side * 1.95, 1.3, 0, 0.1, 2.9, 5.2, PALE);
        f.box(a + side * 1.95, 1.3, 0, 0.08, 1.15, 5.2, ORANGE);
        const q = signSpot(spot, s - 4.5, side, 2.1, posts); if (q) { const h = stand(q, q.heading); h.box(0, -2, 0, 0.18, 5.6, 0.18, METAL); h.box(0, 3, 0.04, 2.1, 2.1, 0.22, DARK); h.panel(signs, 0, 3.1, -0.1, 1.9, 1.9, PLACES.light); }
        lights.push([p.x, p.y, p.z, 16, [0.03, 0.2, 0.07]]);
    }

    // 대형 전광판: 두 기둥 위의 화면. 달려오는 쪽으로 비스듬히 돌려 세운다
    for (const [s, side] of screens) {
        const p = spot(s, side); if (!p) continue;
        const q = line.sample(s, 0, {}), away = Math.hypot(p.x - q.x, p.z - q.z), W = 25, H = W * 432 / 768, B = 9, out = { x: p.x + (p.x - q.x) / away * 17, y: p.y, z: p.z + (p.z - q.z) / away * 17 };
        const f = stand(out, p.heading - side * -0.42);
        for (const a of [-9, 9]) { for (const [x, e] of [[-0.8, 0.6], [0.8, 0.6], [-0.8, 2.2], [0.8, 2.2]]) f.rod([a + x, -8, e], [a + x, B + H, e], 0.14); for (let k = 0; k < 7; k++) { const z = k % 2 ? 1 : -1; f.rod([a - 0.8 * z, k * 3 - 6, 0.6], [a + 0.8 * z, k * 3 - 3, 0.6], 0.07); f.rod([a - 0.8 * z, k * 3 - 6, 2.2], [a + 0.8 * z, k * 3 - 3, 2.2], 0.07); } }
        f.box(0, B - 0.5, 0.4, W + 1.2, H + 1, 0.8, DARK); f.panel(screenPile, 0, B, -0.05, W, H, [0, 0, 1, 1], 1);
        f.box(0, B - 2.6, 0.4, W + 1.2, 1.9, 0.6, DARK); f.panel(signs, 0, B - 2.5, 0.05, W, 1.7, PLACES.c);
        shown.push(out);
        lights.push([out.x, out.y, out.z, 30, [0.12, 0.15, 0.24]]);
    }

    // 코스를 가로지르는 광고 다리
    bridges.forEach((s, i) => {
        const l = spot(s, -1), r = spot(s, 1); if (!l || !r) return;
        const mid = { x: (l.x + r.x) / 2, y: Math.max(l.y, r.y), z: (l.z + r.z) / 2 }, W = Math.hypot(l.x - r.x, l.z - r.z) + 7, f = stand(mid, Math.atan2(l.x - r.x, l.z - r.z) - Math.PI / 2), B = 14.5, back = stand(mid, Math.atan2(l.x - r.x, l.z - r.z) + Math.PI / 2);
        for (const a of [-W / 2, W / 2]) { for (const e of [-1.8, 1.8]) f.box(a, -5, e, 1.1, B + 9, 1.1, METAL); f.box(a, 0, 0, 0.5, B, 3.4, [0.1, 0.11, 0.13]); }
        f.box(0, B, 0, W, 0.7, 4.4, METAL); f.box(0, B + 5.2, 0, W, 0.5, 4.4, METAL); f.box(0, B + 0.7, 0, W, 4.5, 3.4, DARK);
        const cells = Math.max(1, Math.round(W / 40)), key = 'abde'[i % 4]; for (const g of [f, back]) for (let k = 0; k < cells; k++) g.panel(signs, (k - (cells - 1) / 2) * W / cells, B + 0.75, -1.85, W / cells, 4.4, PLACES[key]);
        for (let a = -W / 2 + 6; a < W / 2 - 3; a += 6) { f.box(a, B - 0.12, 0, 2.6, 0.14, 0.7, [4, 4.2, 4.4]); }
        slabs.push({ a: l, b: r, low: B, high: B + 5.7, deep: 4.4 });
        lights.push([mid.x, mid.y, mid.z, 24, [1.0, 1.05, 1.1]]);
    });

    const add = (pile, material) => { if (!pile.i.length) return null; const m = pile.mesh(material); group.add(m); return m; };
    add(props, lampLit(paint('prop', { vertexColors: true, roughness: 0.7 })));
    const art = canvasMap(1024, 1024, drawSigns, anisotropy), sign = paint('propsign', { map: art, emissive: 0xffffff, emissiveMap: art, emissiveIntensity: 0, side: THREE.DoubleSide, roughness: 0.55 });
    add(signs, sign);
    const screen = new THREE.MeshBasicMaterial({ map: live.map, side: THREE.DoubleSide }); add(screenPile, screen);
    return {
        group, lights, corners, slabs,
        /** eye: 보는 자리. 전광판이 멀면 화면을 다시 그리지 않는다 */
        update(time, rows, note, eye) {
            sign.emissiveIntensity = 0.04 + 0.5 * NIGHT.value; screen.color.setScalar(0.95 - 0.3 * NIGHT.value);
            if (time >= live.due && shown.some(p => Math.hypot(p.x - eye.x, p.z - eye.z) < 800)) { live.due = time + (lite ? 1.5 : 0.7); live.draw(rows(), note()); }
        },
    };
}
