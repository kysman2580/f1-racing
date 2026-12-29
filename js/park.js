import { follow, SITES } from './park-plan.js';
import { Pile, paint, randomFrom } from './pile.js';

// 해안 서킷 안쪽의 공원과 마당: 산책로와 등, 구난 차고지, 중계차 마당, 주차장, 의료 대기소. 자리는 js/park-plan.js.
// 곳마다 메시 두세 개로 합쳐 그리고, 불빛은 미리 굽는 지도(pool)와 점(lamp)이라 켜진 등이 늘어도 매 프레임의 일은 같다.
const WARM = [1, 0.7, 0.36], COOL = [0.78, 0.88, 1], TEAL = [0.25, 0.85, 0.9], AMBER = [1, 0.5, 0.08];
const STEEL = [0.2, 0.215, 0.235], DARK = [0.03, 0.032, 0.038], PALE = [0.6, 0.62, 0.64], WHITE = [0.8, 0.81, 0.82], ORANGE = [0.78, 0.22, 0.03], TYRE = [0.022, 0.022, 0.025], PANE = [0.03, 0.04, 0.055];
const LIT = [4, 3.3, 2.2], LIT_COOL = [3.4, 3.8, 4.2]; // 불 켜진 창. 바로 앞을 비추는 등이 함께 있어 밝게 보인다
const PAINTS = [[0.55, 0.56, 0.58], [0.72, 0.73, 0.74], [0.05, 0.055, 0.06], [0.16, 0.17, 0.19], [0.35, 0.04, 0.04], [0.04, 0.1, 0.26], [0.3, 0.31, 0.32], [0.06, 0.16, 0.12], [0.45, 0.36, 0.2]];

