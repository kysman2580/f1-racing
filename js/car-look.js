import * as THREE from 'three';
import { DECAL, createDecals } from './livery.js';

/**
 * 바퀴 위치 [앞뒤, 높이, 반지름, 안쪽 면]. 차 길이를 1로 둔 비율이고 모델의 앞쪽이 -x다.
 * 모델이 한 덩어리라, 이 원통을 따라 면을 잘라 두고(separateWheels) 안쪽 점들만 셰이더에서 돌린다.
 */
const FORMULA = { front: [-0.2638, 0.0742, 0.0742, 0.118], rear: [0.3765, 0.0738, 0.0718, 0.109] };
const WHEELS = {
    kysman: { front: [-0.2623, 0.0935, 0.0907, 0.212], rear: [0.3567, 0.0885, 0.0885, 0.19] },
    redBlack: FORMULA,
    white: FORMULA,
    green: FORMULA,
    tcrWhite: { front: [-0.278, 0.08, 0.08, 0.147], rear: [0.281, 0.08, 0.08, 0.139] },
};

/**
 * 원본 텍스처의 타이어는 글씨가 뭉개지고 차 색이 얼룩져 있어, 타이어와 휠 색을 직접 그린다.
 * limit: 바퀴로 볼 최대 반지름, halo: 펜더와 맞닿은 차에서 어두운 부분만 타이어로 칠할 범위, tyre: 타이어가 시작되는 반지름 비율, band: 옆면 띠 색, rim: 휠 색(없으면 원본), rimMix: 휠 색을 덮는 정도
 */
const TYRES = {
    kysman: { limit: 1.05, tyre: 0.66, band: 0xd8dade, rim: 0xc9ced6, rimMix: 0.85 },
    redBlack: { limit: 1.12, tyre: 0.71, band: 0xb80a10, rim: 0x17181b, rimMix: 0.6 },
    white: { limit: 1.12, tyre: 0.71, band: 0x109a94, rim: 0x17181b, rimMix: 0.6 },
    green: { limit: 1.12, tyre: 0.66, band: 0x66bd10, rim: 0x17181b, rimMix: 0.8 },
    tcrWhite: { limit: 0.93, halo: 1.07, tyre: 0.79, band: 0x000000, rim: 0x000000, rimMix: 0 },
};

/**
 * 원본 도색에는 실금과 번짐이 많아, 텍스처는 "어디가 무슨 색인지"만 알려주는 용도로 쓰고 색은 새로 칠한다.
 * accent: 채도가 있는 부분(없으면 원본 유지), light: 밝은 무채색, dark: 카본과 검은 부분
 */
const PAINT = {
    kysman: { accent: 0x0a62c8, light: 0xe9edf2, dark: 0x0d0e11 },
    redBlack: { accent: 0xb3060c, light: 0xe9edf2, dark: 0x0f1013 },
    white: { light: 0xeef0f2, dark: 0x0f1013 },
    green: { accent: 0x5cc40a, light: 0xe9edf2, dark: 0x0f1013 },
    tcrWhite: { light: 0xeef0f2, dark: 0x0f1013 },
};

const VERTEX_HEAD = `
uniform vec4 uFront, uRear;
uniform float uSpin, uSteer;
uniform vec3 uFrame; // 차의 가운데 x, 바닥 y, 길이
varying vec3 vSpot, vFacing;
attribute vec2 aWheel; // x: 도는 바퀴, y: 바퀴로 칠할 곳 (0 없음, 1 앞, 2 뒤)
varying vec4 vWheel; // xy: 바퀴 중심에서의 위치(반지름=1), z: 안쪽에서 바깥쪽, w: 바퀴면 1
vec3 lookCenter = vec3(0.0);
float lookWheel = 0.0, lookFront = 0.0;
void findWheel(vec3 p) {
    lookWheel = step(0.5, aWheel.x);
    lookFront = 1.0 - step(1.5, aWheel.x);
    vec4 wheel = aWheel.y > 1.5 ? uRear : uFront;
    lookCenter = vec3(aWheel.x > 1.5 ? uRear.xy : uFront.xy, sign(p.z) * uFront.w * 1.25 * lookFront);
    vWheel = aWheel.y > 0.5 ? vec4((p.xy - wheel.xy) / wheel.z, (abs(p.z) - wheel.w) / wheel.z, 1.0) : vec4(0.0);
}
vec3 turnWheel(vec3 v) {
    float c = cos(uSpin), s = sin(uSpin);
    v.xy = vec2(c * v.x - s * v.y, s * v.x + c * v.y);
    if (lookFront > 0.5) { c = cos(uSteer); s = sin(uSteer); v.xz = vec2(c * v.x + s * v.z, -s * v.x + c * v.z); }
    return v;
}`;

