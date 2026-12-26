import * as THREE from 'three';
import { NIGHT, WET } from './track-look.js';

const _view = new THREE.Vector4(); // 지금 그리는 화면의 크기

// 결승 축하: 체커기, 밤하늘의 불꽃, 색종이. 그리고 관중석에서 흔드는 깃발. 움직임은 모두 셰이더에서 계산한다.

const BURSTS = 7;
const PAIRS = [['#d3202a', '#f4f4f0'], ['#1b4fae', '#f4f4f0'], ['#f0b400', '#15171b'], ['#17803f', '#f4f4f0'], ['#e8641b', '#15171b'], ['#f4f4f0', '#c4161e']];
const randomFrom = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

const FOG = () => ({ fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 2 } });

/** 깃대에 묶여 펄럭이는 천들. flags: [{ at: [x, y, z], size, pair 또는 'chequered' }]. 늘 카메라 쪽을 향한다 */
export class Flags {
    constructor(flags) {
        const cloth = new THREE.PlaneGeometry(1, 0.64, 10, 4).translate(0.5, 0.68, 0), geometry = new THREE.InstancedBufferGeometry(), random = randomFrom(91);
        geometry.index = cloth.index; geometry.attributes.position = cloth.attributes.position; geometry.attributes.uv = cloth.attributes.uv;
        const colour = (f, k) => f.pair === 'chequered' ? [0, 0, 0] : new THREE.Color(f.pair[k]).convertSRGBToLinear().toArray();
        const put = (name, list, n) => geometry.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(list.flat()), n));
        put('aAt', flags.map(f => [...f.at, f.size]), 4);
        put('aOne', flags.map(f => [...colour(f, 0), random()]), 4);
        put('aTwo', flags.map(f => [...colour(f, 1), f.pair === 'chequered' ? 1 : 0]), 4);
        geometry.instanceCount = flags.length;
        this.uniforms = { uTime: { value: 0 }, uNight: NIGHT, uWet: WET, ...FOG() };
        this.mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
            uniforms: this.uniforms, side: THREE.DoubleSide,
            vertexShader: `attribute vec4 aAt, aOne, aTwo; uniform float uTime; varying vec2 vUv; varying vec3 vOne, vTwo; varying float vShade, vCheck, vFar;
                void main() {
                    vUv = uv; vOne = aOne.rgb; vTwo = aTwo.rgb; vCheck = aTwo.a;
                    vec3 toEye = cameraPosition - aAt.xyz; vFar = length(toEye);
                    vec2 side = normalize(vec2(toEye.z, -toEye.x)), front = normalize(toEye.xz);
                    // 손으로 좌우로 크게 흔들고, 천은 끝으로 갈수록 물결친다
                    float pace = 2.2 + aOne.a * 1.8, swing = sin(uTime * pace + aOne.a * 40.0) * 0.55, wave = position.x * 6.0 - uTime * 9.0 + aOne.a * 30.0;
                    float bend = sin(wave) * 0.13 * position.x;
                    vec2 p = vec2(position.x, position.y + sin(wave * 0.8) * 0.05 * position.x - position.x * position.x * 0.12);
                    p = vec2(p.x * cos(swing) - p.y * sin(swing), p.x * sin(swing) + p.y * cos(swing)) * aAt.w;
                    vShade = 0.82 + cos(wave) * 0.26 * position.x;
                    vec3 w = aAt.xyz + vec3(side.x, 0.0, side.y) * p.x + vec3(0.0, p.y, 0.0) + vec3(front.x, 0.0, front.y) * bend * aAt.w;
                    gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
                }`,
            fragmentShader: `varying vec2 vUv; varying vec3 vOne, vTwo; varying float vShade, vCheck, vFar; uniform vec3 fogColor; uniform float fogNear, fogFar, uNight, uWet;
                void main() {
                    vec3 check = mix(vec3(0.02), vec3(0.85), mod(floor(vUv.x * 8.0) + floor(vUv.y * 5.0), 2.0));
                    vec3 colour = mix(vUv.y > 0.34 && vUv.y < 0.66 ? vTwo : vOne, check, vCheck) * vShade * mix(mix(0.95, 0.6, uWet), mix(0.3, 0.6, vCheck), uNight);
                    gl_FragColor = vec4(colour, 1.0);
                    #include <encodings_fragment>
                    gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, vFar));
                }`,
        }));
        this.mesh.frustumCulled = false; this.mesh.userData.decor = true;
    }
    update(time, fog) { const u = this.uniforms; u.uTime.value = time % 3600; u.fogColor.value.copy(fog.color); u.fogNear.value = fog.near; u.fogFar.value = fog.far; }
}

