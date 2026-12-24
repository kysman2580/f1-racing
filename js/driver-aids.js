import * as THREE from 'three';

const POINTS = 44;
const SPACING = 8;
const HALF_WIDTH = 0.9;

/** 노면에 그리는 주행 라인. 초록=가속, 노랑=곧 감속, 빨강=지금 브레이크 */
export class RacingLineGuide {
    constructor(scene, line) {
        this.line = line;
        this.enabled = true;
        this.geometry = new THREE.BufferGeometry();
        this.position = new THREE.BufferAttribute(new Float32Array(POINTS * 6), 3);
        this.color = new THREE.BufferAttribute(new Float32Array(POINTS * 6), 3);
        this.geometry.setAttribute('position', this.position);
        this.geometry.setAttribute('color', this.color);
        const index = [];
        for (let i = 0; i < POINTS - 1; i++) { const k = i * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
        this.geometry.setIndex(index);
        this.mesh = new THREE.Mesh(this.geometry, new THREE.MeshBasicMaterial({
            vertexColors: true, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
            polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
        }));
        this.mesh.frustumCulled = false;
        this.mesh.visible = false;
        scene.add(this.mesh);
        this.pose = {};
    }

    /** 차량 성능에 맞는 목표 속도를 다시 계산한다. */
    setVehicle({ topSpeed, turn }) {
        this.profile = this.line.speedProfile({ top: topSpeed, corner: 0.62 * turn, brake: 62 });
    }

    targetSpeed(s) { return this.profile[this.line.indexAt(this.line.wrap(s))]; }

    /** speed: 단위/초 */
    update(s, speed) {
        this.mesh.visible = this.enabled;
        if (!this.enabled) return;
        const start = Math.ceil((s + 8) / SPACING) * SPACING;
        for (let i = 0; i < POINTS; i++) {
            const at = start + i * SPACING;
            const p = this.line.sample(at, 0, this.pose);
            const rx = -Math.cos(p.heading) * HALF_WIDTH, rz = Math.sin(p.heading) * HALF_WIDTH;
            this.position.array.set([p.x - rx, p.y + 0.1, p.z - rz, p.x + rx, p.y + 0.1, p.z + rz], i * 6);
            const over = speed - this.targetSpeed(at);
            const c = over > 12 ? [1, 0.15, 0.1] : over > 0 ? [1, 0.8, 0.1] : [0.1, 0.9, 0.45];
            this.color.array.set([...c, ...c], i * 6);
        }
        this.position.needsUpdate = this.color.needsUpdate = true;
    }
}

/**
 * ERS 배터리: 누르고 있으면 가속과 최고 속도가 오르고, 브레이크를 밟으면 충전된다.
 * overtake(초)가 남아 있으면 그동안 더 강하고 배터리를 쓰지 않는다.
 */
export class ERS {
    constructor() { this.reset(); }
    /** drain, refill: 차마다 다른 소모·충전 속도 */
    reset({ drain = 1, refill = 1 } = {}) { this.drain = drain; this.refill = refill; this.charge = 1; this.active = this.boosting = this.locked = false; this.overtake = 0; }
    step(dt, { wanted, braking, speed }) {
        // 바닥나면 조금 채워질 때까지 다시 켜지지 않아 깜빡거리지 않는다.
        if (this.charge <= 0) this.locked = true;
        if (this.charge > 0.12) this.locked = false;
        this.boosting = wanted && this.overtake > 0 && speed > 0.3;
        this.active = this.boosting || (wanted && !this.locked && speed > 0.3);
        if (this.boosting) this.overtake = Math.max(0, this.overtake - dt);
        else if (this.active) this.charge = Math.max(0, this.charge - dt / 5 * this.drain);
        else this.charge = Math.min(1, this.charge + dt * (braking && speed > 0.6 ? 0.3 : 0.018) * this.refill);
    }
}

/** 프레임이 계속 밀리면 렌더 해상도를 단계적으로 낮춘다. */
export class AdaptiveResolution {
    constructor(renderer, onFloor) {
        this.renderer = renderer;
        this.onFloor = onFloor;
        this.time = 0;
        this.frames = 0;
    }
    frame(dt) {
        if (dt >= 0.1) return; // 탭 전환 등 일시적인 멈춤은 제외
        this.time += dt;
        this.frames++;
        if (this.time < 2) return;
        const average = this.time / this.frames;
        this.time = this.frames = 0;
        if (average < 0.0215) return;
        const ratio = this.renderer.getPixelRatio();
        if (ratio > 0.65) this.renderer.setPixelRatio(Math.max(0.6, ratio * 0.85));
        else if (this.onFloor) { this.onFloor(); this.onFloor = null; }
    }
}