const FRAGMENT_HEAD = `
uniform float uHeat, uStudio, uTyre, uRimMix, uEdge;
uniform vec3 uBand, uRim, uAccent, uLight, uDark;
uniform float uAccentMix, uSplit;
uniform sampler2D uDecal;
varying vec3 vSpot, vFacing;
varying vec4 vWheel;`;

/** 도색은 금속 느낌을 줄여 고유 색이 보이게 하고, 타이어는 광택을 뺀다. */
const SURFACE = `
float lookGrey = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
float lookR = length(vWheel.xy);
float lookOnWheel = step(0.997, vWheel.w) * (lookR > uEdge ? 1.0 - smoothstep(0.1, 0.2, lookGrey) : 1.0);
float lookPaint = 1.0 - lookOnWheel;
float lookSoft = fwidth(lookR) + 0.004;
float lookTyre = lookOnWheel * smoothstep(uTyre - lookSoft, uTyre + lookSoft, lookR);
float lookHub = lookOnWheel - lookTyre;

// 도색: 원본 색을 색상/밝은색/어두운색으로 나눠 경계가 또렷한 단색으로 다시 칠한다.
float lookMax = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
float lookSat = (lookMax - min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b))) / (lookMax + 0.004);
float lookColour = smoothstep(0.42, 0.56, lookSat) * smoothstep(0.035, 0.07, lookMax);
float lookBright = smoothstep(0.24, 0.36, lookMax);
vec3 lookFlat = mix(uDark, uLight * (0.82 + 0.18 * smoothstep(0.3, 0.8, lookGrey)), lookBright);
// 유리나 그릴 같은 중간 회색은 원본의 명암을 남긴다.
float lookMiddle = smoothstep(0.05, 0.1, lookMax) * (1.0 - smoothstep(0.2, 0.34, lookMax));
lookFlat = mix(lookFlat, vec3(lookGrey), lookMiddle * 0.7);
lookFlat = mix(lookFlat, mix(diffuseColor.rgb, uAccent, uAccentMix), lookColour);
diffuseColor.rgb = mix(diffuseColor.rgb, lookFlat, lookPaint);
float lookSolid = lookPaint * max(lookColour * uAccentMix, lookBright);

// 데칼: 옆면은 좌우에서, 윗면은 위에서 비춰 붙인다
if (uSplit > 0.0) {
    vec3 way = abs(normalize(vFacing));
    vec4 decal = vec4(0.0);
    float along = vSpot.x + 0.5;
    if (way.z > 0.45 && vSpot.y < ${DECAL.sideHeight.toFixed(3)}) decal = texture2D(uDecal, vec2(along, 1.0 - uSplit * (vFacing.z > 0.0 ? 1.0 : 2.0) + uSplit * vSpot.y / ${DECAL.sideHeight.toFixed(3)}));
    else if (way.y > 0.62 && vFacing.y > 0.0 && abs(vSpot.z) < ${DECAL.topHalf.toFixed(3)}) decal = texture2D(uDecal, vec2(along, (1.0 - uSplit * 2.0) * (0.5 - vSpot.z / ${(DECAL.topHalf*2).toFixed(3)})));
    diffuseColor.rgb = mix(diffuseColor.rgb, pow(min(decal.rgb / max(decal.a, 0.001), vec3(1.0)), vec3(2.2)), smoothstep(0.3, 0.7, decal.a) * lookPaint);
}

// 휠: 원본의 명암만 남기고 한 가지 금속 색으로
diffuseColor.rgb = mix(diffuseColor.rgb, uRim * (0.55 + lookGrey * 0.8), lookHub * uRimMix);
// 색 도장은 금속 펄, 흰색은 유광, 검은 부분은 반광 카본
float lookPearl = lookColour * uAccentMix;
metalnessFactor = mix(metalnessFactor, mix(mix(0.4, 0.1, lookBright), 0.62, lookPearl), lookPaint);
roughnessFactor = mix(roughnessFactor, mix(mix(0.4, 0.3, lookBright), 0.27, lookPearl), lookPaint);
roughnessFactor = mix(roughnessFactor, 0.34, lookHub * uRimMix);

// 타이어: 검은 고무. 접지면은 조금 닳아 밝고, 옆면에는 두 토막으로 끊긴 색 띠가 있다.
float lookAngle = abs(atan(vWheel.y, vWheel.x));
float lookGap = smoothstep(0.32, 0.36, lookAngle) * (1.0 - smoothstep(2.78, 2.82, lookAngle));
float lookAt = uTyre + (1.0 - uTyre) * 0.42, lookHalf = (1.0 - uTyre) * 0.13;
float lookBand = (1.0 - smoothstep(lookHalf - lookSoft, lookHalf + lookSoft, abs(lookR - lookAt))) * lookGap * smoothstep(0.45, 0.55, vWheel.z) * step(0.01, uBand.r + uBand.g + uBand.b);
vec3 lookRubber = vec3(0.018) + vec3(0.014) * smoothstep(0.955, 0.99, lookR);
diffuseColor.rgb = mix(diffuseColor.rgb, mix(lookRubber, uBand, lookBand), lookTyre);
metalnessFactor *= 1.0 - lookTyre;
roughnessFactor = mix(roughnessFactor, mix(0.82, 0.6, lookBand), lookTyre);`;