/** 관중석의 자리에서 드문드문 골라 깃발을 들게 한다 */
export function crowdFlags(crowd, most) {
    const { seats } = crowd, step = Math.max(1, Math.floor(seats.length / most)), random = randomFrom(57), flags = [];
    for (let i = 0; i < seats.length && flags.length < most; i += step) flags.push({ at: [seats[i][0], seats[i][1] + 1.7, seats[i][2]], size: 1.9 + random() * 1.3, pair: PAIRS[random() * PAIRS.length | 0] });
    return new Flags(flags);
}

export class Party {
    constructor(lite) {
        this.group = new THREE.Group();
        const random = randomFrom(19), sparks = lite ? 90 : 190, count = BURSTS * sparks, dir = new Float32Array(count * 4);
        for (let i = 0; i < count; i++) {
            const y = random() * 2 - 1, a = random() * Math.PI * 2, r = Math.sqrt(1 - y * y), speed = 0.82 + random() * 0.18;
            dir.set([Math.cos(a) * r * speed, y * speed, Math.sin(a) * r * speed, i % BURSTS], i * 4);
        }
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3)); g.setAttribute('aDir', new THREE.BufferAttribute(dir, 4));
        this.sky = { uTime: { value: 0 }, uScale: { value: 500 }, uAt: { value: Array.from({ length: BURSTS }, () => new THREE.Vector4(0, 0, 0, -99)) }, uColour: { value: Array.from({ length: BURSTS }, () => new THREE.Vector3(1, 1, 1)) } };
        this.fireworks = new THREE.Points(g, new THREE.ShaderMaterial({
            uniforms: this.sky, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
            vertexShader: `attribute vec4 aDir; uniform float uTime, uScale; uniform vec4 uAt[${BURSTS}]; uniform vec3 uColour[${BURSTS}]; varying vec3 vColour;
                void main() {
                    int k = int(aDir.w + 0.5); vec4 at = uAt[k]; float age = uTime - at.w, life = clamp(age / 2.6, 0.0, 1.0);
                    vec3 p = at.xyz + aDir.xyz * 46.0 * (1.0 - exp(-2.4 * max(age, 0.0))) - vec3(0.0, 4.0 * age * age, 0.0);
                    vec4 v = viewMatrix * vec4(p, 1.0);
                    gl_Position = age < 0.0 || life >= 1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * v;
                    float twinkle = 0.65 + 0.35 * sin(uTime * 30.0 + aDir.x * 90.0);
                    vColour = mix(vec3(1.0, 0.95, 0.85), uColour[k], smoothstep(0.0, 0.18, life)) * pow(1.0 - life, 1.4) * mix(1.0, twinkle, life) * 1.5;
                    gl_PointSize = clamp(1.7 * uScale / max(1.0, -v.z), 1.5, 16.0);
                }`,
            fragmentShader: 'varying vec3 vColour; void main() { float r = length(gl_PointCoord * 2.0 - 1.0); gl_FragColor = vec4(vColour * exp(-r * r * 4.0), 1.0); }',
        }));
        // 색종이: 양쪽 통에서 솟아 팔랑거리며 떨어진다
        const n = lite ? 260 : 700, quad = new THREE.PlaneGeometry(0.2, 0.3), paper = new THREE.InstancedBufferGeometry(), fly = new Float32Array(n * 4), look = new Float32Array(n * 4);
        paper.index = quad.index; paper.attributes.position = quad.attributes.position; paper.instanceCount = n;
        for (let i = 0; i < n; i++) {
            fly.set([(i % 2 ? 1 : -1) * (6 + random() * 3), random(), random(), random()], i * 4);
            look.set([...new THREE.Color(['#e02530', '#f3c013', '#2f6fe0', '#27a45c', '#f2f2ee', '#e0761e'][i % 6]).convertSRGBToLinear().toArray(), random()], i * 4);
        }
        paper.setAttribute('aFly', new THREE.InstancedBufferAttribute(fly, 4)); paper.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 4));
        this.air = { uAge: { value: -1 }, uAt: { value: new THREE.Vector3() }, uSide: { value: new THREE.Vector2(1, 0) }, uAlong: { value: new THREE.Vector2() }, uNight: NIGHT };
        this.confetti = new THREE.Mesh(paper, new THREE.ShaderMaterial({
            uniforms: this.air, side: THREE.DoubleSide,
            vertexShader: `attribute vec4 aFly, aLook; uniform float uAge; uniform vec3 uAt; uniform vec2 uSide, uAlong; varying vec3 vColour;
                void main() {
                    float t = max(0.0, uAge - aLook.a * 0.7), drag = 1.0 - exp(-1.7 * t), up = (7.0 + aFly.y * 11.0) * drag;
                    float fall = max(0.0, t - 0.6); fall = fall * (1.1 + aFly.z * 0.9);
                    vec2 way = uSide * (aFly.x - sign(aFly.x) * drag * (2.0 + aFly.z * 7.0) + sin(t * 2.0 + aFly.w * 30.0) * 0.5) + uAlong * ((aFly.w - 0.5) * 26.0 * drag);
                    float a = t * (4.0 + aFly.z * 7.0) + aFly.w * 20.0, b = t * (3.0 + aFly.y * 5.0);
                    vec3 p = vec3(position.x * cos(a), position.y * cos(b) , position.x * sin(a) + position.y * sin(b));
                    vColour = aLook.rgb * (0.55 + 0.5 * abs(cos(a)));
                    vec3 w = uAt + vec3(way.x, up - fall, way.y) + p;
                    gl_Position = t <= 0.0 || w.y < uAt.y - 0.6 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
                }`,
            fragmentShader: `varying vec3 vColour; uniform float uNight; void main() { gl_FragColor = vec4(vColour * mix(1.0, 0.7, uNight), 1.0);
                #include <encodings_fragment>
                }`,
        }));
        for (const m of [this.fireworks, this.confetti]) { m.frustumCulled = false; m.visible = false; this.group.add(m); }
        this.fireworks.onBeforeRender = (r, s, c) => { this.sky.uScale.value = r.getCurrentViewport(_view).w / (2 * Math.tan(c.fov * Math.PI / 360)); };
        this.left = 0; this.next = 0; this.shot = 0;
    }

    /** p: { x, y, z, heading }. 불꽃은 p의 뒤쪽 하늘에서 seconds초 동안 */
    launch(p, seconds) { this.spot = p; this.left = seconds; this.next = 0; this.fireworks.visible = true; }
    throwPaper(p) {
        const s = Math.sin(p.heading), c = Math.cos(p.heading);
        this.air.uAt.value.set(p.x, p.y, p.z); this.air.uSide.value.set(-c, s); this.air.uAlong.value.set(s, c); this.air.uAge.value = 0;
        this.confetti.visible = true;
    }
    stop() { this.left = 0; this.fireworks.visible = this.confetti.visible = false; }

    update(dt, time) {
        if (this.confetti.visible && (this.air.uAge.value += dt) > 14) this.confetti.visible = false;
        if (!this.fireworks.visible) return;
        this.sky.uTime.value = time % 3600;
        this.left -= dt; this.next -= dt;
        if (this.left > 0 && this.next <= 0) {
            this.next = 0.28 + Math.random() * 0.45;
            const k = this.shot++ % BURSTS, { x, y, z, heading } = this.spot, a = heading + Math.PI + (Math.random() - 0.5) * 1.1, far = 110 + Math.random() * 120;
            this.sky.uAt.value[k].set(x + Math.sin(a) * far, y + 62 + Math.random() * 46, z + Math.cos(a) * far, this.sky.uTime.value);
            this.sky.uColour.value[k].set(...new THREE.Color().setHSL(Math.random(), 0.9, 0.55).toArray());
        }
        if (this.left < -3) this.fireworks.visible = false;
    }
}
