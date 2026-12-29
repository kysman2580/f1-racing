import * as THREE from 'three';
import { STOP_SECONDS } from './pit-lane.js';
import { Pile, paint } from './pile.js';
import { ROLE_NAMES, crewCloth, crewFolds, roleGeometry } from './pit-people.js';
import { lampLit } from './track-look.js';

// 피트 크루의 작업: 바퀴마다 휠건·빼는 사람·끼우는 사람, 앞뒤 잭, 차를 잡는 두 사람. 차가 서 있는 시간에 맞춰 움직인다.

const SITES = 5, PER_SITE = { gun: 4, off: 4, on: 4, jack: 2, hold: 2 };
const WHEELS = [[1, 2.45], [-1, 2.45], [1, -2.35], [-1, -2.35]]; // [왼쪽 1 / 오른쪽 -1, 앞뒤]
const HUB = 0.52, FACE = 1.36; // 휠 가운데의 높이와, 차 가운데에서 휠 가운데까지
const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t, span = (t, a, b) => ease((t - a) / (b - a));

/** 세 자세를 섞고, 걸음과 고개를 더한다. aBlend: 일하는 자세, 마친 자세, 고개를 돌린 각도, 걸음(앞뒤로 흔들린 정도) */
const MOVE = `attribute vec4 posB; attribute vec3 posC; attribute vec4 aInfo, aBlend;
    vec3 moved() {
        vec3 p = mix(mix(position, posB.xyz, aBlend.x), posC, aBlend.y);
        float leg = abs(aInfo.y), swing = sign(aInfo.y) * aBlend.w;
        p.z += swing * leg; p.y += max(0.0, -swing) * 0.55 * leg * leg;
        float c = cos(aBlend.z) - 1.0, s = sin(aBlend.z);
        p.xz += vec2(aInfo.z * c + aInfo.w * s, aInfo.w * c - aInfo.z * s);
        return p;
    }`;
