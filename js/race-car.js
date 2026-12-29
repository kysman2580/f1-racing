import * as THREE from 'three';
import { createDecals } from './livery.js';
import { contactShadow } from './car-look.js';
import { LIVERIES } from './car-liveries.js';
import { FEW } from './nearest-lamps.js';
import { LAMP_HEAD, LAMP_LIGHT, floodlight, lampShadows } from './floodlit.js';
import { useShade } from './shade.js';
import { NIGHT, WET } from './track-look.js';

// tools/build-car.mjs가 만든 차. 도색은 그림이 아니라 차 위의 좌표로 계산해 가까이서 봐도 경계가 또렷하다.
const SCALE = 0.00004, LENGTH = 1.9, SHUTTER = 0.62 / 60; // 한 장을 찍는 동안 셔터가 열린 시간(초). js/cinema.js와 같다

/** 바퀴 넷을 제자리에 놓아 한 덩어리로 묶는다. 구르고 꺾이는 것은 WHEEL_TURN이 그릴 때 계산한다. 순서: 앞 좌우, 뒤 좌우 */
function joinWheels(front, rear, seats) {
    const list = [front, front, rear, rear], total = list.reduce((n, g) => n + g.attributes.position.count, 0), joined = new THREE.BufferGeometry();
    const position = new Float32Array(total * 3), normal = new Int8Array(total * 4), info = new Uint8Array(total * 4), which = new Uint8Array(total), index = [];
    let from = 0;
    list.forEach((g, i) => {
        const { x, y, z, side } = seats[i], p = g.attributes.position, n = g.attributes.normal.array, near = g.index.array;
        for (let k = 0; k < p.count; k++) { position.set([p.array[k * 3] + x, p.array[k * 3 + 1] + y, p.array[k * 3 + 2] * side + z], (from + k) * 3); normal.set([n[k * 4], n[k * 4 + 1], Math.max(-127, n[k * 4 + 2]) * side, 0], (from + k) * 4); }
        info.set(g.attributes.aInfo.array.subarray(0, p.count * 4), from * 4); which.fill(i, from, from + p.count);
        for (let k = 0; k < near.length; k += 3) index.push(from + near[k], from + near[k + (side > 0 ? 1 : 2)], from + near[k + (side > 0 ? 2 : 1)]); // 뒤집힌 쪽은 면의 앞뒤도 바꾼다
        from += p.count;
    });
    joined.setAttribute('position', new THREE.BufferAttribute(position, 3)); joined.setAttribute('normal', new THREE.BufferAttribute(normal, 4, true));
    joined.setAttribute('aInfo', new THREE.BufferAttribute(info, 4, true)); joined.setAttribute('aWheel', new THREE.BufferAttribute(which, 1));
    joined.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
    return joined;
}