const GLOW = `
// 제동 때 바퀴 안쪽 디스크가 달아오른다.
float lookDisc = lookHub * smoothstep(0.2, 0.3, lookR) * (1.0 - smoothstep(0.52, 0.6, lookR)) * (1.0 - smoothstep(0.35, 0.8, vWheel.z));
totalEmissiveRadiance += vec3(1.6, 0.32, 0.04) * lookDisc * uHeat;
// 쇼룸에서는 윤곽을 따라 스튜디오 조명을 준다.
float lookRim = pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 4.0);
totalEmissiveRadiance += vec3(0.13, 0.16, 0.21) * lookRim * uStudio * (1.0 - lookTyre * 0.7);`;

/**
 * 점마다 어느 바퀴인지 표시한다. 바퀴와 차체에 걸친 면은 점을 복제해 차체 쪽에 남겨,
 * 바퀴가 돌아도 면이 늘어나지 않게 한다.
 */
function separateWheels(geometry, front, rear, limit, halo) {
    const { position } = geometry.attributes, index = geometry.index.array, count = position.count;
    const classify = (x, y, z, reach) => {
        const side = Math.abs(z);
        for (const [id, [cx, cy, r, inner]] of [[1, front], [2, rear]]) {
            const d = Math.hypot(x - cx, y - cy);
            // 타이어는 안쪽 면까지 포함하고, 중심 근처는 서스펜션이 딸려 돌지 않게 바깥쪽만 잡는다.
            if (d < r * reach && side > inner - (d > r * 0.6 ? r * 0.2 : 0)) return id;
        }
        return 0;
    };
    const kind = new Uint8Array(count);
    for (let i = 0; i < count; i++) kind[i] = classify(position.getX(i), position.getY(i), position.getZ(i), limit);

    const newIndex = new Uint32Array(index), source = [], shade = [];
    for (let t = 0; t < index.length; t += 3) {
        const a = index[t], b = index[t + 1], c = index[t + 2];
        if (kind[a] === kind[b] && kind[b] === kind[c]) continue;
        const mid = f => (position[f](a) + position[f](b) + position[f](c)) / 3;
        const paint = classify(mid('getX'), mid('getY'), mid('getZ'), halo);
        for (let k = 0; k < 3; k++) {
            newIndex[t + k] = count + source.length;
            source.push(index[t + k]);
            shade.push(paint);
        }
    }
    const total = count + source.length;
    for (const name of Object.keys(geometry.attributes)) {
        const old = geometry.attributes[name], size = old.itemSize, array = new old.array.constructor(total * size);
        array.set(old.array.subarray(0, count * size));
        source.forEach((from, i) => { for (let k = 0; k < size; k++) array[(count + i) * size + k] = old.array[from * size + k]; });
        geometry.setAttribute(name, new THREE.BufferAttribute(array, size, old.normalized));
    }
    const wheel = new Float32Array(total * 2);
    for (let i = 0; i < count; i++) {
        wheel[i * 2] = kind[i];
        wheel[i * 2 + 1] = halo === limit ? kind[i] : classify(position.getX(i), position.getY(i), position.getZ(i), halo);
    }
    shade.forEach((paint, i) => { wheel[(count + i) * 2 + 1] = paint; });
    geometry.setAttribute('aWheel', new THREE.BufferAttribute(wheel, 2));
    geometry.setIndex(new THREE.BufferAttribute(newIndex, 1));
}