const blended = shader => { shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\n' + MOVE).replace('#include <begin_vertex>', 'vec3 transformed = moved();'); };

function crewMaterial(folds) {
    const cloth = crewCloth(folds.high), suit = lampLit(paint('crew', { vertexColors: true, map: cloth, bumpMap: folds, bumpScale: 0.07, roughness: 0.86, metalness: 0 })), light = suit.onBeforeCompile;
    suit.onBeforeCompile = shader => {
        light(shader); blended(shader);
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 norB, norC; varying float vGloss, vOpen; varying vec3 vStripe;')
            .replace('#include <beginnormal_vertex>', 'vGloss = aInfo.x; vOpen = mix(mix(posB.w, norB.w, aBlend.x), norC.w, aBlend.y); vec3 objectNormal = normalize(mix(mix(normal, norB.xyz, aBlend.x), norC.xyz, aBlend.y)); if (aInfo.z != 0.0 || aInfo.w != 0.0) { float c = cos(aBlend.z), s = sin(aBlend.z); objectNormal.xz = vec2(objectNormal.x * c + objectNormal.z * s, objectNormal.z * c - objectNormal.x * s); }')
            .replace('#include <color_vertex>', 'vColor = color;\n#ifdef USE_INSTANCING_COLOR\nvec3 team = mix(vec3(dot(instanceColor, vec3(0.3, 0.6, 0.1))), instanceColor, 0.8) * 1.05;\nif (color.r == color.g) vColor *= color.r < 0.2 ? mix(vec3(0.34), team, 0.32) : team;\nvStripe = color.r < 0.2 ? team * 1.1 : vec3(0.8);\n#else\nvStripe = vec3(0.8);\n#endif');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGloss, vOpen; varying vec3 vStripe;').replace('#include <roughnessmap_fragment>', 'float shine = clamp(vGloss, 0.0, 1.0), roughnessFactor = mix(roughness, 0.16, shine);')
            // 옆선의 흰 줄. 점 색으로 칠하면 번지므로 화면에서 바로 긋는다
            .replace('#include <color_fragment>', `{ float turn = (vUv.x - 0.02) / 0.44, off = min(min(abs(turn), abs(turn - 1.0)), abs(turn - 0.5)), line = vGloss < -0.5 ? 1.0 - smoothstep(0.034, 0.034 + fwidth(turn) * 1.5, off) : 0.0; diffuseColor.rgb *= mix(vColor, vStripe, line) * mix(0.7, 1.0, vOpen); }`)
            // 헬멧과 바이저에 비친 하늘. 밤에는 머리 위 조명이 줄지어 비친다
            .replace('#include <aomap_fragment>', `reflectedLight.indirectDiffuse *= vOpen; reflectedLight.indirectSpecular *= vOpen; reflectedLight.directDiffuse *= smoothstep(0.0, 0.7, vOpen);
                { vec3 eye = normalize(vViewPosition), up = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), back = reflect(-eye, normal); float high = dot(back, up), edge = 0.05 + 0.95 * pow(1.0 - max(dot(normal, eye), 0.0), 4.0);
                vec3 day = mix(vec3(0.16, 0.17, 0.16), mix(vec3(0.85, 0.92, 1.0), vec3(0.25, 0.45, 0.85), smoothstep(0.1, 0.8, high)), smoothstep(-0.05, 0.1, high)), dark = vec3(0.03, 0.035, 0.05) + vec3(1.2, 1.2, 1.1) * smoothstep(0.72, 0.78, high) * (1.0 - smoothstep(0.84, 0.9, high));
                reflectedLight.indirectSpecular += mix(day, dark, uNight) * edge * step(0.8, shine); }
                #include <aomap_fragment>`);
    };
    suit.customProgramCacheKey = () => 'crew';
    return suit;
}

/** 타이어 옆면의 띠와 글자. 빨강=타이어 종류 색의 띠, 초록=흰 글자. 차에 달린 타이어(race-car.js)와 같은 배치다 */
function sidewall(lite) {
    const N = lite ? 256 : 512, canvas = document.createElement('canvas'), g = canvas.getContext('2d'), R = 0.5, inner = 0.4, outer = 0.437; canvas.width = canvas.height = N;
    g.scale(N, N); g.translate(0.5, 0.5); g.fillStyle = '#000'; g.fillRect(-0.5, -0.5, 1, 1); g.lineWidth = (outer - inner) * R / SIDE;
    for (const k of [0, 1]) {
        const mid = k * Math.PI; g.strokeStyle = '#f00'; g.beginPath(); g.arc(0, 0, (outer + inner) / 2 * R / SIDE, mid - 0.99, mid + 0.99); g.stroke();
        g.fillStyle = '#0f0'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = 'italic 900 40px "Titillium Web", "Arial Black", sans-serif';
        [...'KYSMAN'].forEach((letter, i) => { g.save(); g.rotate(mid + (i - 2.5) * 0.155); g.translate(0, -(outer + inner) / 2 * R / SIDE); g.scale(0.0019, 0.0016); g.fillText(letter, 0, 0); g.restore(); });
    }
    const map = new THREE.CanvasTexture(canvas); map.anisotropy = 8;
    const skin = lampLit(paint('crewside', { map, transparent: true, depthWrite: false, roughness: 0.75, side: THREE.DoubleSide })), light = skin.onBeforeCompile;
    skin.onBeforeCompile = shader => { light(shader); shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', 'vec4 ink = texture2D(map, vUv); diffuseColor.a *= max(ink.r, ink.g);').replace('#include <color_fragment>', 'diffuseColor.rgb = mix(vColor, vec3(0.86), step(ink.r, ink.g));'); };
    skin.customProgramCacheKey = () => 'crewside';
    return skin;
}
const SIDE = 0.5; // 옆면 그림의 바깥 반지름

/** 덮개를 씌워 덥히는 타이어를 받치는 틀 */
function rackPile() {
    const pile = new Pile(), steel = [0.16, 0.165, 0.175], x0 = -7.1, x1 = -5.05;
    for (const z of [-0.42, 0.42]) { pile.rod([x0, 0.14, z], [x1, 0.14, z], 0.035, steel); for (const x of [x0 + 0.08, x1 - 0.08]) pile.rod([x, 0.03, z], [x, 1.18, z], 0.03, steel); }
    for (const x of [x0 + 0.08, x1 - 0.08]) { pile.rod([x, 1.18, -0.42], [x, 1.18, 0.42], 0.03, steel); pile.rod([x, 0.14, -0.42], [x, 0.14, 0.42], 0.03, steel); for (const z of [-0.42, 0.42]) pile.rod([x - 0.05, 0.05, z], [x + 0.05, 0.05, z], 0.07, [0.03, 0.03, 0.03]); }
    return pile;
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

/** 힘을 실어 살짝 지나쳤다가 돌아오는 움직임. 0에서 1로 */
const heave = (t, a, b) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k === 0 || k === 1 ? k : ease(k) + 0.1 * Math.sin(k * Math.PI) * k * k; };
/** 사람마다 다른 몸과 버릇. n: 그 칸에서 몇 번째 사람인가 → 키, 몸통 두께, 반응이 늦은 정도(초), 숨의 박자, 두리번거리는 정도 */
const TRAITS = Array.from({ length: 16 }, (_, n) => { const at = k => { const v = Math.sin(n * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); }; return { tall: 0.95 + at(1) * 0.1, wide: 0.93 + at(2) * 0.17, late: at(3) * 0.06, breath: 1.5 + at(4) * 0.9, phase: at(5) * 6.28, glance: at(6) * 0.5 - 0.25 }; });
const BEAT = [0, 0.05, 0.09, 0.03]; // 바퀴마다 손이 조금씩 어긋난다
const pulled = (t, i) => span(t, 0.62 + BEAT[i], 1.0 + BEAT[i]), pushed = (t, i) => span(t, 0.82 + BEAT[i], 1.14 + BEAT[i]);
const OFF = 0.01, ON = 0.995; // 이만큼 빼면 차에서 떨어지고, 이만큼 끼우면 차에 붙는다

export class PitCrew {
    /** 차에 i번째 바퀴가 달려 있는지. 떨어져 있는 동안은 크루가 들고 있는 타이어만 그린다 */
    static mounted(run, i) { const t = PitCrew.worked(run); return pulled(t, i) <= OFF || pushed(t, i) >= ON; }
    /** 차에 달린 것이 새 타이어인지. 네 바퀴가 모두 떨어져 있는 사이에 바뀐다 */
    static renewed(run) { return PitCrew.worked(run) >= 0.8; }

    /** 사람 모형이 무거워 조금씩 만든다 */
    static async make(lite, rest) {
        const people = {}; for (const name of ROLE_NAMES) people[name] = await roleGeometry(name, lite, rest);
        const folds = await crewFolds(rest); await rest(); return new PitCrew(lite, people, folds);
    }
    constructor(lite, people, folds) {
        this.group = new THREE.Group();
        this.meshes = [];
        const keep = (mesh, coloured) => { if (coloured) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(mesh.count * 3), 3); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.count = 0; mesh.frustumCulled = false; this.group.add(mesh); this.meshes.push(mesh); return mesh; };
        const suit = crewMaterial(folds), depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
        depth.onBeforeCompile = blended; depth.customProgramCacheKey = () => 'crewdepth';
        this.people = Object.fromEntries(ROLE_NAMES.map(name => {
            const geometry = people[name], n = PER_SITE[name] * SITES;
            geometry.setAttribute('aBlend', new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4));
            const mesh = keep(new THREE.InstancedMesh(geometry, suit, n), true);
            mesh.customDepthMaterial = depth; mesh.castShadow = mesh.receiveShadow = !lite;
            return [name, mesh];
        }));
        const profile = [[0.33, -0.2], [0.37, -0.235], [0.46, -0.24], [0.505, -0.215], [0.525, -0.17], [0.53, 0], [0.525, 0.17], [0.505, 0.215], [0.46, 0.24], [0.37, 0.235], [0.33, 0.2]].map(p => new THREE.Vector2(...p));
        this.tyres = keep(new THREE.InstancedMesh(new THREE.LatheGeometry(profile, lite ? 20 : 32).rotateZ(Math.PI / 2), lampLit(paint('crewtyre', { color: 0x16171a, roughness: 0.82, side: THREE.DoubleSide })), 14 * SITES));
        this.rims = keep(new THREE.InstancedMesh(rimPile().mesh(paint('x', { vertexColors: true })).geometry, lampLit(paint('crewrim', { vertexColors: true, roughness: 0.4, metalness: 0.5 })), 14 * SITES));
        // 바퀴를 뺀 자리에 드러나는 브레이크 통과 축
        const hub = new Pile(), drum = (x, r, shade) => Array.from({ length: 21 }, (_, k) => hub.point(x, Math.cos(k / 20 * Math.PI * 2) * r, Math.sin(k / 20 * Math.PI * 2) * r, 0, 0, shade)), shell = [0.045, 0.046, 0.05], steel = [0.42, 0.43, 0.45];
        const faces = [[-0.16, 0, shell], [-0.16, 0.25, shell], [0.1, 0.27, shell], [0.1, 0.235, steel], [0.125, 0.225, steel], [0.125, 0.12, shell], [0.17, 0.1, steel], [0.17, 0, steel]].map(f => drum(...f));
        for (let r = 0; r + 1 < faces.length; r++) for (let k = 0; k < 20; k++) hub.quad(faces[r][k], faces[r][k + 1], faces[r + 1][k], faces[r + 1][k + 1]);
        hub.rod([-0.34, 0, 0], [0.34, 0, 0], 0.045, steel);
        this.hubs = keep(new THREE.InstancedMesh(hub.mesh(paint('x', { vertexColors: true })).geometry, lampLit(paint('crewhub', { vertexColors: true, roughness: 0.45, metalness: 0.4, side: THREE.DoubleSide })), 4 * SITES));
        this.bands = keep(new THREE.InstancedMesh(new THREE.CircleGeometry(SIDE, 40).rotateY(Math.PI / 2), sidewall(lite), 28 * SITES), true); this.bands.renderOrder = 2;
        this.racks = keep(new THREE.InstancedMesh(rackPile().mesh(paint('x', { vertexColors: true })).geometry, lampLit(paint('crewrack', { vertexColors: true, roughness: 0.4, metalness: 0.5 })), 2 * SITES));
        // 전기 담요: 타이어를 덮은 두툼한 천
        const quilt = [[0.36, -0.27], [0.47, -0.285], [0.555, -0.25], [0.57, -0.12], [0.565, 0], [0.57, 0.12], [0.555, 0.25], [0.47, 0.285], [0.36, 0.27]].map(p => new THREE.Vector2(...p));
        this.quilts = keep(new THREE.InstancedMesh(new THREE.LatheGeometry(quilt, lite ? 18 : 28).rotateZ(Math.PI / 2), lampLit(paint('crewquilt', { roughness: 0.95, side: THREE.DoubleSide })), 6 * SITES), true);
        // 발밑의 부드러운 그늘
        const soft = document.createElement('canvas'); soft.width = soft.height = 64;
        const g = soft.getContext('2d'), f = g.createRadialGradient(32, 32, 2, 32, 32, 31); f.addColorStop(0, 'rgba(0,0,0,0.62)'); f.addColorStop(0.5, 'rgba(0,0,0,0.3)'); f.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = f; g.fillRect(0, 0, 64, 64);
        this.shades = keep(new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(soft), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }), 36 * SITES));
        this.shades.renderOrder = 1;
        // 앞쪽의 출발 신호: 빨강이 초록으로 바뀌면 나간다
        const post = new Pile(); post.box(0, 0, 0, 0.7, 0.08, 0.7, 0, 0.1); post.rod([0, 0, 0], [0, 2.9, 0], 0.045, 0.35); post.box(0, 2.75, 0, 0.62, 1.05, 0.2, 0, 0.04);
        this.posts = keep(new THREE.InstancedMesh(post.mesh(paint('x', { vertexColors: true })).geometry, lampLit(paint('crewpost', { vertexColors: true })), SITES));
        this.lamps = keep(new THREE.InstancedMesh(new THREE.CircleGeometry(0.17, 20).translate(0, 0, -0.112).rotateY(0), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 2 * SITES), true);
        for (const m of [this.tyres, this.rims, this.posts, this.racks, this.quilts]) m.castShadow = !lite;
        // 머리 위로 뻗은 장비 붐: 조명과 휠건 호스가 매달려 있다
        const boom = new Pile(), grey = [0.09, 0.095, 0.105], bright = [0.32, 0.33, 0.35], air = [0.62, 0.22, 0.02];
        boom.box(-6.6, 0, 0, 0.9, 0.5, 1.5, 0, grey); boom.box(-6.6, 0.5, 0, 0.42, 5.1, 0.5, 0, grey);
        for (const z of [-0.32, 0.32]) for (const y of [5.1, 5.55]) boom.rod([-6.8, y, z], [3.1, y, z], 0.05, bright);
        for (let k = 0; k < 12; k++) { const x = -6.4 + k * 0.8; for (const z of [-0.32, 0.32]) boom.rod([x, k % 2 ? 5.1 : 5.55, z], [x + 0.8, k % 2 ? 5.55 : 5.1, z], 0.025, bright); boom.rod([x, 5.1, -0.32], [x, 5.1, 0.32], 0.025, bright); }
        for (const x of [-2.6, 2.6]) { boom.rod([x, 5.1, -2.9], [x, 5.1, 2.9], 0.045, bright); for (const z of [-2.7, 2.7]) for (let k = 0; k < 40; k++) { const a = k * 0.8, b = a + 0.8, y = 5.05 - k * 0.032; boom.rod([x + Math.cos(a) * 0.09, y, z + Math.sin(a) * 0.09], [x + Math.cos(b) * 0.09, y - 0.032, z + Math.sin(b) * 0.09], 0.016, air); } // 용수철처럼 감긴 공기 호스
        }
        this.booms = keep(new THREE.InstancedMesh(boom.mesh(paint('x', { vertexColors: true })).geometry, lampLit(paint('crewboom', { vertexColors: true, roughness: 0.55, metalness: 0.3 })), SITES));
        const tube = new Pile(); for (const x of [-4.4, -1.5, 1.4]) tube.box(x, 5.0, 0, 1.9, 0.05, 0.16);
        this.tubes = keep(new THREE.InstancedMesh(tube.mesh(paint('x', {})).geometry, new THREE.MeshBasicMaterial({ color: 0xf4f7ff }), SITES));
        this.memory = new WeakMap(); // 정비 칸마다 사람들의 지난 자리와 걸음
        this.frame = new THREE.Matrix4(); this.local = new THREE.Matrix4(); this.turn = new THREE.Quaternion(); this.up = new THREE.Vector3(0, 1, 0);
        this.at = new THREE.Vector3(); this.size = new THREE.Vector3(); this.shade = new THREE.Color();
    }

    /** 작업한 시간(초). 페널티로 서 있는 동안은 0 */
    static worked(run) { return run.stage === 'stop' ? Math.max(0, STOP_SECONDS - Math.max(0, run.timer)) : run.stage === 'out' ? STOP_SECONDS : 0; }
    /** 잭으로 들린 높이 */
    static lift(run) { const t = PitCrew.worked(run); return run.stage === 'stop' ? 0.17 * span(t, 0.22, 0.42) * (1 - span(t, 1.92, 2.12)) : 0; }

    /** size: 크기, 또는 [너비, 높이, 앞뒤] */
    put(mesh, x, y, z, turn, colour, size = 1) {
        if (Array.isArray(size)) this.size.set(...size); else this.size.setScalar(size);
        this.local.compose(this.at.set(x, y, z), this.turn.setFromAxisAngle(this.up, turn), this.size).premultiply(this.frame);
        const i = mesh.count++;
        mesh.setMatrixAt(i, this.local);
        if (colour) mesh.setColorAt(i, this.shade.set(colour).convertSRGBToLinear());
    }
    /** toB: 일하는 자세로, toC: 마친 자세로. watch: 눈으로 좇는 곳 [x, z], 없으면 손을 본다 */
    stand(name, x, z, turn, colour, toB, toC, watch) {
        const mesh = this.people[name], one = this.crowd[this.next] ||= { x, z, walk: this.next * 2.1, pace: 0, look: 0 }, dt = this.dt, own = TRAITS[this.next % TRAITS.length];
        const moved = Math.hypot(x - one.x, z - one.z); this.next++;
        one.x = x; one.z = z; one.walk += moved * 3.4;
        one.pace += ((dt > 0 ? Math.min(0.34, moved / dt * 0.075) : 0) - one.pace) * Math.min(1, dt * 16);
        let look = 0; if (watch) { look = Math.atan2(watch[0] - x, watch[1] - z) - turn; look = Math.max(-1.15, Math.min(1.15, Math.atan2(Math.sin(look), Math.cos(look)))); }
        const idle = Math.max(0, 1 - toB * 4 - toC * 4), tired = Math.max(0, toC * 2 - 1), breath = Math.sin(this.time * own.breath + own.phase); // 기다릴 때는 숨을 쉬며 몸을 낮췄다 들고, 마친 뒤에는 어깨가 들썩인다
        toB += idle * (0.05 + 0.045 * breath); toC -= tired * (0.05 + 0.05 * Math.sin(this.time * own.breath * 2.2 + own.phase));
        if (watch) look += (own.glance + 0.12 * Math.sin(this.time * 0.7 + own.phase * 2)) * idle;
        one.look += (look - one.look) * Math.min(1, dt * 7);
        mesh.geometry.attributes.aBlend.setXYZW(mesh.count, toB, toC, one.look, Math.sin(one.walk) * one.pace);
        this.put(mesh, x, 0, z, turn, colour, [own.wide, own.tall, 1 + (own.wide - 1) * 0.4]);
        this.put(this.shades, x, 0.03, z, turn, null, 1.7); this.put(this.shades, x, 0.034, z, turn, null, 0.85); // 넓고 옅은 그늘과 발밑의 짙은 그늘
    }
    tyre(x, y, z, turn, band) {
        this.put(this.tyres, x, y, z, turn); this.put(this.rims, x, y, z, turn);
        for (const s of [-0.2435, 0.2435]) this.put(this.bands, x + Math.cos(turn) * s, y, z - Math.sin(turn) * s, s > 0 ? turn : turn + Math.PI, band);
    }

    /** stops: [{ run, box: { x, y, z, heading }, colour, band, old }] */
    update(stops, time) {
        this.dt = Math.max(0, Math.min(0.1, time - (this.time ?? time))); this.time = time;
        for (const m of this.meshes) m.count = 0;
        for (const { run, box, colour, band, old } of stops.slice(0, SITES)) {
            this.frame.makeRotationY(box.heading).setPosition(box.x, box.y, box.z);
            const t = PitCrew.worked(run), away = run.stage === 'out' ? ease((run.d - run.box) / 9) : 0, near = ease(t / 0.24), back = Math.max(span(t, 2.02, 2.3) * 0.35, away), lifted = PitCrew.lift(run);
            if (!this.memory.has(run)) this.memory.set(run, []);
            this.crowd = this.memory.get(run); this.next = 0;
            const car = [0, run.d - run.box], watch = run.stage === 'stop' && t > 0.05 && t < 2.1 ? null : car; // 들어오고 나가는 차를 눈으로 좇는다
            this.put(this.booms, 0, 0, 0, 0); this.put(this.tubes, 0, 0, 0, 0);
            for (const z of [-3.6, 3.4]) { // 다음에 쓸 타이어는 담요를 덮어 틀에 세워 둔다
                this.put(this.racks, 0, 0, z, 0); this.put(this.shades, -6.05, 0.03, z, 0, null, 2.6);
                for (let k = 0; k < 3; k++) { const x = -5.4 - k * 0.63; if (k) this.put(this.quilts, x, HUB + 0.16, z, 0, k === 1 ? '#17181b' : colour); else this.tyre(x, HUB + 0.16, z, 0, z < 0 ? band : old); }
            }
            WHEELS.forEach(([side, z], i) => {
                const x = side, turn = -side * Math.PI / 2, beat = BEAT[i], calm = Math.sin(time * 1.9 + i * 1.7) * 0.02; // turn: 바퀴를 본다
                const slow = k => TRAITS[(this.next + k) % TRAITS.length].late;
                // 휠건: 풀고, 물러서 비켜 주고, 다시 조인 뒤 손을 든다
                const loosen = heave(t, 0.1 + slow(0) * 0.5, 0.26 + beat) * (1 - span(t, 0.6 + beat, 0.74 + beat)), tighten = span(t, 1.16 + beat, 1.3 + beat) * (1 - span(t, 1.84, 2.0)), busy = loosen > 0.95 || tighten > 0.95, raise = heave(t, 1.84 + slow(0), 2.02 + slow(0) * 2), onNut = Math.max(loosen, tighten);
                const shake = busy ? Math.sin(time * 110 + i) * 0.012 : 0;
                this.stand('gun', x * (mix(3.95, 2.72, near) + (1 - onNut) * near * 0.34 + shake + back * 1.1), z, turn, colour, Math.max(near * 0.72, onNut) * (1 - raise), raise, watch);
                // 빼는 사람: 옆에서 잡아 당겨 들고 물러난다
                const grab = heave(t, 0.28 + slow(0) * 0.6, 0.52), pull = pulled(t, i), outTurn = turn + side * mix(0.62, 0.95, pull);
                const ox = x * (mix(3.5, 2.02, near) + pull * 1.75 + back * 0.8), oz = z + mix(0.95, 0.5, grab) + pull * 0.75;
                this.stand('off', ox, oz + calm * 0.4, outTurn, colour, grab * (1 - pull), pull, watch);
                const hold = (px, pz, a, h) => [px + Math.sin(a) * 0.55, h, pz + Math.cos(a) * 0.55];
                if (pull > OFF) { const [hx, hy, hz] = hold(ox, oz, outTurn, 1.02), k = ease(pull * 1.6); this.tyre(mix(x * FACE, hx, k), mix(HUB + lifted, hy, pull), mix(z, hz, k), (outTurn - turn) * k, old); }
                // 끼우는 사람: 새 타이어를 들고 기다리다 밀어 넣고 물러선다
                const into = pushed(t, i), leave = span(t, 1.2 + beat, 1.5), inTurn = turn - side * mix(0.55, 0.62, into);
                const nx = x * (mix(3.6, 3.1, near) - into * 1.08 + leave * 1.2 + back * 0.6), nz = z - mix(1.2, 0.5, into) - leave * 0.5;
                this.stand('on', nx, nz + calm * 0.4, inTurn, colour, into * (1 - leave), leave, watch);
                if (!PitCrew.mounted(run, i)) this.put(this.hubs, x * 1.12, HUB + lifted, z, 0);
                if (into < ON) { const [hx, hy, hz] = hold(nx, nz, inTurn, 1.02), k = span(into, 0.45, 1); this.tyre(mix(hx, x * FACE, k), mix(hy, HUB + lifted, into), mix(hz, z, k), (inTurn - turn) * (1 - k), band); }
            });
            // 잭. 앞 사람은 차가 떠나기 전에 옆으로 비킨다
            const press = heave(t, 0.2, 0.42) * (1 - span(t, 1.92, 2.12)), aside = Math.max(1 - span(t, 0, 0.2), span(t, 2.1, 2.3) * 0.7, away);
            for (const [z, face] of [[5.75, Math.PI], [-5.55, 0]]) this.stand('jack', -mix(0, 3.1, aside), z, face + Math.sign(z) * aside * 0.7, colour, press, 0, watch);
            // 차 옆을 잡는 사람
            const steady = heave(t, 0.08, 0.3) * (1 - span(t, 1.95, 2.12));
            for (const side of [1, -1]) this.stand('hold', side * (mix(3.3, 2.0, steady) + away * 0.8), 0.15, -side * Math.PI / 2, colour, steady, span(t, 2.0, 2.2), watch);
            // 신호등
            const go = run.stage === 'out' || t > 2.22;
            this.put(this.posts, -3.4, 0, 10.8, 0);
            this.put(this.lamps, -3.4, 3.52, 10.8, 0, go ? '#2a0505' : '#ff2a1f'); this.put(this.lamps, -3.4, 3.05, 10.8, 0, go ? '#2bff7a' : '#04250f');
        }
        for (const m of this.meshes) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; if (m.geometry.attributes.aBlend) m.geometry.attributes.aBlend.needsUpdate = true; m.visible = m.count > 0; }
    }
}