export async function loadRaceCar(url) {
    const file = await fetch(url);
    if (!file.ok) throw new Error(url + ' ' + file.status);
    const buffer = await new Response(file.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
    const count = new Uint32Array(buffer, 0, 1)[0], sizes = new Uint32Array(buffer, 4, count * 2);
    let at = 4 + count * 8;
    const take = (Type, n) => { const a = new Type(buffer, at, n); at += a.byteLength; return a; };
    const [body, parts, front, rear, glass] = Array.from({ length: count }, (_, i) => {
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
    const { ground, wheels: hubs } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, at))); // 바퀴 자리와 바닥 높이
    const car = new THREE.Group(), shell = new THREE.Mesh(body), fittings = new THREE.Mesh(parts);
    const seats = ['front', 'rear'].flatMap(name => [1, -1].map(side => ({ x: hubs[name].x, y: hubs[name].y, z: hubs[name].inner * side, side }))), wheels = new THREE.Mesh(joinWheels(front, rear, seats));
    car.add(shell, fittings, wheels);
    const screen = glass ? new THREE.Mesh(glass) : null;
    if (screen) car.add(screen);
    Object.defineProperty(car.userData, 'parts', { value: { shell, fittings, wheels, seats, screen, ground, radius: [hubs.front.r, hubs.rear.r] } });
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
uniform vec3 uBase, uWave, uLine, uAccent, uRim, uBand, uPlate;
uniform float uNight, uHeat, uStudio, uGlow, uGround;
uniform vec4 uSideBox, uTopBox; uniform vec2 uDecalScale;
#ifdef CAR_WHEEL
varying vec3 vWheel;
#define uRadius vWheel.x
#define uSide vWheel.y
#define uWhirl vWheel.z
#endif
uniform sampler2D uDecal, uWeave, uSidewall;
varying vec3 vAt, vWay;
varying vec4 vInfo;
varying float vSky;
${LAMP_HEAD}
float carOpen, carCoat, carGlow = 0.0;
float past(float d) { float w = fwidth(d) * 0.75 + 0.00005; return smoothstep(-w, w, d); }
/** 글자 그림에서 box(왼쪽, 위, 오른쪽, 아래) 안의 at 자리를 읽는다. down: 그림에서 이 칸이 시작하는 높이 */
vec4 decalAt(vec2 at, vec4 box, float down) { vec2 near = step(box.xy, at) * step(at, box.zw); return texture2D(uDecal, vec2(at.x - box.x, down + at.y - box.y) * vec2(uDecalScale.x, -uDecalScale.y) + vec2(0.0, 1.0)) * near.x * near.y; }
float weaveAt() {
    vec3 w = pow(abs(normalize(vWay)), vec3(6.0)); w /= w.x + w.y + w.z;
    vec3 p = vAt * 62.0;
    return dot(vec3(texture2D(uWeave, p.zy).r, texture2D(uWeave, p.xz).r, texture2D(uWeave, p.xy).r), w);
}
float seam(float d) { return 1.0 - smoothstep(0.0004, 0.0011 + fwidth(d) * 0.6, abs(d)); }
/** 방열 구멍 여러 줄. at: 한가운데에서의 자리, wide·far: 반폭과 반길이 */
float louvre(vec2 at, float wide, float far) { float n = fract(at.x / 0.0155); return (1.0 - smoothstep(0.3, 0.4, abs(n - 0.5))) * past(wide - abs(at.y)) * past(far - abs(at.x)) * smoothstep(0.2, 0.5, n); }`;

/** 재질 번호(tag)별 색과 거칠기, 그리고 차체의 도색 */
const look = paint => `
float tag = floor(vInfo.g * 255.0 + 0.5);
carOpen = vInfo.r;
vec3 way = normalize(vWay);
float carbon = weaveAt();
vec3 carbonColour = vec3(0.0105, 0.011, 0.012) * (0.45 + 0.9 * carbon);
vec3 colour = carbonColour; float rough = 0.36 + 0.14 * (1.0 - carbon), metal = 0.0; carCoat = 0.75;
#ifdef CAR_WHEEL
    float r = length(vAt.xy) / uRadius;
    if (tag > 4.5 && tag < 5.5) {
        // 고무: 접지면은 닳아 조금 밝고 거칠다
        float side = smoothstep(0.55, 0.8, way.z);
        colour = mix(vec3(0.0165), vec3(0.0245, 0.024, 0.0235), smoothstep(0.93, 0.99, r)); rough = mix(0.93, 0.74, side); carCoat = 0.0;
        vec2 at = vec2(atan(vAt.y, vAt.x) / 6.2831853 * uSide, (r - 0.68) / 0.27);
        if (at.y > 0.02 && at.y < 0.98 && way.z > 0.2) {
            vec2 nearX = dFdx(vAt.xy) * 1.3, nearY = dFdy(vAt.xy) * 1.3; vec4 mark = textureGrad(uSidewall, at, nearX, nearY);
            if (uWhirl > 0.02) { // 빨리 구르면 글자와 띠가 둘레를 따라 번져 고리가 된다
                for (int i = 1; i < 6; i++) mark += textureGrad(uSidewall, at + vec2((float(i) - 2.5) / 5.0 * uWhirl / 6.2831853, 0.0), nearX, nearY);
                mark = mix(mark / 6.0, vec4(0.8 * (1.0 - smoothstep(0.07, 0.11, abs(at.y - 0.523))), 0.1 * (1.0 - smoothstep(0.1, 0.23, abs(at.y - 0.516))), 0.0, 1.0), smoothstep(0.5, 1.7, uWhirl));
            }
            vec2 seen = mix(smoothstep(0.35, 0.65, mark.rg), mark.rg, smoothstep(0.02, 0.2, uWhirl));
            colour = mix(colour, uBand, seen.r * 0.95);
            colour = mix(colour, vec3(0.62), seen.g * 0.9);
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
        ${paint.body}
        rough = 0.26; carCoat = 1.0;

        // 글자와 번호: 옆면은 좌우에서, 윗면은 위에서 비춰 붙인다
        vec3 spot = vec3(x, y - uGround, vAt.z) / ${LENGTH.toFixed(3)};
        vec4 decal = vec4(0.0);
        if (way.y > 0.55 && ${paint.top}) decal = decalAt(spot.xz, uTopBox, 2.0 * (uSideBox.w - uSideBox.y)); // 코의 둥근 어깨까지는 윗면이다. 옆면을 먼저 보면 윗면 번호의 양 끝이 잘린다
        else if (abs(way.z) > 0.24 && ${paint.side}) decal = decalAt(vec2(spot.x, -spot.y), uSideBox, way.z > 0.0 ? 0.0 : uSideBox.w - uSideBox.y);
        colour = mix(colour, pow(min(decal.rgb / max(decal.a, 0.001), vec3(1.0)), vec3(2.2)), smoothstep(0.3, 0.7, decal.a));

        // 판 사이의 틈, 방열 구멍, 아래쪽 카본, 조종석 안과 공기 흡입구
        float gap = 0.0, slits = 0.0, under = -1.0, bare = 0.0, inside = 0.0, edge = 1.0, deep = smoothstep(0.56, 0.4, carOpen);
        ${paint.detail}
        colour *= 1.0 - 0.72 * gap;
        colour = mix(colour, vec3(0.004), slits);
        bare = max(bare, past(under - y));
        colour = mix(colour, carbonColour, bare); rough = mix(rough, 0.4, bare); carCoat = mix(carCoat, 0.55, bare);
        colour = mix(colour, uLine, past(y - under) * (1.0 - past(y - under - 0.004)) * edge);
        colour = mix(colour, vec3(0.007), inside); rough = mix(rough, 0.9, inside); carCoat *= 1.0 - inside;
    }
    else if (tag < 1.5) { }
    else if (tag < 3.5) { colour = tag < 2.5 ? uAccent : uPlate; rough = 0.27; carCoat = 1.0; ${paint.trim} }
    else if (tag < 4.5) { colour = vec3(0.55, 0.58, 0.62); rough = 0.05; metal = 1.0; carCoat = 0.0; }
    else if (tag < 5.5) { colour = vec3(0.012); rough = 0.7; carCoat = 0.0; }
    else if (tag < 6.5) { colour = vec3(0.25, 0.004, 0.004); carGlow = 0.4 + uGlow; }
    else { colour = vec3(0.34, 0.29, 0.25); rough = 0.32; metal = 1.0; carCoat = 0.0; }
#endif
diffuseColor.rgb = colour;
metalnessFactor = metal;
roughnessFactor = rough;`;

/** 바퀴의 꼭짓점을 축을 중심으로 굴리고(uRoll.x, 뒤는 uRoll.z) 앞바퀴는 꺾는다(uRoll.y). uWhirl: 앞뒤 바퀴가 번지는 각도. uSeats: 축의 자리와 좌우(±1) */
const WHEEL_HEAD = 'attribute float aWheel; uniform vec4 uSeats[4], uOn; uniform vec3 uRoll; uniform vec2 uRadii, uWhirl; varying vec3 vWheel;\nvec3 rollWheel(vec3 p, vec4 seat) { float a = aWheel < 1.5 ? uRoll.x : uRoll.z, c = cos(a), s = sin(a), t = aWheel < 1.5 ? uRoll.y : 0.0, u = cos(t), v = sin(t); p = vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z * seat.w); return vec3(u * p.x + v * p.z, p.y, u * p.z - v * p.x); }';

function materialFor(kind, uniforms, lite, id) {
    const wheel = kind !== 'body', material = lite ? new THREE.MeshStandardMaterial() : new THREE.MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.04 });
    material.onBeforeCompile = shader => {
        Object.assign(shader.uniforms, uniforms, { uNight: NIGHT, uWet: WET }); useShade(shader);
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nattribute vec4 aInfo;\nvarying vec4 vInfo;\nvarying vec3 vAt, vWay;\nvarying float vSky;\nuniform sampler2D uShade; uniform vec4 uShadeArea; uniform float uNight, uWet;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvInfo = aInfo; vAt = position; vWay = normal;\n{ vec3 stand = (modelMatrix * vec4(position, 1.0)).xyz; float open = texture2D(uShade, (stand.xz - uShadeArea.xy) * uShadeArea.zw).r; vSky = mix(1.0, smoothstep(0.1, 0.85, open), (1.0 - uWet) * (1.0 - uNight)); }');
        if (wheel) shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\n' + WHEEL_HEAD)
            .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec4 seat = uSeats[int(aWheel + 0.5)]; vec3 restNormal = vec3(normal.xy, normal.z * seat.w); objectNormal = rollWheel(restNormal, seat);')
            .replace('vAt = position; vWay = normal;', 'vAt = position - seat.xyz; vAt.z *= seat.w; vWay = restNormal; vWheel = vec3(aWheel < 1.5 ? uRadii.x : uRadii.y, -seat.w, aWheel < 1.5 ? uWhirl.x : uWhirl.y); transformed = seat.xyz + rollWheel(vAt, seat) * uOn[int(aWheel + 0.5)];');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', '#include <common>' + HEAD)
            .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n{' + look(LIVERIES[id]) + '}')
            .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
                ${wheel ? 'totalEmissiveRadiance += vec3(1.5, 0.3, 0.035) * carGlow;' : 'totalEmissiveRadiance += vec3(1.7, 0.03, 0.02) * carGlow;'}
                totalEmissiveRadiance += vec3(0.13, 0.16, 0.21) * pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 4.0) * uStudio * carOpen;`)
            .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef CLEARCOAT\nmaterial.clearcoat *= carCoat;\nif (vInfo.g < 0.0137) material.specularColor *= 0.3; // 도장은 투명한 겉면이 반짝이고, 속의 색은 하늘빛에 바래지 않는다\n#endif')
            // 필름 색 보정은 밝은 빨강을 분홍으로 바꾼다. 밝기만 누르고 도장의 색은 지킨다
            .replace('#include <tonemapping_fragment>', `
                #ifdef TONE_MAPPING
                    vec3 lit = gl_FragColor.rgb; float peak = max(lit.r, max(lit.g, lit.b)) + 1e-5;
                    gl_FragColor.rgb = mix(toneMapping(lit), lit / peak * toneMapping(vec3(peak)).g, 0.75);
                #endif`)
            // 틈과 안쪽일수록 하늘빛과 반사가 덜 든다
            .replace('#include <aomap_fragment>', `
                float shade = carOpen * carOpen * 1.08;
                reflectedLight.indirectDiffuse *= min(1.0, shade);
                float shine = saturate(pow(saturate(dot(geometry.normal, geometry.viewDir)) + carOpen, exp2(-16.0 * material.specularRoughness - 1.0)) - 1.0 + carOpen) * smoothstep(0.1, 0.75, carOpen);
                // 나무 그늘에서는 해가 가리고, 하늘도 잎에 덮여 차에 덜 비친다
                reflectedLight.indirectSpecular *= shine * (0.3 + 0.7 * vSky) * (1.0 - mix(0.05, 0.5, smoothstep(0.15, 0.75, saturate(dot(geometry.normal, geometry.viewDir)))) * step(vInfo.g, 0.0137) * (1.0 - uNight) * (1.0 - uStudio)); // 한낮의 흰 구름이 도장 색을 덮지 않게 마주 보는 면만 누른다. 비스듬한 면에는 하늘과 숲이 또렷이 비친다
                reflectedLight.indirectDiffuse *= 0.62 + 0.38 * vSky;
                reflectedLight.directSpecular *= vSky; reflectedLight.directDiffuse *= 0.15 + 0.85 * vSky;
                reflectedLight.directDiffuse *= smoothstep(-0.15, 0.6, carOpen);${LAMP_LIGHT}`);
    };
    material.defines = { ...material.defines, ...(wheel ? { CAR_WHEEL: '' } : {}) };
    material.customProgramCacheKey = () => 'race-car-' + kind + lite + (wheel ? '' : id);
    material.envMapIntensity = 1.15;
    return material;
}

