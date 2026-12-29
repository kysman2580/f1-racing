import * as THREE from 'three';
import { LAMP_COUNT, LIGHTS, NIGHT, WET } from './track-look.js';

const CLEAR = { fog: 0xb3bfcc, near: 500, far: 4000, sun: 1.35, sunColor: 0xfff0d6, sky: 0xa9c8ea, ground: 0x5c5a45, ambient: 0.85, exposure: 1.1 };
const STORM = { fog: 0x8b959c, near: 25, far: 1050, sun: 0.16, sunColor: 0xdde6ee, sky: 0xa9b4bd, ground: 0x4c5054, ambient: 0.92, exposure: 1.0 };
const DARK = { fog: 0x474e55, near: 0, far: 560, sun: 0.85, sunColor: 0xeef4ff, sky: 0x7c8894, ground: 0x34373b, ambient: 0.62, exposure: 1.06 };
/** 비 없이 맑은 밤 */
const MOON = { fog: 0x0e1826, near: 260, far: 5200, sun: 0.85, sunColor: 0xf3f0e6, sky: 0x7288ad, ground: 0x3a342c, ambient: 0.42, exposure: 1.15 };
const LAMP_GAP = 62, LAMP_HEIGHT = 17;
const FALL = 46;          // 빗방울이 떨어지는 속도 (단위/초)
const BOX = [46, 26, 46]; // 카메라를 둘러싼, 비를 그리는 상자

