import * as THREE from 'three';
import { DriverArms, addGrain, grainTexture } from './driver-arms.js';
import { SUN_DIRECTION } from './sky.js';
import { LIGHTS, LAMP_COUNT } from './track-look.js';

const LEDS = 15;
const _color = new THREE.Color(), _half = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI), _to = new THREE.Vector3();
const LED_ON = Array.from({ length: LEDS }, (_, i) => i < 5 ? '#12ff5a' : i < 10 ? '#ff2418' : '#3a6bff');
const srgb = hex => new THREE.Color(hex).convertSRGBToLinear();

/** 움직이지 않는 부품을 재질별로 한 덩어리로 합쳐 그리는 횟수를 줄인다. keep은 그대로 둔다. */
function mergeParts(group, keep = []) {
    group.updateMatrixWorld(true);
    const inverse = group.matrixWorld.clone().invert(), byMaterial = new Map();
    group.traverse(m => { if (m.isMesh && !keep.includes(m)) byMaterial.set(m.material, [...(byMaterial.get(m.material) || []), m]); });
    for (const [material, meshes] of byMaterial) {
        const parts = { position: [], normal: [], uv: [], color: [] };
        for (const mesh of meshes) {
            const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone(), tint = mesh.userData.tint || [1, 1, 1];
            g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
            for (const name of ['position', 'normal', 'uv']) for (const v of g.attributes[name].array) parts[name].push(v);
            for (let i = 0; i < g.attributes.position.count; i++) parts.color.push(...tint);
            mesh.parent.remove(mesh);
        }
        const merged = new THREE.BufferGeometry();
        for (const name in parts) merged.setAttribute(name, new THREE.BufferAttribute(new Float32Array(parts[name]), name === 'uv' ? 2 : 3));
        const mesh = new THREE.Mesh(merged, material);
        mesh.castShadow = mesh.receiveShadow = !material.isMeshBasicMaterial;
        group.add(mesh);
    }
}

/**
 * 길을 따라 단면을 밀어 만든 면. section(t)은 [바깥쪽, 위쪽] 점들이고, 바깥쪽은 길의 수평 법선 방향이다.
 * uv는 미터 단위라 카본 결의 크기가 어디서나 같다.
 */
function sweep(points, section, material, { steps = 64, closed = false } = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed), position = [], uv = [], index = [], length = curve.getLength();
    let across = 0;
    for (let i = 0; i <= steps; i++) {
        const t = i / steps, p = curve.getPointAt(t), d = curve.getTangentAt(t), l = Math.hypot(d.x, d.z) || 1, ring = section(t);
        across = ring.length;
        let run = 0;
        ring.forEach(([out, up], k) => {
            if (k) run += Math.hypot(out - ring[k - 1][0], up - ring[k - 1][1]);
            position.push(p.x + d.z / l * out, p.y + up, p.z - d.x / l * out);
            uv.push(t * length, run);
        });
        if (i) for (let k = 0; k < across - 1; k++) { const a = (i - 1) * across + k, b = i * across + k; index.push(a, a + 1, b, b, a + 1, b + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return new THREE.Mesh(g, material);
}
const oval = (wide, high, n = 18) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI * 2; return [Math.cos(a) * wide, Math.sin(a) * high]; });

/** 모서리가 둥근 사각형 */
function rounded(w, h, r) {
    const s = new THREE.Shape();
    s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h);
    s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
    return s;
}

/** 카본 섬유의 능직 무늬. 한 장이 16 mm */
function carbonTexture() {
    const N = 128, canvas = document.createElement('canvas'), thread = N / 8;
    canvas.width = canvas.height = N;
    const g = canvas.getContext('2d');
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
        const over = (x + y) % 4 < 2, f = over ? g.createLinearGradient(x * thread, 0, (x + 1) * thread, 0) : g.createLinearGradient(0, y * thread, 0, (y + 1) * thread);
        const [edge, mid] = over ? ['#8b8b8b', '#ffffff'] : ['#4a4a4a', '#808080'];
        f.addColorStop(0, edge); f.addColorStop(0.5, mid); f.addColorStop(1, edge);
        g.fillStyle = f;
        g.fillRect(x * thread, y * thread, thread, thread);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.repeat.set(1 / 0.016, 1 / 0.016);
    map.anisotropy = 8;
    return map;
}