/** 빨리 구르는 바퀴의 살은 낱낱이 보이지 않고 비쳐 보이는 원판이 된다. 가운데 너트는 비워 둔다 */
function whirlTexture(rim) {
    const N = 128, canvas = document.createElement('canvas'); canvas.width = canvas.height = N;
    const g = canvas.getContext('2d'), f = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2), tone = (v, a) => `rgba(${rim.map(c => Math.round(255 * Math.min(1, v * (0.35 + 0.65 * c)))).join()},${a})`;
    for (const [at, v, a] of [[0, 0.2, 0], [0.15, 0.2, 0], [0.24, 0.26, 0.9], [0.4, 0.2, 0.86], [0.62, 0.17, 0.8], [0.8, 0.2, 0.8], [0.9, 0.42, 0.88], [0.95, 0.3, 0.9], [1, 0.1, 0]]) f.addColorStop(at, tone(v, a));
    g.fillStyle = f; g.fillRect(0, 0, N, N);
    const map = new THREE.CanvasTexture(canvas); map.encoding = THREE.sRGBEncoding; return map;
}
const RIM = 0.665; // 타이어를 뺀 바퀴의 반지름
/** 바퀴 넷의 바깥 면에 붙는 원판. 순서와 자리는 seats와 같다 */
function whirlDiscs(wheels, seats, radius, colour) {
    const { position, aWheel } = wheels.geometry.attributes, out = [0, 0, 0, 0];
    for (let k = 0; k < position.count; k++) { const w = aWheel.getX(k), q = seats[w], r = Math.hypot(position.getX(k) - q.x, position.getY(k) - q.y) / radius[w >> 1]; if (r > 0.2 && r < 0.6) out[w] = Math.max(out[w], (position.getZ(k) - q.z) * q.side); }
    const map = whirlTexture(colour), pair = [0, 1].map(() => new THREE.MeshStandardMaterial({ map, transparent: true, opacity: 0, depthWrite: false, roughness: 0.38, metalness: 0.35 })); // 앞바퀴와 뒷바퀴
    return seats.map((q, i) => {
        const disc = new THREE.Mesh(shared.disc ||= new THREE.CircleGeometry(1, 40), pair[i >> 1]), hub = new THREE.Group();
        disc.scale.setScalar(radius[i >> 1] * RIM); disc.position.z = (out[i] + 0.0015) * q.side; if (q.side < 0) disc.rotation.y = Math.PI;
        hub.position.set(q.x, q.y, q.z); hub.add(disc); hub.visible = false; disc.renderOrder = 2; return hub;
    });
}

