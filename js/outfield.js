import * as THREE from 'three';
import { outsideOfCorners } from './coast-path.js';
import { Pile, paint, randomFrom } from './pile.js';
import { pickDecks } from './seating.js';
import { NIGHT } from './track-look.js';

// 해안 서킷의 방호벽 너머: 나무를 비추는 정원 조명, 천막이 늘어선 관람 데크, 언덕길의 가로등, 하늘을 훑는 빛줄기.
// 불빛은 모두 미리 굽는 불빛 지도(pool)와 점(lamp)이라 늘려도 매 프레임의 일이 늘지 않는다.
const TINTS = [[1, 0.6, 0.26], [0.2, 0.8, 0.72], [1, 0.72, 0.4], [0.5, 0.36, 1]], WARM = [1, 0.7, 0.36];
const DECK = 34, DEEP = 15, OUT = 13;          // 데크의 길이와 깊이, 방호벽에서 떨어진 거리

export function lightOutfield({ centre, walls, at, height, clearOf, taken, seated, lamp, pool, lite }) {
    const n = centre.length, random = randomFrom(911), wallAt = (s, side) => walls(side)[Math.floor(s / 8) % n], marks = { [-1]: outsideOfCorners(centre, -1), 1: outsideOfCorners(centre, 1) };
    const nearStand = (s, side, far) => seated.some(([from, to, where]) => where === side && s > from - far && s < to + far || where === side && s - n * 8 > from - far);

    // ───── 관람 데크 ─────
    const wood = new Pile(), cloth = new Pile(), people = [];
    const free = (s, side) => {
        if (nearStand(s, side, 60)) return false;
        const lat = side * (wallAt(s, side) + OUT + DEEP / 2);
        for (let d = -3; d <= 3; d++) { const i = (Math.floor(s / 8) + d + n) % n; if (marks[side][i] >= 0 || Math.abs(centre[i].bend) > 0.002) return false; }
        return [-DECK / 2, 0, DECK / 2].every(d => { const q = at(s + d, lat); return !taken(q) && clearOf(q.x, q.z, wallAt(s, side) + OUT - 3); });
    };
    const decks = pickDecks(n * 8, free, 430).map(([s, side]) => {
        const c = at(s, side * (wallAt(s, side) + OUT + DEEP / 2)), spot = (along, back, up = 0) => [c.x + c.fx * along - c.fz * side * back, y + up, c.z + c.fz * along + c.fx * side * back];
        let y = c.y + 2; for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) y = Math.max(y, height(c.x + c.fx * a * DECK / 2 - c.fz * b * DEEP / 2, c.z + c.fz * a * DECK / 2 + c.fx * b * DEEP / 2) + 0.7);
        const tint = TINTS[Math.floor(random() * TINTS.length)], stripe = tint.map(v => 0.12 + v * 0.55);
        wood.box(c.x, y - 9, c.z, DEEP, 9, DECK, c.turn, [0.34, 0.27, 0.2]);
        for (let a = -DECK / 2; a <= DECK / 2; a += DECK / 12) wood.rod(spot(a, -DEEP / 2 + 0.3), spot(a, -DEEP / 2 + 0.3, 1.7), 0.07, 0.5);
        for (const up of [0.9, 1.7]) wood.rod(spot(-DECK / 2, -DEEP / 2 + 0.3, up), spot(DECK / 2, -DEEP / 2 + 0.3, up), 0.08, 0.6);
        for (const mid of [-11.3, 0, 11.3]) {
            const W = 5, B = 2.4, corners = [[-W, -W], [W, -W], [W, W], [-W, W]].map(([a, b]) => [mid + a, B + b]);
            for (const [a, b] of corners) wood.rod(spot(a, b), spot(a, b, 6.4), 0.13, 0.75);
            // 지붕은 가운데가 솟은 천막. 한 면을 세 폭으로 나누어 가운데 폭에 색을 넣는다
            corners.forEach(([a, b], k) => {
                const [a1, b1] = corners[(k + 1) % 4];
                for (let q = 0; q < 3; q++) {
                    const shade = q === 1 ? stripe : [0.86, 0.85, 0.82], edge = t => [a + (a1 - a) * t, b + (b1 - b) * t], [p0, p1] = [edge(q / 3), edge((q + 1) / 3)], rim = [p0, p1].map(p => cloth.point(...spot(...p, 6.4), 0, 0, shade)), hem = [p0, p1].map(p => cloth.point(...spot(...p, 5.5), 0, 0, shade));
                    const waist = [p0, p1].map(([x, z]) => cloth.point(...spot(mid + (x - mid) * 0.35, B + (z - B) * 0.35, 8.1), 0, 0, shade)), top = cloth.point(...spot(mid, B, 10.4), 0, 0, shade);
                    cloth.quad(hem[0], hem[1], rim[0], rim[1]); cloth.quad(rim[0], rim[1], waist[0], waist[1]); cloth.i.push(waist[0], waist[1], top);
                }
            });
            const q = spot(mid, B); pool(q[0], y + 1, q[2], 9, WARM, 1.5); lamp(...spot(mid, B, 5.6), 6, WARM);
        }
        // 천막 사이에 늘어진 전구 줄
        for (let k = 0; k <= 26; k++) { const t = k / 26, sag = Math.sin(t * 3 % 1 * Math.PI) * 1.3; lamp(...spot((t - 0.5) * (DECK - 1), -DEEP / 2 + 0.8, 7.2 - sag), 1.5, k % 2 ? WARM : tint); }
        for (let i = 0; i < (lite ? 26 : 60); i++) people.push(spot((random() - 0.5) * (DECK - 2), -DEEP / 2 + 1 + random() ** 1.7 * (DEEP - 3), 0.35).concat(1.6));
        return c;
    });

    // ───── 정원 조명: 나무 밑에서 위로 비춘다. 색은 구간마다 바뀐다 ─────
    for (const side of [-1, 1]) for (let s = 0; s < n * 8; s += 34) {
        if (nearStand(s, side, 10)) continue;
        const q = at(s + random() * 20, side * (wallAt(s, side) + 11 + random() * 20));
        if (taken(q) || !clearOf(q.x, q.z, 36)) continue;
        const y = height(q.x, q.z), tint = TINTS[(Math.floor(s / 620) + (side > 0 ? 1 : 0)) % TINTS.length];
        pool(q.x, y, q.z, 15 + random() * 8, tint, 0.95); lamp(q.x, y + 0.7, q.z, 1.5, tint);
    }

    // ───── 들판의 산책로 등: 벽 너머가 새까맣게 비지 않게 군데군데 풀밭과 나무를 밝힌다 ─────
    for (const side of [-1, 1]) for (let s = 0; s < n * 8; s += lite ? 60 : 38) {
        const q = at(s + random() * 30, side * (wallAt(s, side) + 34 + random() ** 1.4 * 150));
        if (taken(q) || !clearOf(q.x, q.z, 46)) continue;
        const y = height(q.x, q.z); pool(q.x, y, q.z, 20 + random() * 12, WARM, 0.62); lamp(q.x, y + 4.2, q.z, 2.6, WARM);
    }

    // ───── 언덕을 감아 오르는 길의 가로등 ─────
    for (let road = 0; road < 9; road++) {
        let x = -3300 + road * 800 + random() * 300, z = -700 - random() * 2300, turn = random() * 6.28;
        for (let k = 0; k < 46; k++) {
            turn += Math.sin(k * 0.21 + road * 2) * 0.16; x += Math.cos(turn) * 34; z += Math.sin(turn) * 34;
            if (z > -300 || z < -4200 || Math.abs(x) > 4500 || !clearOf(x, z, 90)) continue;
            const y = height(x, z); lamp(x, y + 8, z, 4.6, WARM); if (k % 2) pool(x, y, z, 15, WARM, 0.8);
        }
    }

    // ───── 하늘을 천천히 훑는 빛줄기 ─────
    const beams = new THREE.BufferGeometry(), corner = [], base = [], swing = [], index = [], uniforms = { uTime: { value: 0 }, uNight: NIGHT };
    decks.filter((_, k) => k % 2 === 0).forEach((c, k) => { for (const fan of [-1, 1]) { const v = corner.length / 3; for (const [a, b] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) { corner.push(a, b, 0); base.push(c.x, c.y + 2, c.z); swing.push(fan, k * 1.7); } index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } });
    for (const [name, data, size] of [['position', corner, 3], ['aBase', base, 3], ['aSwing', swing, 2]]) beams.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    beams.setIndex(index);
    const sky = new THREE.Mesh(beams, new THREE.ShaderMaterial({
        uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
        vertexShader: `attribute vec3 aBase; attribute vec2 aSwing; uniform float uTime, uNight; varying vec2 vAt;
            void main() {
                float a = uTime * 0.16 + aSwing.y;
                vec3 along = normalize(vec3(aSwing.x * 0.34 + 0.3 * sin(a), 1.0, 0.36 * cos(a * 0.8 + aSwing.x))), p = aBase + along * position.y * 420.0;
                vec3 across = normalize(cross(along, cameraPosition - p) + vec3(1e-5));
                vAt = position.xy;
                gl_Position = uNight > 0.01 ? projectionMatrix * viewMatrix * vec4(p + across * position.x * (1.2 + position.y * 15.0), 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
            }`,
        fragmentShader: 'uniform float uNight; varying vec2 vAt; void main() { float w = 1.0 - abs(vAt.x), l = 1.0 - vAt.y; gl_FragColor = vec4(vec3(0.62, 0.78, 1.0) * w * w * l * l * 0.42 * uNight, 1.0); }',
    }));
    sky.frustumCulled = false; sky.renderOrder = 3; sky.userData.decor = true;

    return {
        people, decks,
        meshes: [wood.mesh(paint('coastdeck', { vertexColors: true })), cloth.mesh(paint('coasttent', { vertexColors: true, side: THREE.DoubleSide })), sky],
        update(time) { uniforms.uTime.value = time % 1000; },
    };
}
