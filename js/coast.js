import * as THREE from 'three';
import { lightCorners } from './neon.js';
import { lightOutfield } from './outfield.js';
import { buildPark } from './park.js';
import { onPark } from './park-plan.js';
import { TEAMS, buildPitWall } from './pit-wall.js';
import { fillRows } from './seating.js';
import { GAP, HALF, PIT_GAP, PIT_WALL, PIT_Z, pitEdge, wallDistance } from './coast-path.js';
import { NIGHT, WET } from './track-look.js';
import { Pile, canvasMap, paint, randomFrom, sharing } from './pile.js';
import { ASH, BUSH, OLIVE, drawPalm, growPalm, plantGrove } from './grove.js';

const _view = new THREE.Vector4(); // 지금 그리는 화면의 크기

// 해안 야간 서킷의 모습. 재질 이름은 원본 서킷과 같은 규칙을 쓴다(road, rmbl, grass, grdrl, bld…): track-look.js가 이름을 보고 질감을 입히고, 물리도 이름으로 노면을 가린다.

const KERB = 2.4, ROWS = 460;                     // 연석 폭, 한 덩어리의 줄 수
const MOWN = 0x2a3b18;                            // 깎은 풀밭의 밝은 줄
const SHORE = 96, SEA = -3.2;                     // 바다가 시작되는 z, 해수면
const mod = (i, n) => ((i % n) + n) % n, clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, ease = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const tone = (a, b, t) => Array.isArray(a) ? a.map((v, c) => mix(v, b[c], t)) : a === undefined ? a : mix(a, b, t);
/** 굽은 곳은 한 칸(8)을 더 잘게 나눈다. 직선은 그대로 둔다 */
const slices = (centre, i) => { const bend = Math.max(Math.abs(centre[i].bend), Math.abs(centre[mod(i + 1, centre.length)].bend)); return bend > 0.006 ? 4 : bend > 0.0016 ? 2 : 1; };
/** i번째 점과 다음 점 사이를 곡선으로 이은 자리 */
function between(centre, i, t) {
    const a = centre[i], b = centre[mod(i + 1, centre.length)], q = 1 - t, keep = q * q * (1 + 2 * t), long = Math.hypot(b.x - a.x, b.z - a.z), from = long * t * q * q, to = long * t * t * q;
    const fx = mix(a.fx, b.fx, t), fz = mix(a.fz, b.fz, t), size = Math.hypot(fx, fz);
    return { x: a.x * keep + b.x * (1 - keep) + a.fx * from - b.fx * to, y: mix(a.y, b.y, t), z: a.z * keep + b.z * (1 - keep) + a.fz * from - b.fz * to, fx: fx / size, fz: fz / size };
}

/** 중심선을 따라 이어지는 띠. lanes(i): 그 줄의 [옆 거리, 높이] 목록 */
function ribbon(centre, lanes, material, { solid = true, v = 1 / 26, skip = () => false } = {}) {
    const n = centre.length, group = [];
    for (let from = 0; from < n; from += ROWS) {
        const pile = new Pile(), rows = Math.min(ROWS, n - from); let wide = 0, row = 0;
        for (let r = 0; r <= rows; r++) {
            const i = (from + r) % n, list = lanes(i), last = r === rows, cuts = last ? 1 : slices(centre, i), next = cuts > 1 ? lanes((i + 1) % n) : list, hidden = last || skip(i); wide = list.length;
            for (let cut = 0; cut < cuts; cut++, row++) {
                const t = cut / cuts, c = cut ? between(centre, i, t) : centre[i];
                list.forEach(([lat, up, shade], k) => { const to = next[k] || [lat, up, shade], side = mix(lat, to[0], t); pile.point(c.x - c.fz * side, c.y + mix(up, to[1], t), c.z + c.fx * side, k / (wide - 1), (from + r + t) * 8 * v, cut ? tone(shade, to[2], t) : shade); });
                if (!hidden) for (let k = 0; k < wide - 1; k++) { const a = row * wide + k; pile.quad(a, a + 1, a + wide, a + wide + 1); }
            }
        }
        if (pile.i.length) group.push(pile.mesh(material, solid));
    }
    return group;
}

/** 넓게 퍼진 언덕의 높낮이 */
const swell = (x, z) => Math.sin(x * 0.0021 + 1.3) * Math.cos(z * 0.0026 - 0.4) * 0.5 + Math.sin(x * 0.0047 - z * 0.0035) * 0.28 + Math.sin(x * 0.011 + z * 0.009 + 2) * 0.12 + 0.5;

/** 띠를 따라 가로로 이어지는 그림 */

/** 앞에서 들여다본 차고 다섯 칸: 팀 이름을 단 머리판, 조명, 공구함, 타이어 */
function garages(anisotropy) {
    return canvasMap(2560, 128, (g, W, H) => {
        TEAMS.forEach(([name, colour], i) => {
            const x = i * 512, w = 512, r = randomFrom(31 + i * 7), back = g.createLinearGradient(0, 30, 0, H); back.addColorStop(0, '#f4f1e8'); back.addColorStop(0.55, '#bdbab2'); back.addColorStop(0.8, '#8f8d88'); back.addColorStop(1, '#5e5d5b');
            g.fillStyle = back; g.fillRect(x, 0, w, H);
            for (const s of [0, 1]) { const f = g.createLinearGradient(x + (s ? w : 0), 0, x + (s ? w - 90 : 90), 0); f.addColorStop(0, 'rgba(20,20,24,0.75)'); f.addColorStop(1, 'rgba(20,20,24,0)'); g.fillStyle = f; g.fillRect(x + s * (w - 90), 0, 90, H); }
            g.fillStyle = colour; g.fillRect(x + 90, 40, w - 180, 34); g.fillStyle = '#fff'; g.font = 'italic 900 24px "Titillium Web", "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(name, x + w / 2, 58);
            for (let k = 0; k < 7; k++) { const q = x + 96 + k * 47, h = 16 + r() * 12; g.fillStyle = k % 3 ? '#2a2c31' : colour; g.fillRect(q, 110 - h, 36, h); g.fillStyle = 'rgba(255,255,255,0.25)'; for (let e = 1; e < 3; e++) g.fillRect(q + 3, 110 - h + e * h / 3, 30, 1.5); }
            for (const q of [30, 62, w - 62, w - 30]) for (let e = 0; e < 3; e++) { g.fillStyle = '#121315'; g.fillRect(x + q - 14, 100 - e * 13, 28, 12); g.fillStyle = ['#c8161d', '#d9b514', '#d8dadc'][e]; g.fillRect(x + q - 14, 105 - e * 13, 28, 1.6); }
            g.fillStyle = '#fffef6'; for (let k = 0; k < 4; k++) g.fillRect(x + 80 + k * 94, 26, 70, 4);
            g.fillStyle = '#0e1014'; g.fillRect(x, 0, w, 22); g.fillStyle = colour; g.fillRect(x, 18, w, 4); g.fillStyle = '#eef0f2'; g.font = '700 14px "Titillium Web", sans-serif'; g.fillText(name + ' RACING', x + w / 2, 10);
        });
    }, anisotropy);
}

