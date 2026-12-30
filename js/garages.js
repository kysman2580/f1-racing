import * as THREE from 'three';
import { Pile, canvasMap, paint, randomFrom } from './pile.js';
import { TEAMS } from './pit-wall.js';
import { NIGHT, WET, lampLit } from './track-look.js';

// 스파의 두 피트 건물에 차고를 채우는 도구. 자리는 js/old-pits.js(서포트 경기)와 js/main-pits.js(본 피트)가 정한다.
// 안쪽은 해가 들지 않으니 빛을 미리 계산해 꼭짓점 색에 넣고, 바깥(셔터, 간판, 앞마당)은 해와 조명탑의 빛을 받는다. 건물 하나에 그리기 호출은 두 번.
export const CREWS = [...TEAMS, ['REDWATER', '#7a1230'], ['OAKHOLM', '#0f6f78'], ['BLUE MILE', '#1c57c4'], ['LAST LIGHT', '#5a2ea0']]; // 모두 지어낸 팀
export const rgb = hex => new THREE.Color(hex).convertSRGBToLinear().toArray(), FONT = '"Titillium Web", "Arial Black", sans-serif';
export const BANNER = CREWS.length, TOWER = CREWS.length + 1, DEEP = 20.3; // 시트의 마지막 두 줄(현수막, 관제탑의 이름판)과, 칸의 깊이
const ROWS = CREWS.length, LINES = ROWS + 2, COLUMNS = { sign: [0, 512], door: [512, 832], back: [832, 1184], side: [1184, 2016], plain: [2024, 2044] };
export const DARK = [0.035, 0.037, 0.042], STEEL = [0.24, 0.25, 0.27], PALE = [0.62, 0.63, 0.64], RUBBER = [0.03, 0.03, 0.033], WHITE = [1, 1, 1];