export function buildPark({ at, walls, ground, lamp, pool, lite }) {
    const random = randomFrom(4243), meshes = [], people = [], spots = [], lay = 0.14;

    /** (x, z)에 서서 turn을 보는 자리. (오른쪽 a, 위 b, 앞 e)로 쌓는다 */
    const stand = (pile, x, z, turn, y = ground(x, z)) => {
        const c = Math.cos(turn), s = Math.sin(turn), at = (a, b, e) => [x + a * c + e * s, y + b, z - a * s + e * c];
        const f = {
            at, box: (a, b, e, w, h, d, shade) => pile.box(...at(a, b, e), w, h, d, turn, shade), rod: (p, q, r, shade = STEEL) => pile.rod(at(...p), at(...q), r, shade),
            /** 옆모습 [앞, 위, 반폭]을 양옆으로 세운 덩어리. 볼록해야 한다 */
            loft(profile, shade) {
                const n = profile.length, side = q => profile.map(([e, b, w]) => pile.point(...at(q * w, b, e), 0, 0, shade));
                for (const q of [-1, 1]) { const ring = side(q); for (let k = 1; k < n - 1; k++) q > 0 ? pile.i.push(ring[0], ring[k], ring[k + 1]) : pile.i.push(ring[0], ring[k + 1], ring[k]); }
                for (let k = 0; k < n; k++) { const [l, r] = [profile[k], profile[(k + 1) % n]], quad = [[-1, l], [1, l], [-1, r], [1, r]].map(([q, [e, b, w]]) => pile.point(...at(q * w, b, e), 0, 0, shade)); pile.quad(quad[0], quad[2], quad[1], quad[3]); }
            },
            /** 옆으로 누운 바퀴 */
            wheel(a, e, r, w) {
                const n = lite ? 6 : 10, ring = q => Array.from({ length: n }, (_, k) => pile.point(...at(a + q * w / 2, r + Math.sin(k / n * 6.283) * r, e + Math.cos(k / n * 6.283) * r), 0, 0, TYRE)), l = ring(-1), o = ring(1);
                for (let k = 0; k < n; k++) pile.quad(l[k], l[(k + 1) % n], o[k], o[(k + 1) % n]);
                for (const [q, m] of [[-1, l], [1, o]]) for (let k = 1; k < n - 1; k++) q > 0 ? pile.i.push(m[0], m[k + 1], m[k]) : pile.i.push(m[0], m[k], m[k + 1]);
                for (const q of [-1, 1]) f.box(a + q * w / 2, r * 0.62, e, 0.06, r * 0.76, r * 0.76, PALE);
            },
        };
        return f;
    };
    const light = (f, a, b, e, size, colour) => lamp(...f.at(a, b, e), size, colour), glow = (f, a, e, radius, colour, k) => { const [x, , z] = f.at(a, 0, e); pool(x, ground(x, z), z, radius, colour, k); };

    // ───── 차 ─────
    const car = (f, shade, tall = random() < 0.4) => {
        const up = tall ? 0.35 : 0, L = tall ? 3.3 : 3.1, back = tall ? -2.9 : -1.9;
        f.loft([[-L, 0.42, 1.25], [L, 0.42, 1.2], [L + 0.1, 0.95, 1.2], [L - 0.35, 1.25 + up, 1.3], [-L + 0.1, 1.38 + up, 1.3], [-L - 0.08, 1, 1.25]], shade);
        f.loft([[1.55, 1.2 + up, 1.2], [0.5, 2.02 + up, 0.95], [back + 0.7, 2.06 + up, 0.95], [back, 1.3 + up, 1.18]], PANE);
        f.loft([[0.45, 2.02 + up, 0.97], [0.3, 2.1 + up, 0.9], [back + 0.95, 2.14 + up, 0.9], [back + 0.7, 2.06 + up, 0.97]], shade);
        for (const a of [-1.12, 1.12]) for (const e of [-1.95, 1.95]) f.wheel(a, e, 0.48, 0.36);
        for (const a of [-0.85, 0.85]) { f.box(a, 0.92, -L - 0.06, 0.5, 0.22, 0.12, [0.5, 0.02, 0.02]); f.box(a, 0.86, L + 0.03, 0.5, 0.2, 0.12, [0.8, 0.8, 0.78]); }
    };
    const van = (f, shade, stripe) => {
        f.loft([[-3.9, 0.55, 1.45], [3.9, 0.55, 1.4], [3.95, 1.35, 1.4], [2.75, 1.85, 1.42], [1.75, 3.3, 1.28], [-3.8, 3.42, 1.3], [-3.95, 1.4, 1.46]], shade);
        f.loft([[2.72, 1.92, 1.44], [1.86, 3.12, 1.32], [0.8, 3.12, 1.35], [0.8, 1.92, 1.45]], PANE);
        if (stripe) f.loft([[-3.9, 1.35, 1.48], [3.3, 1.35, 1.44], [3.2, 1.7, 1.44], [-3.9, 1.75, 1.47]], stripe);
        for (const a of [-1.25, 1.25]) for (const e of [-2.5, 2.5]) f.wheel(a, e, 0.58, 0.42);
        for (const a of [-1.1, 1.1]) { f.box(a, 1.1, 3.92, 0.5, 0.3, 0.1, LIT_COOL); f.box(a, 1.2, -3.96, 0.3, 0.6, 0.08, [0.7, 0.03, 0.02]); }
    };
    /** 큰 차의 앞머리. 앞면이 e0에 온다 */
    const cab = (f, e0, shade, tall = 5) => {
        f.loft([[e0 - 3.4, 0.9, 1.75], [e0, 0.9, 1.7], [e0 + 0.05, 2.6, 1.7], [e0 - 0.45, tall, 1.55], [e0 - 3.3, tall + 0.2, 1.6]], shade);
        f.loft([[e0 + 0.09, 2.65, 1.6], [e0 - 0.36, tall - 0.5, 1.48], [e0 - 0.6, tall - 0.5, 1.48], [e0 - 0.2, 2.65, 1.6]], PANE);
        for (const q of [-1, 1]) { f.box(q * 1.7, 2.7, e0 - 1.4, 0.1, 1.5, 1.6, PANE); f.box(q * 1.15, 1.2, e0 + 0.04, 0.6, 0.4, 0.12, LIT_COOL); f.box(q * 1.95, 3, e0 - 0.3, 0.3, 1, 0.12, DARK); f.wheel(q * 1.45, e0 - 1.6, 0.8, 0.6); }
    };
    const things = {
        van: f => van(f, WHITE),
        medic: f => { van(f, WHITE, ORANGE); f.box(0, 3.4, 1.2, 1.9, 0.3, 0.5, [0.1, 0.5, 3]); light(f, 0, 3.9, 1.2, 3.4, [0.15, 0.4, 1]); },
        // 구난 트럭: 짐칸 위로 눕힌 크레인 팔, 켜진 경광등
        tow(f) {
            cab(f, 6.6, [0.75, 0.4, 0.03]); f.box(0, 1.1, -1.8, 2.6, 0.5, 11, DARK); f.box(0, 1.6, -2.4, 3.6, 0.3, 9.6, STEEL); for (const q of [-1, 1]) { f.box(q * 1.75, 1.9, -2.4, 0.12, 0.5, 9.6, ORANGE); for (const e of [-3.4, -5.3]) f.wheel(q * 1.45, e, 0.8, 0.7); }
            f.box(0, 1.9, 1.7, 1.6, 1.8, 1.4, [0.75, 0.4, 0.03]); f.rod([0, 3.6, 1.7], [0, 6.6, -4.2], 0.32, [0.75, 0.4, 0.03]); f.rod([0, 6.5, -4], [0, 7.2, -6.6], 0.2); f.rod([0, 7.1, -6.5], [0, 4.6, -6.5], 0.05, DARK); f.box(0, 4.2, -6.5, 0.4, 0.5, 0.4, ORANGE); f.rod([0.5, 2.6, 1.2], [0.2, 5.1, -1.2], 0.12, PALE);
            f.box(0, 5.2, 4.8, 2, 0.32, 0.5, [3.5, 1.5, 0.1]); for (const a of [-0.8, 0.8]) light(f, a, 5.6, 4.8, 4, AMBER); glow(f, 0, 7, 13, AMBER, 0.55);
        },
        // 짐을 드는 차: 비스듬히 올린 팔과 큰 바퀴
        loader(f) {
            f.box(0, 1.2, 0, 2.2, 1.1, 6.4, [0.75, 0.4, 0.03]); f.box(0.2, 2.2, -2.2, 2, 1, 1.9, DARK); f.loft([[1.2, 2.2, 0.62], [0.9, 4.3, 0.55], [-0.8, 4.4, 0.55], [-1, 2.2, 0.62]].map(([e, b, w]) => [e, b, w]), PANE); f.box(0, 4.35, 0, 1.5, 0.16, 2, [0.75, 0.4, 0.03]);
            f.rod([1, 3, -2.6], [1, 6, 4.8], 0.26, [0.75, 0.4, 0.03]); f.rod([1, 5.9, 4.6], [1, 3.6, 5.6], 0.18); for (const a of [-0.6, 0.6]) f.box(1 + a, 3.4, 6.6, 0.2, 0.14, 2.4, DARK);
            for (const q of [-1, 1]) for (const e of [-2, 2.1]) f.wheel(q * 1.4, e, 1.05, 0.85); light(f, 0, 4.9, 0, 3, AMBER);
        },
        // 중계차: 지붕 위의 접시 안테나
        uplink(f) {
            cab(f, 7.2, WHITE, 4.8); f.box(0, 1.2, -1.9, 3.7, 4, 11.4, [0.5, 0.52, 0.55]); f.box(0, 2.4, -1.9, 3.76, 0.5, 11.44, [0.05, 0.2, 0.5]); for (const q of [-1, 1]) for (const e of [-3.6, -5.4]) f.wheel(q * 1.45, e, 0.8, 0.7);
            f.box(1.88, 1.5, 0.6, 0.06, 2.6, 1.4, LIT_COOL); for (const e of [-1.6, -3.4]) f.box(1.88, 3.3, e, 0.06, 0.8, 1.3, LIT_COOL);
            f.box(0, 5.2, -4.8, 1.2, 0.5, 1.2, DARK); f.rod([0, 5.6, -4.8], [0, 7, -4.8], 0.22);
            // 접시: 하늘을 비스듬히 본다
            const n = lite ? 10 : 18, tilt = 0.75, rim = [[0, 0], [1.4, 0.3], [2.5, 0.95]].map(([r, h]) => Array.from({ length: n }, (_, k) => { const a = k / n * 6.283, u = Math.cos(a) * r, v = Math.sin(a) * r; return pile.point(...f.at(u, 7.2 + v * Math.cos(tilt) + h * Math.sin(tilt), -4.8 - v * Math.sin(tilt) + h * Math.cos(tilt)), 0, 0, WHITE); }));
            for (let r = 0; r < 2; r++) for (let k = 0; k < n; k++) { const q = [rim[r][k], rim[r][(k + 1) % n], rim[r + 1][k], rim[r + 1][(k + 1) % n]]; pile.quad(...q); pile.quad(q[1], q[0], q[3], q[2]); }
            f.rod([0, 7.2, -4.8], [0, 7.2 + 2.2 * Math.sin(tilt), -4.8 + 2.2 * Math.cos(tilt)], 0.06, DARK); light(f, 0, 9.6, -4.8, 1.8, [1, 0.1, 0.06]); glow(f, 4, -1, 10, COOL, 0.8);
        },
        trailer(f) { f.box(0, 1.3, 0, 3.7, 4.2, 15, [0.09, 0.11, 0.16]); f.box(0, 2.2, 0, 3.76, 0.35, 15.04, [0.6, 0.62, 0.65]); f.box(0, 0.6, 5.6, 1, 0.7, 0.8, STEEL); for (const q of [-1, 1]) for (const e of [-4, -5.8]) f.wheel(q * 1.45, e, 0.8, 0.7); for (const e of [-3, 0, 3]) f.box(1.88, 3.2, e, 0.06, 1, 1.8, LIT_COOL); },
        // 이동식 사무실: 불 켜진 창과 문, 계단
        cabin(f) { f.box(0, -1, 0, 4, 5.6, 9.6, [0.55, 0.56, 0.56]); f.box(0, 4.6, 0, 4.4, 0.24, 10, STEEL); for (const q of [-1, 1]) { f.box(q * 2.02, 2.1, -2.2, 0.06, 1.5, 2.8, LIT); f.box(q * 2.02, 2.1, 0.8, 0.06, 1.5, 1.6, LIT); } f.box(2.02, 0.6, 3.2, 0.06, 3.1, 1.5, [0.12, 0.2, 0.3]); f.box(2.7, 0, 3.2, 1.3, 0.35, 1.7, STEEL); light(f, 2.5, 4.2, 3.2, 2.6, WARM); glow(f, 5, 0, 11, WARM, 0.9); glow(f, -4, 0, 8, WARM, 0.5); people.push([...f.at(4.4, 0, 1 + random() * 3), 1.5]); },
        // 진행 요원 초소: 난간이 있는 2층 단과 신호 깃발
        post(f) {
            f.box(0, -1, 0, 4.4, 4.2, 5, [0.5, 0.51, 0.5]); f.box(0, 3.2, 0.6, 5.2, 0.24, 7, PALE); for (const [a, e] of [[-2.4, -2.7], [2.4, -2.7], [-2.4, 3.9], [2.4, 3.9]]) f.box(a, 3.4, e, 0.16, 3.6, 0.16, PALE);
            f.box(0, 7, 0.6, 5.8, 0.26, 7.6, ORANGE); f.box(0, 6.6, 0.6, 5.5, 0.4, 7.3, ORANGE); f.box(0, 3.4, -2.6, 4.9, 3.2, 0.12, PALE); for (const q of [-1, 1]) f.box(q * 2.5, 3.5, 0.6, 0.1, 1.2, 6.6, ORANGE); f.box(0, 3.5, 4, 5, 1.2, 0.1, ORANGE);
            f.box(0, 1.2, 2.53, 1.8, 1.3, 0.06, LIT); for (let k = 0; k < 7; k++) f.box(-3.2, k * 0.5, 3.4 - k * 0.8, 1.4, 0.16, 0.8, STEEL);
            light(f, 0, 6.3, 0.6, 5, WARM); glow(f, 0, 5, 12, WARM, 0.9); for (const a of [-1.2, 1]) people.push([...f.at(a, 3.45, 2.6), 1.5]);
        },
        crate(f, shade) { f.box(0, 0, 0, 3.7, 3.9, 11, shade); const dim = shade.map(v => v * 0.6); for (let e = -5; e <= 5; e += lite ? 2 : 1) for (const q of [-1, 1]) f.box(q * 1.87, 0.25, e, 0.08, 3.4, 0.4, dim); },
        // 바퀴 달린 조명탑: 네 등이 마당을 비춘다
        tower(f) { f.box(0, 0.5, 0, 1.8, 1.4, 3, [0.7, 0.42, 0.04]); for (const q of [-1, 1]) { f.wheel(q * 1, 0, 0.45, 0.3); f.rod([q * 0.8, 0.6, -1.4], [q * 2, 0, -2.2], 0.07); f.rod([q * 0.8, 0.6, 1.4], [q * 2, 0, 2.2], 0.07); } f.rod([0, 1.8, 0], [0, 12, 0], 0.14, PALE); f.rod([-1.5, 12, 0], [1.5, 12, 0], 0.09); for (const a of [-1.2, -0.4, 0.4, 1.2]) { f.box(a, 11.7, 0, 0.66, 0.6, 0.3, LIT_COOL); } light(f, -0.8, 12, 0, 6, COOL); light(f, 0.8, 12, 0, 6, COOL); glow(f, 0, 0, 27, COOL, 1.15); },
        mast(f) { const H = 26; for (const [a, e] of [[-0.8, -0.8], [0.8, -0.8], [0, 0.8]]) f.rod([a, -1, e], [a * 0.3, H, e * 0.3], 0.1); for (let k = 0; k < 10; k++) { const t = k / 10, w = 0.8 * (1 - t * 0.7); f.rod([-w, k * 2.6, -w], [w, k * 2.6 + 1.3, -w], 0.05); f.rod([w, k * 2.6 + 1.3, -w], [0, k * 2.6 + 2.6, w], 0.05); } for (const b of [18, 21]) f.box(0.7, b, 0, 0.5, 1.7, 0.9, WHITE); light(f, 0, H + 0.4, 0, 3, [1, 0.1, 0.06]); },
        tyres(f) { for (const [a, e, n] of [[0, 0, 5], [2.2, 0.2, 4], [1.1, 1.9, 3]]) for (let k = 0; k < n; k++) { const m = lite ? 6 : 10, r = 1.05, y = k * 0.72, ring = b => Array.from({ length: m }, (_, q) => pile.point(...f.at(a + Math.cos(q / m * 6.283) * r, y + b, e + Math.sin(q / m * 6.283) * r), 0, 0, k % 2 ? [0.5, 0.04, 0.03] : [0.6, 0.6, 0.6])), l = ring(0.04), h = ring(0.66); for (let q = 0; q < m; q++) pile.quad(l[(q + 1) % m], l[q], h[(q + 1) % m], h[q]); if (k === n - 1) for (let q = 1; q < m - 1; q++) pile.i.push(h[0], h[q + 1], h[q]); } },
        cones(f) { for (let k = 0; k < 6; k++) { const e = k * 2.6 - 6; f.box(0, 0, e, 0.8, 0.1, 0.8, ORANGE); f.box(0, 0.1, e, 0.42, 0.5, 0.42, ORANGE); f.box(0, 0.6, e, 0.3, 0.3, 0.3, WHITE); f.box(0, 0.9, e, 0.18, 0.35, 0.18, ORANGE); } },
        power(f) { f.box(0, 0.3, 0, 2.6, 3, 6, [0.06, 0.16, 0.1]); f.box(1.32, 0.9, 0, 0.05, 1.6, 4, DARK); f.rod([0.6, 3.2, -2], [0.6, 4.6, -2], 0.16, DARK); light(f, 1.4, 2.8, 2.4, 1.4, [0.2, 1, 0.3]); },
    };
    let pile = null;

    /** 땅에 깔리는 띠: 줄마다의 점 [x, z]들. 높이는 땅에서 읽는다 */
    const drape = (into, rows, up, shade) => { const width = rows[0].length, ids = rows.map((row, r) => row.map(([x, z], k) => into.point(x, ground(x, z) + up, z, k, r, shade?.(r, k)))); for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < width - 1; k++) into.quad(ids[r][k], ids[r][k + 1], ids[r + 1][k], ids[r + 1][k + 1]); };
    const across = (points, lats) => points.map(p => lats.map(d => [p.x - p.fz * d, p.z + p.fx * d]));

    /** 다듬은 생울타리. row를 따라 옆으로 d만큼 떨어져 선다 */
    const hedge = (row, d, high = 1) => {
        const last = row.length - 1, tops = row.map((p, r) => { const end = high * (r && r < last ? 1 : 0.8); return [[-1.05, -0.6], [-1.1, 1.75 * end], [-0.6, 2.25 * end], [0.6, 2.25 * end], [1.1, 1.75 * end], [1.05, -0.6]].map(([o, up]) => { const e = d + o + (random() - 0.5) * 0.4, x = p.x - p.fz * e, z = p.z + p.fx * e, v = (up < 0 ? 0.45 : up > 2 * end ? 1.25 : 0.85) * (0.45 + random() * 1.1); return pile.point(x, ground(x, z) + up + (random() - 0.5) * 0.3, z, 0, 0, [0.075 * v, 0.135 * v, 0.035 * v]); }); });
        for (let r = 0; r < last; r++) for (let k = 0; k < 5; k++) pile.quad(tops[r][k], tops[r][k + 1], tops[r + 1][k], tops[r + 1][k + 1]);
        for (const [t, q] of [[tops[0], 1], [tops[last], -1]]) for (let k = 1; k < 5; k++) q > 0 ? pile.i.push(t[0], t[k + 1], t[k]) : pile.i.push(t[0], t[k], t[k + 1]);
    };
    // 방호벽 바로 뒤를 따라 늘어서는 것: 생울타리, 낮은 등, 깃발
    const edges = {
        hedge(spot, from, to) { for (let s = from; s + 24 < to; s += 34) hedge(Array.from({ length: 21 }, (_, k) => spot(s + k * 1.4)), 0, 1.25); for (let s = from + 29; s < to; s += 34) edges.lights(spot, s, s + 1); },
        lights(spot, from, to) { for (let s = from; s < to; s += 22) { const p = spot(s), f = stand(pile, p.x, p.z, 0); f.box(0, -0.8, 0, 0.26, 3, 0.26, DARK); f.box(0, 2.2, 0, 0.44, 0.36, 0.44, LIT); f.box(0, 2.56, 0, 0.6, 0.1, 0.6, DARK); light(f, 0, 2.4, 0, 2.4, WARM); glow(f, 0, 0, 12, WARM, 1.1); } },
        flags(spot, from, to) {
            const cloth = [[0.62, 0.05, 0.05], [0.72, 0.73, 0.74], [0.05, 0.16, 0.5], [0.75, 0.42, 0.03]]; let n = 0;
            for (let s = from; s < to; s += 13, n++) {
                const p = spot(s), f = stand(pile, p.x, p.z, Math.atan2(p.fx, p.fz) + 0.5), colour = cloth[n % 4], curve = t => [0.25 + 0.1 * Math.sin(t * 3), 1.6 + t * 6.2, t < 0.8 ? 0 : (t - 0.8) * 3]; f.rod([0, -0.8, 0], [0, 8, 0], 0.08, PALE); let row = null;
                for (let k = 0; k <= 8; k++) { const t = k / 8, [, up, bow] = curve(t), wide = 1.9 * Math.min(1, 0.4 + t * 2) * (t > 0.95 ? 0.6 : 1), sway = Math.sin(t * 4 + n) * 0.16, next = [0.05 + bow * 0.3, wide].flatMap(a => [f.at(a, up, sway * a), f.at(a, up, sway * a - 0.03)]).map(q => pile.point(...q, 0, 0, colour)); if (row) { pile.quad(row[2], row[0], next[2], next[0]); pile.quad(row[1], row[3], next[1], next[3]); } row = next; }
                if (n % 2 === 0) { light(f, 1, 0.8, 1.4, 1.6, COOL); glow(f, 1, 1, 12, COOL, 1); }
            }
        },
    };

    for (const site of SITES) {
        pile = new Pile(); for (const [kind, from, to, side, out] of site.edges || []) edges[kind](s => { const i = Math.floor(s / 8), a = walls(side)[i], b = walls(side)[i + 1]; return at(s, side * (a + (b - a) * (s / 8 - i) + out)); }, from, to);
        const road = new Pile(), walk = new Pile(), lawn = new Pile();
        for (const w of site.roads || []) {
            const line = follow(w.at, 6), h = w.wide / 2; drape(road, across(line, [-h, 0, h]), lay);
            // 길가의 낮은 등
            for (let k = 2; k < line.length - 1; k += 4) { const p = line[k], q = k % 8 === 2 ? 1 : -1, f = stand(pile, p.x - p.fz * (h + 1) * q, p.z + p.fx * (h + 1) * q, 0); f.box(0, -0.5, 0, 0.32, 1.9, 0.32, DARK); f.box(0, 1.1, 0, 0.36, 0.24, 0.36, LIT); light(f, 0, 1.3, 0, 1.6, WARM); glow(f, 0, 0, 9, WARM, 0.85); }
        }
        for (const w of site.walks || []) {
            const line = follow(w.at, 4.5), h = w.wide / 2, L = w.lawn; drape(walk, across(line, [-h, 0, h]), lay + 0.03);
            // 깎은 잔디: 지나간 방향에 따라 짙고 옅은 줄이 번갈아 보인다
            for (let k = 0; k + 2 < line.length; k += 2) { const v = k % 4 ? 0.8 : 1.7; for (const q of [-1, 1]) drape(lawn, across(line.slice(k, k + 3), (q < 0 ? [-L, -L * 0.6, -h] : [h, L * 0.6, L])), 0.09, () => [0.13 * v, 0.2 * v, 0.07 * v]); }
            // 돌 테두리, 등, 의자
            for (let k = 0; k < line.length - 1; k++) for (const q of [-1, 1]) { const [a, b] = [line[k], line[k + 1]].map(p => { const x = p.x - p.fz * (h + 0.15) * q, z = p.z + p.fx * (h + 0.15) * q; return [x, ground(x, z) + lay, z]; }); pile.rod(a, b, 0.13, 0.42); }
            for (let k = 3; k < line.length - 1; k += 7) {
                const p = line[k], q = (w.hedge || 1), f = stand(pile, p.x - p.fz * (h + 1.3) * q, p.z + p.fx * (h + 1.3) * q, Math.atan2(p.fz * q, -p.fx * q));
                f.box(0, -0.6, 0, 0.7, 0.8, 0.7, DARK); f.rod([0, 0, 0], [0, 6.4, 0], 0.1, DARK); f.box(0, 6.3, 0, 0.8, 0.12, 0.8, DARK); f.box(0, 6.4, 0, 0.5, 0.7, 0.5, LIT); f.box(0, 7.1, 0, 0.95, 0.14, 0.95, DARK);
                light(f, 0, 6.8, 0, 4.4, WARM); glow(f, 0, 2, 17, WARM, 1.05);
                if (k % 3 === 0) { for (const e of [-0.45, 0, 0.45]) f.box(4, 0.95, 0.2 + e, 3.4, 0.1, 0.36, [0.3, 0.18, 0.09]); f.box(4, 1.3, -0.5, 3.4, 0.7, 0.1, [0.3, 0.18, 0.09]); for (const a of [2.6, 5.4]) f.box(a, 0, 0.1, 0.14, 1, 1.2, DARK); }
                if (k % 2) people.push([...f.at((random() - 0.5) * 12, 0.15, 2 + random() * 3), 1.5]);
            }
            // 생울타리는 군데군데 틔운다
            if (w.hedge) for (let from = 5; from + 10 < line.length; from += 14) hedge(line.slice(from, from + 11), (h + 3.4) * w.hedge);
        }
        for (const [x, z, w, d, turn] of site.pads || []) {
            const c = Math.cos(turn), s = Math.sin(turn), at = (a, e) => [x + a * c + e * s, z - a * s + e * c], nx = Math.ceil(w / 9), nz = Math.ceil(d / 9), rows = Array.from({ length: nz + 1 }, (_, r) => Array.from({ length: nx + 1 }, (_, k) => at((k / nx - 0.5) * w, (r / nz - 0.5) * d))); drape(road, rows, lay + 0.02);
            if (!site.parking) continue;
            // 주차장: 마주 보는 두 줄씩, 사이에 등. 둘레는 생울타리 대신 낮은 말뚝
            for (const [a, face] of [[-37, 1], [-14, -1], [-6, 1], [17, -1], [25, 1]]) for (let e = -d / 2 + 5; e < d / 2 - 4; e += 3.9) {
                const [px, pz] = at(a, e); if (random() < 0.16) continue;
                if (!lite || random() < 0.62) car(stand(pile, px + (random() - 0.5) * 0.7, pz, turn + face * Math.PI / 2 + (random() - 0.5) * 0.05), PAINTS[Math.floor(random() * PAINTS.length)]);
            }
            for (const a of [-10, 21]) for (let e = -d / 2 + 12; e < d / 2; e += 32) { const f = stand(pile, ...at(a, e), turn); f.rod([0, -1, 0], [0, 11, 0], 0.16, PALE); f.rod([-2.2, 11, 0], [2.2, 11, 0], 0.1, PALE); for (const q of [-2, 2]) { f.box(q, 10.75, 0, 1.3, 0.2, 0.6, LIT_COOL); light(f, q, 10.8, 0, 4.4, COOL); } glow(f, 0, 0, 24, COOL, 0.95); }
            for (const a of [-w / 2 + 0.4, w / 2 - 0.4]) for (let e = -d / 2; e <= d / 2; e += 4) { const f = stand(pile, ...at(a, e), turn); f.box(0, -0.5, 0, 0.3, 1.8, 0.3, PALE); }
        }
        if (site.round) {
            const [x, z, r] = site.round, n = lite ? 24 : 40, ring = q => Array.from({ length: n + 1 }, (_, k) => [x + Math.cos(-k / n * 6.2832) * q, z + Math.sin(-k / n * 6.2832) * q]); drape(walk, [ring(0.1), ring(r / 2), ring(r)].reverse(), lay + 0.05);
            // 분수: 돌 수반과 물속의 등
            const y = ground(x, z), circle = (q, up, shade) => ring(q).map(([a, b]) => pile.point(a, y + up, b, 0, 0, shade)), STONE = [0.5, 0.49, 0.46], WATER = [0.12, 0.62, 0.7], rows = [[5.6, -0.5, STONE], [5.6, 1.1, STONE], [4.9, 1.1, STONE], [4.9, 0.7, WATER], [0.9, 0.72, [0.5, 1.6, 1.7]], [0.9, 2.4, STONE], [2.1, 2.7, STONE], [1.8, 2.8, WATER], [0.05, 2.9, [0.8, 2, 2.1]]].map(q => circle(...q));
            for (let k = 0; k < rows.length - 1; k++) for (let q = 0; q < n; q++) pile.quad(rows[k][q], rows[k][q + 1], rows[k + 1][q], rows[k + 1][q + 1]);
            const f = stand(pile, x, z, 0, y); for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283, c = Math.cos(a), s = Math.sin(a); let last = [c * 4.4, 0.8, s * 4.4]; for (let q = 1; q <= 5; q++) { const t = q / 5, next = [c * (4.4 - 3.2 * t), 0.8 + 3.4 * t * (1.55 - t), s * (4.4 - 3.2 * t)]; f.rod(last, next, 0.05, [1.4, 2.2, 2.4]); last = next; } light(f, c * 4.2, 1, s * 4.2, 2, TEAL); }
            f.rod([0, 2.8, 0], [0, 6.4, 0], 0.09, [1.6, 2.4, 2.6]); glow(f, 0, 0, 13, TEAL, 1.2);
            for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283 + 0.3, b = stand(pile, x + Math.cos(a) * 11, z + Math.sin(a) * 11, Math.atan2(-Math.cos(a), -Math.sin(a))); for (const e of [-0.45, 0, 0.45]) b.box(0, 0.95, e, 3.6, 0.1, 0.36, [0.3, 0.18, 0.09]); for (const q of [-1.4, 1.4]) b.box(q, 0, 0, 0.14, 1, 1.2, DARK); people.push([...b.at(3 + random(), 0.15, 0.6), 1.5]); }
        }
        for (const [kind, x, z, turn, extra] of site.things || []) things[kind](stand(pile, x, z, turn, ground(x, z) + lay), extra);
        spots.push([pile, road, walk, lawn]);
    }

    // 재질 이름은 다른 노면과 같은 규칙이라 이미 쓰는 셰이더를 함께 쓴다
    const flat = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }, looks = [paint('coastpark', { vertexColors: true }), paint('coastroadpitservice', { color: 0x54565a, ...flat }), paint('coastgrasssandwalk', { color: 0x9a8c72, ...flat }), paint('coastgrasslandlawn', { vertexColors: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })];
    for (const piles of spots) piles.forEach((p, k) => { if (!p.i.length) return; const m = p.mesh(looks[k]); m.name = 'park'; m.geometry.computeBoundingSphere(); m.userData.reach = k ? 420 : 900; meshes.push(m); });
    return {
        meshes, people,
        /** 먼 곳의 것은 그리지 않는다. 바닥에 깔린 것은 납작해서 더 일찍 사라져도 보이지 않는다 */
        view(eye) { for (const m of meshes) { const { center, radius } = m.geometry.boundingSphere; m.visible = center.distanceTo(eye) - radius < m.userData.reach; } },
    };
}
