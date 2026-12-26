import * as THREE from 'three';
import { fly, parked, station } from './flight.js';
import { Pile, paint } from './pile.js';
import { NIGHT } from './track-look.js';

const _view = new THREE.Vector4(); // 지금 그리는 화면의 크기

// 경주를 따라다니는 중계 헬리콥터. 두 서킷에서 함께 쓴다.
const RED = [0.55, 0.025, 0.03], WHITE = [0.78, 0.79, 0.8], GLASS = [0.012, 0.016, 0.022], DARK = [0.045, 0.048, 0.055];

/** 앞(+z)으로 이어지는 단면들 [z, 가운데 높이, 반폭, 반높이]을 둥글게 잇는다. tint(각도 0~1 위, k번째 칸) → 색 */
function loft(pile, rings, tint, sides = 14) {
    for (let k = 0; k < rings.length - 1; k++) for (let j = 0; j < sides; j++) {
        const at = (r, q) => { const [z, y, w, h] = rings[r], a = q / sides * Math.PI * 2; return [Math.cos(a) * w, y + Math.sin(a) * h, z]; };
        const shade = tint(Math.sin((j + 0.5) / sides * Math.PI * 2), k), corner = (r, q) => pile.point(...at(r, q), 0, 0, shade);
        pile.quad(corner(k, j), corner(k, j + 1), corner(k + 1, j), corner(k + 1, j + 1));
    }
}

/** 같은 자리에 겹친 점들의 법선을 고르게 해서 곡면을 매끈하게 한다 */
function smooth(mesh) {
    const { position, normal } = mesh.geometry.attributes, sums = new Map(), key = i => [position.getX(i), position.getY(i), position.getZ(i)].map(v => Math.round(v * 100)).join();
    for (let i = 0; i < position.count; i++) { const k = key(i), n = sums.get(k) || sums.set(k, new THREE.Vector3()).get(k); n.x += normal.getX(i); n.y += normal.getY(i); n.z += normal.getZ(i); }
    for (const n of sums.values()) n.normalize();
    for (let i = 0; i < position.count; i++) { const n = sums.get(key(i)); normal.setXYZ(i, n.x, n.y, n.z); }
    return mesh;
}

function buildBody() {
    const skin = new Pile(), hull = new Pile(), glass = new Pile();
    // 동체 뒤쪽은 흰색에 빨간 띠, 앞은 통유리
    loft(skin, [[-5.2, 0.9, 0.3, 0.36], [-4, 0.8, 0.8, 0.8], [-2.5, 0.35, 1.5, 1.45], [-0.8, 0.1, 1.85, 1.8], [1.4, 0, 1.85, 1.75]], up => up > 0.55 ? RED : up > -0.45 ? WHITE : RED);
    loft(skin, [[1.4, 0, 1.85, 1.75], [2.9, -0.35, 1.68, 1.35], [4.1, -0.72, 1.12, 0.82], [4.75, -0.85, 0.3, 0.3]], up => up < -0.3 ? RED : WHITE);
    loft(glass, [[1.35, 0.02, 1.88, 1.78], [2.92, -0.32, 1.71, 1.38], [4.13, -0.69, 1.15, 0.85]], () => GLASS);
    glass.i = glass.i.filter((_, i) => Math.floor(i / 6) % 14 < 8 || Math.floor(i / 6) % 14 > 12);          // 아래쪽은 동체가 보이게 비운다
    loft(skin, [[-13.4, 1.55, 0.2, 0.24], [-9, 1.25, 0.36, 0.42], [-4.6, 0.9, 0.62, 0.68]], (up, k) => k === 0 ? RED : WHITE, 8);
    for (const a of [-1.88, 1.88]) hull.box(a, -0.2, -1.1, 0.05, 1.15, 1.9, 0, GLASS);                     // 옆 창
    hull.box(0, 1.6, -1.1, 1.5, 0.75, 3.6, 0, RED); hull.box(0, 2.3, -0.7, 0.34, 0.95, 0.34, 0, DARK);       // 엔진 덮개와 축
    hull.box(0, 1.2, -13.1, 0.13, 2.9, 1.3, 0, RED); hull.box(0, 1.3, -11.4, 3.6, 0.12, 0.8, 0, WHITE);     // 꼬리 날개
    for (const a of [-1.55, 1.55]) {                                                                        // 스키드
        hull.rod([a, -2.75, -3.1], [a, -2.75, 3.1], 0.09, DARK); hull.rod([a, -2.75, 3.1], [a, -2.35, 3.8], 0.09, DARK);
        for (const e of [-1.7, 1.6]) hull.rod([a, -2.75, e], [a * 0.55, -1.4, e], 0.07, DARK);
    }
    loft(skin, [[3.0, -2.15, 0.1, 0.1], [3.2, -2.15, 0.52, 0.52], [3.7, -2.15, 0.62, 0.62], [4.2, -2.15, 0.46, 0.46], [4.35, -2.15, 0.1, 0.1]], (_, k) => k > 1 ? GLASS : DARK, 10); // 카메라 공
    hull.box(0, -1.9, 3.6, 0.2, 0.7, 0.2, 0, DARK);
    const coat = paint('chopper', { vertexColors: true, roughness: 0.38, metalness: 0.1, side: THREE.DoubleSide });
    return [smooth(skin.mesh(coat)), hull.mesh(coat), smooth(glass.mesh(paint('chopperglass', { vertexColors: true, roughness: 0.08, metalness: 0.4, side: THREE.DoubleSide })))];
}

