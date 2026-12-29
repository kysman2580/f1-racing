// 해안 야간 서킷의 코스: 꼭짓점과 코너 반지름만 적으면 중심선, 높낮이, 레이싱 라인을 계산한다. 렌더링과 무관하다.
// 좌표: x가 동쪽, z가 바다 쪽. 1단위는 약 0.37m. 결승선은 바닷가 직선에 있고 -x 방향으로 달린다.

export const HALF = 13;      // 도로 반폭
const STEP = 8;              // 중심선 점 간격
const START_X = 250;         // 결승선 위치

/** [x, z, 코너 반지름, 높이] */
const CORNERS = [
    [-2050, 0, 50, 1], [-2030, -330, 72, 4], [-2430, -640, 90, 10], [-2480, -1040, 140, 18], [-3120, -1230, 35, 30], [-3130, -1340, 35, 31], // 1~4번과 언덕 위 헤어핀
    [-2300, -1500, 170, 38], [-1850, -1180, 105, 34], [-1350, -1560, 105, 30], [-900, -1230, 115, 26], [-420, -1500, 125, 32], // 빠른 S자 구간
    [-330, -2250, 66, 50], [900, -2420, 700, 68], [2350, -2230, 46, 54], // 산등성이 직선
    [2330, -1800, 58, 44], [2820, -1650, 42, 36], [2860, -1180, 80, 24], [3500, -1020, 58, 15], [3560, -520, 105, 7], [3150, -330, 44, 3], [3080, 0, 66, 1], // 바다로 내려가는 구간
];

const mod = (i, n) => ((i % n) + n) % n;
/** 닫힌 길에서 앞뒤 span개의 평균. 여러 번 겹치면 모서리가 부드럽게 이어진다 */
function soften(values, span, rounds = 1) {
    const n = values.length;
    for (let r = 0; r < rounds; r++) {
        const out = new Array(n); let sum = 0;
        for (let k = -span; k <= span; k++) sum += values[mod(k, n)];
        for (let i = 0; i < n; i++) { out[i] = sum / (span * 2 + 1); sum += values[mod(i + span + 1, n)] - values[mod(i - span, n)]; }
        values = out;
    }
    return values;
}
/** 고른 간격으로 다시 나눈다 */
function even(points, step) {
    const n = points.length, dist = [0];
    for (let i = 0; i < n; i++) { const a = points[i], b = points[(i + 1) % n]; dist.push(dist[i] + Math.hypot(b[0] - a[0], b[2] - a[2])); }
    const count = Math.round(dist[n] / step), out = [];
    for (let k = 0, i = 0; k < count; k++) { const s = k / count * dist[n]; while (dist[i + 1] < s) i++; const f = (s - dist[i]) / (dist[i + 1] - dist[i]), a = points[i], b = points[(i + 1) % n]; out.push(a.map((v, q) => v + (b[q] - v) * f)); }
    return out;
}

function centreLine() {
    const n = CORNERS.length, raw = [];
    CORNERS.forEach(([x, z, r, y], i) => {
        const [ax, az] = CORNERS[mod(i - 1, n)], [bx, bz] = CORNERS[(i + 1) % n], la = Math.hypot(x - ax, z - az), lb = Math.hypot(bx - x, bz - z);
        const ux = (x - ax) / la, uz = (z - az) / la, vx = (bx - x) / lb, vz = (bz - z) / lb, turn = Math.atan2(ux * vz - uz * vx, ux * vx + uz * vz), cut = r * Math.tan(Math.abs(turn) / 2);
        if (cut > Math.min(la, lb) * 0.62) throw new Error(`코너 ${i}의 반지름이 너무 크다`);
        const side = Math.sign(turn), cx = x - ux * cut - uz * r * side, cz = z - uz * cut + ux * r * side, steps = Math.max(2, Math.ceil(Math.abs(turn) * r / 4)), from = Math.atan2(z - uz * cut - cz, x - ux * cut - cx);
        for (let k = 0; k <= steps; k++) { const a = from + turn * k / steps; raw.push([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]); }
    });
    let line = even(raw, 4);
    const x = soften(line.map(p => p[0]), 9, 2), z = soften(line.map(p => p[2]), 9, 2), y = soften(line.map(p => p[1]), 40, 3); // 직선에서 코너로 서서히 감긴다
    line = even(line.map((_, i) => [x[i], y[i], z[i]]), STEP);
    // 결승선을 0번으로
    let first = 0, best = Infinity; line.forEach((p, i) => { const d = Math.hypot(p[0] - START_X, p[2]); if (d < best) { best = d; first = i; } });
    return [...line.slice(first), ...line.slice(0, first)];
}

