import * as THREE from 'three';

// 1인칭에서 보이는 두 손과 팔. 모양은 tools/bake-driver.mjs가 미리 구워 둔 것이고,
// 손은 핸들에, 팔뚝은 팔꿈치에 붙은 뼈 두 개로 손목이 자연스럽게 휜다.
const WRIST = new THREE.Vector3(0.1675, -0.043, 0.072), ELBOW = new THREE.Vector3(0.3015, -0.375, 0.404);

/** 가죽과 옷감의 결. RG는 기울기, B는 높이 */
export function grainTexture() {
    const N = 256, height = new Float32Array(N * N), data = new Uint8Array(N * N * 4);
    let seed = 77;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const [cells, weight] of [[64, 0.5], [32, 0.35], [128, 0.3]]) {
        const grid = Float32Array.from({ length: cells * cells }, random), step = N / cells;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
            const i = x / step | 0, j = y / step | 0, u = x / step - i, v = y / step - j, at = (a, b) => grid[(b % cells) * cells + a % cells];
            const a = at(i, j) + (at(i + 1, j) - at(i, j)) * u, b = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * u;
            height[y * N + x] += (a + (b - a) * v) * weight;
        }
    }
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const h = height[y * N + x], dx = height[y * N + (x + 1) % N] - h, dy = height[(y + 1) % N * N + x] - h;
        data.set([128 + dx * 420, 128 + dy * 420, h / 1.15 * 255, 255], (y * N + x) * 4);
    }
    const map = new THREE.DataTexture(data, N, N, THREE.RGBAFormat);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter;
    map.minFilter = THREE.LinearMipmapLinearFilter;
    map.generateMipmaps = true;
    map.anisotropy = 4;
    map.needsUpdate = true;
    return map;
}

