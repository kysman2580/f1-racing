import * as THREE from 'three';
import { STOP_SECONDS } from './pit-lane.js';
import { Pile, paint } from './pile.js';
import { ROLE_NAMES, crewCloth, roleGeometry } from './pit-people.js';
import { lampLit } from './track-look.js';

// 피트 크루의 작업: 바퀴마다 휠건·빼는 사람·끼우는 사람, 앞뒤 잭, 차를 잡는 두 사람. 차가 서 있는 시간에 맞춰 움직인다.

const SITES = 6, PER_SITE = { gun: 4, off: 4, on: 4, jack: 2, hold: 2 };
const WHEELS = [[1, 2.45], [-1, 2.45], [1, -2.35], [-1, -2.35]]; // [왼쪽 1 / 오른쪽 -1, 앞뒤]
const HUB = 0.52, FACE = 1.36; // 휠 가운데의 높이와, 차 가운데에서 휠 가운데까지
const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, span = (t, a, b) => ease((t - a) / (b - a));

/** 세 자세를 섞고, 팀 색과 광택을 입히는 재질 */
function crewMaterial() {
    const suit = lampLit(paint('crew', { vertexColors: true, map: crewCloth(), roughness: 0.8, metalness: 0 })), light = suit.onBeforeCompile;
    suit.onBeforeCompile = shader => {
        light(shader);
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec3 posB, norB, posC, norC; attribute vec2 aBlend; attribute float aGloss; varying float vGloss;')
            .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = normalize(mix(mix(normal, norB, aBlend.x), norC, aBlend.y));')
            .replace('#include <begin_vertex>', 'vec3 transformed = mix(mix(position, posB, aBlend.x), posC, aBlend.y); vGloss = aGloss;')
            .replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\nif (color.r == color.g) vColor *= instanceColor;\n#endif');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGloss;').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(roughness, 0.16, clamp(vGloss, 0.0, 1.0));')
            // 옆선의 흰 줄. 점 색으로 칠하면 번지므로 화면에서 바로 긋는다
            .replace('#include <color_fragment>', `{ float turn = (vUv.x - 0.02) / 0.44, off = min(min(abs(turn), abs(turn - 1.0)), abs(turn - 0.5)), line = vGloss < -0.5 ? 1.0 - smoothstep(0.034, 0.034 + fwidth(turn) * 1.5, off) : 0.0; diffuseColor.rgb *= mix(vColor, vec3(0.84), line); }`);
    };
    suit.customProgramCacheKey = () => 'crew';
    return suit;
}

/** 휠: 림과 살, 가운데 너트 */
function rimPile() {
    const pile = new Pile(), dark = [0.05, 0.052, 0.058], ring = (x, r, shade) => Array.from({ length: 25 }, (_, k) => pile.point(x, Math.cos(k / 24 * Math.PI * 2) * r, Math.sin(k / 24 * Math.PI * 2) * r, 0, 0, shade));
    for (const m of [1, -1]) {
        const rings = [ring(0.21 * m, 0.33, [0.3, 0.31, 0.33]), ring(0.225 * m, 0.3, [0.3, 0.31, 0.33]), ring(0.06 * m, 0.27, dark)];
        for (let r = 0; r < 2; r++) for (let k = 0; k < 24; k++) { const [a, b, c, d] = [rings[r][k], rings[r][k + 1], rings[r + 1][k], rings[r + 1][k + 1]]; m > 0 ? pile.quad(a, c, b, d) : pile.quad(a, b, c, d); }
        for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, at = (r, o) => [0.15 * m, Math.cos(a + o) * r, Math.sin(a + o) * r]; pile.rod(at(0.05, 0), at(0.29, 0.1), 0.017, [0.13, 0.135, 0.145]); }
        pile.rod([0.1 * m, 0, 0], [0.235 * m, 0, 0], 0.045, m > 0 ? [0.55, 0.03, 0.03] : [0.4, 0.41, 0.43]);
    }
    return pile;
}

