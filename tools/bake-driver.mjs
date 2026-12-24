// 드라이버의 오른손과 소매를 거리 함수(SDF)로 빚어 assets/cockpit/driver.bin으로 굽는다.
//   node tools/bake-driver.mjs
// 좌표는 핸들 기준(m): x 오른쪽, y 위, z 운전자 쪽. 왼손은 게임에서 좌우를 뒤집어 쓴다.
import fs from 'node:fs';
import zlib from 'node:zlib';

const GRIP = 0.1365;                                   // 손잡이 중심의 x
export const WRIST = [GRIP + 0.031, -0.043, 0.072];
export const ELBOW = [GRIP + 0.165, -0.375, 0.404];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), step = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const bump = (v, w) => Math.exp(-(v * v) / (w * w));
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
/** 굵기가 변하는 막대까지의 거리 */
function cone(p, a, b, ra, rb) {
    const x = p[0] - a[0], y = p[1] - a[1], z = p[2] - a[2], bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
    const t = clamp((x * bx + y * by + z * bz) / (bx * bx + by * by + bz * bz), 0, 1);
    return Math.hypot(x - bx * t, y - by * t, z - bz * t) - (ra + (rb - ra) * t);
}
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 2147483647 ^ 0x5bd1e995) | 0; h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 4294967295; };
function noise(x, y, z) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), e = t => t * t * (3 - 2 * t), u = e(x - i), v = e(y - j), w = e(z - k);
    const l = (a, b, t) => a + (b - a) * t, at = (a, b, c) => hash(i + a, j + b, k + c);
    return l(l(l(at(0, 0, 0), at(1, 0, 0), u), l(at(0, 1, 0), at(1, 1, 0), u), v), l(l(at(0, 0, 1), at(1, 0, 1), u), l(at(0, 1, 1), at(1, 1, 1), u), v), w) * 2 - 1;
}

// 손가락: 바깥쪽 손등에서 시작해 손잡이 앞을 돌아 안쪽으로 감긴다. 검지, 중지, 약지, 새끼 순서
const FINGERS = [[0.034, 0.0098, 0.97, 0.006], [0.0128, 0.0101, 1.04, 0.002], [-0.0082, 0.0096, 1, -0.001], [-0.0278, 0.0085, 0.88, -0.004]].map(([y, r, reach, lift]) => ({
    y, r,
    joints: [[GRIP + 0.036, y - lift * 0.5, 0.004], [GRIP + 0.015 * reach, y, -0.0355 * reach], [GRIP - 0.0155 * reach, y - 0.001, -0.028 * reach], [GRIP - 0.0255, y - 0.002, -0.006]],
}));
const THUMB = [[GRIP + 0.018, -0.02, 0.05], [GRIP + 0.007, 0.006, 0.0375], [GRIP - 0.003, 0.0275, 0.0285], [GRIP - 0.0155, 0.043, 0.0262]];
const armDir = (() => { const d = sub(ELBOW, WRIST), l = Math.hypot(...d); return d.map(v => v / l); })();
/** 팔을 따라 잰 거리(손목이 0)와 축에서 떨어진 거리, 둘레 각도 */
const sideA = (() => { const c = [armDir[1], -armDir[0], 0], l = Math.hypot(...c); return c.map(v => v / l); })();
const sideB = [armDir[1] * sideA[2] - armDir[2] * sideA[1], armDir[2] * sideA[0] - armDir[0] * sideA[2], armDir[0] * sideA[1] - armDir[1] * sideA[0]];
function along(p) {
    const q = sub(p, WRIST), a = dot(q, sideA), b = dot(q, sideB);
    return { s: dot(q, armDir), r: Math.hypot(a, b * 1.12), angle: Math.atan2(b, a), a, b };
}
const grip = p => Math.hypot(p[0] - GRIP + 0.0006 * (p[1] * 100) ** 2 * 0.12, p[2]) - 0.0128;

