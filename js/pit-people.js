import * as THREE from 'three';
import { randomFrom } from './pile.js';

// 피트 크루 한 사람의 모형. 자세마다 같은 순서로 점을 찍어 두고, 셰이더가 세 자세 사이를 섞어 움직인다.
// 단위: 키 약 2.5. 앞(+z)을 본다. 색이 회색(r=g)인 곳은 팀 색으로 물든다.

const SUIT = 1, YOKE = 0.42, TROUSER = 0.13, WHITE = [0.86, 0.87, 0.88], DARK = [0.022, 0.024, 0.028], RUBBER = [0.045, 0.047, 0.052], METAL = [0.3, 0.31, 0.33], STEEL = [0.13, 0.135, 0.145], VISOR = [0.012, 0.016, 0.024], ACCENT = [0.85, 0.32, 0.02];
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k), sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], long = a => Math.hypot(...a), unit = a => { const l = long(a) || 1; return a.map(v => v / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

/** 두 뼈로 a에서 c까지 닿게 했을 때의 관절. pole 쪽으로 굽는다 */
function bend(a, c, l1, l2, pole) {
    const d = sub(c, a), l = Math.min(long(d), (l1 + l2) * 0.998), w = unit(d), x = (l1 * l1 - l2 * l2 + l * l) / (2 * l), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
    return add(add(a, w, x), unit(add(pole, w, -dot(pole, w))), h);
}

/** 모서리를 둥글린 꺾은선. u가 0~(점 수-1)일 때의 자리. 무릎과 팔꿈치가 한 장의 옷감으로 이어진다 */
function curve(points, round) {
    return u => {
        const k = Math.round(u), f = u - k;
        if (k > 0 && k < points.length - 1 && Math.abs(f) < round) { const a = mix(points[k], points[k - 1], round), c = mix(points[k], points[k + 1], round), t = (f + round) / (2 * round); return mix(mix(a, points[k], t), mix(points[k], c, t), t); }
        const i = Math.max(0, Math.min(points.length - 2, Math.floor(u)));
        return mix(points[i], points[i + 1], u - i);
    };
}

class Shape {
    /** leg: 지금 만드는 것이 어느 다리인지(+1, -1, 0). 걸을 때 발로 갈수록 크게 흔들린다. skull: 고개를 돌리는 축 */
    constructor() { this.p = []; this.uv = []; this.c = []; this.g = []; this.i = []; this.leg = 0; this.skull = null; this.bones = []; }
    point(p, u, v, shade, gloss) { this.p.push(...p); this.uv.push(u, v); this.c.push(...(Array.isArray(shade) ? shade : [shade, shade, shade])); const { leg, skull } = this; this.g.push(gloss, leg * Math.max(0, Math.min(1, (1.05 - p[1]) / 0.95)), skull ? p[0] - skull[0] : 0, skull ? p[2] - skull[2] : 0); return this.g.length / 4 - 1; }
    /**
     * 단면을 이어 만든 관. rings: [{ at, r: [옆, 앞뒤], shade, gloss, push }], side: 단면의 옆 방향
     * shade는 색이거나 (각도 0~1) → 색. 각도 0은 옆, 0.25는 앞
     */
    tube(rings, side, { sides = 12, cloth = false, caps = true } = {}) {
        const first = this.g.length / 4, n = rings.length, seed = first * 0.37;
        rings.forEach((ring, k) => {
            const along = unit(sub(rings[Math.min(n - 1, k + 1)].at, rings[Math.max(0, k - 1)].at)), z = unit(cross(side, along)), x = cross(along, z);
            for (let j = 0; j <= sides; j++) {
                const t = j / sides, a = t * Math.PI * 2, fold = cloth ? 1 + 0.045 * Math.sin(a * 3 + k * 2.1 + seed) * Math.sin(k * 1.7 + seed) : 1, c = Math.cos(a) * ring.r[0] * fold, s = Math.sin(a) * ring.r[1] * fold;
                this.point([0, 1, 2].map(i => ring.at[i] + x[i] * c + z[i] * s), cloth ? 0.02 + t * 0.44 : 0.98, cloth ? k / (n - 1) : 0.02, typeof ring.shade === 'function' ? ring.shade(t) : ring.shade, ring.gloss || 0);
            }
        });
        const w = sides + 1;
        for (let k = 0; k < n - 1; k++) for (let j = 0; j < sides; j++) { const a = first + k * w + j; this.i.push(a, a + 1, a + w, a + 1, a + w + 1, a + w); }
        if (caps) for (const [k, flip] of [[0, true], [n - 1, false]]) for (let j = 1; j < sides - 1; j++) { const a = first + k * w; this.i.push(a, ...(flip ? [a + j + 1, a + j] : [a + j, a + j + 1])); }
    }
    /** 굵기가 바뀌는 막대 */
    rod(a, b, ra, rb, shade, gloss = 0, sides = 8) { const d = sub(b, a); this.tube([{ at: a, r: [ra, ra], shade, gloss }, { at: b, r: [rb, rb], shade, gloss }], Math.abs(unit(d)[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0], { sides }); }
    ball(at, r, shade, gloss = 0, rows = 8, cols = 12, warp = p => p, forward = [0, 0, 1], up = [0, 1, 0]) {
        const first = this.g.length / 4, right = unit(cross(up, forward)), top = cross(forward, right);
        for (let i = 0; i <= rows; i++) for (let j = 0; j <= cols; j++) {
            const a = i / rows * Math.PI, b = j / cols * Math.PI * 2, n = [Math.sin(b) * Math.sin(a), Math.cos(a), Math.cos(b) * Math.sin(a)], q = warp(n), [c, g] = typeof shade === 'function' ? shade(n) : [shade, gloss];
            this.point([0, 1, 2].map(k => at[k] + (right[k] * q[0] + top[k] * q[1] + forward[k] * q[2]) * r), c === SUIT || c === YOKE ? 0.13 : 0.98, c === SUIT || c === YOKE ? 0.5 : 0.02, c, g);
        }
        const w = cols + 1;
        for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) { const a = first + i * w + j; this.i.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    }
    /** 등판의 이름표 */
    plate(at, right, up, out, w, h) {
        const q = [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => this.point(add(add(add(at, right, a * w / 2), up, b * h / 2), out, 0.012 - Math.abs(a) * 0.03), a < 0 ? 0.52 : 0.96, b < 0 ? 0.52 : 0.98, WHITE, 0.1));
        this.i.push(q[0], q[1], q[2], q[1], q[3], q[2]);
    }
}

/**
 * pose: { hip, chest, head(보는 방향), feet: [오른, 왼], hands: [오른, 왼], knees?, elbows? }. 오른쪽이 -x가 아니라 +x다(좌우는 구분하지 않는다)
 * tool(shape, pose): 손에 든 것
 */
function person(pose, tool, lite) {
    const s = new Shape(), N = lite ? 8 : 12, { hip, chest, feet, hands } = pose, spine = unit(sub(chest, hip)), across = [1, 0, 0], out = unit(cross(across, spine)), side = cross(spine, out); // out: 가슴이 보는 쪽
    const at = t => add(mix(hip, chest, t), out, -0.035 * Math.sin(t * Math.PI));
    // 몸통: 골반, 허리, 갈비, 어깨, 목
    const LINED = -1; // 옆선에 흰 줄이 들어가는 옷감
    s.tube([
        [-0.2, 0.15, 0.12, SUIT], [-0.08, 0.232, 0.175, SUIT], [0.08, 0.236, 0.172, SUIT, LINED], [0.195, 0.222, 0.16, SUIT, LINED], [0.2, 0.228, 0.166, DARK], [0.265, 0.228, 0.166, DARK], [0.27, 0.224, 0.162, SUIT, LINED],
        [0.36, 0.234, 0.168, SUIT, LINED], [0.55, 0.264, 0.184, SUIT, LINED], [0.74, 0.29, 0.192, SUIT, LINED], [0.745, 0.291, 0.192, YOKE], [0.86, 0.298, 0.184, YOKE], [0.95, 0.272, 0.162, YOKE], [1.01, 0.205, 0.132, YOKE], [1.06, 0.12, 0.108, YOKE], [1.065, 0.1, 0.1, DARK], [1.2, 0.085, 0.09, DARK],
    ].map(([t, x, z, shade, gloss]) => ({ at: at(t), r: [x, z], shade, gloss })), side, { sides: N + 6, cloth: true });
    s.plate(add(at(0.62), out, -0.196), side.map(v => -v), spine, out.map(v => -v), 0.36, 0.2);
    s.plate(add(at(0.66), out, 0.192), side, spine, out, 0.2, 0.09);
    for (const k of [0, 1]) {
        const m = k ? -1 : 1, foot = feet[k], hand = hands[k];
        // 다리: 골반에서 발목까지 한 통
        const root = add(add(hip, side, 0.125 * m), spine, -0.06), ankle = add(Array.isArray(foot) ? foot : foot.at, [0, 0.13, 0]), toe = unit(foot.toe || [0.12 * m, 0, 1]), knee = bend(root, ankle, 0.64, 0.62, foot.knee || [0.18 * m, 0.15, 1]);
        const pad = t => t > 0.1 && t < 0.4 ? DARK : SUIT, limb = curve([root, knee, ankle], 0.2);
        s.bones.push([root, knee, 0.13], [knee, ankle, 0.1]);
        s.leg = m;
        s.tube([[0, 0.144, TROUSER], [0.25, 0.141, TROUSER], [0.5, 0.126, TROUSER], [0.7, 0.112, TROUSER], [0.835, 0.108, TROUSER], [0.84, 0.113, pad], [0.93, 0.116, pad], [1, 0.117, pad], [1.08, 0.114, pad], [1.17, 0.109, pad], [1.175, 0.105, TROUSER], [1.3, 0.104, TROUSER], [1.45, 0.106, TROUSER], [1.65, 0.093, TROUSER], [1.84, 0.085, TROUSER], [1.93, 0.092, TROUSER], [1.935, 0.075, DARK], [2.03, 0.07, DARK]].map(([t, r, shade]) => ({ at: limb(Math.min(2, t)).map((v, i) => t > 2 ? v + (ankle[i] - knee[i]) * (t - 2) : v), r: [r, r * 1.06], shade, gloss: shade === TROUSER ? LINED : 0 })), side, { sides: N, cloth: true });
        // 부츠: 발목에서 발끝으로
        const flat = [toe[0], toe[1], toe[2]], wide = unit(cross([0, 1, 0], flat)), low = add(ankle, [0, -0.075, 0]);
        s.tube([[-0.13, 0.045, 0.045, 0.01], [-0.1, 0.066, 0.066, 0.012], [0, 0.072, 0.082, 0.02], [0.12, 0.076, 0.062, -0.004], [0.23, 0.078, 0.047, -0.016], [0.3, 0.05, 0.034, -0.024]].map(([d, rx, ry, y]) => ({ at: add(add(low, flat, d), [0, y, 0]), r: [rx, ry], shade: t => t > 0.62 && t < 0.88 ? WHITE : DARK, gloss: 0.25 })), wide, { sides: 10 });
        s.leg = 0;
        // 팔: 가슴 안쪽에서 시작해 어깨를 감싸고 손목까지 한 통
        const shoulder = add(at(0.9), side, 0.275 * m), wrist = hand, elbow = bend(shoulder, wrist, 0.45, 0.42, pose.elbows?.[k] || [0.9 * m, -0.7, -0.35]), sleeve = curve([add(at(0.9), side, 0.1 * m), shoulder, elbow, wrist], 0.24);
        s.bones.push([shoulder, elbow, 0.105], [elbow, wrist, 0.085]);
        let plane = unit(cross(sub(elbow, shoulder), sub(wrist, elbow))); if (dot(plane, side) * m < 0) plane = plane.map(v => -v);
        s.tube([[0, 0.1, YOKE], [0.5, 0.122, YOKE], [0.85, 0.126, YOKE], [1, 0.12, YOKE], [1.15, 0.111, YOKE], [1.3, 0.104, YOKE], [1.305, 0.104, WHITE], [1.4, 0.101, WHITE], [1.405, 0.101, SUIT], [1.7, 0.091, SUIT], [1.88, 0.087, SUIT], [2, 0.086, SUIT], [2.12, 0.086, SUIT], [2.35, 0.084, SUIT], [2.7, 0.069, SUIT], [2.85, 0.068, SUIT], [2.855, 0.073, DARK], [3, 0.056, DARK]].map(([t, r, shade]) => ({ at: sleeve(t), r: [r, r], shade })), plane, { sides: N, cloth: true });
        // 장갑: 손바닥, 굽힌 손가락, 엄지
        const reach = unit(sub(wrist, elbow)), grip = unit(pose.grip?.[k] || add(out, [0, -0.6, 0])), palm = unit(cross(reach, grip)), tip = add(wrist, reach, 0.13);
        s.tube([[0, 0.046, 0.04], [0.05, 0.062, 0.042], [0.12, 0.064, 0.036], [0.15, 0.056, 0.03]].map(([d, rx, ry]) => ({ at: add(wrist, reach, d), r: [rx, ry], shade: DARK, gloss: 0.15 })), palm, { sides: 8 });
        for (let f = 0; f < 4; f++) { const base = add(tip, palm, (f - 1.5) * 0.029), mid = add(add(base, reach, 0.055), grip, 0.02), end = add(add(base, reach, 0.07), grip, 0.085); s.rod(base, mid, 0.018, 0.017, RUBBER, 0.15, 5); s.rod(mid, end, 0.017, 0.013, RUBBER, 0.15, 5); }
        s.rod(add(add(wrist, reach, 0.05), palm, 0.055 * m), add(add(add(wrist, reach, 0.12), palm, 0.08 * m), grip, 0.05), 0.022, 0.016, RUBBER, 0.15, 5);
    }
    // 헬멧: 턱 쪽이 나오고 뒤가 긴 달걀 모양. 바이저는 감싸는 띠
    const look = unit(pose.head || [0, -0.15, 1]), skull = add(add(at(1.3), look, 0.03), [0, 0.05, 0]);
    s.bones.push([hip, at(0.95), 0.21], [skull, skull, 0.19]);
    s.skull = skull;
    s.ball(skull, 0.19, n => {
        const [x, y, z] = n, wrap = z > -0.05, high = y > -0.12 && y < 0.36;
        if (wrap && high) return [VISOR, 1];
        if (wrap && y >= 0.36 && y < 0.46 || y < -0.72) return [DARK, 0.5];
        if (Math.abs(x) < 0.2 && y > 0.3) return [SUIT, 0.85];
        if (y < -0.12 && y > -0.36 && !(wrap && Math.abs(x) < 0.25)) return [SUIT, 0.85];
        return [WHITE, 0.85];
    }, 0, lite ? 12 : 20, lite ? 14 : 24, ([x, y, z]) => [x * (0.86 - (y < -0.3 ? 0.06 : 0)), y * 1.02 - (y < 0 ? 0 : 0.02), z * (z > 0 ? 1.04 + 0.16 * Math.max(0, -y) * (1 - Math.abs(x)) : 1.12)], look, unit(add([0, 1, 0], look, -look[1])));
    s.skull = null;
    tool?.(s, pose);
    return s;
}

const FEET = [[0.2, 0, 0.08], [-0.2, 0, -0.06]], KNEELING = [{ at: [0.24, 0, 0.42] }, { at: [-0.18, 0.1, -0.62], toe: [0, -0.75, 0.5], knee: [-0.1, -0.5, 0.9] }];
/** 휠건: 몸통, 소켓, 손잡이, 공기 호스 */
const gun = (s, { gun: [from, to] }) => {
    const d = unit(sub(to, from)), p = t => add(from, d, t);
    s.tube([[-0.13, 0.05, DARK], [-0.11, 0.075, DARK], [0.02, 0.08, ACCENT], [0.04, 0.08, DARK], [0.2, 0.074, DARK], [0.23, 0.05, STEEL], [0.4, 0.044, STEEL], [0.42, 0.066, STEEL], [0.55, 0.07, STEEL], [0.55, 0.05, DARK]].map(([t, r, shade]) => ({ at: p(t), r: [r, r], shade, gloss: 0.6 })), [1, 0, 0], { sides: 10 });
    s.rod(p(0.02), add(p(0.0), [0, -0.25, -0.03]), 0.036, 0.032, DARK, 0.3); s.rod(add(p(0.12), [0, 0.06, 0]), add(p(0.12), [0, 0.15, 0]), 0.02, 0.02, METAL, 0.5, 6);
    const a = add(p(0), [0, -0.25, -0.03]), hose = [a, add(a, [0.12, -0.1, -0.16]), [0.42, 0.06, -0.3], [0.62, 0.035, -1.0], [0.9, 0.035, -1.9], [2.6, 0.035, -2.5], [5, 0.035, -2.2], [7.5, 0.035, -2.7], [10, 0.035, -2.5]], ends = hose.length - 1; // 차와 나란히 길게 뻗어 화면 밖으로 이어진다
    s.tube(Array.from({ length: 30 }, (_, i) => { const t = i / 29 * ends, k = Math.min(ends - 1, Math.floor(t)), f = t - k, q = i => hose[Math.max(0, Math.min(ends, i))]; return { at: [0, 1, 2].map(j => { const [w, x, y, z] = [q(k - 1), q(k), q(k + 1), q(k + 2)].map(v => v[j]); return 0.5 * (2 * x + (y - w) * f + (2 * w - 5 * x + 4 * y - z) * f * f + (3 * x - w - 3 * y + z) * f ** 3); }), r: [0.022, 0.022], shade: ACCENT, gloss: 0.3 }; }), [0, 1, 0.01], { sides: 5 });
};
/** 잭: 바퀴 달린 틀과 긴 손잡이. lever: 손잡이 끝 */
const jack = (s, { lever, pad }) => {
    const pivot = [0, 0.16, 1.0];
    for (const x of [-0.2, 0.2]) { s.rod([x, 0.13, 0.86], [x * 0.8, 0.13, 1.62], 0.035, 0.03, METAL, 0.6, 6); s.tube([[-0.03, 0.12], [0.03, 0.12]].map(([d, r]) => ({ at: [x * 1.25 + d, 0.12, 0.92], r: [r, r], shade: RUBBER })), [0, 1, 0], { sides: 12 }); }
    s.rod([-0.25, 0.13, 0.92], [0.25, 0.13, 0.92], 0.025, 0.025, METAL, 0.6, 6);
    for (const x of [-0.1, 0.1]) s.rod(add(pivot, [x, 0, 0]), add(lever, [x, 0, 0]), 0.026, 0.024, ACCENT, 0.5, 6);
    s.rod(add(lever, [-0.26, 0, 0]), add(lever, [0.26, 0, 0]), 0.028, 0.028, RUBBER, 0.1, 6);
    s.rod(pivot, [0, pad, 1.56], 0.045, 0.04, METAL, 0.6, 6); s.rod([-0.24, pad, 1.56], [0.24, pad, 1.56], 0.045, 0.045, RUBBER, 0.1, 6);
};

/** 자세 셋: [기다림, 일하는 중, 마친 뒤] */
const ROLES = {
    gun: [gun, [
        { hip: [0, 0.98, -0.2], chest: [0, 1.52, 0.12], head: [0, -0.2, 1], feet: [{ at: [0.24, 0, 0.36] }, { at: [-0.2, 0.04, -0.46], toe: [0, -0.35, 1] }], hands: [[0.1, 1.06, 0.4], [-0.1, 1.2, 0.56]], gun: [[0, 1.2, 0.5], [0, 1.02, 1]] },
        { hip: [0, 0.68, -0.18], chest: [0.02, 1.14, 0.26], head: [0, -0.42, 1], feet: KNEELING, hands: [[0.05, 0.46, 0.5], [-0.06, 0.62, 0.68]], gun: [[0, 0.56, 0.6], [0, 0.53, 1.1]] },
        { hip: [0, 0.74, -0.26], chest: [0, 1.32, 0], head: [0.3, 0.1, 1], feet: KNEELING, hands: [[0.12, 0.62, 0.36], [-0.34, 2.05, 0.22]], elbows: [[0.9, -0.7, -0.3], [-0.9, 0.1, 0.2]], grip: [[0, -0.6, 1], [0, 0.4, 1]], gun: [[0.06, 0.74, 0.42], [0.06, 0.62, 0.92]] },
    ]],
    off: [null, [
        { hip: [0, 1.06, -0.22], chest: [0, 1.62, 0.14], head: [0, -0.35, 1], feet: FEET, hands: [[0.42, 1.0, 0.5], [-0.42, 1.0, 0.5]] },
        { hip: [0, 0.92, -0.42], chest: [0, 1.28, 0.16], head: [0, -0.5, 1], feet: [[0.26, 0, 0.12], [-0.26, 0, -0.1]], hands: [[0.6, 0.6, 0.44], [-0.6, 0.6, 0.44]], grip: [[-0.5, 0, 1], [0.5, 0, 1]] },
        { hip: [0, 1.2, -0.08], chest: [0, 1.86, -0.06], head: [0.25, -0.1, 1], feet: [[0.22, 0, 0.14], [-0.22, 0, -0.16]], hands: [[0.6, 1.0, 0.42], [-0.6, 1.0, 0.42]], grip: [[-0.5, 0, 1], [0.5, 0, 1]] },
    ]],
    on: [null, [
        { hip: [0, 1.18, -0.1], chest: [0, 1.82, -0.04], head: [0, -0.25, 1], feet: [[0.24, 0, 0.16], [-0.22, 0, -0.14]], hands: [[0.6, 1.0, 0.42], [-0.6, 1.0, 0.42]], grip: [[-0.5, 0, 1], [0.5, 0, 1]] },
        { hip: [0, 0.92, -0.42], chest: [0, 1.28, 0.16], head: [0, -0.5, 1], feet: [[0.26, 0, 0.14], [-0.26, 0, -0.12]], hands: [[0.6, 0.6, 0.44], [-0.6, 0.6, 0.44]], grip: [[-0.5, 0, 1], [0.5, 0, 1]] },
        { hip: [0, 1.16, -0.16], chest: [0, 1.78, 0], head: [-0.25, 0, 1], feet: FEET, hands: [[0.4, 1.36, 0.5], [-0.4, 1.36, 0.5]], grip: [[0, 0.8, 1], [0, 0.8, 1]] },
    ]],
    jack: [jack, [
        { hip: [0, 1.1, -0.3], chest: [0, 1.7, 0.02], head: [0, -0.3, 1], feet: [[0.22, 0, 0.12], [-0.22, 0, -0.22]], hands: [[0.17, 1.4, 0.42], [-0.17, 1.4, 0.42]], grip: [[0, -1, 0.3], [0, -1, 0.3]], lever: [0, 1.38, 0.56], pad: 0.24 },
        { hip: [0, 0.92, -0.5], chest: [0, 1.32, 0.02], head: [0, -0.1, 1], feet: [[0.26, 0, 0.1], [-0.24, 0, -0.42]], hands: [[0.17, 0.66, 0.2], [-0.17, 0.66, 0.2]], grip: [[0, -1, 0.3], [0, -1, 0.3]], lever: [0, 0.63, 0.32], pad: 0.42 },
        { hip: [0, 1.1, -0.3], chest: [0, 1.7, 0.02], head: [0.3, 0, 1], feet: [[0.22, 0, 0.12], [-0.22, 0, -0.22]], hands: [[0.17, 1.4, 0.42], [-0.17, 1.4, 0.42]], grip: [[0, -1, 0.3], [0, -1, 0.3]], lever: [0, 1.38, 0.56], pad: 0.24 },
    ]],
    hold: [null, [
        { hip: [0, 1.18, -0.14], chest: [0, 1.82, -0.02], head: [0, -0.15, 1], feet: FEET, hands: [[0.34, 1.16, 0.4], [-0.34, 1.16, 0.4]] },
        { hip: [0, 1.02, -0.36], chest: [0, 1.5, 0.12], head: [0, -0.35, 1], feet: [[0.24, 0, 0.12], [-0.24, 0, -0.34]], hands: [[0.3, 0.98, 0.78], [-0.3, 0.98, 0.78]], grip: [[0, -1, 0.2], [0, -1, 0.2]] },
        { hip: [0, 1.18, -0.14], chest: [0, 1.84, -0.06], head: [0.2, 0, 1], feet: FEET, hands: [[0.42, 1.5, 0.42], [-0.42, 1.5, 0.42]], grip: [[0, 0.8, 1], [0, 0.8, 1]] },
    ]],
};
export const ROLE_NAMES = Object.keys(ROLES);

/** 몸의 다른 곳과 땅에 가려 하늘이 덜 보이는 만큼 어두운 정도(0~1). 겨드랑이, 무릎 뒤, 턱 밑에 그늘이 진다 */
export function shadeOf(p, n, bones) {
    let open = 1;
    for (const [a, b, r] of bones) {
        const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1))), to = sub(add(a, ab, t), p), d = long(to) || 1e-3;
        const facing = dot(n, to) / d; if (facing > 0 && d > r * 1.02) open *= 1 - Math.min(0.85, facing * Math.min(1, (r / d) ** 2) * 1.15);
    }
    return open * (1 - 0.55 * (0.5 - 0.5 * n[1]) * Math.exp(-Math.max(0, p[1]) * 1.1));
}

