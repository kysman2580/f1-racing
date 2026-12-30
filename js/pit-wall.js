import * as THREE from 'three';
import { Pile, canvasMap, paint, randomFrom } from './pile.js';
import { NIGHT, lampLit } from './track-look.js';

// 해안 서킷의 피트 벽 지휘석과, 차고 위층의 불 켜진 라운지.
export const TEAMS = [['NORTHLINE', '#a8141c'], ['HALCYON', '#143c8c'], ['VERDANT', '#146a3c'], ['SOLARIS', '#c47a10'], ['MONOLITH', '#3a3f48']];
const rgb = hex => new THREE.Color(hex).toArray(), FONT = '"Titillium Web", "Arial Black", sans-serif';

/** 왼쪽 절반은 팀마다 한 줄씩의 이름판, 오른쪽 절반은 중계·지도·기록이 뜬 화면 묶음 */
const stationMap = anisotropy => canvasMap(1024, 640, (g, W, H) => {
    TEAMS.forEach(([name, colour], i) => {
        const y = i * 128, r = randomFrom(71 + i * 13);
        g.fillStyle = '#101216'; g.fillRect(0, y, W, 128);
        g.fillStyle = colour; g.fillRect(0, y, 512, 128); g.fillStyle = 'rgba(0,0,0,0.28)'; g.beginPath(); g.moveTo(330, y); g.lineTo(512, y); g.lineTo(512, y + 128); g.lineTo(270, y + 128); g.fill(); g.fillStyle = 'rgba(255,255,255,0.85)'; g.fillRect(0, y + 116, 512, 5);
        g.fillStyle = '#fff'; g.font = `italic 900 62px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, 256, y + 62, 460);
        for (let k = 0; k < 6; k++) {
            const x = 512 + (k % 3) * 171 + 4, top = y + (k > 2 ? 66 : 4), w = 162, h = 58; g.save(); g.beginPath(); g.rect(x, top, w, h); g.clip(); g.fillStyle = '#071019'; g.fillRect(x, top, w, h);
            if (k === 1 || k === 3) { for (let q = 0; q < 6; q++) { g.fillStyle = q === 2 ? '#e9edf2' : '#7f8b99'; g.fillRect(x + 8, top + 6 + q * 8.6, 40 + r() * 46, 4); g.fillStyle = ['#b05cff', '#2fd06a', '#f0c22c'][r() * 3 | 0]; g.fillRect(x + 112, top + 6 + q * 8.6, 40, 4); } }
            else if (k === 4) { g.strokeStyle = '#dfe6ee'; g.lineWidth = 3; g.beginPath(); for (let a = 0; a <= 40; a++) { const t = a / 40 * 6.283; g.lineTo(x + 81 + Math.cos(t) * (52 + 14 * Math.sin(t * 3)), top + 29 + Math.sin(t) * (16 + 6 * Math.cos(t * 2))); } g.stroke(); g.fillStyle = '#ff3a2f'; g.fillRect(x + 126, top + 26, 7, 7); }
            else if (k === 2) { g.fillStyle = '#4d7ea8'; g.fillRect(x, top, w, 24); g.fillStyle = '#3a4a34'; g.fillRect(x, top + 24, w, 34); g.fillStyle = '#54585e'; g.beginPath(); g.moveTo(x + 70, top + 24); g.lineTo(x + 92, top + 24); g.lineTo(x + 160, top + 58); g.lineTo(x, top + 58); g.fill(); g.fillStyle = colour; g.fillRect(x + 66, top + 38, 30, 11); }
            else for (const ink of ['#35d0ff', '#ffb02e', '#ff4d6d']) { g.strokeStyle = ink; g.lineWidth = 2; g.beginPath(); let v = 0.2 + r() * 0.6; for (let q = 0; q <= 18; q++) { v = Math.min(0.92, Math.max(0.08, v + (r() - 0.5) * 0.45)); g.lineTo(x + q * 9, top + v * h); } g.stroke(); }
            g.restore();
        }
    });
}, anisotropy);

/** 통유리 안의 라운지 네 칸: 천장 조명, 벽의 화면, 탁자와 사람들의 실루엣 */
export const loungeMap = (anisotropy, lite) => canvasMap(lite ? 1024 : 2048, lite ? 128 : 256, (g, W, H) => {
    g.scale(W / 2048, H / 256);
    const r = randomFrom(409), wall = [['#c98f52', '#5b3a20'], ['#b9a88c', '#4a4238'], ['#7f93a8', '#28323e'], ['#d09a5e', '#59351f']];
    wall.forEach(([light, deep], i) => {
        const x = i * 512, back = g.createLinearGradient(0, 0, 0, 256); back.addColorStop(0, '#1b1612'); back.addColorStop(0.16, light); back.addColorStop(0.75, deep); back.addColorStop(1, '#17120e'); g.fillStyle = back; g.fillRect(x, 0, 512, 256);
        for (let k = 0; k < 7; k++) { const q = x + 38 + k * 73, cone = g.createRadialGradient(q, 24, 2, q, 40, 74); cone.addColorStop(0, 'rgba(255,238,205,0.95)'); cone.addColorStop(0.12, 'rgba(255,214,150,0.42)'); cone.addColorStop(1, 'rgba(255,200,130,0)'); g.fillStyle = cone; g.fillRect(q - 74, 0, 148, 120); }
        if (i % 2) { g.fillStyle = '#0a1018'; g.fillRect(x + 150, 62, 190, 84); g.fillStyle = '#3f79ad'; g.fillRect(x + 155, 67, 180, 32); g.fillStyle = '#4e5358'; g.fillRect(x + 155, 99, 180, 42); g.fillStyle = '#d5222a'; g.fillRect(x + 220, 112, 42, 13); }
        else for (let k = 0; k < 3; k++) { g.fillStyle = 'rgba(255,225,170,0.2)'; g.fillRect(x + 60 + k * 150, 74, 92, 58); }
        for (let k = 0; k < 17; k++) { // 사람과 탁자
            const q = x + 14 + r() * 484, tall = 84 + r() * 22, dark = 14 + r() * 26; g.fillStyle = `rgb(${dark + 10},${dark},${dark - 6})`;
            g.beginPath(); g.arc(q, 252 - tall, 9.5, 0, 7); g.fill(); g.beginPath(); g.ellipse(q, 252 - tall + 47, 16 + r() * 4, 38, 0, 0, 7); g.fill(); g.fillRect(q - 11, 252 - tall + 50, 22, tall);
            if (k % 4 === 0) { g.fillStyle = '#0d0a08'; g.fillRect(q + 14, 196, 58, 5); g.fillRect(q + 40, 196, 5, 60); g.fillStyle = 'rgba(255,220,150,0.9)'; g.fillRect(q + 30, 186, 5, 10); }
        }
        g.fillStyle = '#0b0c0e'; for (let k = 0; k < 4; k++) g.fillRect(x + k * 128 - 3, 0, 6, 256); g.fillRect(x, 0, 512, 9); g.fillRect(x, 247, 512, 9);
        const sheen = g.createLinearGradient(x, 0, x + 512, 256); sheen.addColorStop(0.3, 'rgba(190,215,240,0)'); sheen.addColorStop(0.42, 'rgba(190,215,240,0.1)'); sheen.addColorStop(0.5, 'rgba(190,215,240,0)'); g.fillStyle = sheen; g.fillRect(x, 0, 512, 256);
    });
}, anisotropy);

// 면 하나: (x0, y0, z0)에서 (x1, y1, z1)까지. 그림은 [u0, u1, v0, v1] 자리를 쓴다
const face = (pile, [x0, y0, z0], [x1, y1, z1], [u0, u1, v0, v1]) => pile.quad(pile.point(x0, y0, z0, u0, v0), pile.point(x1, y0, z0, u1, v0), pile.point(x0, y1, z1, u0, v1), pile.point(x1, y1, z1, u1, v1));
const glowing = (name, options) => new THREE.MeshBasicMaterial({ name, ...options }), STANDING = 1.6;

/** 팀 지휘석. places: [{ x, y, z, turn }] turn은 코스를 바라보는 방향 */
export function buildStations(places, { pool = () => {}, anisotropy }) {
    const body = new Pile(), faces = new Pile(), strip = new Pile(), people = [], random = randomFrom(613), dark = [0.055, 0.06, 0.07];
    places.forEach(({ x, y, z, turn }, k) => {
        const from = [body, faces, strip].map(p => p.p.length), cos = Math.cos(turn), sin = Math.sin(turn), put = (a, b, e) => [x + a * cos + e * sin, y + b, z - a * sin + e * cos];
        const team = k % TEAMS.length, tint = rgb(TEAMS[team][1]), v = 1 - (team + 1) / 5;
        body.box(0, -0.4, 0, 12, 0.75, 4.6, 0, 0.16);                    // 발판
        body.box(0, 0.3, 1.1, 11, 1.25, 0.9, 0, dark);                   // 책상
        body.box(0, 1.4, 1.25, 11.2, 1.75, 0.22, 0, dark);               // 화면을 받치는 판
        for (const a of [-5.5, 5.5]) { body.box(a, 0, 1.3, 0.28, 5.5, 0.28, 0, dark); body.box(a, 4.9, -0.3, 0.2, 0.3, 3.4, 0, dark); }
        body.box(0, 5.2, -0.3, 12, 0.22, 4.4, 0, tint.map(c => 0.03 + c * 0.7)); body.box(0, 5.42, -0.3, 11.2, 0.12, 3.6, 0, dark);
        face(faces, [-5.5, 1.45, 1.38], [5.5, 3.1, 1.38], [0.002, 0.498, v + 0.004, v + 0.196]);     // 코스 쪽 이름판
        face(faces, [5.4, 1.6, 1.1], [-5.4, 3.15, 1.24], [0.502, 0.998, v + 0.004, v + 0.196]);      // 레인 쪽 화면
        strip.box(0, 5.1, 1.9, 11.6, 0.09, 0.08, 0, [1, 0.94, 0.82]);
        for (let q = 0; q < 5; q++) if (random() < 0.85) people.push([...put(-4.2 + q * 2.1 + random() * 0.5, 0.7, -0.4 - random() * 0.6), STANDING]);
        // 원점에 만든 것을 제자리로 돌려 옮긴다
        [body, faces, strip].forEach((p, i) => { for (let q = from[i]; q < p.p.length; q += 3) [p.p[q], p.p[q + 1], p.p[q + 2]] = put(p.p[q], p.p[q + 1], p.p[q + 2]); });
        pool(...put(0, 0, -2.5), 8, [0.8, 0.88, 1], 0.4);
    });
    return { people, meshes: [body.mesh(lampLit(paint('perch', { vertexColors: true, roughness: 0.5 }))), faces.mesh(glowing('station', { map: stationMap(anisotropy), color: 0xc4c4c4 })), strip.mesh(glowing('stationlight', { vertexColors: true }))] };
}

/** 해안의 피트. x, w: 피트 건물의 가운데와 길이, front: 차고 앞면의 z, row: 지휘석이 놓이는 z */
export function buildPitWall({ x, w, front, row, pool, anisotropy, lite }) {
    const stations = buildStations(Array.from({ length: 15 }, (_, k) => ({ x: x - w / 2 + 48 + k * 83, y: 0.8, z: row, turn: 0 })), { pool, anisotropy });
    const body = new Pile(), lounge = new Pile(), strip = new Pile(), people = [], random = randomFrom(614);
    const half = w / 2 - 10, tile = 124, base = 9, z = front - 2.9;
    face(lounge, [x - half, base, z], [x + half, base + 9, z], [0, half * 2 / tile, 0, 1]);
    // 라운지 앞 발코니: 유리 난간과 내려다보는 손님들
    for (let q = -half; q <= half; q += 10) body.box(x + q, base, front - 0.3, 0.14, 1.5, 0.14, 0, 0.5);
    body.box(x, base + 1.45, front - 0.3, half * 2, 0.12, 0.2, 0, 0.6);
    strip.box(x, base - 0.35, front + 0.08, half * 2 + 20, 0.22, 0.12, 0, [1, 0.24, 0.14]);
    for (let q = -half + 2; q < half - 2; q += 1.5 + random() * (lite ? 6 : 3)) people.push([x + q, base + 0.35, front - 1.5, STANDING]);

    const inside = glowing('coastglowinglounge', { map: loungeMap(anisotropy, lite) });
    const panes = lounge.mesh(inside), meshes = [body.mesh(paint('coastbalcony', { vertexColors: true, roughness: 0.5 })), panes, strip.mesh(glowing('coastglowingstrip', { vertexColors: true })), ...stations.meshes];
    panes.onBeforeRender = () => inside.color.setScalar(0.42 + 0.5 * NIGHT.value);   // 낮에는 유리 안이 바깥보다 어둡다
    return { meshes, people: [...people, ...stations.people] };
}
