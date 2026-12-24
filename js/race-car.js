import * as THREE from 'three';
import { createDecals, DECAL } from './livery.js';
import { contactShadow } from './car-look.js';

// tools/build-car.mjs가 만든 차. 도색은 그림이 아니라 차 위의 좌표로 계산해 가까이서 봐도 경계가 또렷하다.
const SCALE = 0.00004, LENGTH = 1.9, GROUND = -0.2025;
const WHEELS = { front: [-0.518, -0.083, 0.206, 0.147], rear: [0.712, -0.083, 0.19, 0.18] }; // x, y, 안쪽 면의 z, 폭
const RADIUS = 0.1195;

/** 차마다 다른 색: base 바탕, wave 물결 띠, line 띠 테두리, accent 날개, rim 휠의 날 */
const PAINT = {
    redBlack: { base: 0xa3060c, wave: 0xe9ebee, line: 0x101114, accent: 0xa3060c, rim: 0x2a2c31, band: 0xc40c14 },
};

export async function loadRaceCar(url) {
    const file = await fetch(url);
    if (!file.ok) throw new Error(url + ' ' + file.status);
    const buffer = await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const count = new Uint32Array(buffer, 0, 1)[0], sizes = new Uint32Array(buffer, 4, count * 2);
    let at = 4 + count * 8;
    const take = (Type, n) => { const a = new Type(buffer, at, n); at += a.byteLength; return a; };
    const [body, parts, front, rear] = Array.from({ length: count }, (_, i) => {
        const n = sizes[i * 2], raw = take(Int16Array, n * 3 + n % 2), normal = take(Int8Array, n * 4), info = take(Uint8Array, n * 4), index = take(Int32Array, sizes[i * 2 + 1]);
        const position = new Float32Array(n * 3);
        for (let k = 0; k < position.length; k++) position[k] = raw[k] * SCALE;
        for (let k = 1; k < index.length; k++) index[k] += index[k - 1];
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(position, 3));
        g.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
        g.setAttribute('aInfo', new THREE.BufferAttribute(info, 4, true));
        g.setIndex(new THREE.BufferAttribute(new Uint32Array(index.buffer, index.byteOffset, index.length), 1));
        return g;
    });
    const car = new THREE.Group(), shell = new THREE.Mesh(body), fittings = new THREE.Mesh(parts), wheels = [];
    car.add(shell, fittings);
    for (const [name, geometry] of [['front', front], ['rear', rear]]) for (const side of [1, -1]) {
        const [x, y, z] = WHEELS[name], pivot = new THREE.Group(), wheel = new THREE.Mesh(geometry);
        pivot.position.set(x, y, z * side);
        pivot.scale.z = side;
        pivot.add(wheel);
        car.add(pivot);
        wheels.push({ pivot, wheel, front: name === 'front', side });
    }
    Object.defineProperty(car.userData, 'parts', { value: { shell, fittings, wheels } });
    return car;
}

/** 능직 카본 무늬 */
function weaveTexture() {
    const N = 64, canvas = document.createElement('canvas'), s = N / 8;
    canvas.width = canvas.height = N;
    const g = canvas.getContext('2d');
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const v = (x + y) % 4 < 2 ? 205 + (x * 13 % 3) * 14 : 96; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x * s, y * s, s, s); }
    const map = new THREE.CanvasTexture(canvas);
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;
    return map;
}
/** 타이어 옆면: 가로가 둘레, 세로가 안쪽에서 바깥쪽. 빨강=띠, 초록=흰 글자 */
function sidewallTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 2048; canvas.height = 128;
    const g = canvas.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 128);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const k of [0, 1]) {
        g.fillStyle = '#f00';
        g.fillRect(k * 1024 + 190, 50, 644, 22);
        g.fillStyle = '#0f0';
        g.save(); g.translate(k * 1024, 62);
        for (const x of [0, 1024]) { g.save(); g.translate(x, 0); g.scale(1.25, 1); g.font = 'italic 900 62px "Titillium Web", "Arial Black", sans-serif'; g.fillText('KYSMAN', 0, 0); g.restore(); }
        g.restore();
    }
    const map = new THREE.CanvasTexture(canvas);
    map.wrapS = THREE.RepeatWrapping;
    map.anisotropy = 8;
    return map;
}

