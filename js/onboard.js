import * as THREE from 'three';
import { DriverArms } from './driver-arms.js';
import { MIRRORS, SEAT, WHEELS, seatEye } from './seat.js';
import { rounded, sweep, oval, mergeParts } from './shapes.js';

// 머리 위 카메라(T캠)에서 보이는 드라이버: 어깨와 팔, 안전띠, 돌아가는 핸들, 하늘이 비치는 거울.
// 1인칭과 같은 핸들과 손을 쓰되 차에 붙어 있다. 밖에서는 차체에 가려 보이지 않으므로 이 시점에서만 그린다.

const METRE = 1.25; // 차 길이 8 = 5.5 m라면 1.45지만, 조종석이 좁아 손과 핸들을 조금 줄인다
const REACH = 0.2;  // 팔꿈치가 조종석 벽 안에 머무는 폭

export class Onboard {
    /** cockpit: 핸들의 모양과 재질을 함께 쓴다 */
    constructor(cockpit) {
        this.group = new THREE.Group(); this.group.visible = false; this.group.name = 'onboard';
        this.rig = new THREE.Group(); this.rig.rotation.y = Math.PI; this.rig.scale.setScalar(METRE); this.group.add(this.rig);
        this.wheel = new THREE.Group(); this.rig.add(this.wheel);
        this.wheel.position.copy(cockpit.wheel.position); this.wheel.rotation.copy(cockpit.wheel.rotation);
        for (const part of cockpit.wheel.children) if (part.isMesh && !part.isInstancedMesh) this.wheel.add(part.clone());
        this.home = this.wheel.position.clone();
        this.arms = new DriverArms(this.rig, this.wheel, cockpit.grain, cockpit.arms);
        this.rig.add(this.torso = this.buildTorso(cockpit));
        this.glass = new THREE.MeshStandardMaterial({ color: 0xaab1bb, roughness: 0.05, metalness: 1, envMap: cockpit.env }); cockpit.lit.push(this.glass);
        this.mirrors = new THREE.Group(); this.group.add(this.mirrors);
    }

    async load() { await this.arms.load(REACH, true); this.group.traverse(m => { m.castShadow = false; }); }

    /** 어깨와 가슴, 목 보호대, 안전띠. 눈이 원점이고 -z가 앞이다 */
    buildTorso({ suit, trim, carbon }) {
        const g = new THREE.Group(), add = m => { g.add(m); return m; };
        const rings = [[-0.62, 0.16, 0.12, 0.06], [-0.42, 0.18, 0.13, 0.08], [-0.3, 0.19, 0.125, 0.1], [-0.235, 0.18, 0.11, 0.115], [-0.195, 0.14, 0.09, 0.12], [-0.17, 0.085, 0.075, 0.12], [-0.14, 0.066, 0.066, 0.115], [-0.05, 0.062, 0.062, 0.1]];
        const n = 28, position = [], uv = [], index = [];
        rings.forEach(([y, wide, deep, z], r) => { for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); position.push(Math.sign(c) * Math.abs(c) ** 0.8 * wide, y, z + Math.sign(s) * Math.abs(s) ** 0.8 * deep); uv.push(k / n, y); if (r && k < n) { const b = r * (n + 1) + k, d = b - n - 1; index.push(d, b, d + 1, b, b + 1, d + 1); } } });
        const body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); body.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); body.setIndex(index); body.computeVertexNormals();
        add(new THREE.Mesh(body, suit));
        for (const q of [-1, 1]) {
            add(sweep([[q * 0.13, -0.235, 0.115], [q * 0.19, -0.265, 0.09], [q * 0.215, -0.33, 0.05], [q * REACH, -0.42, -0.02]], t => oval(0.062 - 0.014 * t, 0.062 - 0.014 * t, 16), suit, { steps: 14 }));
            add(sweep([[q * 0.06, -0.44, -0.07], [q * 0.07, -0.3, -0.05], [q * 0.082, -0.2, 0.03], [q * 0.088, -0.17, 0.12], [q * 0.08, -0.2, 0.235]], () => oval(0.026, 0.007, 10), trim, { steps: 20 }));
        }
        // 목 보호대: 목 뒤에서 양어깨로 내려오는 카본 멍에
        add(sweep([[-0.1, -0.215, -0.02], [-0.108, -0.17, 0.09], [-0.085, -0.1, 0.18], [0, -0.075, 0.215], [0.085, -0.1, 0.18], [0.108, -0.17, 0.09], [0.1, -0.215, -0.02]], () => oval(0.03, 0.013, 14), carbon, { steps: 40 }));
        mergeParts(g); g.children.forEach(m => { m.castShadow = false; });
        return g;
    }

    /** 고른 차에 맞춰 앉힌다. model: 크기와 자리가 정해진 차 */
    fit(id, model) {
        const eye = seatEye(id), k = model.scale.x; this.id = id;
        this.rig.position.set(0, eye.y, eye.z);
        // 차마다의 핸들 자리에 겹쳐 놓고, 팔도 그만큼 따라간다
        const [x, y] = WHEELS[id]; this.home.set(0, (model.position.y + y * k - eye.y) / METRE + 0.012, -(-x * k - eye.z) / METRE + 0.03);
        this.arms.shift(this.home);
        for (const m of [...this.mirrors.children]) { this.mirrors.remove(m); m.geometry.dispose(); }
        for (const [x, y, z, wide, high] of [MIRRORS[id]].filter(Boolean)) for (const q of [-1, 1]) {
            const w = wide * 0.86 * k, h = high * 0.8 * k, shape = new THREE.ShapeGeometry(rounded(w, h, h * 0.7), 6), pane = new THREE.Mesh(shape, this.glass);
            // 위에서 내려다보아도 바닥이 아니라 지평선이 비치게 면의 방향만 조금 든다
            for (let i = 0; i < shape.attributes.normal.count; i++) shape.attributes.normal.setXYZ(i, 0, 0.21 + shape.attributes.position.getY(i) / h * 0.06, 0.97);
            pane.position.set(q * z * k, model.position.y + y * k, -(x + 0.0172) * k); pane.rotation.y = Math.PI; this.mirrors.add(pane);
        }
        return this;
    }

    /** 헬멧은 고개가 쏠리는 대로 기울고, 핸들과 손은 노면에 떨린다 */
    update({ steer, sway, shake, helmet }) {
        this.wheel.rotation.set(-0.36, 0, -steer * 0.8 + shake.wheel, 'XYZ');
        this.wheel.position.copy(this.home).x += shake.x * 0.4; this.wheel.position.y += shake.y * 0.4;
        this.arms.update();
        this.torso.rotation.z = sway.roll * 0.5; this.torso.position.x = -sway.x * 0.35;
        const seat = SEAT[this.id];
        helmet.position.set(-sway.x * 1.5 + shake.x, seat[1] + sway.y * 1.2 + shake.y, seat[0] + sway.z * 0.9);
        helmet.rotation.set(sway.z * 1.6, -sway.look * 0.9 - sway.yaw * 2, sway.roll * 2.2, 'YXZ');
    }
}
/** 다른 시점에서는 헬멧을 제자리에 둔다 */
export function sitStill(helmet, id) { helmet.position.set(0, SEAT[id][1], SEAT[id][0]); helmet.rotation.set(0, 0, 0); }