/** 팀마다 한 줄: 간판, 셔터, 안쪽 벽, 칸막이 벽 */
const sheet = (lite, anisotropy) => canvasMap(lite ? 1024 : 2048, (lite ? 64 : 128) * LINES, g => {
    if (lite) g.scale(0.5, 0.5);
    const H = 128, write = (text, x, y, size, most, align = 'center', style = 'italic 900') => { g.font = `${style} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillText(text, x, y, most); };
    g.fillStyle = '#fff'; g.fillRect(0, 0, 2048, 128 * LINES);
    CREWS.forEach(([name, colour], i) => {
        const y = i * H, number = 11 + i * 9, r = randomFrom(50 + i * 7);
        const slash = (x, w, from, tint) => { g.fillStyle = tint; g.beginPath(); g.moveTo(x + from + 40, y); g.lineTo(x + w, y); g.lineTo(x + w, y + H); g.lineTo(x + from, y + H); g.fill(); };
        // 간판: 어두운 판에 팀 색은 번호 칸과 아래 띠에만
        g.fillStyle = '#15181d'; g.fillRect(0, y, 512, H); slash(0, 512, 392, colour); g.fillStyle = colour; g.fillRect(0, y + 110, 512, 18);
        g.fillStyle = '#f1f3f5'; write(name, 26, y + 58, 74, 350, 'left'); write(number, 462, y + 58, 70, 80);
        // 셔터: 은빛 골과 작은 이름표, 아래의 팀 색 띠
        g.fillStyle = '#8f9398'; g.fillRect(512, y, 320, H); g.fillStyle = colour; g.fillRect(512, y + 108, 320, 12);
        g.fillStyle = 'rgba(24,28,34,0.9)'; write(number, 672, y + 64, 56, 150); write(name, 672, y + 96, 18, 200, 'center', '700');
        for (let q = 0; q < 16; q++) { g.fillStyle = 'rgba(0,0,0,0.24)'; g.fillRect(512, y + q * 8, 320, 2); g.fillStyle = 'rgba(255,255,255,0.16)'; g.fillRect(512, y + q * 8 + 2, 320, 2); }
        g.fillStyle = 'rgba(40,34,26,0.3)'; g.fillRect(512, y + 118, 320, 10); for (let q = 0; q < 14; q++) { g.fillStyle = `rgba(50,44,36,${0.04 + r() * 0.08})`; g.fillRect(512 + r() * 310, y, 3 + r() * 16, H); }
        // 안쪽 벽: 흰 판, 팀 띠, 선반
        g.fillStyle = '#d9dcdf'; g.fillRect(832, y, 352, H); g.fillStyle = '#1b1f25'; g.fillRect(832, y, 352, 44); g.fillStyle = colour; g.fillRect(832, y + 44, 352, 6); g.fillStyle = '#fff'; write(name, 1008, y + 25, 40, 300);
        for (let q = 0; q < 2; q++) { g.fillStyle = '#767b82'; g.fillRect(848, y + 78 + q * 26, 320, 3); for (let x = 852; x < 1150;) { const w = 12 + r() * 26, h = 9 + r() * 12; g.fillStyle = ['#23272e', '#9aa0a8', colour, '#b98a2e', '#3c4552'][r() * 5 | 0]; g.fillRect(x, y + 78 + q * 26 - h, w, h); x += w + 3 + r() * 14; } }
        // 칸막이 벽. 달려오는 차에서 가장 크게 보이지만 앞쪽(왼쪽)만 드러나므로 번호를 앞에 둔다
        g.fillStyle = '#c3c7cb'; g.fillRect(1184, y, 832, H); g.fillStyle = '#3d434b'; g.fillRect(1184, y + 92, 832, 36); g.fillStyle = colour; g.fillRect(1184, y + 84, 832, 8);
        g.fillStyle = colour; write(number, 1262, y + 46, 82, 120); g.fillStyle = '#22262d'; write(name, 1360, y + 48, 62, 560, 'left');
        for (let x = 1184; x < 2016; x += 138) { g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x, y, 2, H); }
    });
    const y = ROWS * H; g.fillStyle = '#101317'; g.fillRect(0, y, 512, H); g.fillStyle = '#c8161d'; g.beginPath(); g.moveTo(0, y); g.lineTo(54, y); g.lineTo(18, y + H); g.lineTo(0, y + H); g.fill(); g.fillRect(0, y + 116, 512, 12);
    g.fillStyle = '#f1f3f5'; write('SUPPORT PADDOCK', 282, y + 48, 54, 420); g.fillStyle = '#9aa1aa'; write('KYSMAN RACE WEEKEND', 282, y + 90, 27, 420, 'center', '700');
    { const y = (ROWS + 1) * H; g.fillStyle = '#15181d'; g.fillRect(0, y, 512, H); g.fillStyle = '#c8161d'; g.fillRect(0, y, 14, H); g.fillStyle = '#f1f3f5'; write('RACE CONTROL', 262, y + 68, 78, 460); }
}, anisotropy);
export const patch = (part, team) => { const [a, b] = COLUMNS[part]; return part === 'plain' ? [2034 / 2048, 2034 / 2048, 0.5, 0.5] : [(a + 1.5) / 2048, (b - 1.5) / 2048, 1 - (team + 1) / LINES + 0.002, 1 - team / LINES - 0.002]; };

let shared = null;
/** 두 건물이 한 장을 함께 쓴다. 서킷을 다시 놓으면 새로 그린다 */
const sheetFor = (lite, anisotropy) => shared ||= sheet(lite, anisotropy);

/** 차고 안의 밝기. e: 앞에서 들어간 깊이. 밖에서 드는 빛과 천장 등 */
const inside = e => 0.3 + 0.42 * Math.exp(-Math.max(0, e) / 5) + 0.1 * Math.cos(Math.max(0, Math.min(DEEP, e)) / DEEP * 12.6);

export class GarageKit {
    constructor({ lite, anisotropy }, random) {
        const room = new Pile(), yard = new Pile(), plain = patch('plain');
        Object.assign(this, { room, yard, plain, lite, anisotropy, random, people: [], lights: [] });
        /** 네 귀퉁이 [왼아래, 오른아래, 왼위, 오른위]. shades: 귀퉁이마다의 색 */
        this.sheetOn = (pile, corners, [u0, u1, v0, v1], shades) => { const q = corners.map((c, i) => pile.point(...c, i % 2 ? u1 : u0, i > 1 ? v1 : v0, shades[i])); pile.quad(q[0], q[1], q[2], q[3]); };
        /** 바깥의 상자. 그림이 비치지 않게 흰 칸만 가리킨다 */
        this.crate = (...a) => { const from = yard.uv.length; yard.box(...a); for (let i = from; i < yard.uv.length; i += 2) { yard.uv[i] = plain[0]; yard.uv[i + 1] = plain[2]; } };
        const tyre = (pile, x, y, z, light) => {
            const n = lite ? 8 : 14, ring = (r, up, shade) => Array.from({ length: n }, (_, i) => { const c = Math.cos(i / n * 6.283), s = Math.sin(i / n * 6.283); return pile.point(x + c * r, y + up, z + s * r, plain[0], plain[2], shade.map(v => v * light)); });
            const [low, belly, high, lip, hub] = [ring(0.86, 0, DARK.map(v => v * 0.5)), ring(0.95, 0.4, RUBBER), ring(0.86, 0.8, RUBBER.map(v => v * 1.6)), ring(0.55, 0.8, RUBBER), ring(0.5, 0.72, STEEL)];
            for (let i = 0; i < n; i++) { const j = (i + 1) % n; for (const [a, b] of [[low, belly], [belly, high], [high, lip], [lip, hub]]) pile.quad(a[j], a[i], b[j], b[i]); if (i > 1) pile.i.push(hub[0], hub[i], hub[i - 1]); }
        };
        this.tyre = tyre;
    }
    stand(x, y, z) { this.people.push([x, y + 0.35, z, 1.72, true]); }

    /**
     * 칸 하나. at(a, e, up): 바닥 위의 자리, under(a, e, y): 천장 높이의 자리, lean: 앞을 보는 방향. a는 왼쪽(0)에서 오른쪽(1), e는 안쪽으로 들어간 깊이
     * 칸 안에 물건을 놓는 함수들을 돌려준다
     */
    bay({ at, under, top, lean, team, left = true, right = true }) {
        const { room, plain, sheetOn, tyre, lite } = this, tint = rgb(CREWS[team][1]);
        const lit = (e, k = 1) => { const v = inside(e) * k; return [v, v, v]; }, steps = lite ? 3 : 6;
        for (let q = 0; q < steps; q++) {
            const e0 = q / steps * DEEP, e1 = (q + 1) / steps * DEEP, [u0, u1, v0, v1] = patch('side', team), mid = t => u0 + (u1 - u0) * t;
            // 먼 쪽 칸막이(a=1)는 달려오는 차를 마주 본다. 글자는 안쪽에서 바깥쪽으로 읽힌다
            if (right) sheetOn(room, [at(0.992, e0), at(0.992, e1), under(0.992, e0), under(0.992, e1)], [mid(q / steps), mid((q + 1) / steps), v0, v1], [lit(e0, 0.8), lit(e1, 0.8), lit(e0), lit(e1)]);
            if (left) sheetOn(room, [at(0.045, e1), at(0.045, e0), under(0.045, e1), under(0.045, e0)], [mid(1 - (q + 1) / steps), mid(1 - q / steps), v0, v1], [lit(e1, 0.8), lit(e0, 0.8), lit(e1), lit(e0)]);
            sheetOn(room, [at(0, e0, 0.12), at(1, e0, 0.12), at(0, e1, 0.12), at(1, e1, 0.12)], plain, [lit(e0, 0.42), lit(e0, 0.42), lit(e1, 0.5), lit(e1, 0.5)]);
            sheetOn(room, [under(1, e0), under(0, e0), under(1, e1), under(0, e1)], plain, [lit(e0, 0.4), lit(e0, 0.4), lit(e1, 0.45), lit(e1, 0.45)]);
        }
        sheetOn(room, [at(1, DEEP), at(0, DEEP), under(1, DEEP), under(0, DEEP)], patch('back', team), [lit(DEEP, 0.8), lit(DEEP, 0.8), lit(DEEP, 1.05), lit(DEEP, 1.05)]);
        for (const a of [0.24, 0.76]) for (const [e0, e1] of [[3, 8.5], [11.5, 17]]) sheetOn(room, [under(a + 0.025, e0, top - 0.3), under(a - 0.025, e0, top - 0.3), under(a + 0.025, e1, top - 0.3), under(a - 0.025, e1, top - 0.3)], plain, Array(4).fill([1.5, 1.55, 1.6]));
        const stripe = () => {
            for (const a of [0.12, 0.85]) sheetOn(room, [at(a, 0.4, 0.16), at(a + 0.03, 0.4, 0.16), at(a, DEEP, 0.16), at(a + 0.03, DEEP, 0.16)], plain, [0.4, 0.4, DEEP, DEEP].map(e => tint.map(c => c * inside(e))));
        };

        /** 칸 안에 놓는 상자. 면마다 천장 등을 받는 만큼 밝기가 다르다 */
        const [cos, sin] = [Math.cos(lean), Math.sin(lean)], block = (a, e, up, w, h, d, shade) => {
            const [x, y, z] = at(a, e, up), v = inside(e), p = (i, j, q) => [x + i * w / 2 * cos + q * d / 2 * sin, y + j * h, z - i * w / 2 * sin + q * d / 2 * cos];
            const side = (c, bright) => sheetOn(room, c, plain, Array(4).fill(shade.map(s => s * v * bright)));
            side([p(-1, 0, 1), p(1, 0, 1), p(-1, 1, 1), p(1, 1, 1)], 0.95); side([p(1, 0, 1), p(1, 0, -1), p(1, 1, 1), p(1, 1, -1)], 0.62); side([p(-1, 0, -1), p(-1, 0, 1), p(-1, 1, -1), p(-1, 1, 1)], 0.62); side([p(-1, 1, 1), p(1, 1, 1), p(-1, 1, -1), p(1, 1, -1)], 1.35);
        };
        // 공구함: 서랍 줄과 상판
        const chest = (a, e) => { block(a, e, 0.15, 1.7, 2.3, 3.6, tint); block(a, e, 2.45, 1.8, 0.14, 3.7, STEEL); for (let q = 0; q < 4; q++) block(a, e + 0.02, 0.5 + q * 0.5, 1.74, 0.05, 3.62, DARK); };
        const stack = (a, e, n) => { const [x, y, z] = at(a, e, 0.12); for (let q = 0; q < n; q++) tyre(room, x, y + q * 0.83, z, inside(e) * 1.3); };
        /** 천장에 매달린 화면 */
        const screen = () => { block(0.5, 1.6, top - at(0.5, 1.6)[1] - 3.9, 2.6, 1.5, 0.16, DARK); { const [x, , z] = at(0.5, 1.6), y = top - 3.75, p = (i, up) => [x + i * cos + 0.1 * sin, y + up, z - i * sin + 0.1 * cos]; sheetOn(room, [p(-1.2, 0), p(1.2, 0), p(-1.2, 1.2), p(1.2, 1.2)], plain, [[0.1, 0.3, 0.5], [0.06, 0.12, 0.2], [0.5, 0.6, 0.7], [0.15, 0.45, 0.3]]); } };
        const car = (nose, striped) => tourer({ at, room, plain, tint, cos, sin, lite, nose, stripe: striped });
        const racer = nose => formula({ at, room, plain, tint, cos, sin, lite, nose, block, sheetOn });
        return { tint, lit, stripe, block, chest, stack, screen, car, racer };
    }

    /** name: 재질의 이름 */
    finish(name) {
        const map = sheetFor(this.lite, this.anisotropy), glow = new THREE.MeshBasicMaterial({ name: name + 'inside', map, vertexColors: true, side: THREE.DoubleSide });
        const deep = this.room.mesh(glow); deep.onBeforeRender = () => glow.color.setScalar(0.9 - 0.12 * NIGHT.value - 0.2 * WET.value * (1 - NIGHT.value));
        return { people: this.people, lights: this.lights, meshes: [deep, this.yard.mesh(lampLit(paint(name, { map, vertexColors: true, roughness: 0.55, side: THREE.DoubleSide })))] };
    }
}

/** 정비 중인 투어링카. 단면을 이어 만든 차체라 모서리가 둥글다. 앞머리가 코스를 본다 */
function tourer({ at, room, plain, tint, cos, sin, lite, nose, stripe }) {
    // [앞에서부터의 거리, 반폭, 밑, 어깨 높이, 지붕 높이, 지붕 반폭]
    const S = [[0, 1.5, 0.75, 1.15, 1.3, 1.1], [0.35, 2.15, 0.45, 1.35, 1.62, 1.5], [1.2, 2.45, 0.4, 1.6, 1.92, 1.7], [3.6, 2.5, 0.4, 1.9, 2.2, 1.75], [5.2, 2.45, 0.4, 2.05, 3.35, 1.45], [6.4, 2.45, 0.4, 2.1, 3.6, 1.42], [8.2, 2.5, 0.4, 2.15, 3.45, 1.38], [9.9, 2.5, 0.42, 2.2, 2.6, 1.5], [11, 2.3, 0.5, 2.1, 2.4, 1.5], [11.4, 1.9, 0.8, 1.8, 2, 1.4]];
    const n = lite ? 10 : 16, ring = ([e, w, low, belt, high, roof]) => Array.from({ length: n + 1 }, (_, j) => { const t = j / n * 2 - 1, q = Math.abs(t), s = Math.sign(t); return q > 0.72 ? [s * w * (0.94 + 0.06 * Math.sin((1 - q) / 0.28 * 3.14)), low + (belt - low) * (1 - q) / 0.28] : q > 0.42 ? [s * (roof + (w - roof) * ((q - 0.42) / 0.3) ** 1.3), belt + (high - belt) * (1 - (q - 0.42) / 0.3) ** 0.85] : [s * roof * q / 0.42, high + 0.12 * (1 - (q / 0.42) ** 2)]; });
    const [x0, , z0] = at(0.5, 0), put = (a, up, e) => { const [, y] = at(0.5, e); return [x0 + a * cos - e * sin, y + up, z0 - a * sin - e * cos]; }, rings = S.map(ring);
    const rows = rings.map((r, i) => r.map(([a, up], j) => {
        const [pa, pb] = [r[Math.max(0, j - 1)], r[Math.min(n, j + 1)]], [ia, ib] = [Math.max(0, i - 1), Math.min(rings.length - 1, i + 1)], across = [pb[0] - pa[0], pb[1] - pa[1], 0], along = [rings[ib][j][0] - rings[ia][j][0], rings[ib][j][1] - rings[ia][j][1], S[ib][0] - S[ia][0]];
        const c = [across[1] * along[2], -across[0] * along[2], across[0] * along[1] - across[1] * along[0]], l = Math.hypot(...c) || 1, upward = Math.abs(c[1] / l), front = Math.max(0, Math.abs(c[2] / l) * (i < rings.length / 2 ? 1 : -1)), e = nose + S[i][0];
        const glass = i >= 4 && i <= 6 && Math.abs(j / n * 2 - 1) > 0.42 && Math.abs(j / n * 2 - 1) < 0.7, v = inside(e) * (0.45 + 0.9 * upward ** 2 + 0.6 * front), base = glass ? [0.03, 0.04, 0.05] : stripe && Math.abs(j / n - 0.5) < 0.1 ? PALE : tint;
        // 천장 등이 비친 윤기
        const gloss = upward ** 14 * 0.12 * inside(e); return room.point(...put(a, up, e), plain[0], plain[2], base.map(b => b * v + gloss));
    }));
    for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) room.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j], rows[i + 1][j + 1]);
    const fan = (i, shade) => { const c = room.point(...put(0, 1.1, nose + S[i][0]), plain[0], plain[2], shade); for (let j = 0; j < n; j++) room.i.push(c, rows[i][j], rows[i][j + 1]); }; fan(0, DARK); fan(rows.length - 1, DARK);
    for (const s of [-1, 1]) {
        for (const e of [2.3, 9.2]) for (const [r, shade, out] of [[1.02, RUBBER, 0.06], [0.66, [0.34, 0.35, 0.37], 0.09], [0.2, DARK, 0.11]]) { const c = room.point(...put(s * (2.46 + out), 1.02, nose + e), plain[0], plain[2], shade), m = lite ? 8 : 14, q = Array.from({ length: m }, (_, i) => room.point(...put(s * (2.46 + out), 1.02 + Math.sin(i / m * 6.283) * r, nose + e + Math.cos(i / m * 6.283) * r), plain[0], plain[2], shade)); q.forEach((p, i) => room.i.push(c, p, q[(i + 1) % m])); }
        const lamp = [[-0.36, 1.1], [0.36, 1.18], [-0.3, 1.42], [0.36, 1.5]].map(([a, up]) => room.point(...put(s * 1.5 + a, up, nose + 0.12), plain[0], plain[2], [1.1, 1.12, 1.15])); room.quad(lamp[0], lamp[1], lamp[2], lamp[3]);
    }
}

/** 받침대 위의 경주차. 코, 옆구리, 날개, 드러난 바퀴 */
function formula({ at, room, plain, tint, cos, sin, lite, nose, block, sheetOn }) {
    const [x0, , z0] = at(0.5, 0), put = (a, up, e) => { const [, y] = at(0.5, e); return [x0 + a * cos - e * sin, y + up + 0.35, z0 - a * sin - e * cos]; }, n = lite ? 8 : 14;
    // 차체의 단면 [앞에서부터의 거리, 반폭, 밑, 위]
    const tube = (sections, colour) => {
        const rows = sections.map(([e, w, low, high, off = 0]) => Array.from({ length: n + 1 }, (_, j) => { const t = j / n * 6.283, up = Math.sin(t), v = inside(nose + e) * (0.62 + 0.55 * Math.max(0, up) ** 2 - 0.25 * Math.max(0, -up)); return room.point(...put(off + Math.cos(t) * w, (low + high) / 2 + up * (high - low) / 2, nose + e), plain[0], plain[2], colour.map(c => c * v + Math.max(0, up) ** 12 * 0.1 * v)); }));
        for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < n; j++) room.quad(rows[i][j], rows[i][j + 1], rows[i + 1][j], rows[i + 1][j + 1]);
        for (const r of [rows[0], rows.at(-1)]) for (let j = 1; j < n - 1; j++) room.i.push(r[0], r[j], r[j + 1]);
    };
    tube([[0.1, 0.2, 0.42, 0.6], [1.4, 0.36, 0.4, 0.86], [3.2, 0.5, 0.36, 1.12], [4.1, 0.55, 0.34, 1.2]], tint);
    tube([[4.1, 0.55, 0.34, 1.2], [5, 0.5, 0.34, 1.9], [5.6, 0.42, 0.4, 2], [7.4, 0.24, 0.5, 1.45], [8.3, 0.12, 0.6, 1]], tint);
    for (const s of [-1, 1]) tube([[3.5, 0.44, 0.42, 1.02, s * 0.95], [4.6, 0.56, 0.36, 1.06, s * 0.92], [6.2, 0.42, 0.36, 0.86, s * 0.72], [7.6, 0.14, 0.38, 0.62, s * 0.4]], s > 0 ? tint : tint.map(c => c * 0.9));
    const wing = (e, up, w, d, shade) => { const v = inside(nose + e), q = [[-w, up, e], [w, up, e], [-w, up + 0.12, e + d], [w, up + 0.12, e + d]].map(([a, b, c]) => put(a, b, nose + c)); sheetOn(room, q, plain, Array(4).fill(shade.map(c => c * v * 1.3))); };
    wing(-0.1, 0.2, 1.75, 0.55, tint); wing(0.45, 0.3, 1.75, 0.4, PALE); wing(8, 1.7, 1.25, 0.5, tint); wing(8.4, 1.95, 1.25, 0.4, DARK);
    const plate = (a, e0, e1, low, high, shade) => sheetOn(room, [put(a, low, nose + e0), put(a, low, nose + e1), put(a, high, nose + e0), put(a, high, nose + e1)], plain, Array(4).fill(shade.map(c => c * inside(nose + e0))));
    for (const s of [-1, 1]) { plate(s * 1.75, -0.1, 0.95, 0.12, 0.5, DARK); plate(s * 1.25, 7.8, 8.9, 0.9, 2.15, tint); }
    // 헤일로와 조종석
    tube([[3.9, 0.3, 1.16, 1.24], [5, 0.3, 1.2, 1.3]], DARK); wing(3.75, 1.5, 0.08, 0.35, DARK); for (const s of [-1, 1]) plate(s * 0.42, 4, 5.1, 1.55, 1.66, DARK);
    for (const s of [-1, 1]) for (const [e, w] of [[1.7, 0.55], [7.3, 0.7]]) {
        const r = 0.92, m = lite ? 10 : 18, v = inside(nose + e), rim = (a, k, shade) => Array.from({ length: m }, (_, i) => room.point(...put(a, 0.56 + Math.sin(i / m * 6.283) * k, nose + e + Math.cos(i / m * 6.283) * k), plain[0], plain[2], shade.map(c => c * v * (1.1 + 0.6 * Math.max(0, Math.sin(i / m * 6.283))))));
        const near = s * 1.15, far = s * (1.15 + w), rows = [rim(near, r * 0.94, RUBBER), rim(near + s * 0.07, r, RUBBER), rim(far - s * 0.07, r, RUBBER), rim(far, r * 0.94, RUBBER), rim(far + s * 0.01, r * 0.62, RUBBER.map(c => c * 1.4)), rim(far - s * 0.03, r * 0.58, STEEL)];
        for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < m; j++) room.quad(rows[i][j], rows[i][(j + 1) % m], rows[i + 1][j], rows[i + 1][(j + 1) % m]);
        const last = rows.at(-1); for (let j = 1; j < m - 1; j++) room.i.push(last[0], last[j], last[j + 1]);
    }
    for (const e of [2.6, 6.4]) block(0.5, nose + e, 0.12, 0.9, 0.56, 0.5, STEEL); // 받침대
}