const HEAD = `
uniform vec3 uBase, uWave, uLine, uAccent, uRim, uBand;
uniform float uHeat, uStudio, uSplit, uGlow;
uniform sampler2D uDecal, uWeave, uSidewall;
varying vec3 vAt, vWay;
varying vec4 vInfo;
float carOpen, carCoat, carGlow = 0.0;
float past(float d) { float w = fwidth(d) * 0.75 + 0.00005; return smoothstep(-w, w, d); }
float weaveAt() {
    vec3 w = pow(abs(normalize(vWay)), vec3(6.0)); w /= w.x + w.y + w.z;
    vec3 p = vAt * 62.0;
    return dot(vec3(texture2D(uWeave, p.zy).r, texture2D(uWeave, p.xz).r, texture2D(uWeave, p.xy).r), w);
}
float seam(float d) { return 1.0 - smoothstep(0.0004, 0.0011 + fwidth(d) * 0.6, abs(d)); }`;

/** 재질 번호(tag)별 색과 거칠기, 그리고 차체의 도색 */
const LOOK = `
float tag = floor(vInfo.g * 255.0 + 0.5);
carOpen = vInfo.r;
vec3 way = normalize(vWay);
float carbon = weaveAt();
vec3 carbonColour = vec3(0.0105, 0.011, 0.012) * (0.45 + 0.9 * carbon);
vec3 colour = carbonColour; float rough = 0.36 + 0.14 * (1.0 - carbon), metal = 0.0; carCoat = 0.75;
#ifdef CAR_WHEEL
    float r = length(vAt.xy) / ${RADIUS.toFixed(4)};
    if (tag > 4.5 && tag < 5.5) {
        // 고무: 접지면은 닳아 조금 밝고 거칠다
        float side = smoothstep(0.55, 0.8, way.z);
        colour = mix(vec3(0.0165), vec3(0.0245, 0.024, 0.0235), smoothstep(0.93, 0.99, r)); rough = mix(0.93, 0.74, side); carCoat = 0.0;
        vec2 at = vec2(atan(vAt.y, vAt.x) / 6.2831853 * CAR_SIDE, (r - 0.68) / 0.27);
        if (at.y > 0.02 && at.y < 0.98 && way.z > 0.2) {
            vec4 mark = textureGrad(uSidewall, at, dFdx(vAt.xy) * 1.3, dFdy(vAt.xy) * 1.3);
            colour = mix(colour, uBand, smoothstep(0.35, 0.65, mark.r) * 0.95);
            colour = mix(colour, vec3(0.62), smoothstep(0.35, 0.65, mark.g) * 0.9);
        }
        colour *= 1.0 - 0.35 * (seam(r - 0.7) + seam(r - 0.955));
    } else if (tag < 1.5) { colour = vec3(0.012) * (0.7 + 0.5 * carbon); rough = 0.42; carCoat = 0.3; }
    else if (tag < 2.5) { colour = uRim; rough = 0.3; metal = 0.75; carCoat = 0.4; }
    else if (tag < 4.5) { colour = vec3(0.32, 0.33, 0.35); rough = 0.26; metal = 0.95; carCoat = 0.0; }
    else { colour = vec3(0.72, 0.42, 0.1); rough = 0.24; metal = 1.0; carCoat = 0.0; }
    // 제동 때 안쪽 디스크의 열이 살 사이로 비친다
    carGlow = uHeat * (1.0 - smoothstep(0.28, 0.6, r)) * smoothstep(0.12, 0.25, r) * step(tag, 1.5);
#else
    float x = vAt.x, y = vAt.y, az = abs(vAt.z);
    if (tag < 0.5) {
        // 띠: 코끝에서 가늘게 시작해 콕핏 앞에서 갈라지고, 사이드포드를 비스듬히 타고 내려간다
        float slant = x + 1.25 * y + 0.1 * az;
        float nose = 0.012 + 0.018 * smoothstep(-0.92, -0.5, x) + 0.045 * smoothstep(-0.5, -0.2, x) - az;
        float body = min(slant + 0.15 + 0.03 * sin(y * 20.0), 0.085 - slant);
        float inFront = 1.0 - past(x + 0.205 + az * 0.5);
        float wave = mix(body, nose, inFront);
        colour = mix(uBase, uWave, past(wave));
        colour = mix(colour, uLine, past(wave + 0.0075) * (1.0 - past(wave + 0.0025)));
        // 엔진 덮개의 가는 띠 두 줄
        float tail = x * 0.55 - y - 0.052;
        if (x > 0.2) colour = mix(colour, uWave, past(0.0035 - abs(tail)) );
        rough = 0.26; carCoat = 1.0;

        // 글자와 번호: 옆면은 좌우에서, 윗면은 위에서 비춰 붙인다
        vec3 spot = vec3(x / ${LENGTH.toFixed(3)}, (y - (${GROUND.toFixed(4)})) / ${LENGTH.toFixed(3)}, vAt.z / ${LENGTH.toFixed(3)});
        vec4 decal = vec4(0.0);
        if (az < 0.05 && x < 0.06) decal = vec4(0.0);
        if (abs(way.z) > 0.24 && !(az < 0.075 && x < 0.075)) decal = texture2D(uDecal, vec2(spot.x + 0.5, 1.0 - uSplit * (way.z > 0.0 ? 1.0 : 2.0) + uSplit * spot.y / ${DECAL.sideHeight.toFixed(3)}));
        else if (way.y > 0.55 && x < 0.0) decal = texture2D(uDecal, vec2(spot.x + 0.5, (1.0 - uSplit * 2.0) * (0.5 - spot.z / ${(DECAL.topHalf * 2).toFixed(3)})));
        colour = mix(colour, pow(min(decal.rgb / max(decal.a, 0.001), vec3(1.0)), vec3(2.2)), smoothstep(0.3, 0.7, decal.a));

        // 판과 판 사이의 틈
        float gap = max(seam(x + 0.372) * step(az, 0.09), max(seam(x - 0.13 - (0.13 - y) * 0.5) * step(-0.03, y) * step(0.03, x), seam(y + 0.02 + 0.1 * (x - 0.3)) * step(0.16, x) * step(x, 0.6) * step(0.4, abs(way.z))));
        gap = max(gap, seam(x + 0.236) * step(0.0, y));
        colour *= 1.0 - 0.72 * gap;

        // 사이드포드 위의 방열 구멍
        vec2 gill = vec2(x - 0.02 + az * 0.25, az - 0.158);
        if (way.y > 0.6 && y > 0.0 && x > -0.06 && x < 0.13 && abs(gill.y) < 0.024) { float n = fract(gill.x / 0.0155); float slit = (1.0 - smoothstep(0.3, 0.4, abs(n - 0.5))) * past(0.021 - abs(gill.y)) * past(0.054 - abs(gill.x)); colour = mix(colour, vec3(0.004), slit * smoothstep(0.2, 0.5, n)); }

        // 아래쪽과 바닥, 뒤쪽 끝은 카본
        float under = mix(-1.0, -0.108, step(-0.4, x) * step(y, -0.1)); under = mix(under, -0.142, smoothstep(-0.24, 0.02, x)); under = mix(under, -0.1, smoothstep(0.28, 0.5, x)); under = mix(under, 0.03, smoothstep(0.52, 0.66, x));
        float bare = max(past(under - y), max(past(x - 0.605) * past(az - 0.03), past(-0.72 - way.y) * step(y, -0.105)));
        bare = max(bare, past(x + 0.2) * past(-0.2 - way.x - 0.5 * step(0.045, y)) * past(0.03 - abs(y - 0.0)) * past(az - 0.09) * step(x, -0.1) * 0.0);
        colour = mix(colour, carbonColour, bare); rough = mix(rough, 0.4, bare); carCoat = mix(carCoat, 0.55, bare);
        colour = mix(colour, uLine, past(y - under) * (1.0 - past(y - under - 0.004)) * (1.0 - past(x - 0.6)));

        // 콕핏 안과 머리 뒤 공기 흡입구
        float inside = past(0.065 - az) * past(x + 0.166) * past(0.052 - x) * step(y, 0.075);
        inside = max(inside, past(1.0 - length(vec2(vAt.z / 0.0235, (y - 0.131) / 0.033))) * step(x, 0.15) * step(0.07, x) * step(way.x, 0.35));
        colour = mix(colour, vec3(0.007), inside); rough = mix(rough, 0.9, inside); carCoat *= 1.0 - inside;
    }
    else if (tag < 1.5) { }
    else if (tag < 2.5) { colour = uAccent; rough = 0.27; carCoat = 1.0; if (x < -0.6) colour = mix(colour, uWave, past(0.0028 - abs(y + 0.052 + 0.35 * (x + 0.74))) * step(0.32, az)); }
    else if (tag < 3.5) { float cut = y - 0.028 + (x - 0.87) * 0.55; colour = mix(carbonColour, uAccent, past(cut)); colour = mix(colour, uWave, past(cut + 0.007) * (1.0 - past(cut))); rough = 0.3; carCoat = 0.9; }
    else if (tag < 4.5) { colour = vec3(0.55, 0.58, 0.62); rough = 0.05; metal = 1.0; carCoat = 0.0; }
    else if (tag < 5.5) { colour = vec3(0.012); rough = 0.7; carCoat = 0.0; }
    else { colour = vec3(0.25, 0.004, 0.004); carGlow = 0.4 + uGlow; }
#endif
diffuseColor.rgb = colour;
metalnessFactor = metal;
roughnessFactor = rough;`;