/** 면을 많이 줄인 모델의 울퉁불퉁한 반사를 편다. 같은 자리의 점을 묶어 이웃과 방향을 섞되, 꺾인 모서리는 남긴다. */
function smoothNormals(geometry, rounds = 4) {
    const { position, normal, aWheel } = geometry.attributes, index = geometry.index.array, count = position.count;
    const spots = new Map(), spot = new Int32Array(count);
    for (let i = 0; i < count; i++) {
        const key = [position.getX(i), position.getY(i), position.getZ(i)].map(v => Math.round(v * 5000)).join();
        if (!spots.has(key)) spots.set(key, spots.size);
        spot[i] = spots.get(key);
    }
    let field = new Float32Array(spots.size * 3);
    const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
    for (let t = 0; t < index.length; t += 3) {
        a.fromBufferAttribute(position, index[t]);
        b.fromBufferAttribute(position, index[t + 1]).sub(a);
        c.fromBufferAttribute(position, index[t + 2]).sub(a);
        b.cross(c); // 길이가 면적에 비례하므로 큰 면이 더 반영된다
        for (let k = 0; k < 3; k++) { const s = spot[index[t + k]] * 3; field[s] += b.x; field[s + 1] += b.y; field[s + 2] += b.z; }
    }
    const unit = f => { for (let i = 0; i < f.length; i += 3) { const l = Math.hypot(f[i], f[i + 1], f[i + 2]) || 1; f[i] /= l; f[i + 1] /= l; f[i + 2] /= l; } };
    unit(field);
    for (let r = 0; r < rounds; r++) {
        const next = field.slice();
        for (let t = 0; t < index.length; t += 3) for (let k = 0; k < 3; k++) {
            const p = spot[index[t + k]] * 3, q = spot[index[t + (k + 1) % 3]] * 3;
            if (field[p] * field[q] + field[p + 1] * field[q + 1] + field[p + 2] * field[q + 2] < 0.7) continue;
            for (let d = 0; d < 3; d++) { next[p + d] += field[q + d] * 0.6; next[q + d] += field[p + d] * 0.6; }
        }
        unit(next);
        field = next;
    }
    for (let i = 0; i < count; i++) if (!aWheel.getX(i)) normal.setXYZ(i, field[spot[i] * 3], field[spot[i] * 3 + 1], field[spot[i] * 3 + 2]);
}

/** 타이어 단면: [반지름 비율(1=접지면), 폭 방향 위치(0=안쪽, 1=바깥쪽)]. 휠과 맞닿는 곳은 반지름이 0이다(뒤에서 채운다). */
const TYRE_PROFILE = [[0, 0.93], [0.35, 0.985], [0.7, 1], [0.9, 0.975], [0.975, 0.925], [1, 0.84], [1, 0.16], [0.975, 0.075], [0.9, 0.025], [0.7, 0], [0.35, 0.015], [0, 0.07], [-0.08, 0.1], [-0.08, 0.9], [0, 0.93]];
const TYRE_SEGMENTS = 40;

/**
 * 상대 차의 가벼운 모델은 타이어가 각지고 옆면 띠가 찌그러져 보인다. 타이어 면만 걷어내고 매끈한 원형으로 바꿔 끼운다.
 * separateWheels 다음에 불러야 한다. tyre: 타이어가 시작되는 반지름 비율
 */