function finger(p, f) {
    const [a, b, c, d] = f.joints, r = f.r;
    let v = smin(cone(p, a, b, r * 1.18, r * 1.04), cone(p, b, c, r * 1.04, r * 0.95), 0.004);
    v = smin(v, cone(p, c, d, r * 0.95, r * 0.84), 0.004);
    // 관절의 주름: 관절을 가로지르는 면 가까이만 조금 파인다
    for (const [at, from, to] of [[b, a, c], [c, b, d]]) {
        const n = sub(to, from), l = Math.hypot(...n), s = dot(sub(p, at), n) / l, near = Math.hypot(...sub(p, at));
        if (near < 0.018) v += 0.0011 * bump(s, 0.0013) + 0.0007 * (bump(s - 0.0042, 0.0011) + bump(s + 0.0042, 0.0011)) - 0.0008 * bump(s, 0.006);
    }
    // 손가락 옆선의 봉제선
    const dy = Math.abs(p[1] - f.y);
    return v - 0.00055 * bump(dy - r * 0.72, 0.0008);
}

function hand(p) {
    let fingers = 1;
    for (const f of FINGERS) fingers = smin(fingers, finger(p, f), 0.0022);
    let palm = 1;
    FINGERS.forEach((f, k) => {
        const w = [WRIST[0], WRIST[1] + (1.5 - k) * 0.0085, WRIST[2] - 0.004];
        palm = smin(palm, cone(p, [f.joints[0][0], f.joints[0][1], f.joints[0][2]], w, 0.0122, 0.0165), 0.011);
    });
    // 손가락 뼈마디가 손등에서 살짝 솟는다
    let thumb = smin(cone(p, THUMB[0], THUMB[1], 0.0165, 0.0122), cone(p, THUMB[1], THUMB[2], 0.0118, 0.0106), 0.006);
    thumb = smin(thumb, cone(p, THUMB[2], THUMB[3], 0.0106, 0.0092), 0.004);
    for (const at of [THUMB[1], THUMB[2]]) {
        const n = sub(THUMB[3], THUMB[1]), l = Math.hypot(...n), s = dot(sub(p, at), n) / l;
        if (Math.hypot(...sub(p, at)) < 0.019) thumb += 0.001 * bump(s, 0.0013) + 0.0006 * (bump(s - 0.004, 0.0011) + bump(s + 0.004, 0.0011));
    }
    palm = smin(palm, thumb, 0.012);
    let v = smin(palm, fingers, 0.0075);
    // 헐렁한 가죽의 잔주름. 손목 쪽으로 갈수록 가로로 눕는다
    const w = along(p), loose = step(-0.05, 0.0, w.s);
    v -= 0.0008 * noise(p[0] * 95, p[1] * 120, p[2] * 95) + 0.0011 * loose * noise(p[0] * 45, p[1] * 45, w.s * 260);
    return v;
}

function cuff(p) {
    const w = along(p), t = clamp(w.s, -0.006, 0.076);
    const radius = 0.0272 + 0.0128 * step(0.01, 0.055, w.s) + 0.0012 * bump(w.s - 0.073, 0.0028)
        + 0.0017 * step(-0.002, 0.001, w.s) * (1 - step(0.017, 0.02, w.s))                 // 손목을 조이는 띠
        - 0.0012 * (0.5 + 0.5 * Math.cos(w.angle * 17)) * bump(w.s - 0.027, 0.009)          // 고무줄에 잡힌 주름
        + 0.0013 * noise(w.a * 60, w.b * 60, w.s * 70) * step(0.02, 0.04, w.s);
    return Math.hypot(Math.max(0, w.r - radius), w.s - t) + Math.min(0, w.r - radius) * (w.s === t ? 1 : 0);
}

const whole = p => Math.max(smin(hand(p), cuff(p), 0.007), -(grip(p) - 0.0002));

