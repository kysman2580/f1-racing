import * as THREE from 'three';
import { STOP_SECONDS } from './pit-lane.js';
import { Pile, paint } from './pile.js';
import { lampLit } from './track-look.js';

// 피트 크루: 네 바퀴에 세 명씩, 앞뒤 잭에 한 명씩. 차가 들어오면 기다리다 달려들어 타이어를 갈고 물러난다.

const CREW = 14, SITES = 6;
const WHEELS = [[1, 2.45], [-1, 2.45], [1, -2.35], [-1, -2.35]]; // [오른쪽 1 / 왼쪽 -1, 앞뒤]
const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
const SUIT = 1, TROUSERS = 0.45, DARK = [0.03, 0.032, 0.036], VISOR = [0.05, 0.07, 0.1], HELMET = [1.25, 1.25, 1.25], METAL = [0.3, 0.31, 0.33];

/** 두 점을 잇는 둥근 팔다리. 끝으로 갈수록 가늘어진다 */
function limb(pile, a, b, ra, rb, shade) {
    const d = b.map((v, k) => v - a[k]), l = Math.hypot(...d) || 1, w = d.map(v => v / l), u = Math.abs(w[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], unit = v => { const n = Math.hypot(...v); return v.map(q => q / n); };
    const x = unit(cross(u, w)), y = cross(w, x), N = 7, rings = [[-0.5, 0.6], [0, 1], [1, 1], [1.5, 0.6]].map(([t, f]) => {
        const end = t > 0.5, r = (end ? rb : ra), c = (end ? b : a).map((v, k) => v + w[k] * (t < 0 ? -r * 0.6 : t > 1 ? r * 0.6 : 0));
        return Array.from({ length: N }, (_, k) => { const q = k / N * Math.PI * 2; return pile.point(...c.map((v, i) => v + (x[i] * Math.cos(q) + y[i] * Math.sin(q)) * r * f), 0, 0, shade); });
    });
    for (let r = 0; r < 3; r++) for (let k = 0; k < N; k++) pile.quad(rings[r][k], rings[r][(k + 1) % N], rings[r + 1][k], rings[r + 1][(k + 1) % N]);
    for (const [ring, flip] of [[rings[0], true], [rings[3], false]]) for (let k = 1; k < N - 1; k++) pile.i.push(ring[0], ...(flip ? [ring[k + 1], ring[k]] : [ring[k], ring[k + 1]]));
}
function helmet(pile, [x, y, z], r) {
    const rows = 7, cols = 10, at = (i, j) => { const a = i / rows * Math.PI, b = j / cols * Math.PI * 2, front = Math.cos(b) * Math.sin(a); return pile.point(x + Math.sin(b) * Math.sin(a) * r * 0.88, y + Math.cos(a) * r, z + front * r * 1.08, 0, 0, front > 0.45 && Math.cos(a) > -0.2 && Math.cos(a) < 0.45 ? VISOR : HELMET); };
    const grid = Array.from({ length: rows + 1 }, (_, i) => Array.from({ length: cols + 1 }, (_, j) => at(i, j)));
    for (let i = 0; i < rows; i++) for (let j = 0; j < cols; j++) pile.quad(grid[i][j], grid[i + 1][j], grid[i][j + 1], grid[i + 1][j + 1]);
}
/** 관절 자리로 사람 하나를 만든다. 앞(+z)을 본다. 왼쪽은 오른쪽을 뒤집되, 따로 준 관절은 그대로 쓴다 */
function figure({ hip, chest, head, knee, foot, elbow, hand, knee2, foot2 }, tool) {
    const pile = new Pile(), flip = p => [-p[0], p[1], p[2]];
    limb(pile, hip, chest, 0.27, 0.33, SUIT);
    const up = t => hip.map((v, i) => v + (chest[i] - v) * t);
    limb(pile, up(0.62), up(0.8), 0.335, 0.35, HELMET); limb(pile, up(-0.04), up(0.06), 0.285, 0.29, DARK); // 가슴의 흰 띠와 허리띠
    for (const side of [1, -1]) {
        const m = side > 0 ? p => p : flip, k = side < 0 && knee2 || m(knee), f = side < 0 && foot2 || m(foot), shoulder = m([0.33, chest[1] + 0.08, chest[2]]), h = m([0.14, hip[1] - 0.05, hip[2]]);
        limb(pile, h, k, 0.2, 0.15, TROUSERS); limb(pile, k, f, 0.15, 0.11, TROUSERS); limb(pile, f, [f[0], f[1] - 0.02, f[2] + 0.26], 0.11, 0.09, DARK);
        limb(pile, shoulder, m(elbow), 0.14, 0.11, SUIT); limb(pile, m(elbow), m(hand), 0.11, 0.08, SUIT); limb(pile, m(hand), m(hand).map((v, i) => v + (i === 2 ? 0.1 : 0)), 0.1, 0.09, DARK);
    }
    helmet(pile, head, 0.29);
    tool?.(pile);
    return pile;
}
const KNEEL = figure({ hip: [0, 0.78, -0.1], chest: [0, 1.32, 0.16], head: [0, 1.76, 0.3], knee: [0.2, 0.74, 0.5], foot: [0.2, 0.1, 0.42], knee2: [-0.2, 0.14, 0.16], foot2: [-0.2, 0.12, -0.5], elbow: [0.42, 1.02, 0.42], hand: [0.12, 0.72, 0.74] },
    pile => { limb(pile, [0, 0.62, 0.62], [0, 0.56, 1.06], 0.1, 0.07, METAL); limb(pile, [0, 0.62, 0.66], [0, 0.4, 0.62], 0.05, 0.05, DARK); });
const STAND = figure({ hip: [0, 1.12, -0.12], chest: [0, 1.66, 0.12], head: [0, 2.12, 0.26], knee: [0.24, 0.62, 0.14], foot: [0.27, 0.1, -0.06], elbow: [0.46, 1.24, 0.32], hand: [0.42, 0.9, 0.62] });
const JACK = figure({ hip: [0, 1.0, -0.3], chest: [0, 1.42, 0.04], head: [0, 1.84, 0.2], knee: [0.24, 0.6, 0.02], foot: [0.28, 0.1, -0.26], elbow: [0.38, 1.02, 0.22], hand: [0.16, 0.82, 0.48] },
    pile => { limb(pile, [0, 0.86, 0.5], [0, 0.2, 1.2], 0.05, 0.05, METAL); pile.box(0, 0.08, 1.45, 0.9, 0.18, 0.7, 0, METAL); limb(pile, [-0.24, 0.86, 0.5], [0.24, 0.86, 0.5], 0.05, 0.05, DARK); });

export class PitCrew {
    constructor() {
        this.group = new THREE.Group();
        const suit = lampLit(paint('crew', { vertexColors: true, roughness: 0.75 })), light = suit.onBeforeCompile;
        // 팀 색은 옷(흰색으로 칠한 곳)에만 입힌다. 헬멧, 장갑, 공구는 제 색 그대로
        suit.onBeforeCompile = shader => { light(shader); shader.vertexShader = shader.vertexShader.replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\nif (color.r == color.g && color.r > 0.4 && color.r < 1.1) vColor *= instanceColor;\n#endif'); };
        suit.customProgramCacheKey = () => 'crew';
        this.people = [[KNEEL, 4], [STAND, 8], [JACK, 2]].map(([pile, n]) => {
            const mesh = new THREE.InstancedMesh(pile.mesh(suit).geometry, suit, n * SITES);
            mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * SITES * 3), 3);
            return mesh;
        });
        const tyre = new THREE.LatheGeometry([[0.24, -0.2], [0.44, -0.24], [0.52, -0.18], [0.52, 0.18], [0.44, 0.24], [0.24, 0.2], [0.24, -0.2]].map(p => new THREE.Vector2(...p)), 20).rotateZ(Math.PI / 2);
        const band = new THREE.TorusGeometry(0.4, 0.025, 6, 24).rotateY(Math.PI / 2);
        this.tyres = new THREE.InstancedMesh(tyre, lampLit(paint('crewtyre', { color: 0x141518, roughness: 0.9, side: THREE.DoubleSide })), 8 * SITES);
        this.bands = new THREE.InstancedMesh(band, new THREE.MeshBasicMaterial(), 16 * SITES);
        this.bands.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(16 * SITES * 3), 3);
        this.meshes = [...this.people, this.tyres, this.bands];
        for (const m of this.meshes) { m.count = 0; m.frustumCulled = false; this.group.add(m); }
        this.frame = new THREE.Matrix4(); this.local = new THREE.Matrix4(); this.turn = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0);
        this.at = new THREE.Vector3(); this.size = new THREE.Vector3(1, 1, 1); this.shade = new THREE.Color();
    }

    /** 작업한 시간(초). 페널티로 서 있는 동안은 0 */
    static worked(run) { return run.stage === 'stop' ? Math.max(0, STOP_SECONDS - Math.max(0, run.timer)) : run.stage === 'out' ? STOP_SECONDS : 0; }
    /** 잭으로 들린 높이 */
    static lift(run) { const t = PitCrew.worked(run); return run.stage === 'stop' ? 0.17 * ease((t - 0.25) / 0.2) * (1 - ease((t - 1.95) / 0.2)) : 0; }

    put(mesh, x, y, z, turn, colour) {
        this.local.compose(this.at.set(x, y, z), this.turn.setFromAxisAngle(this.up, turn), this.size).premultiply(this.frame);
        const i = mesh.count++;
        mesh.setMatrixAt(i, this.local);
        if (colour) mesh.setColorAt(i, this.shade.set(colour).convertSRGBToLinear());
    }

    /** stops: [{ run, box: { x, y, z, heading }, colour, band, old }] */
    update(stops, time) {
        for (const m of this.meshes) m.count = 0;
        const [kneel, stand, jack] = this.people;
        for (const { run, box, colour, band, old } of stops.slice(0, SITES)) {
            this.frame.makeRotationY(box.heading).setPosition(box.x, box.y, box.z);
            const t = PitCrew.worked(run), away = run.stage === 'out' ? ease((run.d - run.box) / 9) : 0, near = ease(t / 0.28) * (1 - away), ready = run.stage === 'in' ? 0 : 1;
            WHEELS.forEach(([side, z], i) => {
                const x = -side, wait = 1.5 * (1 - near), face = x > 0 ? -Math.PI / 2 : Math.PI / 2, buzz = near > 0.9 && (t < 0.75 || t > 1.5) ? Math.sin(time * 90 + i) * 0.018 : 0; // 차의 오른쪽은 -x
                const base = 1.72 + wait;
                this.put(kneel, x * (base + 0.92 + buzz), 0, z, face, colour);
                // 헌 타이어를 빼서 물러나고, 새 타이어를 들고 들어온다
                const out = ease((t - 0.72) / 0.45), into = ease((t - 0.95) / 0.45), sway = Math.sin(time * 2.1 + i * 1.7) * 0.03;
                const ox = x * (base + 1.05 + out * 1.7), nx = x * (base + 1.05 + (1 - into) * 1.5);
                this.put(stand, ox, 0, z + 1.12, face + x * out * 0.5, colour);
                this.put(stand, nx, 0, z - 1.12, face + sway, colour);
                const tyre = (tx, ty, tz, c) => { this.put(this.tyres, tx, ty, tz, 0); for (const s of [-0.235, 0.235]) this.put(this.bands, tx + s, ty, tz, 0, c); };
                if (out > 0.02) tyre(ox - x * 0.62, mix(0.55, 0.86, out), mix(z, z + 1.12, out), old);
                if (into < 0.98) tyre(nx - x * 0.62, mix(0.95, 0.55, into), mix(z - 1.12, z, into), band);
            });
            for (const [z, face] of [[5.6, Math.PI], [-5.4, 0]]) this.put(jack, -mix(2.9, 0, near), 0, z, mix(face - Math.sign(z) * 0.9, face, near * ready), colour);
        }
        for (const m of this.meshes) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.visible = m.count > 0; }
    }
}