function roundTyres(geometry, front, rear, tyre) {
    const { position, aWheel } = geometry.attributes, index = geometry.index.array, count = position.count;
    const wheels = [front, rear], radiusAt = (i, [x, y, r]) => Math.hypot(position.getX(i) - x, position.getY(i) - y) / r;
    const outer = wheels.map((wheel, w) => {
        const sides = [];
        for (let i = 0; i < count; i++) if (aWheel.getX(i) === w + 1 && radiusAt(i, wheel) > tyre) sides.push(Math.abs(position.getZ(i)));
        sides.sort((a, b) => a - b);
        return sides[Math.floor(sides.length * 0.97)];
    });
    const kept = [];
    for (let t = 0; t < index.length; t += 3) {
        const face = [index[t], index[t + 1], index[t + 2]], id = aWheel.getY(face[0]);
        const rubber = id > 0 && face.every(i => aWheel.getY(i) === id) && face.reduce((sum, i) => sum + radiusAt(i, wheels[id - 1]), 0) / 3 > tyre * 1.01;
        if (!rubber) kept.push(...face);
    }
    const points = [], normals = [], ids = [], n = TYRE_PROFILE.length;
    wheels.forEach(([cx, cy, r, inner], w) => {
        const width = outer[w] - inner;
        const ring = TYRE_PROFILE.map(([k, z]) => [r * (tyre + (1 - tyre) * k), inner + width * z]);
        for (const side of [-1, 1]) {
            const base = count + points.length / 3;
            for (let s = 0; s <= TYRE_SEGMENTS; s++) {
                const a = s / TYRE_SEGMENTS * Math.PI * 2, c = Math.cos(a), d = Math.sin(a);
                ring.forEach(([radius, z], j) => {
                    const before = ring[Math.max(0, j - 1)], after = ring[Math.min(n - 1, j + 1)];
                    let nr = before[1] - after[1], nz = after[0] - before[0];
                    const len = Math.hypot(nr, nz) || 1;
                    nr /= len; nz /= len;
                    points.push(cx + c * radius, cy + d * radius, z * side);
                    normals.push(c * nr, d * nr, nz * side);
                    ids.push(w + 1, w + 1);
                    if (s === TYRE_SEGMENTS || j === n - 1) return;
                    const i = base + s * n + j;
                    const quad = [i, i + 1, i + n, i + 1, i + n + 1, i + n];
                    if (side < 0) quad.reverse();
                    kept.push(...quad);
                });
            }
        }
    });
    const total = count + points.length / 3, extra = { position: points, normal: normals, aWheel: ids };
    for (const name of Object.keys(geometry.attributes)) {
        const old = geometry.attributes[name], array = new Float32Array(total * old.itemSize);
        for (let i = 0; i < count; i++) for (let k = 0; k < old.itemSize; k++) array[i * old.itemSize + k] = [old.getX, old.getY, old.getZ, old.getW][k].call(old, i);
        if (extra[name]) array.set(extra[name], count * old.itemSize);
        geometry.setAttribute(name, new THREE.BufferAttribute(array, old.itemSize));
    }
    geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(kept), 1));
}