export function buildCoast({ centre, pits }, line, { anisotropy, lite }) {
    const root = new THREE.Group(), n = centre.length, [left, right] = wallDistance(centre), random = randomFrom(77), add = (...m) => m.flat().forEach(x => root.add(x));
    const at = (s, lat = 0) => { const f = mod(s / 8, n), i = Math.floor(f), c = centre[i], b = centre[(i + 1) % n], t = f - i, x = mix(c.x, b.x, t), z = mix(c.z, b.z, t); return { x: x - c.fz * lat, y: mix(c.y, b.y, t), z: z + c.fx * lat, fx: c.fx, fz: c.fz, turn: Math.atan2(c.fx, c.fz) }; };

    // 오른쪽 방호벽은 피트 구간에서 바깥벽이 되고, 그 안쪽에 피트 벽이 따로 선다
    const within = (i, [a, b]) => centre[i].z > -6 && centre[i].x <= a && centre[i].x >= b, inPits = (i, side = 1) => side > 0 && within(i, PIT_GAP), pitWall = i => within(i, PIT_WALL) && within((i + 1) % n, PIT_WALL), edge = i => pitEdge(centre[i].x);

    // ───── 노면 ─────
    const asphalt = canvasMap(512, 512, (g, w, h) => {
        g.fillStyle = '#5b5d60'; g.fillRect(0, 0, w, h);
        const r = randomFrom(5); for (let i = 0; i < 500; i++) { const v = 78 + r() * 34; g.fillStyle = `rgba(${v},${v + 1},${v + 3},0.25)`; g.fillRect(r() * w, r() * h, 2 + r() * 5, 20 + r() * 120); }
        g.fillStyle = '#e4e5e2'; for (const x of [0.3, 25.25]) g.fillRect(x / 26 * w, 0, 0.45 / 26 * w, h); // 가장자리 흰 선
    }, anisotropy);
    const road = paint('coastroadroad', { map: asphalt });
    add(ribbon(centre, i => [[-HALF, 0], [-HALF / 2, 0.03], [0, 0.05], [HALF / 2, 0.03], [HALF, 0]], road));
    const apron = paint('coastroadroadside', { color: 0x4b4d50 }), curved = i => Math.abs(centre[i].bend);
    const light = paint('coastgrassmown', { color: MOWN, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 }), mownRows = [];
    for (const side of [-1, 1]) {
        const wall = side < 0 ? left : right, strip = list => side < 0 ? list.reverse() : list;
        add(ribbon(centre, i => strip([[side * HALF, 0], [side * (HALF + KERB + 0.6), -0.03]]), apron));
        // 연석: 코너 안쪽과, 빠져나가는 바깥쪽
        const kerbed = centre.map((c, i) => { for (let d = -3; d <= 3; d++) if (centre[mod(i + d, n)].bend * side > 0.0026) return true; for (let d = 2; d <= 14; d++) if (-centre[mod(i - d, n)].bend * side > 0.004 && Math.abs(c.bend) < 0.007) return true; return false; });
        const stripes = canvasMap(64, 128, (g, w, h) => { g.fillStyle = '#d8d9d6'; g.fillRect(0, 0, w, h); g.fillStyle = '#1c4fb0'; g.fillRect(0, 0, w, h / 2); }, anisotropy);
        add(ribbon(centre, i => strip([[side * (HALF - 0.1), 0.01], [side * (HALF + 0.5), 0.09], [side * (HALF + KERB - 0.3), 0.13], [side * (HALF + KERB), 0]]), paint('coastrmbl', { map: stripes }), { v: 1 / 8, skip: i => !kerbed[i] }));
        // 풀밭과 모래밭(넓은 탈출 구역)
        const sandy = i => wall[i] > GAP + 9, turf = paint('coastgrass', { color: 0x1d2a12 }), sand = paint('coastgrasssand', { color: 0x5c5038 }), paved = i => wall[i] < GAP - 4;
        const verge = (from, to) => i => strip([0, 0.33, 0.67, 1].map(t => [side * mix(from(i), to(i), t), -0.04 - 0.1 * t]));
        const inner = i => HALF + KERB + 0.6, rim = i => sandy(i) ? HALF + 8 : wall[i] + 0.4, pit = i => inPits(i, side);
        add(ribbon(centre, verge(inner, rim), turf, { skip: i => paved(i) || pit(i) }), ribbon(centre, verge(rim, i => wall[i] + 0.4), sand, { skip: i => !sandy(i) && !sandy((i + 1) % n) }), ribbon(centre, verge(inner, i => wall[i] + 0.4), apron, { skip: i => !paved(i) || pit(i) }));
        // 코너 안쪽의 넓은 풀밭은 깎은 줄이 번갈아 보인다. 바닥은 그대로이고 색만 다르다
        const mown = centre.map((_, i) => { if (paved(i) || pit(i) || sandy(i)) return false; for (let d = -14; d <= 14; d += 2) if (centre[mod(i + d, n)].bend * side > 0.0036) return true; return false; });
        mownRows.push(...ribbon(centre, i => strip([0, 0.33, 0.67, 1].map(t => [side * mix(inner(i) + 0.5, wall[i] - 0.3, t), -0.02 - 0.1 * t])), light, { solid: false, skip: i => i % 2 || !mown[i] || !mown[(i + 1) % n] }));
        add(ribbon(centre, i => strip([[side * wall[i], -0.14], [side * (wall[i] + 14), -0.5]]), turf, { skip: i => paved(i) || pit(i) }));
        // 방호벽: 두 줄로 튀어나온 가드레일, 직선에서는 콘크리트
        const rail = paint('coastgrdrl', { color: 0xffffff, side: THREE.DoubleSide }), block = paint('coastsegwall', { color: 0xa9aaa6, side: THREE.DoubleSide });
        // 위에서 아래로: 골이 두 개씩 진 강판 두 줄, 그 밑은 안쪽으로 물러난 기둥 자리 (js/track-look.js의 armco가 이 순서로 칠한다)
        const beams = [[0, 1.36], [-0.16, 1.26], [-0.05, 1.12], [-0.16, 0.98], [0, 0.88], [0.02, 0.82], [-0.14, 0.72], [-0.04, 0.58], [-0.14, 0.44], [0.02, 0.34], [0.12, 0.33], [0.12, -0.35]];
        const rails = ribbon(centre, i => strip(beams.map(([out, up]) => [side * (wall[i] + out), up])), rail, { v: 1 / 11.6, skip: i => paved(i) || pit(i) }); if (side < 0) for (const m of rails) { const { uv } = m.geometry.attributes; for (let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k)); }
        add(rails);
        add(ribbon(centre, i => strip([[side * (wall[i] - 0.25), -0.2], [side * (wall[i] - 0.12), 1.25], [side * (wall[i] + 0.3), 1.25], [side * (wall[i] + 0.3), -0.5]]), block, { skip: i => pit(i) ? !pitWall(i) : !paved(i), v: 1 / 12 }));
        if (side < 0) continue;
        // 피트: 갈라지는 길부터 차고 앞까지 이어진 바닥과 바깥벽(차고 앞은 건물이 벽이다)
        const garage = i => centre[i].x < 1000 && centre[i].x > -240;
        add(ribbon(centre, i => [[HALF + KERB + 0.6, -0.03], [(HALF + KERB + 1 + edge(i)) / 2, -0.03], [edge(i) + 1, -0.03]], paint('coastroadpit', { color: 0x54565a }), { skip: i => !pit(i) }));
        add(ribbon(centre, i => [[edge(i) - 0.25, -0.2], [edge(i) - 0.12, 1.25], [edge(i) + 0.3, 1.25], [edge(i) + 0.3, -0.5]], block, { skip: i => !pit(i) || garage(i), v: 1 / 12 }), ribbon(centre, i => [[edge(i), -0.14], [edge(i) + 14, -0.7]], turf, { skip: i => !pit(i) || garage(i) }));
    }

    { const all = new Pile(); for (const { geometry: g } of mownRows) { const from = all.p.length / 3; for (const v of g.index.array) all.i.push(v + from); for (const v of g.attributes.position.array) all.p.push(v); for (const v of g.attributes.uv.array) all.uv.push(v); } add(all.mesh(light)); } // 한 번에 그린다

    // 타이어 벽: 넓은 탈출 구역 끝에 쌓는다. 앞면의 타이어 모양은 js/track-look.js의 stack, 윗면은 구멍이 보이는 타이어
    const topMap = canvasMap(64, 64, (g, w, h) => {
        g.fillStyle = '#030304'; g.fillRect(0, 0, w, h);
        const f = g.createRadialGradient(32, 32, 12, 32, 32, 31); f.addColorStop(0, '#000'); f.addColorStop(0.12, '#1d1e21'); f.addColorStop(0.55, '#35363a'); f.addColorStop(1, '#0c0c0e');
        g.fillStyle = f; g.beginPath(); g.arc(32, 32, 31, 0, 7); g.arc(32, 32, 12, 0, 7, true); g.fill();
    }, anisotropy);
    const stacked = paint('coastsegwalltyre', { side: THREE.DoubleSide }), stackTop = paint('coasttyretop', { map: topMap }), TYRE = 1.8;
    for (const [side, wall] of [[-1, left], [1, right]]) {
        const strip = list => side < 0 ? list.reverse() : list, bare = i => !(wall[i] > GAP + 12 && wall[(i + 1) % n] > GAP + 12);
        const fronts = ribbon(centre, i => strip([[side * (wall[i] - 1.9), -0.25], [side * (wall[i] - 1.86), 1.75]]), stacked, { v: 1 / TYRE, skip: bare }); if (side < 0) for (const m of fronts) { const { uv } = m.geometry.attributes; for (let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k)); }
        add(fronts, ribbon(centre, i => strip([[side * (wall[i] - 1.86), 1.75], [side * (wall[i] + 0.2), 1.75]]), stackTop, { solid: false, v: 1 / TYRE, skip: bare }));
    }

    // 철망: 관중과 도로 사이. 기둥은 위에서 코스 쪽으로 꺾인다
    const wire = canvasMap(128, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.strokeStyle = 'rgba(150,156,162,0.95)'; g.lineWidth = 3; for (let k = -4; k < 8; k++) for (const d of [-1, 1]) { g.beginPath(); g.moveTo(k * 32, d > 0 ? 0 : h); g.lineTo(k * 32 + 128, d > 0 ? h : 0); g.stroke(); } g.fillStyle = 'rgba(120,126,132,1)'; g.fillRect(0, 0, w, 4); }, anisotropy);
    const mesh = paint('coastfence', { map: wire, transparent: true, depthWrite: false, side: THREE.DoubleSide, metalness: 0.2, roughness: 0.6 }), posts = new Pile(), FENCE = [[0.35, 1.2, 0], [0.35, 5.2, 4], [-0.6, 6.6, 5.7]];
    for (const [side, wall] of [[-1, left], [1, right]]) {
        const open = i => { const k = Math.floor(i / 6) * 6; return !(wall[k] < GAP - 2 || wall[k] > GAP + 5) || inPits(i, side); };
        const strips = ribbon(centre, i => FENCE.map(([out, up]) => [side * (wall[i] + out), up]), mesh, { solid: false, v: 1 / 2, skip: open });
        for (const m of strips) { const { uv } = m.geometry.attributes; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getY(k), FENCE[k % 3][2] / 2); m.renderOrder = 2; add(m); }
        for (let i = 0; i < n; i += 3) { if (open(i)) continue; const c = centre[i], q = ([out, up]) => { const lat = side * (wall[i] + out + 0.12); return [c.x - c.fz * lat, c.y + up, c.z + c.fx * lat]; }; posts.rod(q([0.35, -1]), q(FENCE[1]), 0.1, 0.62); posts.rod(q(FENCE[1]), q(FENCE[2]), 0.08, 0.62); }
    }
    add(posts.mesh(paint('coastposts', { vertexColors: true, metalness: 0.4, roughness: 0.55 })));

    // 벽의 이음매로 빠져나가지 못하게 뒤에 두는, 보이지 않는 벽
    const guard = paint('coastguard', { side: THREE.DoubleSide });
    for (const [side, wall] of [[-1, left], [1, right]]) for (const extra of [1.1, 2.3]) add(ribbon(centre, i => [[side * (wall[i] + extra), -2], [side * (wall[i] + extra) + 0.01, 3]], guard, { skip: i => inPits(i, side) && !pitWall(i) }).map(m => { m.visible = false; return m; }));

    for (const extra of [1.1, 2.3]) add(ribbon(centre, i => [[edge(i) + extra, -2], [edge(i) + extra + 0.01, 3]], guard, { skip: i => !inPits(i) }).map(m => { m.visible = false; return m; }));

    // 피트 벽의 양 끝을 감싼 타이어, 레인의 선과 정비 칸, 제한 속도 표지
    { const nose = new Pile(); for (const x of [PIT_WALL[0] - 1, PIT_WALL[1] + 1]) for (let k = 0; k < 6; k++) nose.box(x - 3 + k * 1.2, 0.7, -18.2, 1.2, 2, 3, 0, k % 2 ? [0.8, 0.8, 0.8] : [0.72, 0.05, 0.05]); add(nose.mesh(paint('coastsegwallnose', { vertexColors: true }), true));
        const white = new Pile(), quad = (pile, x0, z0, x1, z1, x2, z2, x3, z3, y = 1.0) => pile.quad(...[[x0, z0], [x1, z1], [x2, z2], [x3, z3]].map(([x, z]) => pile.point(x, y, z))), bar = (x0, x1, z0, z1, pile = white, y) => quad(pile, x0, z1, x1, z1, x0, z0, x1, z0, y), laneZ = x => pits.path[clamp(Math.round((2120 - x) / 10), 0, pits.path.length - 1)][2];
        for (let x = 1840; x > -1000; x -= 10) for (const e of [-7, 7]) { if (e > 0 && (x > PIT_WALL[0] || x < PIT_WALL[1])) continue; const a = laneZ(x) + e, b = laneZ(x - 10) + e; quad(white, x - 10, b + 0.2, x, a + 0.2, x - 10, b - 0.2, x, a - 0.2); }
        for (let x = 1690; x < 1835; x += 14) { const far = laneZ(x) + 7.4; if (far < -17.2) quad(white, x + 7, -16.6, x + 10, -16.6, x, far, x + 3, far); } // 갈림길의 빗금
        for (const x of pits.limit) bar(x - 0.5, x + 0.5, PIT_Z - 7, PIT_Z + 7);
        for (const x of pits.boxes) { for (const z of [-60.6, -51.6]) bar(x - 10, x + 8, z - 0.18, z + 0.18); bar(x - 10.2, x - 9.4, -60.8, -51.4); }
        add(white.mesh(paint('coastpitline', { color: 0xd6d7d3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));
        const sign = canvasMap(256, 128, (g, w, h) => { [['80', '#d0141c', '#111'], ['80', '#8a8d90', '#7d8083']].forEach(([text, ring, ink], k) => { g.fillStyle = '#f2f3f1'; g.fillRect(k * 128, 0, 128, h); g.strokeStyle = ring; g.lineWidth = 15; g.beginPath(); g.arc(k * 128 + 64, 64, 50, 0, 7); g.stroke(); g.fillStyle = ink; g.font = '900 58px "Titillium Web", "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, k * 128 + 64, 68); if (k) { g.strokeStyle = '#55585c'; g.lineWidth = 9; g.beginPath(); g.moveTo(k * 128 + 30, 98); g.lineTo(k * 128 + 98, 30); g.stroke(); } }); }, anisotropy), plates = new Pile(), poles = new Pile();
        pits.limit.forEach((x, k) => { for (const z of [-24.5, -70]) { poles.box(x - 0.3, 0.8, z, 0.3, 5.6, 0.3, 0, 0.35); plates.quad(...[[-1.7, 3], [1.7, 3], [-1.7, 6.4], [1.7, 6.4]].map(([a, y], q) => plates.point(x + 0.1, y, z - a, (k + q % 2) / 2, q > 1 ? 1 : 0))); } });
        add(plates.mesh(paint('coastpitsign', { map: sign, emissive: 0xffffff, emissiveMap: sign, emissiveIntensity: 0.25, side: THREE.DoubleSide })), poles.mesh(paint('coastposts', { vertexColors: true })));
    }

    // 결승선의 바둑판, 출발 자리
    const marks = new Pile(), stripe = (s, lat, long, wide, spot = at) => { const list = [[s - long / 2, lat - wide / 2], [s - long / 2, lat + wide / 2], [s + long / 2, lat - wide / 2], [s + long / 2, lat + wide / 2]].map(q => spot(...q)); marks.quad(...list.map(p => marks.point(p.x, p.y + 0.075, p.z))); }, slot = (s, lat) => line.sample(s, lat, {}); // 출발 자리는 차가 서는 레이싱 라인 기준
    for (let r = 0; r < 3; r++) for (let k = 0; k < 20; k++) if ((r + k) % 2) stripe(r * 1.25, -HALF + 0.65 + k * 1.3, 1.25, 1.3);
    for (let k = -5; k <= 10; k++) { const s = -k * 16 - 4.6 + 9.5, lat = line.gridLateral(k); stripe(s, lat, 0.35, 4.4, slot); for (const e of [-2.2, 2.2]) stripe(s - 1.4, lat + e, 2.8, 0.35, slot); }
    add(marks.mesh(paint('coastline', { color: 0xdfe0dc, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })));

    // ───── 땅 ─────
    const few = centre.filter((_, i) => i % 5 === 0), CELL = lite ? 64 : 44, X0 = -4700, X1 = 4700, Z0 = -4300, Z1 = 260;
    const height = (x, z) => {
        let sum = 0, all = 0, near = 1e12;
        for (const c of few) { const d = (c.x - x) ** 2 + (c.z - z) ** 2; near = Math.min(near, d); const w = 1 / (d * d + 1e4); sum += c.y * w; all += w; }
        const far = Math.sqrt(near), base = sum / all, away = ease(70, 520, far);
        let y = base - 0.7 - 2.6 * (1 - ease(22, 46, far)) + away * swell(x, z) * 46;
        y += ease(-2500, -4000, z) * (90 + 190 * swell(x * 0.6 + 900, z)) + ease(3500, 4500, Math.abs(x)) * 60 * swell(z, x);   // 멀리 산줄기
        // 멀어질수록 잔 능선과 골이 생긴다
        const fold = ease(240, 1000, far); if (fold > 0) y += fold * (26 * (1 - Math.abs(Math.sin(x * 0.0072 + 1.7 * Math.sin(z * 0.0041)))) + 13 * (1 - Math.abs(Math.sin(z * 0.013 - x * 0.006 + 1.3 * Math.sin(x * 0.009)))) - 14) * (0.35 + swell(x, z));
        const shore = ease(SHORE - 66, SHORE + 40, z);
        return mix(mix(y, Math.min(y, 0.4), ease(-60, 20, z)), -9, shore);
    };
    const land = new Pile(), cols = Math.ceil((X1 - X0) / CELL), rows = Math.ceil((Z1 - Z0) / CELL);
    for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) { const x = X0 + c * CELL, z = Z0 + r * CELL, y = height(x, z), beach = ease(20, 60, z); land.point(x, y, z, 0, 0, [mix(0.15, 0.42, beach), mix(0.2, 0.36, beach), mix(0.085, 0.26, beach)].map(v => v * (0.8 + 0.4 * swell(x * 4, z * 4)))); }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = r * (cols + 1) + c; land.i.push(a, a + cols + 1, a + 1, a + 1, a + cols + 1, a + cols + 2); }
    add(land.mesh(paint('coastgrassland', { vertexColors: true }), true));

    /** 눈에 보이는 땅의 높이: 칸마다 평평한 면과, 방호벽 뒤에 붙은 풀밭 띠 가운데 높은 쪽 */
    const ground = (x, z) => {
        const u = (x - X0) / CELL, v = (z - Z0) / CELL, c = Math.floor(u), r = Math.floor(v), a = u - c, b = v - r, y = (i, j) => land.p[((r + j) * (cols + 1) + c + i) * 3 + 1];
        const base = a + b < 1 ? y(0, 0) + (y(1, 0) - y(0, 0)) * a + (y(0, 1) - y(0, 0)) * b : y(1, 1) + (y(0, 1) - y(1, 1)) * (1 - a) + (y(1, 0) - y(1, 1)) * (1 - b);
        let near = 1e12, i = 0; for (let k = 0; k < few.length; k++) { const d = (few[k].x - x) ** 2 + (few[k].z - z) ** 2; if (d < near) { near = d; i = k * 5; } }
        for (let k = i - 5, m = near; k <= i + 5; k++) { const q = centre[mod(k, n)], d = (q.x - x) ** 2 + (q.z - z) ** 2; if (d <= m) { m = d; near = d; i = mod(k, n); } }
        const q = centre[i], lat = (z - q.z) * q.fx - (x - q.x) * q.fz, out = Math.abs(lat) - (lat < 0 ? left : right)[i];
        return out > 14 || out < 0 ? base : Math.max(base, q.y - 0.14 - 0.36 * out / 14);
    };

    // ───── 바다 ─────
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(26000, 9000, 1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uNight: NIGHT, uWet: WET, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 2 } },
        vertexShader: 'varying vec3 vAt; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vAt = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `varying vec3 vAt; uniform float uTime, uNight, uWet, fogNear, fogFar; uniform vec3 fogColor;
            float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
            float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
            float wave(vec2 p) { return noise(p * 0.11 + uTime * vec2(0.22, 0.1)) + 0.5 * noise(p * 0.27 - uTime * vec2(0.18, 0.3)) + 0.25 * noise(p * 0.7 + uTime * vec2(0.5, 0.2)); }
            void main() {
                vec3 toEye = cameraPosition - vAt; float far = length(toEye); toEye /= far;
                float calm = 1.0 / (1.0 + far * 0.006), here = wave(vAt.xz);
                vec3 n = normalize(vec3((here - wave(vAt.xz + vec2(1.2, 0.0))) * 0.55 * calm, 1.0, (here - wave(vAt.xz + vec2(0.0, 1.2))) * 0.55 * calm));
                float facing = max(dot(n, toEye), 0.0), skin = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
                vec3 deep = mix(vec3(0.012, 0.10, 0.14), vec3(0.003, 0.010, 0.022), uNight), sky = mix(mix(vec3(0.36, 0.52, 0.68), vec3(0.30, 0.33, 0.36), uWet), vec3(0.020, 0.032, 0.058), uNight);
                vec3 colour = mix(deep, sky, skin);
                // 달빛이 부서지는 길과, 해안 불빛이 물에 길게 비친 자국
                vec3 bounce = reflect(-toEye, n); vec3 moon = normalize(vec3(-0.45, 0.32, 0.83));
                colour += vec3(0.85, 0.9, 1.0) * pow(max(dot(bounce, moon), 0.0), 220.0) * 2.4 * uNight * (1.0 - uWet) + vec3(1.0, 0.93, 0.8) * pow(max(dot(bounce, normalize(vec3(-0.44, 0.74, 0.9))), 0.0), 260.0) * 2.0 * (1.0 - uNight) * (1.0 - uWet);
                float shore = exp(-(vAt.z - ${SHORE.toFixed(1)}) * 0.010), lamp = noise(vec2(vAt.x * 0.035, 3.0));
                colour += vec3(1.0, 0.62, 0.26) * uNight * shore * pow(lamp, 3.0) * (0.10 + 0.5 * smoothstep(1.0, 1.35, here)) * 0.55;
                // 물가의 흰 거품
                float foam = smoothstep(9.0, 0.0, abs(vAt.z - ${(SHORE + 10).toFixed(1)} - 5.0 * sin(uTime * 0.5 + vAt.x * 0.02) - 6.0 * noise(vAt.xz * 0.06))) * smoothstep(0.35, 0.75, noise(vAt.xz * 0.5 + uTime * 0.2));
                colour = mix(colour, mix(vec3(0.8), vec3(0.10, 0.12, 0.15), uNight), foam * 0.7);
                gl_FragColor = vec4(colour, 1.0);
                #include <encodings_fragment>
                gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, far));
            }`,
    }));
    sea.position.set(0, SEA, 4500 + 40); sea.userData.decor = true; sea.name = 'sea'; add(sea);

    // ───── 건물 ─────
    const lamps = [], pools = [], pool = (x, y, z, radius, colour, k = 1) => pools.push([x, y, z, radius, colour.map(v => v * k)]), lamp = (x, y, z, size, colour) => lamps.push([x, y, z, size, colour]), WARM = [1, 0.66, 0.32], COOL = [0.75, 0.87, 1];
    // 창 하나가 9×4.5칸. 어두운 칸은 유리가 되고 밤에 몇몇 방의 불이 켜진다
    // 그림 한 장에 방 4×4칸을 그려 방마다 창살, 커튼, 발코니가 조금씩 다르게 보인다
    const windows = (frame, [a, b, c, d], { panes = 2, balcony = false, seed }) => canvasMap(1024, 512, (g, W, H) => {
        const w = W / 4, h = H / 4, r = randomFrom(seed); g.fillStyle = frame; g.fillRect(0, 0, W, H);
        for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},0.035)`; g.fillRect(r() * W, r() * H, 4 + r() * 20, 20 + r() * 90); }
        for (let q = 0; q < 16; q++) {
            const x = q % 4 * w, y = (q >> 2) * h, l = x + a * w, t = y + b * h, wide = c * w, high = d * h;
            g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(l - 6, t - 6, wide + 12, high + 12);
            g.fillStyle = '#050607'; g.fillRect(l, t, wide, high);
            const blind = r(), cloth = ['#6f685c', '#5c5f63', '#7a6a55'][Math.floor(r() * 3)]; g.fillStyle = cloth;
            if (blind < 0.3) { const drop = high * (0.2 + r() * 0.5); g.fillRect(l, t, wide, drop); g.fillStyle = 'rgba(0,0,0,0.22)'; for (let k = 0; k < drop; k += 7) g.fillRect(l, t + k, wide, 2); }
            else if (blind < 0.62) { const side = wide * (0.1 + r() * 0.16); g.fillRect(l, t, side, high); g.fillRect(l + wide - side, t, side, high); g.fillStyle = 'rgba(0,0,0,0.25)'; for (let k = 0; k < side; k += 9) { g.fillRect(l + k, t, 3, high); g.fillRect(l + wide - k - 3, t, 3, high); } }
            g.fillStyle = '#8b9095'; for (let k = 0; k <= panes; k++) g.fillRect(l + k * wide / panes - 3, t, 6, high); g.fillRect(l, t - 3, wide, 6); g.fillRect(l, t + high - 4, wide, 8);
            g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(x, y + h - 12, w, 3); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(x, y + h - 9, w, 9);
            if (balcony) { const top = y + h * 0.66; g.fillStyle = 'rgba(225,228,230,0.92)'; g.fillRect(x + w * 0.06, top, w * 0.88, 5); for (let k = 0; k <= 22; k++) g.fillRect(x + w * 0.06 + k * w * 0.04 - 1, top, 3, h * 0.26); }
        }
    }, anisotropy);
    const styles = [windows('#c9c4ba', [0.12, 0.16, 0.76, 0.72], { panes: 3, balcony: true, seed: 11 }), windows('#9ea6ad', [0.035, 0.12, 0.93, 0.76], { panes: 4, seed: 23 }), windows('#d8c3a5', [0.24, 0.16, 0.52, 0.64], { seed: 37 })].map((map, k) => paint('coastbldgtp' + k, { map }));
    for (const m of styles) { m.map.repeat.set(1 / 36, 1 / 18); m.map.needsUpdate = true; }
    const blocks = styles.map(() => new Pile());
    const tower = (x, z, w, h, d, k) => { x = Math.round((x - w / 2) / 9) * 9 + w / 2; z = Math.round((z - d / 2) / 9) * 9 + d / 2; const y = Math.floor((height(x, z) - 3) / 4.5) * 4.5; /* 창과 불 켜진 방의 칸을 맞춘다 */ blocks[k].box(x, y, z, w, h, d); blocks[k].box(x, y + h, z, w * 0.4, 4.5, d * 0.45); lamp(x, y + h + 6, z, 3.2, [1, 0.12, 0.08]); pool(x, y + 3, z + d / 2, 34, WARM, 0.75); for (let q = 0; q < h * w / 260; q++) { const front = random() < 0.6; lamp(front ? x + (Math.floor(random() * w / 9) + 0.5) * 9 - w / 2 : x + (random() < 0.5 ? -1 : 1) * (w / 2 + 0.6), y + (Math.floor(random() * h / 4.5) + 0.5) * 4.5, front ? z + d / 2 + 0.6 : z + (random() - 0.5) * d, 2.2, random() < 0.8 ? WARM : COOL); } };
    for (let x = -1750; x < 2850; x += 86 + random() * 30) for (let row = 0; row < 3; row++) {
        if (random() < 0.16) continue;
        const z = -190 - row * 105 - random() * 26; if (few.some(c => Math.hypot(c.x - x, c.z - z) < 120)) continue;
        tower(x + row * 30, z, 45 + Math.floor(random() * 3) * 9, 27 + Math.floor(random() * (row + 1) * 9) * 4.5 + (random() < 0.12 ? 63 : 0), 36 + Math.floor(random() * 2) * 9, Math.floor(random() * 3));
    }
    blocks.forEach((b, k) => add(b.mesh(styles[k])));
    // 언덕의 집들
    const villas = new Pile(); for (let i = 0; i < (lite ? 120 : 260); i++) { const x = -3600 + random() * 7300, z = -3300 + random() * 3000; if (few.some(c => Math.hypot(c.x - x, c.z - z) < 105)) continue; const y = height(x, z), h = 7 + random() * 6; villas.box(x, y - 2, z, 14 + random() * 12, h, 12 + random() * 8, random() * 3, [0.36 + random() * 0.12, 0.32 + random() * 0.1, 0.26 + random() * 0.08]); pool(x, y, z + 6, 11, WARM, 0.5); for (let k = 0; k < 2; k++) lamp(x + random() * 16 - 8, y + 3 + random() * h * 0.5, z + 8, 2.6 + random() * 1.6, WARM); }
    add(villas.mesh(paint('coasthouse', { vertexColors: true })));

    // 피트 건물: 차고, 유리로 된 2층, 옥상 난간
    let station; const pit = new Pile(), glass = new Pile(), doors = new Pile(); { const x = 380, w = 1260, z = -78; pit.box(x, 0, z - 14, w, 9, 30, 0, 0.9); glass.box(x, 9, z - 16, w - 20, 9, 26, 0, 1, 9); pit.box(x, 18, z - 13, w + 6, 1.6, 36, 0, 0.8);
        for (let k = 0; k < 30; k++) { // 불이 켜진 차고 안
            const cx = x - w / 2 + 28 + k * 41.5, u = k % 5 / 5; doors.quad(...[[-17, 0], [17, 0], [-17, 1], [17, 1]].map(([a, b]) => doors.point(cx + a, 0.85 + b * 8, z + 1.12, u + (a > 0 ? 0.2 : 0), b)));
            for (const a of [-18.6, 18.6]) pit.box(cx + a, 0, z + 2, 3.2, 9, 2.2, 0, 0.55);
            pool(cx, 0.8, z + 9, 17, [1, 0.94, 0.84], 0.95);
        }
        station = buildPitWall({ x, w, front: z + 1, row: -21.5, pool, anisotropy, lite }); for (let k = 0; k < 42; k++) lamp(x - w / 2 + 15 + k * 30, 17.2, z + 4.4, 4.2, COOL); }
    add(pit.mesh(paint('coastbldwhite', { color: 0xdfe2e4, vertexColors: true })), glass.mesh(paint('coastbldgtppit', { color: 0x050607 })), doors.mesh(new THREE.MeshBasicMaterial({ name: 'coastglowinggarage', map: garages(anisotropy), color: 0xb8b8b8 })), ...station.meshes);

    // ───── 관중석 ─────
    const seats = new Pile(), under = new Pile(), roofs = new Pile();
    const seated = [], benches = [], stand = (from, to, side, { steps = 14, roof = false, gap = 5 } = {}) => {
        seated.push([from, to, side]);
        const wall = side < 0 ? left : right;
        for (let s = from; s < to; s += 24) {
            const far = Math.max(...[0, 1, 2, 3].map(k => wall[mod(Math.round((s + k * 8) / 8), n)])) + gap, rows = [s, s + 24.2].map(q => Array.from({ length: steps + 1 }, (_, k) => k).map(k => ({ ...at(q, side * (far + k * 2.1)), up: 2.2 + k * 1.15 })));
            for (let k = 0; k < steps; k++) { // 앉는 단과 단의 앞면
                { const [p, q] = rows.map(row => [(row[k].x + row[k + 1].x) / 2, Math.min(rows[0][0].y, rows[1][0].y) + row[k].up, (row[k].z + row[k + 1].z) / 2]); benches.push([p, q, (roof ? 0.93 : 0.84) * (lite ? 0.7 : 1)]); }
                const [a, b] = rows, y0 = Math.min(a[0].y, b[0].y), p = (q, up, shade) => seats.point(q.x, y0 + up, q.z, 0, 0, shade), tone = (k % 4 < 2 ? [0.16, 0.24, 0.42] : [0.62, 0.64, 0.66]);
                let t = [p(a[k], a[k].up, tone), p(b[k], a[k].up, tone), p(a[k + 1], a[k].up, tone), p(b[k + 1], a[k].up, tone)]; side > 0 ? seats.quad(t[0], t[2], t[1], t[3]) : seats.quad(t[0], t[1], t[2], t[3]);
                t = [p(a[k], a[k].up - 1.15, tone.map(v => v * 0.45)), p(b[k], a[k].up - 1.15, tone.map(v => v * 0.45)), p(a[k], a[k].up, tone), p(b[k], a[k].up, tone)]; side > 0 ? seats.quad(t[0], t[2], t[1], t[3]) : seats.quad(t[0], t[1], t[2], t[3]);
            }
            if (!roof) { const q = at(s + 12, side * (far + 8)); pool(q.x, q.y + 8, q.z, 20, WARM, 0.45); } const mid = at(s + 12, side * (far + steps * 2.1 + 0.6)); under.box(mid.x, mid.y - 4, mid.z, 0.8, steps * 1.15 + 6, 24.2, mid.turn, 0.75);
            const front = at(s + 12, side * (far - 0.2)); under.box(front.x, front.y - 2, front.z, 0.5, 3.6, 24.2, front.turn, 0.8);
            if (roof) { const c = at(s + 12, side * (far + steps * 1.0)); roofs.box(c.x, c.y + steps * 1.15 + 9, c.z, steps * 2.3 + 6, 0.8, 24.2, c.turn, 0.95); roofs.box(mid.x, mid.y + steps * 1.15, mid.z, 0.9, 10, 0.9, mid.turn, 0.6); for (const e of [-6, 6]) { const q = at(s + 12 + e, side * (far - 1)); lamp(q.x, q.y + steps * 1.15 + 8.6, q.z, 4.5, COOL); } pool(c.x, c.y + 12, c.z, 24, [0.95, 0.98, 1.05], 0.5); }
        }
    };
    stand(-560, 380, -1, { steps: 16, roof: true, gap: 6 });                 // 결승선 맞은편
    stand(1900, 2210, -1, { steps: 14 }); stand(3860, 4060, -1, { steps: 12 });   // 1번 코너, 헤어핀
    stand(5250, 5600, 1, { steps: 10 }); stand(10380, 10640, -1, { steps: 12 }); stand(15080, 15320, -1, { steps: 14 });
    const neon = lightCorners({ centre, walls: side => side < 0 ? left : right, ribbon, at, pool, seated, anisotropy, closed: inPits, dark: paint('coastposts', { vertexColors: true, side: THREE.DoubleSide }) });
    neon.meshes.forEach(m => { m.name = 'neon'; });
    add(...neon.meshes);
    const clearOf = (x, z, far) => !few.some(f => (f.x - x) ** 2 + (f.z - z) ** 2 < far ** 2), built = q => q.z > -58 || q.z > -125 && q.x > -560 && q.x < 1300;
    const outfield = lightOutfield({ centre, walls: side => side < 0 ? left : right, at, height, clearOf, taken: built, seated, lamp: (x, y, z, ...look) => { if (!onPark(x, z)) lamp(x, y, z, ...look); }, pool, lite }), shaded = q => built(q) || outfield.decks.some(d => (d.x - q.x) ** 2 + (d.z - q.z) ** 2 < 28 ** 2);
    outfield.meshes.forEach(m => { m.name = 'outfield'; }); add(...outfield.meshes);
    const park = buildPark({ at, walls: side => side < 0 ? left : right, ground, lamp, pool, lite, anisotropy }); add(...park.meshes);
    const seatMesh = seats.mesh(paint('coastbldgpf', { vertexColors: true, side: THREE.DoubleSide })); add(seatMesh, under.mesh(paint('coastbldunder', { vertexColors: true, color: 0xb7b9ba })), roofs.mesh(paint('coastbldroof', { vertexColors: true, color: 0xeef1f3 })));

    // 결승선 위의 전광판
    const gantry = new Pile(), sign = new Pile(); { const c = at(6), l = at(6, -17.5), r = at(6, 17), W = 34.5; for (const q of [l, r]) gantry.box(q.x, q.y - 1, q.z, 1.1, 14, 1.1); gantry.box(c.x, c.y + 11.5, c.z + 0.25, 1.4, 0.5, W + 1); gantry.box(c.x, c.y + 14.5, c.z + 0.25, 1.4, 0.4, W + 1); sign.box(c.x, c.y + 12, c.z + 0.25, 1, 2.5, W - 1, 0, 1, 1); }
    const board = canvasMap(1024, 80, (g, w, h) => { g.fillStyle = '#0b0d12'; g.fillRect(0, 0, w, h); g.fillStyle = '#ff3a2f'; g.fillRect(0, h - 8, w, 8); g.fillStyle = '#fff'; g.font = 'italic 900 56px "Titillium Web", "Arial Black", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('KYSMAN COAST  ·  RACE.KYSMAN', w / 2, h / 2 - 2); }, anisotropy);
    { const { uv } = sign.mesh(paint('x', {})).geometry.attributes; sign.uv = [...uv.array].map((v, i) => i % 2 ? v / 2.5 : v / 33.5); }
    add(gantry.mesh(paint('coastmtla', { color: 0x3a3f46 })), sign.mesh(paint('coastsign', { map: board, emissive: 0xffffff, emissiveMap: board, emissiveIntensity: 0.55 })));

    // ───── 야자수 ─────
    const palm = new Pile(), distant = new Pile(); growPalm(palm, randomFrom(3), lite); growPalm(distant, randomFrom(3), true);
    const spots = []; for (let x = -1900; x < 2950; x += 25) if (x < -160 || x > 840) spots.push([x + random() * 6, 47 + random() * 5]); for (let x = -1850; x < 2900; x += 38) if (x < -1120 || x > 1960) spots.push([x + random() * 12, -44 - random() * 22]);
    for (let i = 0; i < 260; i++) { const s = random() * n * 8, side = random() < 0.5 ? -1 : 1, c = at(s); if (c.z > -160) continue; const wall = (side < 0 ? left : right)[Math.floor(s / 8)], q = at(s, side * (wall + 9 + random() * 40)); if (few.every(f => Math.hypot(f.x - q.x, f.z - q.z) > 38)) spots.push([q.x, q.z]); }
    const palms = palm.mesh(paint('coasttree', { vertexColors: true, side: THREE.DoubleSide, alphaTest: 0.4, map: canvasMap(lite ? 512 : 1024, lite ? 128 : 256, drawPalm, anisotropy) })), groves = new Map(), far = distant.mesh(palms.material).geometry, place = new THREE.Matrix4(), spin = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    // 구역마다 나눠 두고 화면에 들어온 구역만 그린다. 멀리 있는 구역은 잎이 적은 모형으로 바꾼다
    spots.forEach(([x, z]) => { const size = 0.85 + random() * 0.45; if (onPark(x, z, 3)) { random(); return; } const key = `${Math.floor(x / 520)},${Math.floor(z / 520)}`; if (!groves.has(key)) groves.set(key, []); groves.get(key).push(place.compose(new THREE.Vector3(x, (z > -8 ? 0.2 : height(x, z)) - 0.4, z), spin.setFromAxisAngle(up, random() * 7), new THREE.Vector3(size, size, size)).clone()); });
    const palmRows = [...groves.values()].map(list => {
        const box = new THREE.Box3(), at = new THREE.Vector3(); for (const m of list) { box.expandByPoint(at.setFromMatrixPosition(m)); box.expandByPoint(at.setY(at.y + 22)); }
        const ball = box.getBoundingSphere(new THREE.Sphere()); ball.radius += 10; const middle = ball.center.clone(); ball.center.set(0, 0, 0); // 가까운 구역부터 그리도록 한가운데를 원점으로 삼는다
        const [close, away] = [palms.geometry, far].map(g => sharing(g, ball)), row = new THREE.InstancedMesh(close, palms.material, list.length);
        row.position.copy(middle); list.forEach((m, i) => { m.elements[12] -= middle.x; m.elements[13] -= middle.y; m.elements[14] -= middle.z; row.setMatrixAt(i, m); }); row.frustumCulled = true; row.userData.decor = true; row.castShadow = false; add(row);
        return { view(eye) { row.geometry = middle.distanceTo(eye) - ball.radius > 160 ? away : close; } };
    });

    // 언덕의 나무와 방호벽 뒤의 덤불
    const planted = [];
    for (let tries = 0, count = lite ? 700 : 1900; planted.length < count && tries < count * 6; tries++) {
        const s = random() * n * 8, i = Math.floor(s / 8), side = random() < 0.5 ? -1 : 1, q = at(s, side * ((side < 0 ? left : right)[i] + 9 + random() ** 2 * 330));
        if (shaded(q) || swell(q.x * 3, q.z * 3) < 0.36 || !clearOf(q.x, q.z, 38)) continue;
        const kind = swell(q.x * 1.7 + 400, q.z * 1.7) + random() * 0.3 > 0.62 ? OLIVE : ASH; planted.push([q.x, height(q.x, q.z) - 0.4, q.z, kind, (kind === OLIVE ? 1.35 : 1.25) + random() * 0.75]);
    }
    for (let i = 0, count = lite ? 500 : 1500; i < count; i++) { const s = random() * n * 8, side = random() < 0.5 ? -1 : 1, q = at(s, side * ((side < 0 ? left : right)[Math.floor(s / 8)] + 4.2 + random() ** 2 * 24.3)); if (shaded(q) || !clearOf(q.x, q.z, 27)) continue; planted.push([q.x, height(q.x, q.z) - 0.15, q.z, BUSH, 1.3 + random() * 1.5]); }
    // 언덕을 덮는 숲: 능선과 골을 따라 무리 지어 자란다
    const wild = randomFrom(77), onLand = (x, z) => { const c = Math.floor((x - X0) / CELL), r = Math.floor((z - Z0) / CELL); return Math.min(...[0, 1, cols + 1, cols + 2].map(k => land.p[(r * (cols + 1) + c + k) * 3 + 1])); }; // 땅은 칸마다 평평해 실제 면에 맞춘다
    for (let tries = 0, left = lite ? 600 : 2000; left > 0 && tries < 40000; tries++) {
        const q = { x: -4300 + wild() * 8600, z: -4000 + wild() * 3800 };
        if (swell(q.x * 2.1 + 300, q.z * 2.1) + wild() * 0.12 < 0.6 || shaded(q) || !clearOf(q.x, q.z, 210)) continue;
        planted.push([q.x, onLand(q.x, q.z) - 0.5, q.z, wild() < 0.6 ? OLIVE : ASH, 1.7 + wild() * 1.3]); left--;
    }
    // 넓어지는 피트 레인 안에 놓인 것은 뺀다
    const lane = centre.map((c, i) => inPits(i) ? [c, i] : null).filter(Boolean);
    for (let k = planted.length; k--;) { const [x, , z] = planted[k], [c, i, d] = lane.reduce((best, [c, i]) => { const d = (c.x - x) ** 2 + (c.z - z) ** 2; return d < best[2] ? [c, i, d] : best; }, [null, 0, 80 ** 2]); if (c && (z - c.z) * c.fx - (x - c.x) * c.fz > 0 && Math.sqrt(d) < edge(i) + 4) planted.splice(k, 1); }
    for (let k = planted.length; k--;) if (onPark(planted[k][0], planted[k][2], 2.5)) planted.splice(k, 1);
    for (let i = planted.length - 1; i > 0; i--) { const k = random() * (i + 1) | 0; [planted[i], planted[k]] = [planted[k], planted[i]]; }
    const grove = plantGrove(planted, { lite, anisotropy, random }); add(grove.mesh);

    // ───── 바닷가 산책로, 요트, 관람차, 등대, 건너편 도시 ─────
    const walk = new Pile(); walk.quad(...[[-2000, 66], [3000, 66], [-2000, 20], [3000, 20]].map(([x, z]) => walk.point(x, 0.75, z))); walk.box(500, -4, 66, 5000, 5.4, 0.8, 0, 0.9); add(walk.mesh(paint('coastbldwalk', { color: 0x9a958a })));
    for (let x = -1950; x < 2950; x += 16) lamp(x, 3.6, 64.5, 2.1, WARM);
    for (let x = -1950; x < 2950; x += 50) { lamp(x, 9, 40, 5, WARM); pool(x, 0.8, 42, 17, WARM, 1.0); }
    const boats = new Pile(); for (let i = 0; i < 34; i++) { const x = -1700 + random() * 4400, z = 190 + random() * 520, long = 16 + random() * 26, turn = random() * 6.28; boats.box(x, SEA - 0.4, z, long, 3, long * 0.26, turn, 0.95); boats.box(x, SEA + 2.6, z, long * 0.55, 2.4, long * 0.2, turn, 0.8); boats.box(x, SEA + 5, z, long * 0.3, 1.8, long * 0.16, turn, 0.95); for (let k = 0; k < 4; k++) lamp(x + (k - 1.5) * long * 0.16 * Math.cos(turn), SEA + 4.4, z - (k - 1.5) * long * 0.16 * Math.sin(turn), 2.4, k ? WARM : COOL); lamp(x, SEA + 11, z, 2, COOL); pool(x, SEA, z, long * 0.6, [1, 0.9, 0.75], 0.7); }
    add(boats.mesh(paint('coastboat', { vertexColors: true, roughness: 0.4 })));
    const wheel = new THREE.Group(), R = 62, hub = [-1500, R + 9, 150], frame = new Pile(), spokes = 28, bulbs = [];
    for (let k = 0; k < spokes; k++) { const a = k / spokes * Math.PI * 2, b = (k + 1) / spokes * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); for (const [r0, r1, w] of [[R - 1, R + 1, 0.5], [R - 7, R - 6.2, 0.4]]) frame.quad(...[[ca * r0, sa * r0], [ca * r1, sa * r1], [cb * r0, sb * r0], [cb * r1, sb * r1]].map(([x, y]) => frame.point(x, y, w))); frame.quad(...[[-sa * 0.25, ca * 0.25], [sa * 0.25, -ca * 0.25], [ca * R - sa * 0.25, sa * R + ca * 0.25], [ca * R + sa * 0.25, sa * R - ca * 0.25]].map(([x, y]) => frame.point(x, y, 0))); frame.box(ca * (R + 3.4), sa * (R + 3.4) - 2, 0, 3, 3.6, 3, 0, 0.9); for (let j = 1; j <= 8; j++) bulbs.push([ca * R * j / 8, sa * R * j / 8, 0.8, k, j]); }
    wheel.add(frame.mesh(paint('coastwheel', { color: 0xd5d9de, side: THREE.DoubleSide }))); wheel.position.set(...hub); wheel.userData.decor = wheel.userData.moving = true; add(wheel);
    const legs = new Pile(); for (const s of [-1, 1]) for (let k = 0; k < 10; k++) legs.box(hub[0] + s * (26 - k * 2.6), k * 7.1 - 2, hub[2] - 5, 2.4, 7.6, 2.4, 0, 0.8); legs.box(hub[0], -9, hub[2], 74, 10.4, 40, 0, 0.7); const house = [3560, 210]; for (let k = 0; k < 12; k++) legs.box(house[0], k * 5 - 3, house[1], 13 - k * 0.55, 5, 13 - k * 0.55, 0, k % 4 < 2 ? [0.95, 0.95, 0.93] : [0.75, 0.12, 0.1]); legs.box(house[0], 57, house[1], 9, 5, 9, 0, 0.3); legs.box(house[0], -9, house[1], 60, 8, 60, 0, 0.5); add(legs.mesh(paint('coastlegs', { vertexColors: true })));
    lamp(house[0], 60, house[1], 46, [1, 0.9, 0.7]);
    for (let i = 0; i < (lite ? 380 : 900); i++) { const a = random(), x = -7000 + a * 14000, hill = 60 + 150 * (0.5 + 0.5 * Math.sin(x * 0.0011 + 1)) * random() ** 2; lamp(x, hill * 0.6, 5200 + random() * 500, 9 + random() * 9, random() < 0.75 ? WARM : COOL); } // 만 건너편
    // 만 건너편의 산줄기 세 겹. 멀수록 하늘빛에 묻힌다
    const ridge = new Pile(), RIDGES = 3, SPAN = 420;
    for (let layer = 0; layer < RIDGES; layer++) for (let k = 0; k <= SPAN; k++) {
        const x = -11000 + k * 22000 / SPAN, q = x + layer * 5200, crest = (a, b) => 1 - Math.abs(Math.sin(q * a + b)), z = 5900 + layer * 350;
        const h = (70 + layer * 110) * (0.55 + 0.9 * swell(q * 0.7, layer * 900)) + 95 * crest(0.0011, layer) + 38 * crest(0.0043, 1.3 * Math.sin(q * 0.002)) + 13 * crest(0.017, 1.1 * Math.sin(q * 0.007)) + 5 * Math.sin(q * 0.061);
        const low = ridge.point(x, SEA - 5, z, layer, 0); ridge.point(x, h, z + 200, layer, 1); if (k) ridge.quad(low - 2, low, low - 1, low + 1);
    }
    const hills = ridge.mesh(new THREE.ShaderMaterial({
        uniforms: { uNight: NIGHT, uWet: WET, fogColor: { value: new THREE.Color() } }, side: THREE.DoubleSide,
        vertexShader: 'varying vec2 vAt; void main() { vAt = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 vAt; uniform float uNight, uWet; uniform vec3 fogColor; void main() { float deep = (0.42 - vAt.x * 0.12) * (0.55 + 0.45 * vAt.y) * (1.0 - uWet); gl_FragColor = vec4(fogColor * mix(vec3(1.0) - deep * vec3(1.15, 0.95, 0.72), vec3(1.0 - deep * 1.2), uNight), 1.0); }',
    })); add(hills);

    /** 밤에만 켜지는 불빛들 */
    const points = (list, pulse) => {
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap(l => l.slice(0, 3)), 3)); g.setAttribute('aSize', new THREE.Float32BufferAttribute(list.map(l => l[3]), 1)); g.setAttribute('color', new THREE.Float32BufferAttribute(list.flatMap(l => l[4]), 3));
        const m = new THREE.Points(g, new THREE.ShaderMaterial({
            uniforms: { uScale: { value: 500 }, uNight: NIGHT, uTime: { value: 0 } }, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
            vertexShader: `attribute float aSize; uniform float uScale, uTime, uNight; varying vec3 vColour; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; float size = aSize * uScale / max(1.0, -v.z);
                vColour = color * uNight * min(1.0, 0.35 + size * 0.16) ${pulse ? '* (0.35 + 0.65 * smoothstep(-0.2, 0.6, sin(uTime * 2.2 - length(position.xy) * 0.16 + atan(position.y, position.x) * 2.0)))' : ''}; gl_PointSize = clamp(size, 2.0, 90.0); }`,
            fragmentShader: 'varying vec3 vColour; void main() { float r = length(gl_PointCoord * 2.0 - 1.0); gl_FragColor = vec4(vColour * (exp(-r * r * 9.0) * 1.5 + 0.35 * pow(max(0.0, 1.0 - r), 2.0)), 1.0); }',
        })); m.frustumCulled = false; m.renderOrder = 3; m.userData.decor = true; m.onBeforeRender = (r, s, c) => { m.material.uniforms.uScale.value = r.getCurrentViewport(_view).w / (2 * Math.tan(c.fov * Math.PI / 360)); }; return m;
    };
    const glow = points(lamps), party = points(bulbs.map(([x, y, z, k, j]) => [x, y, z, 3.4, new THREE.Color().setHSL((j / 8 * 0.45 + 0.52) % 1, 0.95, 0.55).toArray()]), true);
    add(glow); wheel.add(party);

    root.updateMatrixWorld(true);
    return {
        root, pools, seats: [...fillRows(benches, randomFrom(23)), ...outfield.people, ...station.people, ...park.people],
        /** 가장 가까운 방호벽 너머 (조명탑 자리). lat은 레이싱 라인이 아니라 중심선 기준 */
        clear: (x, z, side) => { let best = 1e12, i = 0; for (let k = 0; k < n; k += 2) { const d = (centre[k].x - x) ** 2 + (centre[k].z - z) ** 2; if (d < best) { best = d; i = k; } } const c = centre[i], lat = side * ((side < 0 ? left[i] : inPits(i) && !pitWall(i) ? edge(i) : right[i]) + 1.6); return [c.x - c.fz * lat, c.y, c.z + c.fx * lat]; },
        /** 나무를 일부만 그린다 */
        thin(share) { grove.mesh.geometry.instanceCount = Math.round(planted.length * share); },
        update(time, fog, sun, ambient, eye) { palmRows.forEach(r => r.view(eye)); park.view(eye); grove.update(fog, sun, ambient); neon.update(time, fog); outfield.update(time); const u = sea.material.uniforms; u.uTime.value = time % 1000; u.fogColor.value.copy(fog.color); u.fogNear.value = fog.near; u.fogFar.value = fog.far * 1.6; hills.material.uniforms.fogColor.value.copy(fog.color); party.material.uniforms.uTime.value = time % 1000; wheel.children.forEach(c => { c.rotation.z = time * 0.03; }); },
    };
}