/** 레이싱 슈트 소매: 팔꿈치와 손목에서 접혀 몰린 주름 */
function sleeve(p) {
    const w = along(p), t = clamp(w.s, 0.05, 0.4);
    // 천이 접힌 날: 비스듬히 감기는 노이즈의 능선. 능선은 날카롭고 골은 넓다
    const warp = noise(w.a * 26, w.b * 26, w.s * 18) * 0.7, crease = (across, down, seed) => {
        const n = noise(w.a * across + seed, w.b * across + warp, w.s * down + w.a * 24 + warp);
        return (1 - Math.min(1, Math.abs(n) * 2.6)) ** 2;
    };
    const gathered = 0.45 + 0.7 * bump(w.s - 0.1, 0.05) + 0.6 * step(0.2, 0.34, w.s);
    const free = step(0.068, 0.088, w.s); // 장갑 목 안에 들어간 부분은 가늘고 매끈하다
    const radius = 0.0335 + 0.0065 * free + 0.0095 * step(0.08, 0.32, w.s) + free * (0.0026 * gathered * crease(17, 42, 3) + 0.0013 * gathered * crease(34, 85, 11))
        + free * 0.0026 * noise(w.a * 20, w.b * 20, w.s * 22) + 0.0007 * bump(Math.abs(w.angle) - 1.6, 0.03);
    return Math.hypot(Math.max(0, w.r - radius), w.s - t) + Math.min(0, w.r - radius) * (w.s === t ? 1 : 0);
}

/** 색: r 가려진 정도, g 팀 색, b 밝은 장식 */
function paintHand(p) {
    const w = along(p), knuckle = FINGERS[1].joints[0], back = step(GRIP + 0.0385, GRIP + 0.0415, p[0]);
    let team = back * (1 - step(-0.012, -0.009, w.s)) * step(-0.012, -0.009, p[2] + 0.004);
    let trim = 0;
    if (w.s > -0.001 && w.s < 0.0185) { trim = Math.abs(w.s - 0.009) > 0.0065 ? 0 : 0.0; team = step(0.4, 0.5, Math.cos(w.angle - 0.4)); }
    // 손가락 바깥쪽 첫 마디의 띠
    for (const f of FINGERS) if (Math.abs(p[1] - f.y) < f.r * 0.62 && p[2] < -0.006 && p[2] > -0.03 && p[0] > GRIP + 0.02) team = Math.max(team, 1);
    trim = Math.max(trim, back * bump(p[2] - knuckle[2] + 0.0105, 0.0011), bump(w.s - 0.073, 0.0024));
    if (w.s > 0.03 && w.s < 0.069) team = Math.max(team, step(0.055, 0.057, w.s));
    return [team, Math.min(1, trim)];
}
function paintSleeve(p) {
    const w = along(p), edge = Math.abs(w.angle - 0.55);
    return [step(0.5, 0.47, edge) ? 0 : 1 - step(0.44, 0.46, edge), step(0.45, 0.46, edge) * (1 - step(0.52, 0.53, edge))];
}

function gradient(f, p, e) {
    const g = [0, 1, 2].map(i => { const a = [...p], b = [...p]; a[i] += e; b[i] -= e; return f(a) - f(b); }), l = Math.hypot(...g) || 1;
    return g.map(v => v / l);
}