let shadowTexture = null;
/** 차 바로 아래의 부드러운 그림자. 바퀴 네 곳이 조금 더 진하다. */
export function contactShadow() {
    if (!shadowTexture) {
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 128;
        const g = canvas.getContext('2d');
        const blob = (x, y, rx, ry, a) => {
            g.save();
            g.translate(x, y);
            g.scale(rx, ry);
            const grad = g.createRadialGradient(0, 0, 0, 0, 0, 1);
            grad.addColorStop(0, `rgba(0,0,0,${a})`);
            grad.addColorStop(0.6, `rgba(0,0,0,${a * 0.9})`);
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            g.fillStyle = grad;
            g.fillRect(-1, -1, 2, 2);
            g.restore();
        };
        blob(32, 64, 31, 62, 0.72);
        for (const x of [12, 52]) for (const y of [29, 103]) blob(x, y, 12, 20, 0.75);
        shadowTexture = new THREE.CanvasTexture(canvas);
    }
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({
        map: shadowTexture, transparent: true, depthWrite: false, toneMapped: false,
        polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
    mesh.rotation.x = -Math.PI / 2;
    mesh.renderOrder = 2;
    return mesh;
}

/**
 * 차 모델의 재질을 바꾸고 바퀴를 움직이는 조종기를 돌려준다.
 * lite(휴대폰, 상대 차)에서는 투명 코팅을 뺀다.
 */
export function dressCar(model, id, { lite, rival = false }) {
    const wheels = WHEELS[id] || FORMULA;
    const uniforms = { uFront: { value: new THREE.Vector4() }, uRear: { value: new THREE.Vector4() }, uSpin: { value: 0 }, uSteer: { value: 0 }, uHeat: { value: 0 }, uStudio: { value: 0 },
        uEdge: { value: 2 }, uFrame: { value: new THREE.Vector3(0, 0, 1) }, uDecal: { value: null }, uSplit: { value: 0 }, uTyre: { value: 0.71 }, uRimMix: { value: 0 }, uBand: { value: new THREE.Color() }, uRim: { value: new THREE.Color() },
        uAccent: { value: new THREE.Color() }, uAccentMix: { value: 0 }, uLight: { value: new THREE.Color() }, uDark: { value: new THREE.Color() } };
    const paint = PAINT[id] || PAINT.white;
    uniforms.uAccentMix.value = paint.accent === undefined ? 0 : 1;
    uniforms.uAccent.value.setHex(paint.accent || 0).convertSRGBToLinear();
    uniforms.uLight.value.setHex(paint.light).convertSRGBToLinear();
    uniforms.uDark.value.setHex(paint.dark).convertSRGBToLinear();
    const tyres = TYRES[id] || TYRES.redBlack;
    if (tyres.halo) uniforms.uEdge.value = tyres.limit;
    uniforms.uTyre.value = tyres.tyre;
    uniforms.uRimMix.value = tyres.rimMix;
    uniforms.uBand.value.setHex(tyres.band).convertSRGBToLinear();
    uniforms.uRim.value.setHex(tyres.rim).convertSRGBToLinear();
    const decals = createDecals(id);
    if (decals) { uniforms.uDecal.value = decals.map; uniforms.uSplit.value = decals.split; }
    let radius = 0.07;
    model.traverse(mesh => {
        if (!mesh.isMesh || !mesh.material.isMeshStandardMaterial) return;
        mesh.geometry.computeBoundingBox();
        const { min, max } = mesh.geometry.boundingBox, length = max.x - min.x, middle = (min.x + max.x) / 2;
        const place = ([x, y, r, inner]) => [middle + x * length, min.y + y * length, r * length, inner * length];
        const front = place(wheels.front), rear = place(wheels.rear);
        uniforms.uFrame.value.set(middle, min.y, length);
        uniforms.uFront.value.fromArray(front);
        uniforms.uRear.value.fromArray(rear);
        separateWheels(mesh.geometry, front, rear, tyres.limit, tyres.halo || tyres.limit);
        if (rival) {
            if (id === 'kysman') smoothNormals(mesh.geometry);
            roundTyres(mesh.geometry, front, rear, tyres.tyre);
        }
        radius = wheels.rear[2];

        let material = mesh.material;
        if (!lite) {
            material = new THREE.MeshPhysicalMaterial();
            THREE.MeshStandardMaterial.prototype.copy.call(material, mesh.material);
            material.defines = { STANDARD: '', PHYSICAL: '' };
            material.clearcoat = 1;
            material.clearcoatRoughness = 0.05;
            mesh.material = material;
        }
        material.onBeforeCompile = shader => {
            Object.assign(shader.uniforms, uniforms);
            shader.vertexShader = shader.vertexShader
                .replace('#include <common>', '#include <common>' + VERTEX_HEAD)
                .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfindWheel(position);\nvSpot = vec3((position.x - uFrame.x) / uFrame.z, (position.y - uFrame.y) / uFrame.z, position.z / uFrame.z);\nvFacing = objectNormal;\nif (lookWheel > 0.5) objectNormal = turnWheel(objectNormal);')
                .replace('#include <begin_vertex>', '#include <begin_vertex>\nif (lookWheel > 0.5) transformed = lookCenter + turnWheel(transformed - lookCenter);');
            shader.fragmentShader = shader.fragmentShader
                .replace('#include <common>', '#include <common>' + FRAGMENT_HEAD)
                .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>' + SURFACE)
                // 뭉개진 글씨의 요철도 타이어에서는 쓰지 않는다.
                .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(mix(normal, geometryNormal, max(max(lookTyre, lookHub * uRimMix * 0.7), lookSolid * 0.75)));')
                .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + GLOW)
                .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef CLEARCOAT\nmaterial.clearcoat *= lookPaint;\n#endif');
        };
        material.customProgramCacheKey = () => 'car-' + lite;
        material.envMapIntensity = 1.15;
    });

    return {
        shadow: contactShadow(),
        /** speed: 단위/초, steer: -1(왼쪽)~1(오른쪽), heat: 0~1. size는 화면에서의 차 길이 */
        update(dt, { speed, steer = 0, heat = 0, size = 8 }) {
            // 실제 회전수로 돌리면 화면 주사율 때문에 거꾸로 도는 것처럼 보여 상한을 둔다.
            const rate = speed / (radius * size);
            uniforms.uSpin.value = (uniforms.uSpin.value + Math.sign(rate) * Math.min(38, Math.abs(rate)) * dt) % (Math.PI * 2);
            uniforms.uSteer.value += (-steer * 0.38 - uniforms.uSteer.value) * Math.min(1, dt * 14);
            uniforms.uHeat.value += (heat - uniforms.uHeat.value) * Math.min(1, dt * (heat > uniforms.uHeat.value ? 3 : 0.9));
        },
        /** 타이어 옆면 띠 색. null이면 원래 색 */
        set band(color) { if (tyres.band) uniforms.uBand.value.set(color ?? tyres.band).convertSRGBToLinear(); },
        set studio(value) { uniforms.uStudio.value = value; },
    };
}
