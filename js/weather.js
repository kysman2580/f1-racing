import * as THREE from 'three';
import { WET } from './track-look.js';

const CLEAR = { fog: 0xa8c4d6, near: 500, far: 4000, sun: 1.35, sunColor: 0xfff0d6, sky: 0xa9c8ea, ground: 0x5c5a45, ambient: 0.85, exposure: 1.1 };
const STORM = { fog: 0x8b959c, near: 25, far: 1050, sun: 0.16, sunColor: 0xdde6ee, sky: 0xa9b4bd, ground: 0x4c5054, ambient: 0.92, exposure: 1.0 };
const FALL = 46;          // 빗방울이 떨어지는 속도 (단위/초)
const BOX = [46, 26, 46]; // 카메라를 둘러싼, 비를 그리는 상자

const NOISE = `
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float cloud(vec2 p) { return noise(p) * 0.5 + noise(p * 2.1 + 7.0) * 0.28 + noise(p * 4.3 + 3.0) * 0.14 + noise(p * 9.0) * 0.08; }`;

/** 비: 흐린 하늘, 빗줄기, 물보라, 카메라에 맺힌 물방울. wet(0~1)이 바뀌면 전부 따라 바뀐다. */
export class Weather {
    constructor({ scene, sun, ambient, renderer, lite }) {
        Object.assign(this, { scene, sun, ambient, renderer });
        this.wet = 0;
        this.time = 0;
        this.group = new THREE.Group();
        this.group.visible = false;
        scene.add(this.group);
        this.buildSky();
        this.buildRain(lite ? 420 : 1100);
        this.buildSpray(lite ? 170 : 460);
        this.buildLens(lite ? 26 : 44);
    }

    buildSky() {
        const material = new THREE.ShaderMaterial({
            uniforms: { uAmount: { value: 0 }, uTime: { value: 0 } },
            vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
            fragmentShader: `varying vec3 vDir; uniform float uAmount, uTime; ${NOISE}
                void main() {
                    vec3 d = normalize(vDir);
                    float up = max(d.y, 0.0);
                    vec2 p = d.xz / (up + 0.16);
                    float c = cloud(p * 0.9 + uTime * 0.012);
                    vec3 colour = mix(vec3(0.40, 0.44, 0.475), vec3(0.20, 0.225, 0.255), smoothstep(0.3, 0.75, c));
                    colour = mix(vec3(0.262, 0.305, 0.337), colour, smoothstep(0.0, 0.22, up)); // 지평선은 안개색과 잇는다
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
    environment() {
        if (!this.envMap) {
            const pmrem = new THREE.PMREMGenerator(this.renderer), scene = new THREE.Scene();
            const material = this.dome.material.clone();
            material.uniforms.uAmount.value = 1;
            scene.add(new THREE.Mesh(new THREE.SphereGeometry(50, 24, 16), material));
            this.envMap = pmrem.fromScene(scene, 0, 0.1, 1000).texture;
            pmrem.dispose();
        }
        return this.envMap;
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
        this.sprayLook = new THREE.BufferAttribute(new Float32Array(count * 2), 2);
        geometry.setAttribute('position', this.sprayAt);
        geometry.setAttribute('aLook', this.sprayLook);
        this.spray = new THREE.Points(geometry, new THREE.ShaderMaterial({
            uniforms: { uScale: { value: 500 } },
            vertexShader: `attribute vec2 aLook; uniform float uScale; varying float vAlpha;
                void main() {
                    vec4 v = modelViewMatrix * vec4(position, 1.0);
                    gl_Position = projectionMatrix * v;
                    gl_PointSize = min(420.0, aLook.x * uScale / max(0.5, -v.z));
                    vAlpha = aLook.y * smoothstep(1.5, 9.0, -v.z); // 카메라를 덮는 것은 옅게
                }`,
            fragmentShader: `varying float vAlpha; void main() { float r = length(gl_PointCoord - 0.5) * 2.0; float a = vAlpha * pow(max(0.0, 1.0 - r), 1.4); if (a < 0.004) discard; gl_FragColor = vec4(0.74, 0.79, 0.83, a); }`,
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

    /** wet: 0(맑음) ~ 1(비) */
    set(wet) {
        this.wet = wet;
        WET.value = wet;
        this.group.visible = wet > 0.01;
        const { scene, sun, ambient, renderer } = this, mix = key => CLEAR[key] + (STORM[key] - CLEAR[key]) * wet;
        const colour = (target, key) => target.setHex(CLEAR[key]).lerp(_colour.setHex(STORM[key]), wet);
        colour(scene.fog.color, 'fog');
        scene.fog.near = mix('near');
        scene.fog.far = mix('far');
        sun.intensity = mix('sun');
        colour(sun.color, 'sunColor');
        colour(ambient.color, 'sky');
        colour(ambient.groundColor, 'ground');
        ambient.intensity = mix('ambient');
        renderer.toneMappingExposure = mix('exposure');
        this.dome.material.uniforms.uAmount.value = Math.min(1, wet * 1.3);
        this.rain.material.uniforms.uAmount.value = wet;
        if (!wet) for (const p of this.puffs) p.life = 0;
    }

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
            const strength = Math.min(1, (car.speed - 18) / 95) * this.wet;
            car.due = (this.due?.get(car.key) || 0) + dt * (car.mine ? 38 : 62) * strength * (distance > 80 ? 0.5 : 1);
            const fx = Math.sin(car.heading), fz = Math.cos(car.heading);
            while (car.due >= 1) {
                car.due--;
                const side = (Math.random() < 0.5 ? -1 : 1) * (1.1 + Math.random() * 0.6), back = 3.4 + Math.random() * 1.6;
                Object.assign(this.puffs[this.nextPuff], {
                    life: 1, x: car.x - fx * back - fz * side, y: car.y + 0.25, z: car.z - fz * back + fx * side,
                    vx: fx * car.speed * 0.42 + (Math.random() - 0.5) * 5, vy: 2.6 + Math.random() * 4.5 * strength, vz: fz * car.speed * 0.42 + (Math.random() - 0.5) * 5,
                    size: 1.3 + Math.random(), alpha: (car.mine ? 0.13 : 0.3) * strength,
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
            this.sprayLook.setXY(i, p.size + (1 - p.life) * 7.5, on ? p.alpha * Math.min(1, p.life * 1.4) * Math.min(1, (1 - p.life) * 9) : 0);
        });
        this.sprayAt.needsUpdate = this.sprayLook.needsUpdate = true;
        this.spray.material.uniforms.uScale.value = height / (2 * Math.tan(camera.fov * Math.PI / 360));
    }

    /** 차에 붙은 카메라의 유리에 맺힌 물방울. 빨리 달리면 바깥으로 밀려난다. */
    renderLens(dt, speed, height) {
        if (!this.group.visible) return;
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
const _colour = new THREE.Color();