const NOISE = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float cloud(vec2 p) { return noise(p) * 0.5 + noise(p * 2.1 + 7.0) * 0.28 + noise(p * 4.3 + 3.0) * 0.14 + noise(p * 9.0) * 0.08; }`;

/** 비: 흐린 하늘, 빗줄기, 물보라, 카메라에 맺힌 물방울. wet(0~1)이 바뀌면 전부 따라 바뀐다. */
export class Weather {
    constructor({ scene, sun, ambient, renderer, line, lite, tall = LAMP_HEIGHT }) {
        Object.assign(this, { scene, sun, ambient, renderer, line, tall, misty: !lite });
        this.wet = this.night = 0;
        this.lightDirection = null; // 밤에는 가까운 조명탑 쪽에서 빛이 온다
        this.time = 0;
        this.group = new THREE.Group();
        this.group.visible = false;
        scene.add(this.group);
        this.buildSky();
        this.buildRain(lite ? 420 : 1100);
        this.buildSpray(lite ? 190 : 640);
        this.buildLens(lite ? 26 : 44);
        this.buildLamps(tall);
    }

    /** 서킷을 바꿀 때 조명탑 한 벌을 챙겨 두거나(lampSet) 다시 꺼내 쓴다(useLamps) */
    get lampSet() { const { tall, lampGap, lamps, lampGroup, bank, glow, pole, haze } = this; return { tall, lampGap, lamps, lampGroup, bank, glow, pole, haze }; }
    useLamps(set) { this.lampGroup.visible = false; Object.assign(this, set); this.lampGroup.visible = this.night > 0.01; }

    /** 코스를 따라 양쪽에 번갈아 선 조명탑. tall: 높이 */
    buildLamps(tall = LAMP_HEIGHT) {
        if (this.lampGroup) this.lampGroup.visible = false;
        this.tall = tall;
        const { line } = this, count = Math.floor(line.length / LAMP_GAP), p = {};
        this.lampGap = line.length / count;
        this.lamps = Array.from({ length: count }, (_, i) => {
            const side = i % 2 ? 1 : -1;
            line.sample(i * this.lampGap, 0, p);
            const lateral = side * ((side > 0 ? p.right : p.left) + 13);
            line.sample(i * this.lampGap, lateral, p);
            return new THREE.Vector3(p.x, p.y + this.tall, p.z);
        });
        this.lampGroup = new THREE.Group();
        this.lampGroup.visible = false;
        this.group.add(this.lampGroup);
        const pole = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.1, 0.22, this.tall, 10), new THREE.MeshStandardMaterial({ color: 0x8a9299, roughness: 0.5, metalness: 0.35, emissive: 0x0d0f12 }), count);
        const place = new THREE.Matrix4();
        this.lamps.forEach((l, i) => pole.setMatrixAt(i, place.makeTranslation(l.x, l.y - this.tall / 2, l.z)));
        pole.frustumCulled = false;
        this.bank = new THREE.InstancedMesh(new THREE.BoxGeometry(3.4, 1.5, 0.5), pole.material, count); // 투광등을 단 틀. 코스를 바라본다
        this.bank.frustumCulled = false; this.lampGroup.add(this.bank);
        const geometry = new THREE.BufferGeometry().setFromPoints(this.lamps);
        const glow = new THREE.Points(geometry, new THREE.ShaderMaterial({
            uniforms: { uScale: { value: 500 } },
            vertexShader: 'uniform float uScale; varying float vFar; void main() { vec4 v = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * v; vFar = -v.z; gl_PointSize = clamp(9.0 * uScale / max(1.0, -v.z), 7.0, 260.0); }',
            // 네 개짜리 투광등과 비에 번진 빛무리
            fragmentShader: `varying float vFar; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p);
                vec2 q = abs(p) - vec2(0.085, 0.045); float bulbs = smoothstep(0.075, 0.035, length(q * vec2(1.0, 1.25)));
                float halo = pow(max(0.0, 1.0 - r), 3.2) * 0.75 + exp(-r * r * 60.0);
                gl_FragColor = vec4(vec3(0.93, 0.97, 1.0) * (bulbs + halo) * exp(-vFar * 0.0011), 1.0); }`,
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
        }));
        glow.frustumCulled = false;
        glow.renderOrder = 6;
        this.glow = glow; this.pole = pole;
        this.lampGroup.add(pole, glow);
        // 바닷가 습한 공기에 드러난 빛줄기. 행렬의 첫 칸에 비추는 방향을, 마지막 칸에 등의 자리를 담는다
        this.haze = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 1), HAZE, count); this.haze.frustumCulled = false; this.haze.renderOrder = 5; this.haze.visible = this.misty; this.lampGroup.add(this.haze); this.aimLamps();
    }

    /** 조명탑을 방호벽 너머로 옮긴다. clear(x, z, 쪽) → 놓을 자리 */
    moveLamps(clear) {
        const pole = this.pole, glow = this.glow, place = new THREE.Matrix4();
        this.lamps.forEach((l, i) => { const [x, y, z] = clear(l.x, l.z, i % 2 ? 1 : -1); l.set(x, y + this.tall, z); pole.setMatrixAt(i, place.makeTranslation(x, y + this.tall / 2, z)); glow.geometry.attributes.position.setXYZ(i, x, l.y, z); });
        pole.instanceMatrix.needsUpdate = glow.geometry.attributes.position.needsUpdate = true; this.aimLamps();
    }

    aimLamps() {
        const place = new THREE.Matrix4(), p = {};
        this.lamps.forEach((l, i) => { const h = this.line.sample(this.line.locate(l.x, l.z).s, 0, p).heading; this.bank.setMatrixAt(i, place.makeRotationY(h + Math.PI / 2).setPosition(l.x + (l.x - p.x) * 0.02, l.y - 0.75, l.z + (l.z - p.z) * 0.02)); });
        this.bank.instanceMatrix.needsUpdate = true;
        this.lamps.forEach((l, i) => { this.line.sample(this.line.locate(l.x, l.z).s, 0, p); this.haze.setMatrixAt(i, place.set((p.x - l.x) * 0.62, 0, 0, l.x, p.y - l.y, 1, 0, l.y, (p.z - l.z) * 0.62, 0, 1, l.z, 0, 0, 0, 1)); });
        this.haze.instanceMatrix.needsUpdate = true;
    }

    /** 조명탑이 노면에 만드는 밝은 자리 [x, 땅 높이, z, 반경, 색]. 코스 쪽으로 기울여 비춘다 */
    pools() {
        const p = {};
        return this.lamps.map((l, i) => { this.line.sample(this.line.locate(l.x, l.z).s, 0, p); return [l.x + (p.x - l.x) * 0.62, p.y, l.z + (p.z - l.z) * 0.62, this.tall * 1.15, i % 4 < 2 ? [2.5, 2.62, 2.85] : [2.8, 2.62, 2.32]]; });
    }

    /** s: 내 위치, red: 앞차들의 빨간 등 [{ x, y, z }] */
    lightUp(s, at, red) {
        if (this.night < 0.01) { this.lightDirection = null; return; }
        const n = this.lamps.length, first = Math.floor((s - 45) / this.lampGap), dir = _dir.set(0, 0.35, 0);
        let strongest = 0;
        for (let k = 0; k < LAMP_COUNT; k++) {
            const lamp = this.lamps[((first + k) % n + n) % n];
            LIGHTS.at.value[k].copy(lamp);
            LIGHTS.colour.value[k].setRGB(2.0, 2.15, 2.3);
            const d2 = (lamp.x - at.x) ** 2 + (lamp.z - at.z) ** 2, near = 1 / (1 + d2 * 0.0016);
            dir.addScaledVector(_to.subVectors(lamp, at).normalize(), near);
            strongest = Math.max(strongest, near);
        }
        for (let k = 0; k < 2; k++) {
            const r = red[k];
            LIGHTS.at.value[LAMP_COUNT + k].set(r ? r.x : 0, r ? r.y : -1e4, r ? r.z : 0);
            LIGHTS.colour.value[LAMP_COUNT + k].setRGB(r ? 2.6 : 0, r ? 0.12 : 0, r ? 0.08 : 0);
        }
        this.lightDirection = dir.normalize();
        this.sun.intensity = DARK.sun * (0.45 + 1.1 * strongest) * (1.5 - 0.5 * this.wet); // 맑은 밤의 경기장은 차와 노면이 또렷하게 보일 만큼 밝다
    }

    buildSky() {
        const material = new THREE.ShaderMaterial({
            uniforms: { uAmount: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 1 } },
            vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: `varying vec3 vDir; uniform float uAmount, uTime, uNight, uWet; ${NOISE}
                void main() {
                    vec3 d = normalize(vDir);
                    float up = max(d.y, 0.0);
                    vec2 p = d.xz / (up + 0.16);
                    float c = cloud(p * 0.9 + uTime * 0.012);
                    vec3 colour = mix(vec3(0.40, 0.44, 0.475), vec3(0.20, 0.225, 0.255), smoothstep(0.3, 0.75, c));
                    colour = mix(vec3(0.262, 0.305, 0.337), colour, smoothstep(0.0, 0.22, up)); // 지평선은 안개색과 잇는다
                    // 밤: 조명에 아래쪽만 희미하게 밝은 구름
                    vec3 dark = mix(vec3(0.063, 0.076, 0.09), mix(vec3(0.052, 0.061, 0.072), vec3(0.014, 0.018, 0.024), smoothstep(0.28, 0.72, c)), smoothstep(0.0, 0.42, up));
                    // 맑은 밤: 별과 달, 수평선의 도시 불빛, 엷은 구름
                    vec3 fair = mix(vec3(0.085, 0.080, 0.085), vec3(0.020, 0.034, 0.066), smoothstep(0.0, 0.16, up)); fair = mix(fair, vec3(0.005, 0.009, 0.022), smoothstep(0.1, 0.75, up));
                    // 도시 쪽 하늘은 불빛에 물들어 있다
                    fair += vec3(0.15, 0.092, 0.052) * exp(-up * 7.5) * (0.3 + 0.7 * smoothstep(0.35, -0.55, d.z)) + vec3(0.03, 0.022, 0.03) * exp(-up * 2.6) * smoothstep(0.5, 0.75, c);
                    vec3 q = d * 210.0, cell = floor(q); float spark = fract(sin(dot(cell, vec3(12.9898, 78.233, 37.719))) * 43758.5453);
                    float star = step(0.9965, spark) * smoothstep(0.55, 0.0, length(fract(q) - 0.5)) * (0.7 + 0.3 * sin(uTime * 3.0 + spark * 900.0));
                    vec3 moon = normalize(vec3(-0.45, 0.32, 0.83)); float close = dot(d, moon), veil = smoothstep(0.45, 0.8, c);
                    fair += vec3(0.75, 0.82, 1.0) * star * smoothstep(0.04, 0.2, up) * (1.0 - veil);
                    fair += vec3(0.95, 0.93, 0.86) * smoothstep(0.99972, 0.99980, close) * (0.75 + 0.25 * noise(d.xy * 90.0)) + vec3(0.10, 0.13, 0.19) * pow(max(close, 0.0), 60.0) + vec3(0.12, 0.14, 0.18) * pow(max(close, 0.0), 900.0);
                    fair = mix(fair, fair * 0.6 + vec3(0.026, 0.032, 0.045) * (0.6 + 3.0 * pow(max(close, 0.0), 14.0)), veil * smoothstep(0.02, 0.2, up) * 0.8);
                    colour = mix(colour, mix(fair, dark, uWet), uNight);
                    gl_FragColor = vec4(colour, uAmount);
                    #include <encodings_fragment>
                }`,
            transparent: true, depthWrite: false, side: THREE.BackSide,
        });
        this.dome = new THREE.Mesh(new THREE.SphereGeometry(40000, 24, 16), material);
        this.dome.renderOrder = -1;
        this.dome.frustumCulled = false;
        this.group.add(this.dome);
    }

    /** 흐린 하늘을 차와 금속에 비칠 환경맵으로 만든다. */
    /** 비와 밤의 환경맵을 미리 만들어 둔다. 날씨를 고르는 순간에 만들면 0.8초쯤 멈춘다. rest(): 다음 화면까지 쉰다 */
    async prepare(warmShaders, rest) {
        const { renderer } = this, { toneMapping, outputEncoding } = renderer, room = new THREE.WebGLRenderTarget(4, 4, { encoding: THREE.RGBEEncoding });
        const { compile } = renderer; renderer.compile = () => {}; // 만드는 순간에 셰이더를 기다리지 않게 하고, 아래에서 뒤로 준비한다
        const blur = this.pmrem ||= new THREE.PMREMGenerator(renderer); renderer.compile = compile;
        const eye = new THREE.PerspectiveCamera(), card = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur._blurMaterial);
        for (const night of [0, 1]) {
            if (this[night ? 'nightMap' : 'envMap']) continue;
            const scene = this.surroundings(night), blurring = new THREE.Scene(); blurring.add(card);
            renderer.toneMapping = THREE.NoToneMapping; renderer.outputEncoding = THREE.LinearEncoding; // PMREMGenerator가 그릴 때와 같은 조건. 셰이더는 부르는 즉시 걸리므로 바로 되돌린다
            const ready = [warmShaders(renderer, scene, eye, [scene], { target: room, hidden: true }), warmShaders(renderer, blurring, eye, [blurring], { target: room })];
            renderer.toneMapping = toneMapping; renderer.outputEncoding = outputEncoding;
            await Promise.all(ready); await rest();
            this.environment(night); await rest();
        }
        room.dispose();
    }
    surroundings(night) {
        const scene = new THREE.Scene(), material = this.dome.material.clone();
        material.uniforms.uAmount.value = 1;
        material.uniforms.uNight.value = night;
        // 멀리 둘러선 조명탑의 은은한 빛. 가까운 등은 지나가는 대로 따로 비춘다(js/floodlit.js). 여기를 밝게 하면 차에 붙어 움직이지 않는 얼룩이 된다
        if (night) for (let i = 0; i < 10; i++) {
            const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.7, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.53, 0.57) }));
            lamp.position.setFromSphericalCoords(40, 0.75 + (i % 3) * 0.2, i * 0.63);
            scene.add(lamp);
        }
        scene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), material));
        return scene;
    }

    environment(night) {
        const key = night ? 'nightMap' : 'envMap';
        if (!this[key]) this[key] = (this.pmrem ||= new THREE.PMREMGenerator(this.renderer)).fromScene(this.surroundings(night), 0, 0.1, 1000).texture; // 만드는 도구는 버리지 않는다. 버리면 셰이더도 함께 버려진다
        return this[key];
    }

    /** 빗줄기: 점마다 정해진 자리를 셰이더에서 떨어뜨리고, 카메라를 둘러싼 상자 안에서 되풀이한다. */
    buildRain(count) {
        const seed = new Float32Array(count * 6), end = new Float32Array(count * 2);
        for (let i = 0; i < count; i++) {
            const p = [Math.random() * BOX[0], Math.random() * BOX[1], Math.random() * BOX[2]];
            seed.set([...p, ...p], i * 6);
            end[i * 2 + 1] = 1;
        }
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(seed, 3));
        geometry.setAttribute('aEnd', new THREE.BufferAttribute(end, 1));
        this.rain = new THREE.LineSegments(geometry, new THREE.ShaderMaterial({
            uniforms: { uBox: { value: new THREE.Vector3(...BOX) }, uEye: { value: new THREE.Vector3() }, uDrop: { value: new THREE.Vector3() }, uStreak: { value: new THREE.Vector3() }, uAmount: { value: 0 } },
            vertexShader: `attribute float aEnd; uniform vec3 uBox, uEye, uDrop, uStreak; varying float vFade;
                void main() {
                    vec3 p = mod(position + uDrop - uEye, uBox) - uBox * 0.5;
                    vec3 edge = abs(p) / (uBox * 0.5);
                    vFade = (1.0 - smoothstep(0.7, 1.0, max(edge.x, max(edge.y, edge.z)))) * (1.0 - aEnd * 0.75) * smoothstep(1.0, 3.0, length(p));
                    gl_Position = projectionMatrix * viewMatrix * vec4(p + uEye + uStreak * aEnd, 1.0);
                }`,
            fragmentShader: 'varying float vFade; uniform float uAmount; void main() { gl_FragColor = vec4(0.80, 0.86, 0.92, vFade * uAmount * 0.34); }',
            transparent: true, depthWrite: false,
        }));
        this.rain.frustumCulled = false;
        this.rain.renderOrder = 5;
        this.rain.layers.set(1); // 거울에는 그리지 않는다
        this.group.add(this.rain);
        this.drop = new THREE.Vector3();
    }

    buildSpray(count) {
        this.puffs = Array.from({ length: count }, () => ({ life: 0, x: 0, y: -1e4, z: 0, vx: 0, vy: 0, vz: 0, size: 1, alpha: 0 }));
        this.nextPuff = 0;
        const geometry = new THREE.BufferGeometry();
        this.sprayAt = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
        this.sprayLook = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
        geometry.setAttribute('position', this.sprayAt);
        geometry.setAttribute('aLook', this.sprayLook);
        this.spray = new THREE.Points(geometry, new THREE.ShaderMaterial({
            uniforms: { uScale: { value: 500 }, uNight: NIGHT },
            vertexShader: `attribute vec3 aLook; uniform float uScale; varying float vAlpha, vRed;
                void main() {
                    vec4 v = modelViewMatrix * vec4(position, 1.0);
                    gl_Position = projectionMatrix * v;
                    gl_PointSize = min(420.0, aLook.x * uScale / max(0.5, -v.z));
                    vRed = aLook.z;
                    vAlpha = aLook.y * smoothstep(1.5, 9.0, -v.z); // 카메라를 덮는 것은 옅게
                }`,
            fragmentShader: `varying float vAlpha, vRed; uniform float uNight; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = vAlpha * pow(max(0.0, 1.0 - r), 1.4); if (a < 0.004) discard;
                vec3 c = mix(vec3(0.74, 0.79, 0.83), vec3(0.44, 0.475, 0.515), uNight); gl_FragColor = vec4(mix(c, vec3(0.95, 0.16, 0.13), vRed), a); }`,
            transparent: true, depthWrite: false,
        }));
        this.spray.frustumCulled = false;
        this.spray.renderOrder = 4;
        this.group.add(this.spray);
    }

    buildLens(count) {
        this.lensScene = new THREE.Scene();
        this.lensCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.drops = Array.from({ length: count }, () => ({ x: 0, y: 0, size: 0, life: 0 }));
        this.dropAt = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
        this.dropLook = new THREE.BufferAttribute(new Float32Array(count * 2), 2);
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', this.dropAt);
        geometry.setAttribute('aLook', this.dropLook);
        const points = new THREE.Points(geometry, new THREE.ShaderMaterial({
            vertexShader: 'attribute vec2 aLook; varying float vAlpha; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); gl_PointSize = aLook.x; vAlpha = aLook.y; }',
            // 물방울은 풍경을 뒤집어 비추므로 위가 어둡고 아래가 밝다.
            fragmentShader: `varying float vAlpha; void main() {
                vec2 p = gl_PointCoord * 2.0 - 1.0; float r = length(p); if (r > 1.0) discard;
                float edge = smoothstep(1.0, 0.72, r), rim = smoothstep(0.55, 0.95, r) * edge;
                vec3 c = mix(vec3(0.16, 0.18, 0.2), vec3(0.86, 0.91, 0.95), smoothstep(-0.7, 0.8, p.y));
                float shine = smoothstep(0.28, 0.0, length(p - vec2(-0.35, -0.42)));
                gl_FragColor = vec4(c + shine, (0.13 + rim * 0.4 + shine * 0.7) * edge * vAlpha); }`,
            transparent: true, depthTest: false, depthWrite: false,
        }));
        points.frustumCulled = false;
        this.lensScene.add(points);
    }

    /** wet: 0(맑음) ~ 1(비), road: 노면의 물기. 비가 그쳐도 노면은 젖어 있을 수 있다 */
    set(wet, night = 0, road = wet) {
        this.wet = wet;
        this.road = road;
        this.night = night;
        WET.value = road;
        NIGHT.value = night;
        this.lampGroup.visible = night > 0.01;
        this.dome.material.uniforms.uNight.value = night;
        this.group.visible = wet > 0.01 || night > 0.01 || road > 0.01;
        this.rain.visible = wet > 0.01;
        this.spray.visible = road > 0.01;
        this.dome.material.uniforms.uWet.value = wet;
        const { scene, sun, ambient, renderer } = this, mix = key => { const bad = STORM[key] + (DARK[key] - STORM[key]) * night; const fair = CLEAR[key] + (MOON[key] - CLEAR[key]) * night; return fair + (bad - fair) * wet; };
        const colour = (target, key) => target.setHex(CLEAR[key]).lerp(_colour2.setHex(MOON[key]), night).lerp(_colour.setHex(STORM[key]).lerp(_colour2.setHex(DARK[key]), night), wet);
        colour(scene.fog.color, 'fog');
        scene.fog.near = mix('near');
        scene.fog.far = mix('far');
        sun.intensity = mix('sun');
        colour(sun.color, 'sunColor');
        colour(ambient.color, 'sky');
        colour(ambient.groundColor, 'ground');
        ambient.intensity = mix('ambient');
        renderer.toneMappingExposure = mix('exposure');
        this.dome.material.uniforms.uAmount.value = Math.min(1, Math.max(wet, night) * 1.3);
        this.rain.material.uniforms.uAmount.value = wet;
        if (!road) this.clear();
    }

    /** 공중에 떠 있는 물보라를 거둔다 */
    clear() { for (const p of this.puffs) p.life = 0; this.due?.clear(); }

    /** cars: [{ x, y, z, heading, speed(단위/초), mine }], eye: 카메라의 속도 벡터(단위/초) */
    render(dt, camera, eyeVelocity, cars, height) {
        if (!this.group.visible) return;
        this.time += dt;
        this.dome.position.copy(camera.position);
        this.dome.material.uniforms.uTime.value = this.time;
        const u = this.rain.material.uniforms;
        u.uEye.value.copy(camera.position);
        this.drop.y -= FALL * dt;
        this.drop.x += 5 * dt;
        for (const axis of ['x', 'y', 'z']) this.drop[axis] %= BOX[0] * BOX[1]; // 값이 커져 정밀도가 떨어지지 않게
        u.uDrop.value.copy(this.drop);
        // 달리는 만큼 비스듬히 들이친다.
        u.uStreak.value.set(-5, FALL, 0).add(eyeVelocity).multiplyScalar(0.019);

        for (const car of cars) {
            const distance = Math.hypot(car.x - camera.position.x, car.z - camera.position.z);
            if (car.speed < 18 || distance > 170) continue;
            const strength = Math.min(1, (car.speed - 18) / 95) * this.road;
            car.due = (this.due?.get(car.key) || 0) + dt * (car.mine ? 38 : 62 + 26 * this.night) * strength * (distance > 80 ? 0.5 : 1);
            const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
            while (car.due >= 1) {
                car.due--;
                const side = (Math.random() < 0.5 ? -1 : 1) * (1.1 + Math.random() * 0.6), back = 3.4 + Math.random() * 1.6;
                Object.assign(this.puffs[this.nextPuff], {
                    life: 1, x: car.x - fx * back - fz * side, y: car.y + 0.25, z: car.z - fz * back + fx * side,
                    vx: fx * car.speed * 0.42 + (Math.random() - 0.5) * 5, vy: 2.6 + Math.random() * 4.5 * strength, vz: fz * car.speed * 0.42 + (Math.random() - 0.5) * 5,
                    size: 1.3 + Math.random(), alpha: (car.mine ? 0.13 : 0.3 + 0.08 * this.night) * strength, red: car.mine ? 0 : 0.4 + 0.25 * this.night,
                });
                this.nextPuff = (this.nextPuff + 1) % this.puffs.length;
            }
            (this.due ||= new Map()).set(car.key, car.due);
        }
        this.puffs.forEach((p, i) => {
            if (p.life > 0) {
                p.life -= dt * 0.95;
                const drag = Math.exp(-dt * 2.4);
                p.vx *= drag; p.vz *= drag;
                p.vy = p.vy * drag - 1.4 * dt;
                p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
            }
            const on = p.life > 0;
            this.sprayAt.setXYZ(i, p.x, on ? p.y : -1e4, p.z);
            this.sprayLook.setXYZ(i, p.size + (1 - p.life) * 7.5, on ? p.alpha * Math.min(1, p.life * 1.4) * Math.min(1, (1 - p.life) * 9) : 0, on ? p.red * Math.max(0, (p.life - 0.6) / 0.4) : 0);
        });
        this.sprayAt.needsUpdate = this.sprayLook.needsUpdate = true;
        this.glow.material.uniforms.uScale.value = this.spray.material.uniforms.uScale.value = height / (2 * Math.tan(camera.fov * Math.PI / 360));
    }

    /** 차에 붙은 카메라의 유리에 맺힌 물방울. 빨리 달리면 바깥으로 밀려난다. */
    renderLens(dt, speed, height) {
        if (this.wet < 0.01) return;
        const push = Math.min(1, speed / 150);
        this.drops.forEach((d, i) => {
            d.life -= dt * (0.22 + push * 0.5);
            if (d.life <= 0) {
                const a = Math.random() * Math.PI * 2, r = 0.3 + Math.random() * 0.95; // 한가운데는 비워 둔다
                Object.assign(d, { x: Math.cos(a) * r, y: Math.sin(a) * r, size: (0.006 + Math.random() ** 3 * 0.026) * height, life: 0.4 + Math.random() });
            }
            const grow = dt * push * push * 1.1;
            d.x += d.x * grow;
            d.y += d.y * grow - dt * 0.05 * (1 - push);
            this.dropAt.setXYZ(i, d.x, d.y, 0);
            this.dropLook.setXY(i, d.size, Math.min(1, d.life * 3) * this.wet);
        });
        this.dropAt.needsUpdate = this.dropLook.needsUpdate = true;
        this.renderer.autoClear = false;
        this.renderer.render(this.lensScene, this.lensCamera);
        this.renderer.autoClear = true;
    }
}
const HAZE = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `varying vec2 vAt; varying float vNear; void main() {
        float t = 0.5 - position.y; vec3 ray = instanceMatrix[0].xyz, p = instanceMatrix[3].xyz + ray * t, eye = cameraPosition - p;
        vec3 across = normalize(cross(ray, eye) + vec3(1e-4)); vAt = vec2(position.x, t); float far = length(eye);
        vNear = smoothstep(6.0, 40.0, far) * exp(-far * 0.0022);
        gl_Position = projectionMatrix * viewMatrix * vec4(p + across * position.x * (0.8 + t * 11.0), 1.0); }`,
    fragmentShader: 'varying vec2 vAt; varying float vNear; void main() { float w = max(0.0, 1.0 - vAt.x * vAt.x), l = 1.0 - vAt.y; gl_FragColor = vec4(vec3(0.80, 0.90, 1.0) * w * w * l * l * 0.17 * vNear, 1.0); }',
});
const _colour = new THREE.Color(), _colour2 = new THREE.Color(), _dir = new THREE.Vector3(), _to = new THREE.Vector3();