function materialFor(kind, uniforms, lite) {
    const wheel = kind !== 'body', material = lite ? new THREE.MeshStandardMaterial() : new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.04 });
    material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms);
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 aInfo;\nvarying vec4 vInfo;\nvarying vec3 vAt, vWay;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = aInfo; vAt = position; vWay = normal;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>' + HEAD)
            .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n{' + LOOK + '}')
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                ${wheel ? 'totalEmissiveRadiance += vec3(1.5, 0.3, 0.035) * carGlow;' : 'totalEmissiveRadiance += vec3(1.7, 0.03, 0.02) * carGlow;'}
                totalEmissiveRadiance += vec3(0.13, 0.16, 0.21) * pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 4.0) * uStudio * carOpen;`)
            .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef CLEARCOAT\nmaterial.clearcoat *= carCoat;\n#endif')
            // 틈과 안쪽일수록 하늘빛과 반사가 덜 든다
            .replace('#include <aomap_fragment>', `
                float shade = carOpen * carOpen * 1.08;
                reflectedLight.indirectDiffuse *= min(1.0, shade);
                float shine = saturate(pow(saturate(dot(geometry.normal, geometry.viewDir)) + carOpen, exp2(-16.0 * material.specularRoughness - 1.0)) - 1.0 + carOpen) * smoothstep(0.1, 0.75, carOpen);
                reflectedLight.indirectSpecular *= shine;
                reflectedLight.directDiffuse *= smoothstep(-0.15, 0.6, carOpen);`);
    };
    material.defines = { ...material.defines, ...(wheel ? { CAR_WHEEL: '', CAR_SIDE: kind === 'left' ? '-1.0' : '1.0' } : {}) };
    material.customProgramCacheKey = () => 'race-car-' + kind + lite;
    material.envMapIntensity = 1.15;
    return material;
}

let shared = null;
/** 재질을 입히고 바퀴를 움직이는 조종기를 돌려준다. dressCar와 쓰는 법이 같다. */
export function dressRaceCar(car, id, { lite }) {
    const { shell, fittings, wheels } = car.userData.parts, paint = PAINT[id], colour = hex => ({ value: new THREE.Color(hex).convertSRGBToLinear() });
    shared ||= { weave: weaveTexture(), sidewall: sidewallTexture() };
    const decals = createDecals(id);
    const uniforms = {
        uBase: colour(paint.base), uWave: colour(paint.wave), uLine: colour(paint.line), uAccent: colour(paint.accent), uRim: colour(paint.rim), uBand: colour(paint.band),
        uHeat: { value: 0 }, uStudio: { value: 0 }, uGlow: { value: 0 }, uDecal: { value: decals.map }, uSplit: { value: decals.split }, uWeave: { value: shared.weave }, uSidewall: { value: shared.sidewall },
    };
    shell.material = fittings.material = materialFor('body', uniforms, lite);
    const left = materialFor('left', uniforms, lite), right = materialFor('right', uniforms, lite);
    for (const w of wheels) w.wheel.material = w.side > 0 ? left : right;
    let spin = 0, turn = 0;
    return {
        shadow: contactShadow(),
        update(dt, { speed, steer = 0, heat = 0, size = 8 }) {
            const rate = speed / (RADIUS / LENGTH * size);
            spin = (spin + Math.sign(rate) * Math.min(38, Math.abs(rate)) * dt) % (Math.PI * 2);
            turn += (-steer * 0.38 - turn) * Math.min(1, dt * 14);
            for (const w of wheels) { w.wheel.rotation.z = spin; if (w.front) w.pivot.rotation.y = turn; }
            uniforms.uHeat.value += (heat - uniforms.uHeat.value) * Math.min(1, dt * (heat > uniforms.uHeat.value ? 3 : 0.9));
        },
        set band(value) { uniforms.uBand.value.set(value ?? paint.band).convertSRGBToLinear(); },
        set studio(value) { uniforms.uStudio.value = value; },
    };
}