/** 자세 셋이 담긴 모형. aInfo: 광택, 다리(±), 고개 축에서의 거리(x, z). rest(): 화면이 멈추지 않게 중간중간 쉰다 */
export async function roleGeometry(name, lite, rest = async () => {}) {
    const [tool, poses] = ROLES[name], shapes = [], made = [], g = new THREE.BufferGeometry(), smooth = shape => {
        const one = new THREE.BufferGeometry();
        one.setAttribute('position', new THREE.Float32BufferAttribute(shape.p, 3)); one.setIndex(shape.i); one.computeVertexNormals();
        // 관의 이음매에서 겹친 두 점의 법선을 맞춘다
        const { position, normal } = one.attributes, seen = new Map();
        for (let i = 0; i < position.count; i++) {
            const key = [position.getX(i), position.getY(i), position.getZ(i)].map(v => Math.round(v * 5e3)).join(), j = seen.get(key);
            if (j === undefined) { seen.set(key, i); continue; }
            const a = [normal.getX(i) + normal.getX(j), normal.getY(i) + normal.getY(j), normal.getZ(i) + normal.getZ(j)], l = Math.hypot(...a);
            if (l < 1) continue;
            for (const k of [i, j]) normal.setXYZ(k, a[0] / l, a[1] / l, a[2] / l);
        }
        return one;
    };
    for (const pose of poses) { shapes.push(person(pose, tool, lite)); await rest(); made.push(smooth(shapes.at(-1))); await rest(); }
    const [a, b, c] = made, put = (key, list, n) => g.setAttribute(key, new THREE.Float32BufferAttribute(list, n));
    g.setIndex(shapes[0].i); g.setAttribute('position', a.attributes.position); g.setAttribute('normal', a.attributes.normal);
    // 넷째 값에는 자세마다의 그늘을 싣는다: posB에 기다리는 자세, norB에 일하는 자세, norC에 마친 자세
    const three = (list, i) => [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]], shades = made.map((m, k) => Float32Array.from({ length: m.attributes.position.count }, (_, i) => shadeOf(three(m.attributes.position.array, i), three(m.attributes.normal.array, i), shapes[k].bones)));
    const four = (list, w) => Float32Array.from({ length: w.length * 4 }, (_, i) => i % 4 < 3 ? list[(i >> 2) * 3 + i % 4] : w[i >> 2]);
    put('posB', four(b.attributes.position.array, shades[0]), 4); put('norB', four(b.attributes.normal.array, shades[1]), 4); put('posC', c.attributes.position.array, 3); put('norC', four(c.attributes.normal.array, shades[2]), 4);
    put('uv', shapes[0].uv, 2); put('color', shapes[0].c, 3); put('aInfo', shapes[0].g, 4);
    return g;
}