/** 도로 안에서 가장 완만하게 도는 길. 중심에서 오른쪽으로 벗어난 거리를 돌려준다 */
function racingOffsets(line, limit) {
    const n = line.length, right = line.map((_, i) => { const a = line[mod(i - 1, n)], b = line[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[2] - a[2]); return [-(b[2] - a[2]) / l, (b[0] - a[0]) / l]; });
    const off = new Float64Array(n), px = line.map(p => p[0]), pz = line.map(p => p[2]);
    const settle = (i, gap, ease) => { // 앞뒤 gap만큼 떨어진 점을 잇는 선 쪽으로
        const a = mod(i - gap, n), b = mod(i + gap, n), want = ((px[a] + px[b]) / 2 - line[i][0]) * right[i][0] + ((pz[a] + pz[b]) / 2 - line[i][2]) * right[i][1];
        off[i] += (Math.max(-limit, Math.min(limit, want)) - off[i]) * ease;
        px[i] = line[i][0] + right[i][0] * off[i]; pz[i] = line[i][2] + right[i][1] * off[i];
    };
    for (const [gap, rounds] of [[24, 160], [12, 260], [6, 500], [3, 700], [1, 300]]) for (let r = 0; r < rounds; r++) for (let i = 0; i < n; i++) settle(i, gap, 0.8);
    return soften([...off], 3, 2);
}

/** 피트: 직선 오른쪽에서 갈라져 피트 벽 뒤를 지나 1번 코너 앞에서 합류한다. x는 달리는 방향으로 줄어든다 */
export const PIT_WALL = [1680, -800], PIT_GAP = [1896, -1064], PIT_Z = -40; // 피트 벽의 양 끝, 방호벽이 바깥으로 벌어지는 구간, 레인 중심
const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
/** 도로 중심에서 피트 바깥벽까지 */
export const pitEdge = x => x > 380 ? 76 - 49 * ease((x - 1180) / 770) : 76 - 49 * ease((-400 - x) / 700);
export function pitRoad(line) {
    const path = [], sAt = x => line.locate(x, -9).s;
    for (let x = 2120; x >= -1300; x -= 10) {
        const { z } = line.sample(sAt(x), 0, {}), away = x > 380 ? ease((2060 - x) / 660) : ease((x + 1250) / 800);
        path.push([x, 0.97, (z - (x > 380 ? 3 : 4)) * (1 - away) + PIT_Z * away]);
    }
    return { path, entry: sAt(2120), exit: sAt(-1300), dir: -1, limit: [760, 20], gate: { x: [1580, 1660], z: [-64, -20] }, boxes: [525, 442, 359, 276, 193, 110], entryPace: 130, exitPace: 110, release: 830 };
}