/** 핸들 앞판에 인쇄된 글자와 눈금 */
const BUTTONS = [
    [-0.08, 0.037, '#c8201c', 'N'], [0.08, 0.037, '#1c62c8', 'RADIO'], [-0.083, 0.013, '#d8a812', 'PIT'], [0.083, 0.013, '#1f9a48', 'DRS'],
    [-0.079, -0.011, '#d8dade', 'DRINK'], [0.079, -0.011, '#d8641a', 'OVERTAKE'],
];
const DIALS = [[-0.047, -0.044, 'BRAKE BAL', 0.5], [0, -0.047, 'STRAT', -0.6], [0.047, -0.044, 'TYRE', 0.2]];
const FACE = { w: 0.204, h: 0.136, y: -0.001 };
function faceTexture() {
    const canvas = document.createElement('canvas'), W = canvas.width = 1024, H = canvas.height = Math.round(1024 * FACE.h / FACE.w);
    const g = canvas.getContext('2d'), k = W / FACE.w, X = x => (x + FACE.w / 2) * k, Y = y => (FACE.h / 2 + FACE.y - y) * k;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const text = (s, x, y, size, colour = '#e9ecef') => { g.fillStyle = colour; g.font = `700 ${size}px "Titillium Web", sans-serif`; g.fillText(s, X(x), Y(y)); };
    for (const [x, y, colour, label] of BUTTONS) {
        g.strokeStyle = colour; g.lineWidth = 5; g.globalAlpha = 0.85;
        g.beginPath(); g.arc(X(x), Y(y), 0.0098 * k, 0, 7); g.stroke();
        g.globalAlpha = 1;
        text(label, x, y - 0.0126, label.length > 5 ? 19 : 23);
    }
    for (const [x, y, label] of DIALS) {
        g.strokeStyle = '#dfe3e8';
        for (let i = 0; i < 11; i++) {
            const a = Math.PI * (0.8 + i / 10 * 1.4), near = 0.0135 * k, far = (i % 5 ? 0.0152 : 0.0162) * k;
            g.lineWidth = i % 5 ? 2.5 : 5;
            g.beginPath(); g.moveTo(X(x) + Math.cos(a) * near, Y(y) + Math.sin(a) * near); g.lineTo(X(x) + Math.cos(a) * far, Y(y) + Math.sin(a) * far); g.stroke();
        }
        text(label, x, y - 0.0152, 22, '#ffd23f');
    }
    // 화면을 고정하는 나사와 테두리 선
    for (const x of [-0.06, 0.06]) for (const y of [0.046, -0.018]) {
        g.fillStyle = '#6d737b'; g.beginPath(); g.arc(X(x), Y(y), 9, 0, 7); g.fill();
        g.fillStyle = '#17191c'; g.beginPath(); g.arc(X(x), Y(y), 4.5, 0, 7); g.fill();
    }
    const map = new THREE.CanvasTexture(canvas);
    map.encoding = THREE.sRGBEncoding;
    map.anisotropy = 8;
    return map;
}

/** 차마다 다른 [차체, 소매 바탕·팀 색·장식, 장갑 바탕·팀 색·장식] */
const KIT = {
    kysman: [0x0a62c8, ['#0c2450', '#e6e9ee', '#0a62c8'], ['#101216', '#0a62c8', '#e6e9ee']],
    redBlack: [0xb3060c, ['#17181c', '#a80a10', '#e6e6e6'], ['#0f1013', '#a80a10', '#dcdcdc']],
    green: [0x5cc40a, ['#1b1f22', '#4fa80c', '#e6e9ee'], ['#0f1113', '#4fa80c', '#e6e9ee']],
    white: [0xdfe3e8, ['#83898f', '#0f6f68', '#14171c'], ['#14171a', '#12857d', '#e6e9ee']],
    tcrWhite: [0xdfe3e8, ['#23262c', '#c9cdd3', '#c8201c'], ['#101215', '#8d939b', '#c8201c']],
};

