import * as THREE from 'three';
import { intoTurn } from './views.js';

const STREAKS = 70;

/** 부드럽게 이어지는 잡음. 프레임마다 튀는 난수와 달리 진동처럼 느껴진다. */
const wave = (t, seed) => Math.sin(t * 1.0 + seed) * 0.5 + Math.sin(t * 2.31 + seed * 1.7) * 0.3 + Math.sin(t * 4.13 + seed * 2.9) * 0.2;

/** 속도감: 고개 쏠림과 떨림을 계산하고, 옆을 스치는 공기 줄기를 그린다. */
export class SpeedFeel {
    constructor(scene) {
        this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.time = 0;
        this.sway = { x: 0, y: 0, z: 0, yaw: 0, roll: 0, look: 0 };
        this.shake = { x: 0, y: 0, wheel: 0 }; // wheel: 핸들이 되받아치는 각도
        this.jolt = 0;
        this.lastSpeed = 0;
        this.impact = 0;
        this.points = Array.from({ length: STREAKS }, () => new THREE.Vector3(0, -1e5, 0));
        this.positions = new THREE.BufferAttribute(new Float32Array(STREAKS * 6), 3);
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', this.positions);
        this.lines = new THREE.LineSegments(geometry, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }));
        this.lines.frustumCulled = false;
        this.lines.visible = false;
        scene.add(this.lines);
    }

    reset() {
        Object.assign(this.sway, { x: 0, y: 0, z: 0, yaw: 0, roll: 0, look: 0 });
        this.lastSpeed = this.impact = this.jolt = 0;
        this.points.forEach(p => { p.y = -1e5; });
    }

    /** 변속의 충격. 단이 오르면 몸이 밀렸다 돌아온다 */
    shift(up) { this.jolt = up ? 1 : -0.7; }

    /** 시뮬레이션 한 스텝. look: 앞으로 꺾일 쪽(라디안, 오른쪽이 +), speed: 0~3.6, steer: -1~1, rough: 연석·잔디의 거칠기 0~1, knock: 벽에 받혀 몸이 쏠리는 쪽(오른쪽이 +) */
    step(dt, { speed, steer, rough, boost, hit, tow = 0, knock = 0, look = 0 }) {
        const s = this.sway, ratio = Math.min(1, Math.abs(speed) / 3.3);
        const g = (speed - this.lastSpeed) / dt / 1.2; // 대략 -1(급제동) ~ 0.6(가속)
        this.lastSpeed = speed;
        this.impact = Math.max(this.impact * 0.88, Math.min(1, hit * 2));
        this.jolt *= 0.84;
        if (this.calm) return;
        this.time += dt;
        const ease = (key, to, rate) => { s[key] += (to - s[key]) * rate; };
        const brake = Math.max(-1, Math.min(0.6, g));
        ease('z', -brake * 0.09, 0.1);           // 제동하면 앞으로 쏠린다
        ease('y', Math.min(0, brake) * 0.022, 0.12);
        ease('x', -steer * ratio * 0.035, 0.08); // 코너 바깥으로
        ease('yaw', steer * (0.35 + 0.65 * ratio) * 0.075, 0.045); // 시선은 코너 안쪽으로
        ease('roll', steer * ratio * 0.035, 0.07);
        const inside = look * intoTurn(steer, look) * Math.min(1, ratio * 2.2);
        ease('look', inside, Math.abs(inside) < Math.abs(s.look) ? 0.14 : 0.05); // 핸들을 꺾는 쪽의 코너 안을 들여다보고, 풀면 바로 앞을 본다
        s.z -= this.jolt * 0.0045 * ratio;
        s.x += knock * 0.11;
        s.roll += knock * 0.05;
        const strength = 0.004 * ratio ** 3 + (boost ? 0.0035 : 0) + 0.004 * tow + 0.024 * rough * Math.min(1, ratio * 2.5) + 0.05 * this.impact;
        const t = this.time * (rough > 0 ? 95 : 62);
        this.shake.x = wave(t, 1.3) * strength;
        this.shake.y = wave(t, 7.7) * strength * 1.4 - this.jolt * 0.003 * ratio;
        this.shake.wheel = wave(t * 0.6, 3.1) * (0.05 * rough * Math.min(1, ratio * 2.5) + 0.006 * ratio ** 2 + 0.16 * this.impact);
    }

    /** 화면 한 장. speed: 단위/초, blurred: 배경이 실제로 흐르게 그려지는 화면. 그때는 앞차 뒤의 바람만 줄기로 보인다 */
    render(dt, camera, heading, speed, tow = 0, blurred = false) {
        const amount = this.calm ? 0 : (blurred ? Math.min(1, tow * 1.5) : 1) * Math.max(0, Math.min(1, (speed - 125) / 75));
        this.lines.visible = amount > 0.01;
        if (!this.lines.visible) return;
        this.lines.material.opacity = (0.17 + 0.1 * tow) * amount;
        const fx = Math.sin(heading), fz = Math.cos(heading), length = speed * (0.035 + 0.03 * tow), a = this.positions.array;
        this.points.forEach((p, i) => {
            const dx = p.x - camera.position.x, dz = p.z - camera.position.z;
            const ahead = dx * fx + dz * fz;
            if (ahead < -4 || ahead > 90 || p.y < camera.position.y - 60) {
                // 화면 가운데는 비우고 가장자리로만 지나가게 한다.
                const side = (Math.random() < 0.5 ? -1 : 1) * (4 - 1.6 * tow + Math.random() * (13 - 8 * tow)), up = -1.5 + Math.random() * 3.6, far = p.y < -9e4 ? Math.random() * 85 : 55 + Math.random() * 34;
                p.set(camera.position.x + fx * far - fz * side, camera.position.y + up, camera.position.z + fz * far + fx * side);
            }
            a.set([p.x, p.y, p.z, p.x + fx * length, p.y, p.z + fz * length], i * 6);
        });
        this.positions.needsUpdate = true;
    }
}
