import * as THREE from 'three';

const POINTS = 76, SPACING = 4, HALF_WIDTH = 0.95, NEAR = 9;
const GO = [0.06, 0.85, 0.42], EASE = [1, 0.62, 0.05], STOP = [1, 0.07, 0.04];
const clamp = v => Math.max(0, Math.min(1, v));

/** 앞을 가리키는 화살 무늬. 가장자리와 양 끝은 부드럽게 사라지고, 줄여야 할 곳일수록 또렷하다 */
const look = () => new THREE.ShaderMaterial({
    uniforms: { uNear: { value: 0 } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: `attribute vec4 tint; attribute vec2 spot; varying vec4 vTint; varying vec2 vSpot;
        void main() { vTint = tint; vSpot = spot; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float uNear; varying vec4 vTint; varying vec2 vSpot;
        void main() {
            float side = abs(vSpot.x), row = (vSpot.y + side * 1.5) / 4.0, soft = fwidth(row), at = abs(fract(row) - 0.5);
            float arrow = mix(1.0 - smoothstep(0.27 - soft, 0.27 + soft, at), 0.54, smoothstep(0.25, 0.8, soft)); // 멀리서는 무늬가 뭉개지기 전에 고른 띠로 바뀐다
            float far = vSpot.y - uNear, ends = smoothstep(0.0, 10.0, far) * (1.0 - smoothstep(170.0, 280.0, far));
            float edge = 1.0 - smoothstep(1.0 - max(0.12, fwidth(vSpot.x) * 1.5), 1.0, side);
            gl_FragColor = vec4(vTint.rgb, (0.24 + 0.76 * arrow) * edge * ends * vTint.a);
            #include <encodings_fragment>
        }`,
});

/** 노면에 그리는 주행 라인. 초록=가속, 노랑=곧 감속, 빨강=지금 브레이크 */
export class RacingLineGuide {
    constructor(scene, line) {
        this.line = line;
        this.enabled = true;
        this.geometry = new THREE.BufferGeometry();
        this.position = new THREE.BufferAttribute(new Float32Array(POINTS * 6), 3);
        this.tint = new THREE.BufferAttribute(new Float32Array(POINTS * 8), 4);
        const spot = new Float32Array(POINTS * 4), index = [];
        for (let i = 0; i < POINTS; i++) spot.set([-1, i * SPACING, 1, i * SPACING], i * 4);
        for (let i = 0; i < POINTS - 1; i++) { const k = i * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
        this.geometry.setAttribute('position', this.position);
        this.geometry.setAttribute('tint', this.tint);
        this.geometry.setAttribute('spot', new THREE.BufferAttribute(spot, 2));
        this.geometry.setIndex(index);
        this.mesh = new THREE.Mesh(this.geometry, look());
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
        const start = Math.floor((s + NEAR) / SPACING) * SPACING, points = this.position.array, tints = this.tint.array;
        this.mesh.material.uniforms.uNear.value = s + NEAR - start;
        for (let i = 0; i < POINTS; i++) {
            const at = start + i * SPACING, p = this.line.sample(at, 0, this.pose), rx = -Math.cos(p.heading) * HALF_WIDTH, rz = Math.sin(p.heading) * HALF_WIDTH, k = i * 6;
            points[k] = p.x - rx; points[k + 2] = p.z - rz; points[k + 3] = p.x + rx; points[k + 5] = p.z + rz; points[k + 1] = points[k + 4] = p.y + 0.1;
            // 색은 한 번에 바뀌지 않고 초록에서 노랑, 빨강으로 이어진다
            const over = speed - this.targetSpeed(at), warn = clamp(over / 5 + 0.5), stop = clamp((over - 9) / 6);
            for (let c = 0; c < 3; c++) { const v = GO[c] + (EASE[c] - GO[c]) * warn; tints[i * 8 + c] = tints[i * 8 + 4 + c] = v + (STOP[c] - v) * stop; }
            tints[i * 8 + 3] = tints[i * 8 + 7] = 0.74 + 0.1 * warn + 0.08 * stop;
        }
        this.position.needsUpdate = this.tint.needsUpdate = true;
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