/**
 * 조종석: 핸들, 두 손과 팔, 헤일로, 안쪽 벽. 세상과 따로 그려 위에 겹치므로 카메라의 near 값이나 차 모델에 영향을 받지 않는다.
 * 눈이 원점이고 -z가 앞이다. 단위는 대략 미터. 전체(rig)를 차와 같은 방향으로 돌려, 햇빛과 하늘 반사가 실제 방향에서 온다.
 */
export class Cockpit {
    /** mirrorTexture: 뒤쪽을 찍은 화면 */
    constructor(mirrorTexture, lite) {
        this.mirrorMaterial = new THREE.MeshBasicMaterial({ map: mirrorTexture, toneMapped: false });
        this.scene = new THREE.Scene();
        this.rig = new THREE.Group();
        this.scene.add(this.rig);
        this.camera = new THREE.PerspectiveCamera(62, 1, 0.02, 10);
        this.rig.add(this.camera);
        this.hemi = new THREE.HemisphereLight(0xcfe0f5, 0x3a362f, 0.3);
        this.sun = new THREE.DirectionalLight(0xfff0d8, 2);
        this.sun.position.copy(SUN_DIRECTION).multiplyScalar(2);
        if (!lite) {
            this.sun.castShadow = true;
            this.sun.shadow.mapSize.set(1024, 1024);
            Object.assign(this.sun.shadow.camera, { left: -0.75, right: 0.75, top: 0.75, bottom: -0.75, near: 0.5, far: 3.5 });
            this.sun.shadow.bias = -0.0006;
            this.sun.shadow.normalBias = 0.002;
            this.sun.shadow.radius = 2;
        }
        this.lamp = new THREE.DirectionalLight(0xffe6c0, 0); // 밤에 지나치는 조명탑
        this.scene.add(this.hemi, this.sun, this.lamp);

        const grain = grainTexture(), weave = carbonTexture();
        this.carbon = new THREE.MeshStandardMaterial({ color: srgb('#3b3f45'), map: weave, roughness: 0.34, metalness: 0.25 });
        this.satin = addGrain(new THREE.MeshStandardMaterial({ color: srgb('#1d1f23'), roughness: 0.42, metalness: 0.3 }), grain, { scale: 9, depth: 0.04 });
        this.pad = addGrain(new THREE.MeshStandardMaterial({ color: srgb('#1b1c1f'), roughness: 0.92 }), grain, { scale: 14, depth: 0.45 });
        this.rubber = addGrain(new THREE.MeshStandardMaterial({ color: srgb('#17181a'), roughness: 0.78 }), grain, { scale: 40, depth: 0.7 });
        this.paint = new THREE.MeshStandardMaterial({ color: 0x0a62c8, roughness: 0.24, metalness: 0.25 });
        this.plastic = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.05 });
        this.metal = new THREE.MeshStandardMaterial({ color: srgb('#8b9096'), roughness: 0.3, metalness: 0.9 });
        this.lit = [this.carbon, this.satin, this.pad, this.rubber, this.paint, this.plastic, this.metal];

        this.body = new THREE.Group();   // 차체에 붙은 것
        this.rig.add(this.body);
        this.formula = this.buildFormula();
        this.coupe = this.buildCoupe();
        mergeParts(this.formula);
        mergeParts(this.coupe);
        this.body.add(this.formula, this.coupe);
        this.buildWheel();
        this.arms = new DriverArms(this.rig, this.wheel, grain);
        this.lit.push(this.arms.glove, this.arms.suit);
        this.env = null;
        this.last = '';
        this.shown = -1;
    }

    /** 손 모델은 조종석을 처음 볼 때 받는다. */
    prepare() {
        this.loading ||= this.arms.load().catch(error => { console.warn('driver model unavailable', error); });
    }

    add(group, mesh, x = 0, y = 0, z = 0, tint) {
        mesh.position.set(x, y, z);
        if (tint) mesh.userData.tint = srgb(tint).toArray();
        group.add(mesh);
        return mesh;
    }

    tube(points, radius, material, closed = false) {
        const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
        return new THREE.Mesh(new THREE.TubeGeometry(curve, 56, radius, 16, closed), material);
    }

    /** 뒤쪽 화면을 비추는 거울. from~to: 화면의 가로 범위(좌우가 뒤집혀 있다) */
    glass(w, h, from, to) {
        const geometry = new THREE.ShapeGeometry(rounded(w / 2, h / 2, h * 0.28), 6), { position, uv } = geometry.attributes;
        for (let i = 0; i < uv.count; i++) uv.setXY(i, from + (to - from) * (position.getX(i) / w + 0.5), position.getY(i) / h + 0.5);
        return new THREE.Mesh(geometry, this.mirrorMaterial);
    }

    /** 둥근 껍데기에 유리를 끼운 거울 */
    mirror(w, h, material, from, to) {
        const g = new THREE.Group();
        const shell = new THREE.Mesh(new THREE.ExtrudeGeometry(rounded(w / 2, h / 2, h * 0.34), { depth: 0.022, bevelEnabled: true, bevelSize: 0.005, bevelThickness: 0.014, bevelSegments: 5, curveSegments: 8 }), material);
        const rim = new THREE.Mesh(new THREE.ShapeGeometry(rounded(w / 2, h / 2, h * 0.34), 8), this.satin);
        this.add(g, shell, 0, 0, -0.037);
        this.add(g, rim, 0, 0, 0.0004);
        this.add(g, this.glass(w - 0.012, h - 0.012, from, to), 0, 0, 0.0012);
        return g;
    }

    buildFormula() {
        const g = new THREE.Group();
        // 헤일로: 눈높이보다 조금 위를 도는 날개 모양 고리. 가운데 기둥은 실제로는 두 눈 사이로 비쳐 보이므로 그리지 않는다.
        const halo = [[-0.37, 0.06, 0.32], [-0.365, 0.165, -0.08], [-0.285, 0.212, -0.42], [0, 0.226, -0.6], [0.285, 0.212, -0.42], [0.365, 0.165, -0.08], [0.37, 0.06, 0.32]];
        g.add(sweep(halo, () => oval(0.03, 0.0215, 24), this.satin, { steps: 90 }));
        for (const t of [0.36, 0.64]) { // 이음매
            const p = new THREE.CatmullRomCurve3(halo.map(v => new THREE.Vector3(...v)));
            const a = p.getPointAt(t - 0.004), b = p.getPointAt(t + 0.004);
            g.add(sweep([a.toArray(), b.toArray()], () => oval(0.0312, 0.0226, 24), this.carbon, { steps: 1 }));
        }
        // 콕핏 테두리: 바깥은 차체 색, 윗면은 카본, 안쪽은 푹신한 패드와 어두운 벽
        const rim = [[-0.4, -0.185, 0.3], [-0.41, -0.215, -0.1], [-0.385, -0.245, -0.42], [-0.29, -0.268, -0.7], [0, -0.285, -0.87], [0.29, -0.268, -0.7], [0.385, -0.245, -0.42], [0.41, -0.215, -0.1], [0.4, -0.185, 0.3]];
        const steps = 80;
        g.add(sweep(rim, () => [[0.19, -0.13], [0.13, -0.066], [0.085, -0.022], [0.052, 0.004]], this.paint, { steps }));
        g.add(sweep(rim, () => [[0.052, 0.0045], [0.045, 0.0125], [0.03, 0.0165], [0.012, 0.016], [0.002, 0.008]], this.carbon, { steps }));
        g.add(sweep(rim, () => [[0.004, 0.006], [-0.004, 0.017], [-0.02, 0.0215], [-0.038, 0.013], [-0.046, -0.01], [-0.044, -0.05], [-0.036, -0.075], [-0.034, -0.12]], this.pad, { steps }));
        g.add(sweep(rim, () => [[-0.032, -0.118], [-0.026, -0.2], [-0.03, -0.42]], this.carbon, { steps }));
        this.add(g, new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.6).rotateX(-Math.PI / 2), this.pad), 0, -0.63, -0.2);
        // 핸들 축과 앞쪽 격벽
        const column = this.add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.021, 0.026, 0.3, 20), this.satin), 0, -0.262, -0.69);
        column.rotation.x = Math.PI / 2 - 0.36;
        for (const side of [-1, 1]) {
            const mirror = this.mirror(0.235, 0.082, this.paint, side < 0 ? 1 : 0.5, side < 0 ? 0.5 : 0);
            mirror.position.set(side * 0.6, -0.15, -0.72);
            mirror.rotation.y = -side * 0.35;
            g.add(mirror);
            // 거울을 받치는 납작한 날개 둘
            for (const [x, z] of [[0.53, -0.735], [0.6, -0.745]]) g.add(sweep([[side * (x - 0.05), -0.32, z + 0.03], [side * (x - 0.01), -0.25, z + 0.01], [side * x, -0.188, z]].map(([a, b, c]) => [a, b, c]), () => oval(0.013, 0.004, 10), this.carbon, { steps: 8 }));
        }
        return g;
    }

    buildCoupe() {
        const g = new THREE.Group();
        for (const side of [-1, 1]) g.add(this.tube([[side * 0.62, 0.36, -0.35], [side * 0.74, 0.05, -0.8], [side * 0.82, -0.2, -1.12]], 0.035, this.pad));
        this.add(g, new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.05, 0.4), this.pad), 0, 0.38, -0.42);
        const dash = [[-1, -0.3, -0.7], [-0.5, -0.27, -0.82], [0, -0.262, -0.86], [0.5, -0.27, -0.82], [1, -0.3, -0.7]];
        g.add(sweep(dash, () => [[0.4, -0.1], [0.2, 0.0], [0.06, 0.018], [0, 0.012], [-0.03, -0.01], [-0.036, -0.05], [-0.02, -0.12], [0.02, -0.5]], this.pad, { steps: 40 }));
        const mirror = this.mirror(0.39, 0.078, this.satin, 1, 0);
        mirror.position.set(0, 0.235, -0.66);
        g.add(mirror);
        const column = this.add(g, new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.034, 0.3, 20), this.satin), 0, -0.262, -0.69);
        column.rotation.x = Math.PI / 2 - 0.36;
        return g;
    }

    buildWheel() {
        const wheel = this.wheel = new THREE.Group();
        // 몸통: 위아래가 잘록한 카본 판
        const half = [[0.03, -0.0655], [0.066, -0.063], [0.088, -0.05], [0.0975, -0.026], [0.1, 0.004], [0.0985, 0.032], [0.09, 0.05], [0.068, 0.061], [0.03, 0.0645]];
        const outline = new THREE.Shape(new THREE.SplineCurve([...half, ...half.map(([x, y]) => [-x, y]).reverse(), half[0]].map(p => new THREE.Vector2(...p))).getPoints(110));
        this.add(wheel, new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: 0.017, bevelEnabled: true, bevelSize: 0.0035, bevelThickness: 0.0045, bevelSegments: 4 }), this.carbon), 0, 0, -0.0185);
        const print = new THREE.Mesh(new THREE.PlaneGeometry(FACE.w, FACE.h), new THREE.MeshStandardMaterial({ map: faceTexture(), transparent: true, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2 }));
        print.receiveShadow = true;
        this.add(wheel, print, 0, FACE.y, 0.0033);
        this.lit.push(print.material);
        // 화면과 테두리
        this.add(wheel, new THREE.Mesh(new THREE.ExtrudeGeometry(rounded(0.0545, 0.0345, 0.005), { depth: 0.002, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0014, bevelSegments: 3 }), this.satin), 0, 0.012, 0.0025);
        const canvas = document.createElement('canvas');
        canvas.width = 512; canvas.height = 300;
        this.ctx = canvas.getContext('2d');
        this.texture = new THREE.CanvasTexture(canvas);
        this.texture.encoding = THREE.sRGBEncoding;
        this.texture.anisotropy = 4;
        const screen = this.add(wheel, new THREE.Mesh(new THREE.PlaneGeometry(0.1, 0.0586), new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false })), 0, 0.0082, 0.0062);
        this.leds = new THREE.InstancedMesh(new THREE.CircleGeometry(0.0024, 14), new THREE.MeshBasicMaterial({ toneMapped: false }), LEDS);
        for (let i = 0; i < LEDS; i++) {
            this.leds.setMatrixAt(i, new THREE.Matrix4().makeTranslation((i - (LEDS - 1) / 2) * 0.0068, 0.0422, 0.0063));
            this.leds.setColorAt(i, _color.set('#0b0d10'));
        }
        this.leds.frustumCulled = false;
        wheel.add(this.leds);
        // 버튼: 금속 테두리에 볼록한 뚜껑
        const cap = new THREE.LatheGeometry([[0, 0.0088], [0.0035, 0.0086], [0.0055, 0.0078], [0.0064, 0.006], [0.0066, 0]].reverse().map(p => new THREE.Vector2(...p)), 24).rotateX(Math.PI / 2);
        const ring = new THREE.LatheGeometry([[0.0068, 0.0052], [0.0078, 0.0056], [0.0086, 0.0045], [0.0088, 0]].reverse().map(p => new THREE.Vector2(...p)), 24).rotateX(Math.PI / 2);
        for (const [x, y, colour] of BUTTONS) {
            this.add(wheel, new THREE.Mesh(cap, this.plastic), x, y, 0.003, colour);
            this.add(wheel, new THREE.Mesh(ring, this.satin), x, y, 0.003);
        }
        // 다이얼: 옆면에 홈이 파인 손잡이와 흰 바늘
        for (const [x, y, , turn] of DIALS) {
            const knob = new THREE.Group(), grooved = new THREE.CylinderGeometry(0.0098, 0.0112, 0.012, 48, 1), at = grooved.attributes.position;
            for (let i = 0; i < at.count; i++) { const a = Math.atan2(at.getZ(i), at.getX(i)), r = Math.hypot(at.getX(i), at.getZ(i)); if (r > 0.005) { const s = 1 - 0.07 * (0.5 + 0.5 * Math.cos(a * 16)); at.setX(i, at.getX(i) * s); at.setZ(i, at.getZ(i) * s); } }
            grooved.computeVertexNormals();
            this.add(knob, new THREE.Mesh(grooved.rotateX(Math.PI / 2), this.plastic), 0, 0, 0.006, '#25282d');
            this.add(knob, new THREE.Mesh(new THREE.BoxGeometry(0.0018, 0.0085, 0.0008), this.plastic), 0, 0.0048, 0.0123, '#f2f4f6');
            knob.position.set(x, y, 0.003);
            knob.rotation.z = turn;
            wheel.add(knob);
        }
        for (const side of [-1, 1]) {
            // 손잡이: 고무를 씌운 고리. 손가락이 감기는 곳은 곧다
            wheel.add(this.tube([[side * 0.084, 0.052, -0.008], [side * 0.108, 0.062, -0.006], [side * 0.129, 0.054, -0.002], [side * 0.136, 0.032, 0], [side * 0.1365, 0.004, 0], [side * 0.1355, -0.026, 0], [side * 0.127, -0.052, -0.002], [side * 0.106, -0.063, -0.006], [side * 0.082, -0.054, -0.008]], 0.0128, this.rubber));
            // 변속 패들
            const s = new THREE.Shape();
            s.moveTo(0.052, 0.012); s.lineTo(0.098, 0.034); s.quadraticCurveTo(0.118, 0.04, 0.119, 0.026); s.lineTo(0.117, -0.012); s.quadraticCurveTo(0.114, -0.026, 0.098, -0.022); s.lineTo(0.052, -0.006);
            const paddle = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.002, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2 }), this.carbon);
            paddle.rotation.y = side < 0 ? Math.PI : 0;
            this.add(wheel, paddle, 0, 0, side < 0 ? -0.033 : -0.035);
        }
        mergeParts(wheel, [this.leds, screen, print]);
        wheel.rotation.set(-0.36, 0, 0);
        wheel.position.set(0, -0.212, -0.53);
        this.rig.add(wheel);
    }

    setVehicle(id) {
        const [paint, sleeve, glove] = KIT[id] || KIT.white, coupe = id === 'tcrWhite';
        this.paint.color.set(paint).convertSRGBToLinear();
        this.arms.dress(sleeve, glove);
        this.formula.visible = !coupe;
        this.coupe.visible = coupe;
    }

    /** 바깥과 같은 빛을 받게 한다. car: 차의 자세와 위치, env: 하늘 환경맵 */
    light(car, env, wet, night) {
        this.rig.quaternion.copy(car.quaternion).multiply(_half);
        if (env !== this.env) {
            this.env = env;
            for (const m of this.lit) { m.envMap = env; m.needsUpdate = true; }
        }
        const fair = (1 - wet) * (1 - night);
        this.sun.intensity = 2 * fair;
        this.sun.visible = fair > 0.02;
        this.hemi.intensity = 0.42 + 0.3 * wet * (1 - night) - 0.34 * night;
        for (const m of this.lit) m.envMapIntensity = 0.85 - 0.35 * night;
        let glow = 0;
        if (night > 0.01) for (let i = 0; i < LAMP_COUNT; i++) {
            _to.subVectors(LIGHTS.at.value[i], car.position);
            const near = 1 / (1 + (_to.x * _to.x + _to.z * _to.z) * 0.0016);
            if (near > glow) { glow = near; this.lamp.position.copy(_to).normalize(); }
        }
        this.lamp.intensity = 1.5 * glow * night;
    }

    /** state: { steer, rpm(0~1), gear, speed, ers(0~1), boost, position }, sway: { x, y, roll } 고개 쏠림 */
    update({ steer, rpm, gear, speed, ers, boost, position }, sway, time) {
        this.wheel.rotation.set(-0.36, 0, -steer * 0.8, 'XYZ');
        // 고개가 쏠리면 조종석은 반대로 움직여 보인다.
        this.body.position.set(-sway.x, -sway.y, 0);
        this.wheel.position.set(-sway.x, -0.212 - sway.y, -0.53);
        this.arms.update();
        const lit = rpm > 0.985 && Math.floor(time * 14) % 2 ? 0 : Math.round(Math.max(0, (rpm - 0.35) / 0.63) * LEDS);
        if (lit !== this.shown) {
            this.shown = lit;
            for (let i = 0; i < LEDS; i++) this.leds.setColorAt(i, _color.set(i < lit ? LED_ON[i] : '#0b0d10'));
            this.leds.instanceColor.needsUpdate = true;
        }
        const text = [gear, speed, Math.round(ers * 50), boost, position].join();
        if (text === this.last) return;
        this.last = text;
        this.drawScreen(gear, speed, ers, boost, position);
    }

    drawScreen(gear, speed, ers, boost, position) {
        const c = this.ctx, write = (s, x, y, size, colour, weight = 700) => { c.fillStyle = colour; c.font = `${weight} ${size}px "Titillium Web", sans-serif`; c.fillText(s, x, y); };
        c.fillStyle = '#030405';
        c.fillRect(0, 0, 512, 300);
        c.textAlign = 'center';
        c.strokeStyle = '#2a3038';
        c.lineWidth = 3;
        c.strokeRect(188, 10, 136, 176);
        for (const [x, y, w, h] of [[10, 10, 168, 84], [10, 102, 168, 84], [334, 10, 168, 84], [334, 102, 168, 84]]) c.strokeRect(x, y, w, h);
        write(gear, 256, 156, 176, '#ffffff', 900);
        write(speed, 94, 74, 66, '#ffffff');
        write('KM/H', 94, 124, 22, '#7f8a98', 600);
        write(Math.round(speed * 0.6214), 94, 166, 42, '#c9d1da');
        write('P' + position, 418, 74, 66, '#ffd23f');
        write('BATTERY', 418, 124, 22, '#7f8a98', 600);
        write(Math.round(ers * 100) + '%', 418, 166, 42, ers < 0.2 ? '#ff4a3d' : '#3fe08a');
        c.fillStyle = '#15191f';
        c.fillRect(10, 200, 492, 46);
        c.fillStyle = boost ? '#ffd23f' : ers < 0.2 ? '#ff4a3d' : '#27c46c';
        c.fillRect(10, 200, 492 * ers, 46);
        c.fillStyle = '#030405';
        for (let x = 59; x < 502; x += 49.2) c.fillRect(x, 200, 3, 46);
        write(boost ? 'DEPLOY' : 'HARVEST', 256, 284, 28, boost ? '#ffd23f' : '#7f8a98');
        this.texture.needsUpdate = true;
    }

    render(renderer, aspect, fov, roll) {
        this.camera.aspect = aspect;
        this.camera.fov = fov;
        this.camera.rotation.z = roll;
        this.camera.updateProjectionMatrix();
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(this.scene, this.camera);
        renderer.autoClear = true;
    }
}