/** 표면 그물: 칸마다 점 하나를 두고 이웃끼리 잇는다. */
function mesh(field, solid, lo, hi, cell, paint, weight) {
    const n = lo.map((v, i) => Math.ceil((hi[i] - v) / cell) + 1), [nx, ny, nz] = n, value = new Float32Array(nx * ny * nz), id = (i, j, k) => i + nx * (j + ny * k);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) value[id(i, j, k)] = field([lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell]);
    const point = new Int32Array(value.length).fill(-1), out = { position: [], normal: [], color: [], index: [] };
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
        let count = 0; const sum = [0, 0, 0];
        for (let e = 0; e < 12; e++) {
            const axis = e >> 2, u = e & 1, v = e >> 1 & 1, a = [0, 0, 0], b = [0, 0, 0];
            a[(axis + 1) % 3] = b[(axis + 1) % 3] = u; a[(axis + 2) % 3] = b[(axis + 2) % 3] = v; b[axis] = 1;
            const va = value[id(i + a[0], j + a[1], k + a[2])], vb = value[id(i + b[0], j + b[1], k + b[2])];
            if (va < 0 === vb < 0) continue;
            const t = va / (va - vb); count++;
            for (let q = 0; q < 3; q++) sum[q] += a[q] + (b[q] - a[q]) * t;
        }
        if (!count) continue;
        let p = [lo[0] + (i + sum[0] / count) * cell, lo[1] + (j + sum[1] / count) * cell, lo[2] + (k + sum[2] / count) * cell];
        for (let s = 0; s < 2; s++) { const g = gradient(field, p, 0.0006), d = clamp(field(p), -cell * 0.4, cell * 0.4); p = p.map((v, q) => v - g[q] * d); }
        const normal = gradient(field, p, 0.0005);
        let open = 0, total = 0; // 주변이 막혀 있을수록 어둡다
        for (const d of [0.0015, 0.004, 0.009, 0.018, 0.032]) { const w = 1 / (d + 0.006); total += w; open += w * clamp(solid(p.map((v, q) => v + normal[q] * d)) / d, 0, 1); }
        point[id(i, j, k)] = out.position.length / 3;
        out.position.push(...p); out.normal.push(...normal); out.color.push(open / total, ...paint(p), weight(p));
    }
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) for (let axis = 0; axis < 3; axis++) {
        const a = value[id(i, j, k)] < 0, d = [0, 0, 0]; d[axis] = 1;
        if (a === value[id(i + d[0], j + d[1], k + d[2])] < 0) continue;
        const u = [0, 0, 0], v = [0, 0, 0]; u[(axis + 1) % 3] = 1; v[(axis + 2) % 3] = 1;
        const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([s, t]) => point[id(i - u[0] * s - v[0] * t, j - u[1] * s - v[1] * t, k - u[2] * s - v[2] * t)]);
        if (q.includes(-1)) continue;
        out.index.push(...(a ? [q[0], q[1], q[2], q[0], q[2], q[3]] : [q[0], q[2], q[1], q[0], q[3], q[2]]));
    }
    return out;
}

const bend = p => step(-0.03, 0.016, along(p).s); // 0: 손, 1: 팔뚝
const everything = p => Math.min(whole(p), sleeve(p), grip(p));
const glove = mesh(whole, p => Math.min(whole(p), grip(p)), [GRIP - 0.045, -0.115, -0.06], [GRIP + 0.105, 0.066, 0.17], 0.0021, paintHand, bend);
const arm = mesh(sleeve, everything, [GRIP - 0.03, -0.36, 0.05], [GRIP + 0.22, 0.02, 0.42], 0.0034, paintSleeve, bend);

// 형식: 부품 수, 부품마다 [점, 색인 수], 이어서 위치(int16 x3, 0.02mm, 4바이트로 맞춤), 법선(int8 x4), 색(uint8 x4), 색인(uint16)
const parts = [glove, arm], chunks = [Buffer.from(new Uint32Array([parts.length, ...parts.flatMap(p => [p.position.length / 3, p.index.length])]).buffer)];
for (const p of parts) {
    const n = p.position.length / 3;
    if (n > 65535) throw new Error('점이 너무 많다');
    const position = new Int16Array(n * 3 + n % 2), normal = new Int8Array(n * 4);
    for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) { position[i * 3 + q] = Math.round(p.position[i * 3 + q] / 0.00002); normal[i * 4 + q] = Math.round(p.normal[i * 3 + q] * 127); }
    const index = new Uint16Array(p.index.length + p.index.length % 2); index.set(p.index);
    for (const a of [position, normal, Uint8Array.from(p.color, v => Math.round(clamp(v, 0, 1) * 255)), index]) chunks.push(Buffer.from(a.buffer));
}
const file = Buffer.concat(chunks);
fs.writeFileSync(new URL('../assets/cockpit/driver.bin', import.meta.url), zlib.gzipSync(file, { level: 9 })); // 게임에서 풀어 읽는다
console.log(parts.map(p => [p.position.length / 3, p.index.length / 3]), file.length);