export const GAP = 27;       // 방호벽까지의 기본 거리
/** 방호벽까지의 거리. 코너 바깥은 넓게 비워 미끄러져 나갈 자리를 둔다 */
export function wallDistance(centre) {
    const clamp = v => Math.max(0, Math.min(1, v)), mix = (a, b, t) => a + (b - a) * t, over = (a, b, v) => ease((v - a) / (b - a));
    const n = centre.length, raw = [-1, 1].map(side => centre.map(c => 40 * clamp((-side * c.bend - 0.0028) / 0.006)));
    return raw.map((list, k) => {
        let wide = list.map((_, i) => { let most = 0; for (let d = -20; d <= 7; d++) most = Math.max(most, list[mod(i + d, n)] * (d < 0 ? 1 - Math.max(0, -d - 8) / 13 : 1)); return most; });
        for (let r = 0; r < 3; r++) wide = wide.map((_, i) => { let s = 0; for (let d = -5; d <= 5; d++) s += wide[mod(i + d, n)]; return s / 11; });
        return wide.map((w, i) => {
            const { x, z } = centre[i];
            if (z > -6 && k === 0) return mix(GAP + w, 19, over(-1950, -1650, x) * over(2950, 2650, x));    // 바닷가 직선: 가까운 콘크리트 벽
            if (z > -6 && k === 1 && x <= PIT_WALL[0] && x >= PIT_WALL[1]) return 18;                        // 피트 벽
            return GAP + w;
        });
    });
}

export function coastPath() {
    const line = centreLine(), n = line.length, centre = [];
    line.forEach((p, i) => { const a = line[mod(i - 1, n)], b = line[(i + 1) % n], l = Math.hypot(b[0] - a[0], b[2] - a[2]); centre.push({ x: p[0], y: p[1], z: p[2], fx: (b[0] - a[0]) / l, fz: (b[2] - a[2]) / l }); });
    // 휨: 오른쪽으로 돌면 양수 (1/반지름)
    const bend = soften(centre.map((c, i) => { const a = centre[mod(i - 2, n)], b = centre[(i + 2) % n]; return Math.atan2(a.fx * b.fz - a.fz * b.fx, a.fx * b.fx + a.fz * b.fz) / (STEP * 4); }), 2);
    centre.forEach((c, i) => { c.bend = bend[i]; c.s = i * STEP; });
    const off = racingOffsets(line, HALF - 3.2);
    const points = centre.map((c, i) => [c.x - c.fz * off[i], c.y, c.z + c.fx * off[i], HALF + off[i], HALF - off[i]]).filter((_, i) => i % 2 === 0 || n % 2 && i === n - 1);
    return { centre, off, points };
}

/** 코너 바깥쪽인 칸마다 몇 번째 코너인지를, 아니면 -1을 준다. seated: 관중석이라 비워 둘 구간 */
/** 곧은 길의 방호벽에 광고 전광판을 세울 구간. 자리마다 광고 번호, 없는 곳은 -1. blocked(i): 세울 수 없는 곳 */
export function straightBoards(centre, side, blocked, { run = 20, rest = 34, kinds = 5 } = {}) {
    const n = centre.length, marks = Array(n).fill(-1);
    let kind = side > 0 ? 2 : 0;
    for (let i = side > 0 ? 12 + (run + rest >> 1) : 12; i + run < n;) {
        let free = true; for (let d = -2; d <= run + 2 && free; d++) { const k = (i + d + n) % n; free = !blocked(k) && Math.abs(centre[k].bend) < 0.0016; }
        if (!free) { i += 3; continue; }
        for (let d = 0; d < run; d++) marks[i + d] = kind;
        kind = (kind + (side > 0 ? 2 : 1)) % kinds; i += run + rest;
    }
    return marks;
}

export function outsideOfCorners(centre, side, seated = []) {
    const n = centre.length, sharp = i => centre[(i % n + n) % n].bend * side < -0.0036, marks = Array(n).fill(-1);
    let corner = -1, rest = 99;
    for (let i = 0; i < n; i++) {
        let near = false; for (let d = -3; d <= 5 && !near; d++) near = sharp(i + d);
        if (!near) { rest++; continue; }
        if (rest > 8) corner++;
        rest = 0;
        if (!seated.some(([from, to, at]) => at === side && i * 8 > from - 24 && i * 8 < to + 24)) marks[i] = corner;
    }
    return marks;
}