const FOLD_W = 256, FOLD_H = 512;
/** 옷감의 높낮이. 가로는 몸을 한 바퀴 돌아 이어지고, 세로는 관의 길이다. 관절이 있는 가운데로 갈수록 가로 주름이 촘촘하고 깊다 */
async function foldHeights(rest) {
    const random = randomFrom(31), W = FOLD_W, H = FOLD_H, out = new Float32Array(W * H);
    const lattice = (nx, ny) => { const v = Float32Array.from({ length: nx * (ny + 1) }, random); return (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, h = y - j, u = f * f * (3 - 2 * f), w = h * h * (3 - 2 * h), at = (a, b) => v[((a % nx) + nx) % nx + Math.max(0, Math.min(ny, b)) * nx]; return (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - w) + (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * w; }; };
    const warp = lattice(3, 6), big = lattice(3, 13), mid = lattice(5, 30), soft = lattice(4, 7), ridge = v => { const r = 1 - Math.abs(v * 2 - 1); return r * r; };
    for (let y = 0; y < H; y++) { if (y % 32 === 31) await rest(); for (let x = 0; x < W; x++) {
        const u = x / W, v = y / H, bent = warp(u * 3, v * 6) - 0.5, joint = Math.exp(-(((v - 0.52) / 0.17) ** 2)) + 0.8 * Math.exp(-(((v - 0.93) / 0.07) ** 2)) + 0.4 * Math.exp(-((v / 0.1) ** 2));
        out[y * W + x] = soft(u * 4, v * 7) * 0.45 + ridge(big(u * 3, v * 13 + bent * 5)) * (0.22 + 0.5 * joint) + ridge(mid(u * 5, v * 30 + bent * 9)) * (0.06 + 0.2 * joint);
    } }
    return out;
}
/** 옷 주름의 요철 그림 */
export async function crewFolds(rest = async () => {}) {
    const canvas = document.createElement('canvas'); canvas.width = FOLD_W * 2; canvas.height = FOLD_H;
    const g = canvas.getContext('2d'), image = g.createImageData(FOLD_W, FOLD_H), high = await foldHeights(rest);
    high.forEach((h, k) => { const v = Math.min(255, h * 190); image.data.set([v, v, v, 255], k * 4); });
    g.fillStyle = '#777'; g.fillRect(0, 0, canvas.width, FOLD_H); g.putImageData(image, 0, 0);
    const map = new THREE.CanvasTexture(canvas); map.anisotropy = 4;
    return Object.assign(map, { high });
}

/** 왼쪽 절반은 옷의 결과 주름, 오른쪽 위는 이름표, 오른쪽 아래는 흰 바탕 */
export function crewCloth(high) {
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
    const g = canvas.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 512);
    // 골에는 때와 그늘이 앉고, 마루는 살짝 바랜다
    const image = g.createImageData(FOLD_W, FOLD_H), random = randomFrom(77);
    high.forEach((h, k) => { const v = 255 * Math.min(1, 0.62 + h * 0.36) * (0.97 + random() * 0.05); image.data.set([v, v, v, 255], k * 4); });
    g.putImageData(image, 0, 0);
    g.fillStyle = '#f7f7f5'; g.fillRect(256, 0, 256, 256); g.fillStyle = '#14161b'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = 'italic 900 62px "Titillium Web", "Arial Black", sans-serif'; g.fillText('PITWALL', 379, 96, 214); g.font = '700 30px "Titillium Web", sans-serif'; g.fillText('RACING CREW', 379, 160, 200); g.fillStyle = '#d3202a'; g.fillRect(276, 190, 206, 12);
    const map = new THREE.CanvasTexture(canvas); map.encoding = THREE.sRGBEncoding; map.anisotropy = 4;
    return map;
}