/** 도는 날개: 흐릿한 원반 위에 날 자국이 옅게 남는다 */
function buildRotor(radius, blades) {
    const spin = { value: 0 };
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius, 40), new THREE.ShaderMaterial({
        uniforms: { uSpin: spin, uNight: NIGHT }, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        vertexShader: 'varying vec2 vAt; void main() { vAt = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `uniform float uSpin, uNight; varying vec2 vAt; void main() {
            float r = length(vAt), a = fract((atan(vAt.y, vAt.x) / 6.28318 + uSpin) * ${blades.toFixed(1)}), blade = smoothstep(0.2, 0.0, min(a, 1.0 - a)), rim = smoothstep(0.86, 0.95, r) * smoothstep(1.0, 0.97, r);
            gl_FragColor = vec4(mix(vec3(0.06), vec3(0.5, 0.42, 0.12), rim) * (1.0 - 0.8 * uNight), smoothstep(1.0, 0.97, r) * (0.1 + 0.42 * blade));
        }`,
    }));
    disc.renderOrder = 2;
    return { disc, spin };
}

export class Helicopter {
    constructor() {
        this.group = new THREE.Group(); this.craft = null;
        this.main = buildRotor(7.4, 4); this.main.disc.rotation.x = -Math.PI / 2; this.main.disc.position.set(0, 3.15, -0.7);
        this.tail = buildRotor(1.35, 3); this.tail.disc.rotation.y = Math.PI / 2; this.tail.disc.position.set(0.3, 2.3, -13.2);
        this.group.add(...buildBody(), this.main.disc, this.tail.disc);
        // 항법등: 왼쪽 빨강, 오른쪽 초록, 꼬리의 흰 불, 배 밑에서 번쩍이는 불
        const at = [[1.95, -0.3, 0], [-1.95, -0.3, 0], [0, 2.9, -13.9], [0, -2, -1.4]], tint = [[1, 0.06, 0.04], [0.05, 1, 0.25], [1, 1, 1], [1, 0.12, 0.08]];
        const lights = new THREE.BufferGeometry();
        lights.setAttribute('position', new THREE.Float32BufferAttribute(at.flat(), 3)); lights.setAttribute('aTint', new THREE.Float32BufferAttribute(tint.flat(), 3)); lights.setAttribute('aBlink', new THREE.Float32BufferAttribute([0, 0, 1.3, 1], 1));
        this.lamps = new THREE.Points(lights, new THREE.ShaderMaterial({
            uniforms: { uTime: { value: 0 }, uNight: NIGHT, uSize: { value: 800 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
            vertexShader: `attribute vec3 aTint; attribute float aBlink; uniform float uTime, uNight, uSize; varying vec3 vTint; void main() {
                float on = aBlink > 0.0 ? step(fract(uTime * aBlink), 0.12) * 1.8 : 0.8; vTint = aTint * on * mix(0.5, 1.0, uNight);
                vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_PointSize = clamp(uSize * 4.5 / -p.z, 3.0, 60.0); }`,
            fragmentShader: 'varying vec3 vTint; void main() { float d = 1.0 - min(1.0, length(gl_PointCoord - 0.5) * 2.0); gl_FragColor = vec4(vTint * (d * d * d + step(0.8, d)), 1.0); }',
        }));
        this.lamps.onBeforeRender = renderer => { this.lamps.material.uniforms.uSize.value = renderer.getCurrentViewport(_view).w; };
        this.group.add(this.lamps);
        this.group.rotation.order = 'YXZ'; this.group.traverse(m => { m.userData.decor = true; m.castShadow = false; });
    }

    /** target: 코스 위에서 따라갈 곳 { x, y, z, heading } */
    update(dt, time, target) {
        const goal = station(target, time);
        // 새 경주나 다른 서킷으로 건너뛰었으면 그 자리에서 다시 시작한다
        if (!this.craft || Math.hypot(this.craft.x - goal.x, this.craft.z - goal.z) > 900) this.craft = parked(goal);
        if (dt > 0) fly(this.craft, goal, target, Math.min(dt, 0.1));
        const { x, y, z, heading, pitch, roll } = this.craft;
        this.group.position.set(x, y, z); this.group.rotation.set(pitch, heading, roll);
        this.main.spin.value = time * 5.3 % 1; this.tail.spin.value = time * 8.7 % 1; this.lamps.material.uniforms.uTime.value = time % 1000;
    }
}