let shared = null;
/** 재질을 입히고 바퀴를 움직이는 조종기를 돌려준다. dressCar와 쓰는 법이 같다. */
export function dressRaceCar(car, id, { lite }) {
    const { shell, fittings, wheels, seats, screen, ground, radius } = car.userData.parts, paint = LIVERIES[id], colour = hex => ({ value: new THREE.Color(hex).convertSRGBToLinear() });
    shared ||= { weave: weaveTexture(), sidewall: sidewallTexture() };
    const decals = createDecals(id);
    const uniforms = {
        uBase: colour(paint.base), uWave: colour(paint.wave), uLine: colour(paint.line), uAccent: colour(paint.accent), uRim: colour(paint.rim), uBand: colour(paint.band), uPlate: colour(paint.plate), uGround: { value: ground },
        uHeat: { value: 0 }, uStudio: { value: 0 }, uGlow: { value: 0 }, uDecal: { value: decals.map }, uSideBox: { value: decals.side }, uTopBox: { value: decals.top }, uDecalScale: { value: decals.scale }, uWeave: { value: shared.weave }, uSidewall: { value: shared.sidewall }, uLamps: { value: Array.from({ length: FEW }, () => new THREE.Vector4()) },
    };
    shell.material = fittings.material = materialFor('body', uniforms, lite, id);
    const on = new THREE.Vector4(1, 1, 1, 1), roll = new THREE.Vector3(), whirl = new THREE.Vector2();
    wheels.material = materialFor('wheel', { ...uniforms, uWhirl: { value: whirl }, uOn: { value: on }, uRoll: { value: roll }, uRadii: { value: new THREE.Vector2(...radius) }, uSeats: { value: seats.map(q => new THREE.Vector4(q.x, q.y, q.z, q.side)) } }, lite, id);
    if (screen) {
        screen.material = new THREE.MeshStandardMaterial({ color: 0x0b0f14, roughness: 0.03, metalness: 0.0, transparent: true, opacity: 0.3, depthWrite: false, envMapIntensity: 1.6 });
        screen.renderOrder = 2;
    }
    const discs = whirlDiscs(wheels, seats, radius, uniforms.uRim.value.toArray()); car.add(...discs);
    const shadow = contactShadow(); let spin = 0, turn = 0, drive = 0, cast = null;
    return {
        shadow,
        /** 그림자를 차의 크기(폭, 길이)에 맞춘다 */
        fit(wide, long) {
            shadow.scale.set(wide * 1.25, long * 1.12, 1);
            cast = lampShadows(wide / 2); cast.mesh.scale.set(1 / shadow.scale.x, 1 / shadow.scale.y, 1); shadow.add(cast.mesh);
        },
        /** 밤의 조명탑이 비추는 모습. car: 차를 담은 그룹 */
        floodlight(car, weather, near) { floodlight(car, weather, uniforms.uLamps.value, cast, near); },
        update(dt, { speed, steer = 0, heat = 0, size = 8, near = true, burn = 0 }) {
            const rate = speed / (radius[0] / LENGTH * size);
            spin = (spin + Math.sign(rate) * Math.min(38, Math.abs(rate)) * dt) % (Math.PI * 2);
            turn += (-steer * 0.38 - turn) * Math.min(1, dt * 14);
            const rear = Math.abs(rate) + burn * 85; // 출발할 때 헛도는 뒷바퀴 (burn: 0~1)
            drive = (drive + Math.sign(rate || 1) * Math.min(38, rear) * dt) % (Math.PI * 2);
            roll.set(spin, turn, drive);
            whirl.set(Math.abs(rate), rear).multiplyScalar(SHUTTER).clampScalar(0, 6.28);
            discs.forEach((d, i) => {
                const seen = Math.max(0, Math.min(1, (whirl.getComponent(i >> 1) - 0.35) / 1.1)); d.children[0].material.opacity = seen;
                d.visible = near && seen > 0.01; if (i < 2) d.rotation.y = turn;
            });
            uniforms.uHeat.value += (heat - uniforms.uHeat.value) * Math.min(1, dt * (heat > uniforms.uHeat.value ? 3 : 0.9));
        },
        set band(value) { uniforms.uBand.value.set(value ?? paint.band).convertSRGBToLinear(); },
        /** 바퀴를 달거나 뗀다. i: 왼쪽 앞, 오른쪽 앞, 왼쪽 뒤, 오른쪽 뒤 */
        mount(i, there) { on.setComponent(i, there ? 1 : 0); },
        /** 비 오는 날 켜는 뒤쪽 등. 0~1 */
        set lamp(value) { uniforms.uGlow.value = value * 5; },
        set studio(value) { uniforms.uStudio.value = value; },
    };
}