/** 세 방향에서 결을 입혀 질감과 요철을 준다. scale: 1 m에 몇 번 반복하는지 */
export function addGrain(material, grain, { scale, depth, paint = null }) {
    material.onBeforeCompile = shader => {
        shader.uniforms.uGrain = { value: grain };
        if (paint) Object.assign(shader.uniforms, paint);
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', `#include <common>\nvarying vec3 vRest, vRestNormal;${paint ? '\nattribute vec4 aPaint;\nvarying vec4 vPaint;' : ''}`)
            .replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = position; vRestNormal = normal;${paint ? ' vPaint = aPaint;' : ''}`);
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\nuniform sampler2D uGrain;\nuniform mat3 normalMatrix;\nvarying vec3 vRest, vRestNormal;\nvec3 grainSlope; float grainHigh;${paint ? '\nuniform vec3 uTeam, uTrim;\nvarying vec4 vPaint;' : ''}`)
            .replace('#include <map_fragment>', `#include <map_fragment>
                {
                    vec3 w = pow(abs(normalize(vRestNormal)), vec3(4.0)); w /= w.x + w.y + w.z;
                    vec3 p = vRest * ${scale.toFixed(1)};
                    vec3 a = texture2D(uGrain, p.zy).rgb, b = texture2D(uGrain, p.xz).rgb, c = texture2D(uGrain, p.xy).rgb;
                    grainHigh = a.b * w.x + b.b * w.y + c.b * w.z;
                    grainSlope = vec3(0.0, a.g - 0.5, a.r - 0.5) * w.x + vec3(b.r - 0.5, 0.0, b.g - 0.5) * w.y + vec3(c.r - 0.5, c.g - 0.5, 0.0) * w.z;
                    ${paint ? 'diffuseColor.rgb = mix(mix(diffuseColor.rgb, uTeam, smoothstep(0.35, 0.65, vPaint.g)), uTrim, smoothstep(0.35, 0.65, vPaint.b));' : ''}
                    diffuseColor.rgb *= 0.82 + 0.36 * grainHigh;
                }`)
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + (grainHigh - 0.5) * 0.35, 0.05, 1.0);')
            .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nnormal = normalize(normal - normalMatrix * grainSlope * ${depth.toFixed(2)});`)
            .replace('#include <aomap_fragment>', paint ? `
                float open = vPaint.r * vPaint.r;
                reflectedLight.indirectDiffuse *= open; reflectedLight.indirectSpecular *= open * open; reflectedLight.directDiffuse *= 0.35 + 0.65 * open; reflectedLight.directSpecular *= open;` : '#include <aomap_fragment>');
    };
    material.customProgramCacheKey = () => `grain-${scale}-${depth}-${!!paint}`;
    return material;
}

async function readParts() {
    const file = await fetch('assets/cockpit/driver.bin');
    if (!file.ok) throw new Error('driver.bin ' + file.status);
    const buffer = await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const head = new Uint32Array(buffer, 0, 1)[0], sizes = new Uint32Array(buffer, 4, head * 2), parts = [];
    let at = 4 + head * 8;
    const take = (Type, count) => { const a = new Type(buffer, at, count); at += a.byteLength; return a; };
    for (let i = 0; i < head; i++) {
        const n = sizes[i * 2], position = take(Int16Array, n * 3 + n % 2), normal = take(Int8Array, n * 4), paint = take(Uint8Array, n * 4), count = sizes[i * 2 + 1];
        parts.push({ n, position, normal, paint, index: take(Uint16Array, count + count % 2).subarray(0, count) });
    }
    return parts;
}

function geometryOf({ n, position, normal, paint, index }, side) {
    const at = new Float32Array(n * 3), out = new Float32Array(n * 3), weight = new Float32Array(n * 4), bone = new Uint16Array(n * 4), order = new Uint16Array(index);
    for (let i = 0; i < n; i++) {
        for (let q = 0; q < 3; q++) { const flip = q ? 1 : side; at[i * 3 + q] = position[i * 3 + q] * 0.00002 * flip; out[i * 3 + q] = normal[i * 4 + q] / 127 * flip; }
        const w = paint[i * 4 + 3] / 255;
        weight[i * 4] = 1 - w; weight[i * 4 + 1] = w; bone[i * 4 + 1] = 1;
    }
    if (side < 0) for (let i = 0; i < order.length; i += 3) { const t = order[i]; order[i] = order[i + 1]; order[i + 1] = t; }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(at, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(out, 3));
    g.setAttribute('aPaint', new THREE.BufferAttribute(paint, 4, true));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    g.setAttribute('skinIndex', new THREE.BufferAttribute(bone, 4));
    g.setIndex(new THREE.BufferAttribute(order, 1));
    return g;
}

const _turn = new THREE.Quaternion(), _wrist = new THREE.Vector3(), _way = new THREE.Vector3();

export class DriverArms {
    /** rig: 조종석 전체, wheel: 핸들(rig의 자식이고, 지금 놓인 자세가 기준 자세) */
    constructor(rig, wheel, grain) {
        this.rig = rig;
        this.wheel = wheel;
        wheel.updateMatrix();
        this.rest = wheel.quaternion.clone();
        this.home = wheel.position.clone();
        this.gloveColours = { uTeam: { value: new THREE.Color() }, uTrim: { value: new THREE.Color() } };
        this.suitColours = { uTeam: { value: new THREE.Color() }, uTrim: { value: new THREE.Color() } };
        this.glove = addGrain(new THREE.MeshStandardMaterial({ color: 0x090a0c, roughness: 0.68, skinning: true }), grain, { scale: 26, depth: 0.8, paint: this.gloveColours });
        this.suit = addGrain(new THREE.MeshStandardMaterial({ color: 0x0a0c12, roughness: 0.86, skinning: true }), grain, { scale: 34, depth: 0.55, paint: this.suitColours });
        this.sides = [];
    }

    async load() {
        const [glove, sleeve] = await readParts();
        for (const side of [1, -1]) {
            const hand = new THREE.Bone(), forearm = new THREE.Bone();
            this.wheel.add(hand);
            this.rig.add(forearm);
            const wrist = WRIST.clone(), elbow = ELBOW.clone();
            wrist.x *= side; elbow.x *= side;
            const skeleton = new THREE.Skeleton([hand, forearm], [new THREE.Matrix4(), new THREE.Matrix4()]);
            for (const [part, material] of [[glove, this.glove], [sleeve, this.suit]]) {
                const mesh = new THREE.SkinnedMesh(geometryOf(part, side), material);
                mesh.frustumCulled = false;
                mesh.castShadow = mesh.receiveShadow = true;
                this.rig.add(mesh);
                mesh.updateMatrixWorld(true);
                mesh.bind(skeleton, new THREE.Matrix4());
            }
            this.sides.push({ forearm, wrist, elbow: elbow.applyQuaternion(this.rest).add(this.home), along: elbow.clone().sub(wrist.clone().applyQuaternion(this.rest).add(this.home)).normalize() });
        }
    }

    /** sleeve·glove: [바탕, 팀 색, 장식] */
    dress(sleeve, glove) {
        for (const [material, colours, set] of [[this.suit, this.suitColours, sleeve], [this.glove, this.gloveColours, glove]]) {
            [material.color, colours.uTeam.value, colours.uTrim.value].forEach((c, i) => c.set(set[i]).convertSRGBToLinear());
        }
    }

    /** 핸들이 움직인 뒤에 부른다. 팔꿈치는 몸에 남고 손목만 따라간다. */
    update() {
        this.wheel.updateMatrix();
        for (const { forearm, wrist, elbow, along } of this.sides) {
            const at = _wrist.copy(wrist).applyMatrix4(this.wheel.matrix);
            _way.subVectors(elbow, at).normalize();
            forearm.quaternion.copy(_turn.setFromUnitVectors(along, _way)).multiply(this.rest);
            forearm.position.copy(at).sub(_way.copy(wrist).applyQuaternion(forearm.quaternion));
        }
    }
}