export class PitCrew {
    constructor(lite = false) {
        this.group = new THREE.Group();
        this.meshes = [];
        const keep = (mesh, coloured) => { if (coloured) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count * 3), 3); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; mesh.frustumCulled = false; this.group.add(mesh); this.meshes.push(mesh); return mesh; };
        const suit = crewMaterial();
        this.people = Object.fromEntries(ROLE_NAMES.map(name => {
            const geometry = roleGeometry(name, lite), n = PER_SITE[name] * SITES;
            geometry.setAttribute('aBlend', new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2));
            return [name, keep(new THREE.InstancedMesh(geometry, suit, n), true)];
        }));
        const profile = [[0.33, -0.2], [0.37, -0.235], [0.46, -0.24], [0.505, -0.215], [0.525, -0.17], [0.53, 0], [0.525, 0.17], [0.505, 0.215], [0.46, 0.24], [0.37, 0.235], [0.33, 0.2]].map(p => new THREE.Vector2(...p));
        this.tyres = keep(new THREE.InstancedMesh(new THREE.LatheGeometry(profile, lite ? 20 : 32).rotateZ(Math.PI / 2), lampLit(paint('crewtyre', { color: 0x16171a, roughness: 0.82, side: THREE.DoubleSide })), 8 * SITES));
        this.rims = keep(new THREE.InstancedMesh(rimPile().mesh(paint('x', { vertexColors: true })).geometry, lampLit(paint('crewrim', { vertexColors: true, roughness: 0.4, metalness: 0.5 })), 8 * SITES));
        this.bands = keep(new THREE.InstancedMesh(new THREE.RingGeometry(0.405, 0.44, 32, 1).rotateY(Math.PI / 2), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 16 * SITES), true);
        // 발밑의 부드러운 그늘
        const soft = document.createElement('canvas'); soft.width = soft.height = 64;
        const g = soft.getContext('2d'), f = g.createRadialGradient(32, 32, 2, 32, 32, 31); f.addColorStop(0, 'rgba(0,0,0,0.62)'); f.addColorStop(0.5, 'rgba(0,0,0,0.3)'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64);
        this.shades = keep(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(soft), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 24 * SITES));
        this.shades.renderOrder = 1;
        // 앞쪽의 출발 신호: 빨강이 초록으로 바뀌면 나간다
        const post = new Pile(); post.box(0, 0, 0, 0.7, 0.08, 0.7, 0, 0.1); post.rod([0, 0, 0], [0, 2.9, 0], 0.045, 0.35); post.box(0, 2.75, 0, 0.62, 1.05, 0.2, 0, 0.04);
        this.posts = keep(new THREE.InstancedMesh(post.mesh(paint('x', { vertexColors: true })).geometry, lampLit(paint('crewpost', { vertexColors: true })), SITES));
        this.lamps = keep(new THREE.InstancedMesh(new THREE.CircleGeometry(0.17, 20).translate(0, 0, -0.112).rotateY(0), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 2 * SITES), true);
        this.frame = new THREE.Matrix4(); this.local = new THREE.Matrix4(); this.turn = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0);
        this.at = new THREE.Vector3(); this.size = new THREE.Vector3(); this.shade = new THREE.Color();
    }

    /** 작업한 시간(초). 페널티로 서 있는 동안은 0 */
    static worked(run) { return run.stage === 'stop' ? Math.max(0, STOP_SECONDS - Math.max(0, run.timer)) : run.stage === 'out' ? STOP_SECONDS : 0; }
    /** 잭으로 들린 높이 */
    static lift(run) { const t = PitCrew.worked(run); return run.stage === 'stop' ? 0.17 * span(t, 0.22, 0.42) * (1 - span(t, 1.92, 2.12)) : 0; }

    put(mesh, x, y, z, turn, colour, size = 1) {
        this.local.compose(this.at.set(x, y, z), this.turn.setFromAxisAngle(this.up, turn), this.size.setScalar(size)).premultiply(this.frame);
        const i = mesh.count++;
        mesh.setMatrixAt(i, this.local);
        if (colour) mesh.setColorAt(i, this.shade.set(colour).convertSRGBToLinear());
    }
    /** toB: 일하는 자세로, toC: 마친 자세로 */
    stand(name, x, z, turn, colour, toB, toC) {
        const mesh = this.people[name];
        mesh.geometry.attributes.aBlend.setXY(mesh.count, toB, toC);
        this.put(mesh, x, 0, z, turn, colour);
        this.put(this.shades, x, 0.03, z, turn, null, 1.7);
    }
    tyre(x, y, z, turn, band) {
        this.put(this.tyres, x, y, z, turn); this.put(this.rims, x, y, z, turn);
        for (const s of [-0.243, 0.243]) this.put(this.bands, x + Math.cos(turn) * s, y, z - Math.sin(turn) * s, turn, band);
    }

    /** stops: [{ run, box: { x, y, z, heading }, colour, band, old }] */
    update(stops, time) {
        for (const m of this.meshes) m.count = 0;
        for (const { run, box, colour, band, old } of stops.slice(0, SITES)) {
            this.frame.makeRotationY(box.heading).setPosition(box.x, box.y, box.z);
            const t = PitCrew.worked(run), away = run.stage === 'out' ? ease((run.d - run.box) / 9) : 0, near = ease(t / 0.24), back = Math.max(span(t, 2.02, 2.3) * 0.35, away), lifted = PitCrew.lift(run);
            WHEELS.forEach(([side, z], i) => {
                const x = side, turn = -side * Math.PI / 2, beat = i * 0.035, calm = Math.sin(time * 1.9 + i * 1.7) * 0.02; // turn: 바퀴를 본다
                // 휠건: 풀고, 물러서 비켜 주고, 다시 조인 뒤 손을 든다
                const loosen = span(t, 0.12, 0.26 + beat) * (1 - span(t, 0.6 + beat, 0.74 + beat)), tighten = span(t, 1.16 + beat, 1.3 + beat) * (1 - span(t, 1.84, 2.0)), busy = loosen > 0.95 || tighten > 0.95, raise = span(t, 1.84, 2.02), onNut = Math.max(loosen, tighten);
                const shake = busy ? Math.sin(time * 110 + i) * 0.012 : 0;
                this.stand('gun', x * (mix(3.95, 2.72, near) + (1 - onNut) * near * 0.34 + shake + back * 1.1), z, turn, colour, Math.max(near * 0.72, onNut) * (1 - raise), raise);
                // 빼는 사람: 옆에서 잡아 당겨 들고 물러난다
                const grab = span(t, 0.3, 0.52), pull = span(t, 0.62 + beat, 1.0 + beat), outTurn = turn + side * mix(0.62, 0.95, pull);
                const ox = x * (mix(3.5, 2.02, near) + pull * 1.75 + back * 0.8), oz = z + mix(0.95, 0.5, grab) + pull * 0.75;
                this.stand('off', ox, oz + calm * 0.4, outTurn, colour, grab * (1 - pull), pull);
                const hold = (px, pz, a, h) => [px + Math.sin(a) * 0.55, h, pz + Math.cos(a) * 0.55];
                if (pull > 0.01) { const [hx, hy, hz] = hold(ox, oz, outTurn, 1.02), k = ease(pull * 1.6); this.tyre(mix(x * FACE, hx, k), mix(HUB + lifted, hy, pull), mix(z, hz, k), (outTurn - turn) * k, old); }
                // 끼우는 사람: 새 타이어를 들고 기다리다 밀어 넣고 물러선다
                const into = span(t, 0.82 + beat, 1.14 + beat), leave = span(t, 1.2 + beat, 1.5), inTurn = turn - side * mix(0.55, 0.62, into);
                const nx = x * (mix(3.6, 3.1, near) - into * 1.08 + leave * 1.2 + back * 0.6), nz = z - mix(1.2, 0.5, into) - leave * 0.5;
                this.stand('on', nx, nz + calm * 0.4, inTurn, colour, into * (1 - leave), leave);
                if (into < 0.995) { const [hx, hy, hz] = hold(nx, nz, inTurn, 1.02), k = span(into, 0.45, 1); this.tyre(mix(hx, x * FACE, k), mix(hy, HUB + lifted, into), mix(hz, z, k), (inTurn - turn) * (1 - k), band); }
            });
            // 잭. 앞 사람은 차가 떠나기 전에 옆으로 비킨다
            const press = span(t, 0.2, 0.42) * (1 - span(t, 1.92, 2.12)), aside = Math.max(1 - span(t, 0, 0.2), span(t, 2.1, 2.3) * 0.7, away);
            for (const [z, face] of [[5.75, Math.PI], [-5.55, 0]]) this.stand('jack', -mix(0, 3.1, aside), z, face + Math.sign(z) * aside * 0.7, colour, press, 0);
            // 차 옆을 잡는 사람
            const steady = span(t, 0.08, 0.28) * (1 - span(t, 1.95, 2.12));
            for (const side of [1, -1]) this.stand('hold', side * (mix(3.3, 2.0, steady) + away * 0.8), 0.15, -side * Math.PI / 2, colour, steady, span(t, 2.0, 2.2));
            // 신호등
            const go = run.stage === 'out' || t > 2.22;
            this.put(this.posts, -3.4, 0, 10.8, 0);
            this.put(this.lamps, -3.4, 3.52, 10.8, 0, go ? '#2a0505' : '#ff2a1f'); this.put(this.lamps, -3.4, 3.05, 10.8, 0, go ? '#2bff7a' : '#04250f');
        }
        for (const m of this.meshes) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; if (m.geometry.attributes.aBlend) m.geometry.attributes.aBlend.needsUpdate = true; m.visible = m.count > 0; }
    }
}
