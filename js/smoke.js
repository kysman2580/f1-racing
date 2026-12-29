import * as THREE from 'three';
import { NIGHT } from './track-look.js';

/** 내 차의 자리와 켜짐(0·1). 카메라와 내 차 사이의 연기와 물보라는 옅게 그려 내 차가 늘 보인다 */
export const KEEP_CLEAR = { value: new THREE.Vector4() };

/** 타이어 연기와 흙먼지, 빗길의 물보라. 뭉게뭉게 갈라지는 덩이를 한 번에 모아 그린다. 미리 만든 자리를 돌려 쓰므로 달리는 동안 메모리가 늘지 않는다 */
export class Smoke {
    constructor(scene, count) {
        this.puffs = Array.from({ length: count }, () => ({ life: 0, fade: 1, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ground: 0, fall: 0, size: 1, grow: 1, strength: 0 }));
        this.next = 0;
        const card = new THREE.PlaneGeometry(2, 2), shape = new THREE.InstancedBufferGeometry(); shape.index = card.index; shape.setAttribute('position', card.attributes.position);
        const own = (name, size) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(count * size), size); a.setUsage(THREE.DynamicDrawUsage); shape.setAttribute(name, a); return a; };
        this.at = own('aAt', 4); this.look = own('aLook', 3); this.tint = own('aTint', 3); this.way = own('aWay', 2); this.lift = own('aLift', 1); // 자리와 크기, (남은 수명, 짙기, 무늬), 색, 달리는 쪽으로 늘어나는 길이
        this.mesh = new THREE.Mesh(shape, new THREE.ShaderMaterial({
            uniforms: { uNight: NIGHT, uMine: KEEP_CLEAR }, transparent: true, depthWrite: false,
            vertexShader: `attribute vec4 aAt; attribute vec3 aLook, aTint; attribute vec2 aWay; attribute float aLift; uniform vec4 uMine; varying vec2 vUv2; varying vec3 vLook, vTint; varying float vUp;
                void main() {
                    vec4 v = viewMatrix * vec4(aAt.xyz, 1.0); float far = -v.z; vUv2 = position.xy; vLook = aLook; vTint = aTint;
                    vUp = position.y * aAt.w + aAt.w * 0.55 + aLift; // 땅에서 얼마나 떠 있나. 덩이의 가운데는 크기의 0.55배 높이에 있다
                    vec3 mine = (viewMatrix * vec4(uMine.xyz, 1.0)).xyz; float apart = length(v.xy / max(far, 1.0) - mine.xy / max(-mine.z, 1.0));
                    vLook.y *= 1.0 - 0.9 * uMine.w * (1.0 - smoothstep(6.0, 16.0, far + mine.z)) * (1.0 - smoothstep(0.12, 0.5, apart));
                    vLook.y *= smoothstep(1.2, 7.0, far); v.xy += position.xy * aAt.w;
                    // 빠른 차의 연기는 낱낱의 덩이가 아니라 이어진 띠다. 보이는 쪽에 맞춰 가로나 세로로 늘인다
                    vec3 along = (viewMatrix * vec4(aWay.x, 0.0, aWay.y, 0.0)).xyz; float side = along.x / max(length(along), 0.001); v.xyz += along * (position.x * side + position.y * (1.0 - abs(side))); vUp += length(along) * (1.0 - abs(side)) * 0.35;
                    gl_Position = projectionMatrix * v;
                }`,
            fragmentShader: `varying vec2 vUv2; varying vec3 vLook, vTint; varying float vUp; uniform float uNight;
                float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
                float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
                void main() {
                    float r = length(vUv2); if (r > 1.0) discard;
                    float age = 1.0 - vLook.x; vec2 p = vUv2 * (1.5 - 0.35 * age) + vLook.z * 37.0;
                    float billow = noise(p * 1.7) * 0.55 + noise(p * 3.9 + 5.0) * 0.3 + noise(p * 8.3) * 0.15;
                    float body = smoothstep(0.18 + 0.3 * age, 0.95, (1.0 - r * r) * (0.45 + billow));
                    float a = body * vLook.y * smoothstep(0.0, 0.3, vLook.x) * smoothstep(0.0, 0.45, vUp); if (a < 0.004) discard; // 노면과 만나는 곳이 칼로 자른 듯 보이지 않게
                    float light = 0.8 + 0.22 * vUv2.y + 0.4 * (billow - 0.5);
                    gl_FragColor = vec4(vTint * light * mix(1.0, 0.95, uNight), a);
                }`,
        }));
        this.mesh.name = 'tyre smoke'; this.mesh.frustumCulled = this.mesh.visible = false; this.mesh.renderOrder = 7; // 등불과 신호등(6)까지 그린 뒤에 덮는다
        scene.add(this.mesh);
    }

    /** ground: 땅 높이. up·fall: 솟는 속도와 가라앉는 정도. vx·vz: 처음 떠밀리는 속도, seconds: 사는 시간, strength: 짙기 0~1, stretch: 달리는 쪽으로 늘일 길이 */
    puff(x, ground, z, hex, { vx = 0, vz = 0, size = 0.7, grow = 2.6, seconds = 0.9, up = 0.25, fall = 0, strength = 0.42, stretch = 0 } = {}) {
        const i = this.next, p = this.puffs[i], r = () => Math.random() - 0.5; this.next = (i + 1) % this.puffs.length;
        p.life = 1; p.fade = 1 / (seconds * (0.75 + Math.random() * 0.5)); p.x = x + r() * 0.5; p.y = p.ground = ground; p.z = z + r() * 0.5;
        p.vx = vx + r() * 1.6; p.vy = up * (0.6 + Math.random() * 0.8) + Math.random() * 0.7; p.fall = fall; p.vz = vz + r() * 1.6; p.size = size * (0.8 + Math.random() * 0.5); p.grow = grow * (0.7 + Math.random() * 0.6); p.strength = strength;
        _tint.setHex(hex); this.tint.setXYZ(i, _tint.r, _tint.g, _tint.b); this.tint.needsUpdate = true;
        const fast = Math.hypot(vx, vz) || 1; this.way.setXY(i, vx / fast * stretch, vz / fast * stretch); this.way.needsUpdate = true;
        this.look.setZ(i, Math.random());
    }

    render(dt) {
        let alive = false; const drag = Math.exp(-1.9 * dt);
        this.puffs.forEach((p, i) => {
            if (p.life <= 0) return;
            p.life = Math.max(0, p.life - dt * p.fade); alive = alive || p.life > 0;
            p.vx *= drag; p.vz *= drag; if (p.fall) p.vy = p.vy * drag - p.fall * dt; p.x += p.vx * dt; p.y = Math.max(p.y + p.vy * dt, p.ground); p.z += p.vz * dt; p.size += p.grow * dt * (0.35 + 0.65 * p.life);
            this.at.setXYZW(i, p.x, p.y + p.size * 0.55, p.z, p.life > 0 ? p.size : 0); this.lift.setX(i, p.y - p.ground); this.look.setX(i, p.life); this.look.setY(i, p.strength);
        });
        this.mesh.visible = alive; if (alive) this.at.needsUpdate = this.lift.needsUpdate = this.look.needsUpdate = true;
    }

    clear() { this.puffs.forEach((p, i) => { p.life = 0; this.at.setW(i, 0); }); this.at.needsUpdate = true; this.mesh.visible = false; }
}
const _tint = new THREE.Color();
