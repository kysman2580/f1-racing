import * as THREE from 'three';
import { MATTE_LIGHT } from './light-chunks.js';
import { plantForest } from './forest.js';
import { facadeOf } from './pit-facade.js';
import { hospitality, stoneWall } from './stone-wall.js';
import { SHADE_CODE, SHADE_HEAD, cloudNoise, useShade } from './shade.js';

const SIZE = 512;

/** 노면이 젖은 정도(0~1). 모든 노면 재질이 함께 쓴다. */
export const WET = { value: 0 };
/** 밤(0~1)과, 노면에 비칠 불빛. 앞의 LAMP_COUNT개는 조명탑, 나머지는 앞차의 빨간 등 */
export const NIGHT = { value: 0 };
export const LAMP_COUNT = 6;
const LIGHT_COUNT = LAMP_COUNT + 2;
export const LIGHTS = { at: { value: Array.from({ length: LIGHT_COUNT }, () => new THREE.Vector3(0, -1e4, 0)) }, colour: { value: Array.from({ length: LIGHT_COUNT }, () => new THREE.Color(0, 0, 0)) } };

/** 잎과 풀은 비스듬히 봐도 번들거리지 않는다. */
const matte = shader => { shader.fragmentShader = shader.fragmentShader.replace('#include <lights_physical_pars_fragment>', MATTE_LIGHT); };

/** 이어 붙여도 경계가 보이지 않는 노이즈 한 장. cells는 SIZE의 약수여야 한다. */
function tileNoise(cells, random) {
    const grid = Float32Array.from({ length: cells * cells }, random);
    const out = new Float32Array(SIZE * SIZE), step = SIZE / cells;
    const ease = Float32Array.from({ length: step }, (_, i) => { const t = i / step; return t * t * (3 - 2 * t); });
    for (let y = 0, k = 0; y < SIZE; y++) {
        const y0 = (y / step | 0) * cells, y1 = (y0 + cells) % (cells * cells), fy = ease[y % step];
        for (let x = 0; x < SIZE; x++, k++) {
            const x0 = x / step | 0, x1 = (x0 + 1) % cells, fx = ease[x % step];
            const a = grid[y0 + x0] + (grid[y0 + x1] - grid[y0 + x0]) * fx;
            const b = grid[y1 + x0] + (grid[y1 + x1] - grid[y1 + x0]) * fx;
            out[k] = a + (b - a) * fy;
        }
    }
    return out;
}

/** R: 고운 알갱이, G: 넓은 얼룩, B: 굵은 자갈. 내려받지 않고 실행할 때 만든다. */
function createDetailTexture(anisotropy) {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const [grain, stone, broad, patch, pebble] = [256, 128, 8, 32, 64].map(cells => tileNoise(cells, random));
    const data = new Uint8Array(SIZE * SIZE * 4);
    for (let k = 0, i = 0; k < grain.length; k++, i += 4) {
        data[i] = 255 * (random() * 0.45 + grain[k] * 0.55);
        data[i + 1] = 255 * (broad[k] * 0.6 + patch[k] * 0.4);
        data[i + 2] = 255 * Math.min(1, Math.max(0, (stone[k] * 0.6 + pebble[k] * 0.4 - 0.3) * 1.8));
        data[i + 3] = 255;
    }
    const texture = new THREE.DataTexture(data, SIZE, SIZE, THREE.RGBAFormat);
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = Math.min(4, anisotropy); // 잡음 무늬라 더 또렷하게 읽어도 차이가 없고, 바닥마다 여러 번 읽어 비싸다
    texture.needsUpdate = true;
    return texture;
}

/** 바닥 사진(Poly Haven, CC0). 원래 색은 그대로 두고 사진의 결만 곱한다. mean: 사진의 평균색, scale: 1단위에 몇 장, amount: 결의 세기, relief: 요철 */
const PHOTOS = {
    grass: { file: 'grass', mean: [0.3254, 0.2394, 0.1051], scale: 0.17, amount: 0.8, relief: 0.9 },
    rough: { file: 'sand', mean: [0.2967, 0.1627, 0.0736], scale: 0.15, amount: 0.85, relief: 0.9 },
    slope: { file: 'sand', mean: [0.2967, 0.1627, 0.0736], scale: 0.11, amount: 0.7, relief: 0.9 },
    bank: { file: 'sand', mean: [0.2967, 0.1627, 0.0736], scale: 0.11, amount: 0.7, relief: 0.9 },
    wild: { file: 'grass', mean: [0.3254, 0.2394, 0.1051], scale: 0.17, amount: 0.8, relief: 0.9 },
    gravel: { file: 'sand', mean: [0.2967, 0.1627, 0.0736], scale: 0.15, amount: 0.85, relief: 0.9 },
    asphalt: { file: 'asphalt', mean: [0.0132, 0.0097, 0.009], scale: 0.185, amount: 0.42, relief: 0.4 },
    wall: { file: 'concrete', mean: [0.157, 0.1359, 0.1008], scale: 0.155, amount: 0.8, relief: 0 },
};
const plain = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, THREE.RGBAFormat); t.needsUpdate = true; return t; };
const photoReady = {};
/** 사진을 받는 동안에는 평균색 한 점을 쓴다 */
function photoOf(kind, lite, anisotropy) {
    const p = PHOTOS[kind]; if (!p) return null;
    return photoReady[p.file + lite] ||= (() => {
        const colour = { value: plain(...p.mean.map(v => 255 * v ** (1 / 2.2))) }, bump = { value: plain(128, 128, 255) }, loader = new THREE.TextureLoader();
        const load = (name, slot) => loader.load(`assets/nature/${name}.webp`, t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = anisotropy; slot.value = t; });
        load(p.file + (lite ? '-s' : ''), colour); if (!lite && p.relief) load(p.file + '-n', bump);
        return { colour, bump };
    })();
}
const photoCode = (kind, place) => { const p = PHOTOS[kind], mean = `vec3(${p.mean.join(', ')})`; return `
        {
            // 가까이의 결과, 돌려서 크게 깐 두 번째 결. 겹쳐 놓으면 같은 무늬가 되풀이되는 것이 보이지 않는다
            vec3 near = pow(texture2D(uPhoto, ${place} * ${p.scale}).rgb, vec3(2.2)) / ${mean};
            vec3 broad = pow(texture2D(uPhoto, mat2(0.8, 0.6, -0.6, 0.8) * ${place} * ${(p.scale * 0.21).toFixed(4)}).rgb, vec3(2.2)) / ${mean};
            ${kind === 'asphalt' ? 'near = vec3(dot(near, vec3(0.34))); broad = vec3(dot(broad, vec3(0.34))); // 어두운 사진이라 색 잡음이 두드러진다' : ''}
            diffuseColor.rgb *= mix(vec3(1.0), min(near, vec3(3.0)), ${p.amount}) * mix(vec3(1.0), min(broad, vec3(2.0)), ${(p.amount * 0.5).toFixed(2)});
        }`; };

const SURFACES = {
    // 아스팔트: 자갈 알갱이와 넓은 얼룩. 매끈한 곳은 햇빛을 조금 반사한다.
    asphalt: `
        vec3 fine = texture2D(uDetail, vLook.xz * 0.33).rgb;
        vec3 mid = texture2D(uDetail, vLook.xz * 0.061 + 0.4).rgb;
        vec3 wide = texture2D(uDetail, vLook.zx * 0.012).rgb;
        lookHeight = fine.r * 0.45 + fine.b * 0.55;
        diffuseColor.rgb *= 0.93 + (lookHeight - 0.5) * 0.2 + (mid.b - 0.5) * 0.1 + (wide.g - 0.5) * 0.42;
        // 새로 덧댄 어두운 아스팔트
        float patched = smoothstep(0.6, 0.63, texture2D(uDetail, vLook.xz * vec2(0.0041, 0.0067) + 0.17).g);
        diffuseColor.rgb *= 1.0 - patched * 0.13;
        // 갈라진 틈을 메운 타르: 노이즈의 등고선을 따라 구불구불 이어진다
        float seam = texture2D(uDetail, vLook.xz * 0.0135 + 0.63).g + (mid.b - 0.5) * 0.02;
        float blur = fwidth(seam), sealed = (1.0 - smoothstep(0.0012, 0.0034 + blur * 1.5, abs(seam - 0.47))) * 0.0034 / (0.0034 + blur) // 멀리서는 점선으로 깨지지 않게 옅게 번진다
            * smoothstep(0.5, 0.58, texture2D(uDetail, vLook.zx * 0.0031 + 0.2).g);
        diffuseColor.rgb *= 1.0 - sealed * 0.42;
        patched = max(patched, sealed);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(0.97, 1.0, 1.05), 0.65); // 흙빛을 뺀다
        diffuseColor.rgb *= 1.0 - 0.36 * uNight * (1.0 - uWet); // 맑은 밤의 노면은 불빛 아래만 밝다
        lookRough = 0.93 - fine.b * 0.06 - wide.g * 0.14 - patched * 0.05;`,
    // 잔디: 풀결, 밝고 어두운 무리, 군데군데 마른 색
    grass: `
        vec3 fine = texture2D(uDetail, vLook.xz * vec2(0.42, 0.23)).rgb;
        vec3 mid = texture2D(uDetail, vLook.xz * 0.05).rgb;
        vec3 wide = texture2D(uDetail, vLook.zx * 0.006).rgb;
        lookHeight = fine.r * 0.7 + mid.b * 0.3;
        diffuseColor.rgb *= 0.92 + (fine.r - 0.5) * 0.9 + (mid.g - 0.5) * 0.45;
        diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))), diffuseColor.rgb, 0.8) * vec3(0.9, 0.86, 0.84); // 형광빛을 뺀다
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.32, 1.14, 0.72), smoothstep(0.45, 0.8, wide.g) * 0.55);
        lookRough = 1.0;`,
    // 가파른 비탈: 원본 그림은 넓은 얼룩만 쓰고, 드러난 바위와 흙, 이끼와 풀을 서 있는 면을 따라 입힌다
    slope: `
        vec3 lean = abs(normalize(vPlane));
        vec3 wide = texture2D(uDetail, vLook.zx * 0.007 + vLook.y * 0.004).rgb;
        vec2 at = lean.y + (wide.r - 0.5) * 0.1 > 0.75 ? vLook.xz : lean.x + (wide.g - 0.5) * 0.3 > lean.z ? vLook.zy : vLook.xy;
        lookSide = lean.y + (wide.r - 0.5) * 0.1 > 0.75 ? 0.0 : lean.x + (wide.g - 0.5) * 0.3 > lean.z ? 1.0 : 2.0;
        vec3 fine = texture2D(uDetail, at * 0.19).rgb, mid = texture2D(uDetail, at * vec2(0.031, 0.043) + 0.3).rgb;
        vec3 stain = mapTexelToLinear(texture2D(map, vUv, 3.0)).rgb;
        float light = dot(stain, vec3(0.3, 0.59, 0.11));
        vec3 earth = mix(stain, vec3(light) * vec3(1.3, 1.0, 0.68), 0.6) * 1.5 * (0.7 + fine.r * 0.3 + mid.b * 0.4);
        // 바위: 비스듬한 지층과, 노이즈의 등고선을 따라 갈라진 틈
        float layer = at.y * 0.62 + at.x * 0.13 + (mid.g - 0.5) * 7.0, ledge = fract(layer), sharp = 1.0 - smoothstep(0.25, 0.9, fwidth(layer));
        float crack = 1.0 - smoothstep(0.004, 0.03, abs(texture2D(uDetail, at * vec2(0.052, 0.027) + 0.7).g - 0.5));
        vec3 rock = mix(vec3(0.105, 0.098, 0.086), vec3(0.19, 0.172, 0.145), mid.b) * (0.7 + 0.6 * fine.b);
        rock *= mix(1.0, 0.62 + 0.55 * smoothstep(0.0, 0.3, ledge) * (1.0 - 0.35 * smoothstep(0.75, 1.0, ledge)), sharp) * (1.0 - 0.55 * crack);
        float bare = smoothstep(0.5, 0.6, (1.0 - lean.y) * 0.75 + (wide.g - 0.5) * 0.9 + (mid.b - 0.5) * 0.35 + 0.18);
        float moss = smoothstep(0.5, 0.66, mid.g * 0.55 + fine.b * 0.2 + wide.b * 0.25 + (lean.y - 0.7) * 0.35);
        vec3 green = vec3(0.062, 0.078, 0.026) * (0.55 + 0.9 * fine.r) * mix(vec3(1.0), vec3(1.5, 1.15, 0.8), wide.r);
        diffuseColor.rgb = mix(mix(earth, rock, bare), green, moss * (0.85 - 0.45 * bare));
        lookRough = 1.0;`,
    // 자갈밭, 콘크리트
    rough: `
        vec3 fine = texture2D(uDetail, vLook.xz * 0.21 + vLook.y * 0.17).rgb;
        vec3 wide = texture2D(uDetail, vLook.zx * 0.011).rgb;
        lookHeight = fine.b;
        diffuseColor.rgb *= 0.95 + (fine.r - 0.5) * 0.45 + (fine.b - 0.5) * 0.35 + (wide.g - 0.5) * 0.35;`,
    // 코너 바깥의 자갈밭: 갈퀴로 고른 고랑, 굵은 돌, 차가 헤집고 지나간 자리
    gravel: `
        vec3 fine = texture2D(uDetail, vLook.xz * 0.21).rgb;
        vec3 mid = texture2D(uDetail, vLook.zx * 0.047 + 0.2).rgb;
        vec3 wide = texture2D(uDetail, vLook.zx * 0.011).rgb;
        lookHeight = fine.b;
        diffuseColor.rgb *= 0.94 + (fine.r - 0.5) * 0.55 + (fine.b - 0.5) * 0.5 + (wide.g - 0.5) * 0.4;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11))) * vec3(1.05, 1.0, 0.93), 0.3 + 0.4 * smoothstep(0.55, 0.75, mid.b)); // 잿빛 돌이 섞인다
        float rake = dot(vLook.xz, vec2(0.8, 0.6)) * 1.7 + (mid.g - 0.5) * 5.0 + (wide.g - 0.5) * 16.0, thin = 1.0 - smoothstep(0.6, 2.2, fwidth(rake));
        float dug = smoothstep(0.56, 0.68, mid.g * 0.55 + wide.b * 0.45);
        diffuseColor.rgb *= 1.0 + sin(rake) * 0.24 * thin * (1.0 - dug);
        diffuseColor.rgb *= 0.74 - dug * 0.2;
        lookRough = 1.0;`,
    // 연석: 페인트라 색이 진하고 약간 번들거린다.
    kerb: `
        vec3 fine = texture2D(uDetail, vLook.xz * 0.3).rgb;
        vec3 wide = texture2D(uDetail, vLook.zx * 0.03).rgb;
        lookHeight = fine.r;
        diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.15)) * (1.12 - smoothstep(0.5, 0.95, wide.g) * 0.4 - (1.0 - fine.b) * 0.12);
        // 바퀴가 밟고 지나간 검은 고무와, 페인트가 벗겨져 드러난 콘크리트
        vec3 chip = texture2D(uDetail, vLook.xz * 0.11 + 0.7).rgb;
        diffuseColor.rgb *= 1.0 - smoothstep(0.42, 0.7, wide.g + (chip.g - 0.5) * 0.7) * 0.45;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.195, 0.18) * (0.7 + fine.b * 0.6), smoothstep(0.62, 0.72, chip.b * 0.5 + fine.r * 0.5) * 0.7);
        lookRough = 0.62;`,
    // 건물 벽: 콘크리트 결, 처마 밑으로 흘러내린 빗물 자국, 군데군데 때
    wall: `
        WALL_PLACE
        vec3 fine = texture2D(uDetail, at * 0.6).rgb;
        vec3 mid = texture2D(uDetail, at * 0.083 + 0.31).rgb;
        float run = texture2D(uDetail, vec2(at.x * 0.45, at.y * 0.018)).g * 0.6 + texture2D(uDetail, vec2(at.x * 0.13, at.y * 0.009) + 0.5).g * 0.4;
        diffuseColor.rgb *= 0.97 + (fine.r - 0.5) * 0.24 + (mid.b - 0.5) * 0.16 + (mid.g - 0.5) * 0.3;
        diffuseColor.rgb *= 1.0 - upright * smoothstep(0.5, 0.78, run) * vec3(0.3, 0.33, 0.37);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.5, 0.62), smoothstep(0.6, 0.9, abs(plane.y)) * step(cameraPosition.y, vLook.y)); // 발코니와 처마의 밑면: 그늘지고, 풀밭에서 되비친 초록을 덜어 낸다
        lookRough = 0.86 - (mid.g - 0.5) * 0.2;`,
    // 창문이 있는 벽: 어두운 유리에는 하늘이 비친다
    glass: `
        WALL_PLACE
        vec3 fine = texture2D(uDetail, at * 0.6).rgb;
        float light = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b));
        lookGlass = max(1.0 - smoothstep(0.45, 0.85, diffuseColor.a), upright * (1.0 - smoothstep(0.006, 0.016, light)));
        diffuseColor.rgb *= 0.9 + (fine.r - 0.5) * 0.2;
        // 유리마다 조금씩 다른 각도로 끼워진 듯 밝기가 다르다
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.17, 0.2, 0.22) * (0.5 + 1.0 * texture2D(uDetail, at * 0.021).g), lookGlass);
        diffuseColor.a = mix(diffuseColor.a, max(diffuseColor.a, 0.88), lookGlass);
        lookRough = mix(0.75, 0.07, lookGlass);`,
    // 가드레일: 세월에 흐려진 아연 도금과 스친 자국
    rail: `
        WALL_PLACE
        vec3 fine = texture2D(uDetail, vec2(at.x * 0.09, at.y * 0.9)).rgb;
        vec3 wide = texture2D(uDetail, vec2(at.x * 0.017, at.y * 0.05)).rgb;
        float scuff = smoothstep(0.6, 0.85, fine.b) * smoothstep(0.4, 0.62, wide.g);
        diffuseColor.rgb *= 0.95 + (fine.r - 0.5) * 0.22 + (wide.g - 0.5) * 0.5;
        diffuseColor.rgb *= 1.0 - scuff * 0.42;
        // 가까이서 보이는, 옆으로 길게 긁힌 자국과 때
        float close = 1.0 - smoothstep(0.12, 0.5, fwidth(vLook.y) + fwidth(vLook.x + vLook.z));
        float scratch = smoothstep(0.62, 0.78, texture2D(uDetail, vec2(at.x * 0.021, at.y * 1.9)).r) * smoothstep(0.4, 0.58, wide.b) * close;
        float grime = smoothstep(0.5, 0.8, texture2D(uDetail, vec2(at.x * 0.05, at.y * 0.35)).g) * close;
        diffuseColor.rgb *= 1.0 - grime * 0.28;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.64, 0.66), scratch * 0.3);
        lookRough = 0.4 + (wide.g - 0.5) * 0.35 + scuff * 0.3 + grime * 0.2;`,
};
/** 해안의 가드레일. vStrip: x는 단면을 따라 위(0)에서 아래(1), y는 강판 한 장(4.3m)마다 1 */
SURFACES.armco = `
        float seg = vStrip.x * 11.0, panel = floor(vStrip.y), along = fract(vStrip.y), wide = fwidth(vStrip.y), near = 1.0 - smoothstep(0.004, 0.03, wide);
        vec3 fine = texture2D(uDetail, vec2(vStrip.y * 1.7, seg * 0.11)).rgb, streak = texture2D(uDetail, vec2(vStrip.y * 0.11, seg * 0.19 + 0.3)).rgb;
        float tint = fract(sin(panel * 12.9898) * 43758.5453), row = seg < 5.0 ? seg : seg - 5.0; // row: 강판 한 줄 안에서의 자리
        diffuseColor.rgb = vec3(0.3, 0.315, 0.33) * (0.8 + 0.22 * tint) * (0.8 + 0.4 * fine.b);
        diffuseColor.rgb *= 0.62 + 0.38 * smoothstep(0.0, 0.9, abs(row - 2.0)); // 가운데 골은 그늘진다
        // 겹쳐 댄 이음매와 볼트
        float lap = min(along, 1.0 - along), hole = min(abs(along - 0.035), abs(along - 0.965));
        diffuseColor.rgb *= 1.0 - near * 0.6 * (1.0 - smoothstep(0.002, 0.006 + wide, lap));
        diffuseColor.rgb *= 1.0 - near * 0.7 * (1.0 - smoothstep(0.35, 1.0, length(vec2(hole / 0.009, (abs(row - 2.0) - 0.9) / 0.32))));
        // 바퀴가 스친 검은 줄, 아래로 갈수록 튄 흙
        diffuseColor.rgb *= 1.0 - 0.55 * smoothstep(0.56, 0.74, streak.b) * smoothstep(0.45, 0.6, streak.g);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.15, 0.125, 0.09), 0.5 * smoothstep(5.0, 9.0, seg) * fine.g);
        // 강판 밑과 사이: 어둠 속에 기둥만 보인다
        float open = step(9.0, seg) + step(4.0, seg) * step(seg, 5.0), post = 1.0 - smoothstep(0.018, 0.018 + wide * 1.5, abs(fract(vStrip.y * 2.0 + 0.5) - 0.5) * 0.5);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(mix(vec3(0.02), vec3(0.075, 0.09, 0.035), smoothstep(9.8, 11.0, seg) * (0.5 + fine.r)), vec3(0.17, 0.175, 0.18), post), min(open, 1.0));
        lookRough = 0.5 + 0.3 * fine.g;`;
/** 해안의 타이어 벽. vStrip: x는 아래(0)에서 위(1), y는 타이어 한 줄(0.67m)마다 1. 네 줄씩 번갈아 파랑과 흰색을 칠했다 */
SURFACES.stack = `
        float stackCol = floor(vStrip.y), stackRow = floor(vStrip.x * 5.0), wide = max(fwidth(vStrip.y), fwidth(vStrip.x) * 5.0), near = 1.0 - smoothstep(0.15, 0.6, wide);
        vec2 spot = vec2(fract(vStrip.y), fract(vStrip.x * 5.0)) * 2.0 - 1.0;
        float seed = fract(sin(stackCol * 12.9898 + stackRow * 78.233) * 43758.5453);
        vec3 fine = texture2D(uDetail, vec2(vStrip.y * 0.9, vStrip.x * 1.7) + seed).rgb, streak = texture2D(uDetail, vec2(vStrip.y * 0.07, vStrip.x * 0.4)).rgb;
        vec3 paint = mod(floor(stackCol / 4.0), 2.0) < 0.5 ? vec3(0.035, 0.12, 0.42) : vec3(0.44, 0.45, 0.45);
        // 트레드 홈과, 칠이 벗겨져 드러난 고무
        float groove = near * smoothstep(0.1, 0.3, abs(spot.y)) * (1.0 - smoothstep(0.72, 0.86, abs(spot.y))) * smoothstep(-0.2, 0.7, sin((vStrip.y * 14.0 + abs(spot.y) * 0.8) * 6.2832));
        float worn = smoothstep(0.5, 0.95, fine.b * 0.45 + streak.g * 0.6 + (seed - 0.5) * 0.3);
        diffuseColor.rgb = mix(paint * (0.8 + 0.4 * seed), vec3(0.028, 0.028, 0.03), clamp(worn * 0.6 + groove * 0.45, 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.13, 0.11, 0.08), 0.55 * smoothstep(0.3, 0.0, vStrip.x) * (0.4 + fine.g));
        // 타이어 사이의 어두운 틈
        float gap = max(smoothstep(0.74, 1.0, abs(spot.x)), smoothstep(0.8, 1.0, abs(spot.y)));
        diffuseColor.rgb *= 1.0 - mix(0.3, 0.92 * gap, near);
        lookRough = 0.75 + 0.2 * fine.g;`;
/** 벽면을 따라가는 좌표(at)와 서 있는 면인지(upright) */
const WALL_PLACE = `vec3 plane = normalize(vPlane);
        float upright = 1.0 - smoothstep(0.4, 0.7, abs(plane.y));
        vec2 at = abs(plane.y) > 0.7 ? vLook.xz : vec2(dot(vLook.xz, normalize(vec2(-plane.z, plane.x) + 0.0001)), vLook.y);`;
/** 길가의 흙 비탈. 원본 그림은 아래쪽 1/5이 풀인데 그 사이에 검은 띠가 있어, 들쭉날쭉한 풀로 덮는다 */
SURFACES.bank = SURFACES.slope + `
        float foot = smoothstep(0.66, 0.84, fract(vUv.y) + (fine.r - 0.5) * 0.2 + (mid.g - 0.5) * 0.3);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.105, 0.125, 0.04) * (0.5 + 0.9 * fine.r) * mix(vec3(1.0), vec3(1.3, 1.1, 0.8), wide.g), foot);`;
/** 해안의 들과 언덕: 잔디에 덤불, 마른 풀, 계단밭, 드러난 바위가 더해져 멀리서도 땅의 생김새가 읽힌다 */
SURFACES.wild = SURFACES.grass + `
        float climb = smoothstep(4.0, 26.0, vLook.y - uGlowGround.x);
        if (climb > 0.0) { // 평지는 잔디만으로 충분하다
        vec3 face = normalize(vPlane), tuft = texture2D(uDetail, vLook.xz * 0.017).rgb, clump = texture2D(uDetail, vLook.zx * 0.0041 + 0.3).rgb, field = texture2D(uDetail, vLook.xz * 0.0009 + 0.6).rgb;
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.75, 1.35, 0.85), smoothstep(0.42, 0.62, field.b) * 0.6 * climb);
        // 비탈을 따라 돌담을 쌓은 계단밭
        float step = vLook.y / 6.5 + (clump.g - 0.5) * 0.5, thin = 1.0 - smoothstep(0.12, 0.55, fwidth(step)), farmed = smoothstep(0.5, 0.56, field.g) * smoothstep(0.985, 0.95, face.y) * climb, wall = smoothstep(0.7, 0.8, fract(step)) * thin;
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb * 1.25, vec3(0.13, 0.12, 0.1) * (0.6 + tuft.b * 0.8), wall), farmed * 0.8);
        float scrub = smoothstep(60.0, 260.0, length(vViewPosition)) * smoothstep(0.5, 0.6, tuft.b * 0.3 + tuft.g * 0.2 + clump.g * 0.5) * (1.0 - farmed * 0.8);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.42, 0.5, 0.46), scrub * climb);
        float bare = smoothstep(0.17, 0.27, 1.0 - face.y + (clump.b - 0.5) * 0.16) * climb;
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.185, 0.155) * (0.5 + tuft.b), bare * 0.75);
        diffuseColor.rgb *= mix(1.0, clamp(0.55 + 2.6 * dot(face, vec3(0.5, 0.25, 0.45)), 0.35, 2.4), uNight * climb); } // 달빛이 비스듬히 닿아 능선이 드러난다`;
for (const kind of ['wall', 'glass', 'rail']) SURFACES[kind] = SURFACES[kind].replace('WALL_PLACE', WALL_PLACE);

/** 젖은 노면: 어두워지고, 비스듬히 볼수록 흐린 하늘과 길가의 나무가 비친다. 군데군데 물이 고인다. */
const WET_COLOUR = `
        if (uWet > 0.0) {
        lookPuddle = uWet * smoothstep(0.52, 0.66, texture2D(uDetail, vLook.xz * 0.0085 + 0.3).g * 0.75 + texture2D(uDetail, vLook.zx * 0.043).g * 0.3);
        diffuseColor.rgb *= 1.0 - uWet * (0.42 + 0.2 * lookPuddle);
        lookHeight = mix(lookHeight, 0.5, uWet * (0.55 + 0.45 * lookPuddle));
        }`;
const ROAD_SHINE = (lite, paint) => `#include <lights_fragment_end>
        {
            vec3 toEye = normalize(vViewPosition);
            vec2 ripple = texture2D(uDetail, vLook.xz * 0.21).rg - 0.5;
            vec3 surface = normalize(mix(geometry.normal, normalize((viewMatrix * vec4(ripple.x * 0.12, 1.0, ripple.y * 0.12, 0.0)).xyz), 0.75));
            float facing = clamp(dot(surface, toEye), 0.0, 1.0), dry = 1.0 - uWet;
            // 마른 노면도 비스듬히 보면 하늘빛을 띤다
            reflectedLight.indirectSpecular += vec3(0.42, 0.52, 0.66) * pow(1.0 - facing, 5.0) * ${paint ? 0.12 : 0.3} * dry * (1.0 - uNight);
            if (uWet > 0.01${lite ? '' : ' || uNight > 0.01'}) {
                vec3 mirrored = inverseTransformDirection(reflect(-toEye, surface), viewMatrix);
                float strength = (0.07 + 0.93 * pow(1.0 - facing, 4.0)) * mix(0.5, 1.0, lookPuddle);
                vec3 sky = mix(vec3(0.07, 0.085, 0.08), vec3(0.42, 0.46, 0.5), smoothstep(0.03, 0.26, mirrored.y));
                reflectedLight.indirectSpecular += sky * strength * uWet * mix(1.0, 0.3, uNight);
                if (uNight > 0.01) {
                    // 노면에 세로로 길게 늘어지는 불빛. 젖으면 또렷하고, 마르면 넓고 흐리게 번진다
                    vec2 way = normalize(mirrored.xz);
                    for (int i = 0; i < ${LIGHT_COUNT}; i++) {
                        vec3 to = uLightAt[i] - vLook;
                        float far = length(to);
                        to /= far;
                        float across = 1.0 - dot(way, normalize(to.xz)), along = mirrored.y - to.y;
                        float streak = exp(-across * 1500.0) * exp(-along * along * (along > 0.0 ? 9.0 : 26.0)) + 0.35 * exp(-across * 160.0) * exp(-along * along * 14.0);
                        float soft = exp(-across * 34.0) * exp(-along * along * 7.0) * (0.75 + ripple.x);
                        reflectedLight.indirectSpecular += uLightColour[i] * (streak * (0.25 + strength) * mix(0.75, 1.25, lookPuddle) * uWet + soft * strength * (i < ${LAMP_COUNT} ? 1.0 : 0.3) * ${paint ? 0.14 : 0.62} * (1.0 - 0.8 * smoothstep(0.1, 0.35, diffuseColor.g)) * dry) * uNight / (1.0 + far * 0.012);
                    }
                }
            }
            reflectedLight.directSpecular *= 1.0 - 0.96 * uWet; // 흐린 날에는 해가 비치지 않는다
        }`;

/** 밤의 불빛 지도: 위에서 내려다본 밝기(제곱근)와, 그 자리의 땅 높이(알파). 불빛이 몇 개든 한 번만 읽으면 된다 */
const GLOW = { map: { value: null }, area: { value: new THREE.Vector4(0, 0, 1, 1) }, ground: { value: new THREE.Vector2(0, 1) } };
const GLOW_MOST = 2.5;
/** lights: [[x, 땅 높이, z, 반경, [r, g, b]]] */
export function bakeGlow(lights, lite) {
    const pad = 90, xs = lights.map(l => l[0]), ys = lights.map(l => l[1]), zs = lights.map(l => l[2]), x0 = Math.min(...xs) - pad, z0 = Math.min(...zs) - pad, w = Math.max(...xs) + pad - x0, d = Math.max(...zs) + pad - z0, y0 = Math.min(...ys), tall = Math.max(1, Math.max(...ys) - y0);
    const W = lite ? 1024 : 2048, H = W / 2, sum = new Float32Array(W * H * 5), data = new Uint8Array(W * H * 4);
    for (const [x, y, z, radius, colour] of lights) {
        const cx = (x - x0) / w * W, cz = (z - z0) / d * H, rx = radius * 2.6 / w * W, rz = radius * 2.6 / d * H;
        for (let j = Math.max(1, Math.ceil(cz - rz)); j < Math.min(H - 1, cz + rz); j++) for (let i = Math.max(1, Math.ceil(cx - rx)); i < Math.min(W - 1, cx + rx); i++) {
            const r2 = ((i + 0.5 - cx) / rx) ** 2 + ((j + 0.5 - cz) / rz) ** 2; if (r2 >= 1) continue;
            const light = (1 - r2) ** 2 / (1 + r2 * 6.76) ** 1.5, k = (j * W + i) * 5; for (let q = 0; q < 3; q++) sum[k + q] += colour[q] * light;
            sum[k + 3] += y * light; sum[k + 4] += light;
        }
    }
    for (let k = 0, i = 0, t = 0; k < W * H; k++, i += 4, t += 5) { if (!sum[t + 4]) continue; for (let q = 0; q < 3; q++) data[i + q] = 255 * Math.sqrt(Math.min(1, sum[t + q] / GLOW_MOST)); data[i + 3] = 255 * (sum[t + 3] / sum[t + 4] - y0) / tall; }
    const map = new THREE.DataTexture(data, W, H, THREE.RGBAFormat); map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
    return showGlow({ map, area: new THREE.Vector4(x0, z0, 1 / w, 1 / d), ground: new THREE.Vector2(y0, tall) });
}
/** 구워 둔 불빛 지도를 쓴다 */
export function showGlow(baked) { GLOW.map.value = baked.map; GLOW.area.value.copy(baked.area); GLOW.ground.value.copy(baked.ground); return baked; }
export const GLOW_HEAD = 'uniform sampler2D uGlow; uniform vec4 uGlowArea; uniform vec2 uGlowGround;';
export const GLOW_POOL = GLOW_MOST.toFixed(1);
export const useGlow = shader => Object.assign(shader.uniforms, { uGlow: GLOW.map, uGlowArea: GLOW.area, uGlowGround: GLOW.ground });
/** 밤에는 불빛이 닿는 곳만 밝다. 그림자가 남도록 직접광에도 곱한다. 땅에서 높이 올라갈수록 어두워진다 */
export const POOLS = `if (uNight > 0.01) {
            vec4 glow = texture2D(uGlow, (vLook.xz - uGlowArea.xy) * uGlowArea.zw);
            vec3 pool = glow.rgb * glow.rgb * ${GLOW_MOST.toFixed(1)} * exp(-max(vLook.y - uGlowGround.x - glow.a * uGlowGround.y - 7.0, 0.0) * 0.06);
            pool /= 1.0 + 0.4 * max(0.0, pool.g - 1.2); // 불빛이 여럿 겹친 곳도 하얗게 뜨지 않는다
            vec3 direct = mix(vec3(1.0), min(vec3(1.3), 0.05 + pool * 0.75), uNight);
            reflectedLight.directDiffuse *= direct; reflectedLight.directSpecular *= direct;
            reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * mix(1.0, 0.42, uNight) + diffuseColor.rgb * RECIPROCAL_PI * pool * uNight * 1.15;
        }`;
/** 질감을 덧입히지 않는 재질도 불빛 지도를 따라 밝아지게 한다 */
export function lampLit(material) {
    material.onBeforeCompile = shader => {
        shader.uniforms.uNight = NIGHT; useGlow(shader);
        shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLook;').replace('#include <project_vertex>', `#include <project_vertex>
            { vec4 spot = vec4(transformed, 1.0);
            #ifdef USE_INSTANCING
                spot = instanceMatrix * spot;
            #endif
            vLook = (modelMatrix * spot).xyz; }`);
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLook; uniform float uNight; ' + GLOW_HEAD).replace('#include <aomap_fragment>', POOLS + '\n#include <aomap_fragment>');
    };
    material.customProgramCacheKey = () => 'look-lit';
    return material;
}

function surfaceOf(name) {
    if (/rmbl/.test(name)) return 'kerb';
    if (/roadroad|roadpit|grassxroad/.test(name)) return 'asphalt';
    if (/sand/.test(name)) return 'gravel';
    if (/grassland/.test(name)) return 'wild';
    if (/rdgrass/.test(name)) return 'bank';
    if (/grass/.test(name)) return 'grass';
    if (/gar2apx|bldgtp|bldgpk|bldne/.test(name)) return 'glass';
    if (/walltyre/.test(name)) return 'stack';
    if (/bld|segwall/.test(name) && !/tent|gurder|gsbar|bldgpc|bldgmm|twtpa/.test(name)) return 'wall';
    if (/coastgrdrl/.test(name)) return 'armco';
    if (/grdrl/.test(name)) return 'rail';
    if (/grvl/.test(name)) return 'gravel';
    if (/hill/.test(name)) return 'slope';
    if (/gbrm/.test(name)) return 'rough';
    return null;
}

/** 월드 좌표 기준으로 세밀한 질감을 덧입힌다. 원본 텍스처의 색과 차선은 그대로 남는다. */
function addDetail(material, kind, detail, bumps, anisotropy) {
    const photo = photoOf(kind, !bumps, anisotropy), relief = bumps && PHOTOS[kind]?.relief, steep = kind === 'slope' || kind === 'bank';
    material.onBeforeCompile = shader => {
        shader.uniforms.uDetail = { value: detail };
        if (photo) { shader.uniforms.uPhoto = photo.colour; shader.uniforms.uPhotoBump = photo.bump; }
        shader.uniforms.uWet = WET;
        shader.uniforms.uNight = NIGHT;
        useGlow(shader); useShade(shader);
        shader.uniforms.uLightAt = LIGHTS.at;
        shader.uniforms.uLightColour = LIGHTS.colour;
        const standing = kind === 'wall' || kind === 'glass' || kind === 'rail' || kind === 'armco' || kind === 'stack';
        const turf = kind === 'grass' || kind === 'wild';
        const paved = kind === 'asphalt' || kind === 'kerb';
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vLook, vPlane;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvLook = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvPlane = mat3(modelMatrix) * objectNormal;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\nvarying vec3 vLook, vPlane;\nfloat lookGlass = 0.0, lookSide = 0.0;\nuniform sampler2D uDetail;\n${GLOW_HEAD}\n${SHADE_HEAD}\nuniform sampler2D uPhoto, uPhotoBump;\nuniform float uWet, uNight;\nuniform vec3 uLightAt[${LIGHT_COUNT}], uLightColour[${LIGHT_COUNT}];\nfloat lookPuddle = 0.0;\nfloat lookHeight = 0.5;\nfloat lookRough = -1.0;\nfloat lookGrain(vec2 p) { vec3 f = texture2D(uDetail, p * ${turf ? 'vec2(0.42, 0.23)' : '0.33'}).rgb; return f.r * 0.45 + f.b * 0.55; }`)
            .replace('#include <map_fragment>', '#include <map_fragment>\n{' + SURFACES[kind] + (photo ? photoCode(kind, kind === 'wall' || steep ? 'at' : 'vLook.xz') : '') + (paved ? WET_COLOUR : 'diffuseColor.rgb *= 1.0 - uWet * 0.22;') + '}')
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (lookRough >= 0.0) roughnessFactor = mix(lookRough, 0.3, uWet * ' + (paved ? '1.0' : '0.0') + ');')
            .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.85, lookGlass);');
        if (turf || steep || kind === 'rough' || kind === 'gravel') matte(shader);
        if (paved) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', ROAD_SHINE(!bumps, kind === 'kerb'));
        // 조명탑 아래만 둥글게 밝다
        shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', POOLS + SHADE_CODE + '\n#include <aomap_fragment>');
        // 밤에는 몇몇 방에 불이 켜져 있다
        if (kind === 'glass') shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            if (uNight > 0.01) {
                vec2 room = floor(vec2(vLook.x + vLook.z, vLook.y) / vec2(9.0, 4.5));
                float lit = fract(sin(dot(room, vec2(12.9898, 78.233))) * 43758.5453);
                totalEmissiveRadiance += mix(vec3(1.0, 0.6, 0.24), vec3(0.62, 0.78, 1.0), step(0.8, fract(lit * 57.0))) * lookGlass * uNight * step(0.6, lit) * (lit * lit) * (0.26 + 0.5 * fract(vLook.y / 4.5)); // 천장 등에 가까울수록 밝다
            }`);
        if (kind === 'stack') {
            shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vStrip;').replace('#include <project_vertex>', '#include <project_vertex>\nvStrip = uv;');
            // 평평한 면이지만 타이어 하나하나가 둥글게 빛을 받는다
            shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vStrip;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                {
                    vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); vec2 sx = dFdx(vStrip), sy = dFdy(vStrip);
                    float turn = sign(sy.y * sx.x - sx.y * sy.x), fade = 1.0 - smoothstep(0.2, 0.8, max(abs(sx.y), abs(sy.y)));
                    vec3 up = normalize(px * sy.y - py * sx.y) * turn, along = normalize(py * sx.x - px * sy.x) * turn;
                    vec2 lean = vec2(fract(vStrip.y), fract(vStrip.x * 5.0)) * 2.0 - 1.0;
                    lean = vec2(lean.x * 0.85, lean.y * lean.y * lean.y * 0.8) * fade;
                    normal = normalize(normal * sqrt(max(0.05, 1.0 - dot(lean, lean))) + along * lean.x + up * lean.y);
                }`);
        }
        if (kind === 'armco') {
            shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vStrip;').replace('#include <project_vertex>', '#include <project_vertex>\nvStrip = uv;');
            // 가까이에서는 꺾인 면마다 빛을 따로 받는다. 멀리서는 자글거리지 않게 고르게 둔다
            shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vStrip;').replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                { vec3 flatFace = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); normal = normalize(mix(flatFace, normal, smoothstep(40.0, 140.0, length(vViewPosition)))); }`);
        }
        if (bumps && steep) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                {
                    vec2 at = lookSide < 0.5 ? vLook.xz : lookSide < 1.5 ? vLook.zy : vLook.xy, tilt = (texture2D(uPhotoBump, at * 0.11).xy + texture2D(uPhotoBump, at.yx * 0.031).xy - 1.0) * (1.0 - smoothstep(60.0, 260.0, length(vViewPosition)));
                    vec3 push = lookSide < 0.5 ? vec3(tilt.x, 0.0, tilt.y) : lookSide < 1.5 ? vec3(0.0, tilt.yx) : vec3(tilt, 0.0);
                    normal = normalize(normal + (viewMatrix * vec4(push, 0.0)).xyz * 1.1);
                }`);
        else if (bumps && !standing) {
            // 가까운 곳만 요철을 준다. 멀리서는 반짝거리는 노이즈가 되기 때문이다.
            shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                {
                    // 질감에서 직접 기울기를 잰다. 화면 픽셀 차이(dFdx)로 재면 2x2칸씩 뭉쳐 모래알처럼 자글거린다.
                    float fade = 1.0 - smoothstep(10.0, 60.0, length(vViewPosition));
                    ${relief ? `if (fade > 0.0) {
                        vec2 lean = texture2D(uPhotoBump, vLook.xz * ${PHOTOS[kind].scale}).xy * 2.0 - 1.0;
                        normal = normalize(normal + (viewMatrix * vec4(lean.x, 0.0, lean.y, 0.0)).xyz * fade * ${relief} * (1.0 - uWet * (0.55 + 0.45 * lookPuddle)));
                    } else ` : ''}if (fade > 0.0) {
                        float here = lookGrain(vLook.xz);
                        vec2 slope = vec2(lookGrain(vLook.xz + vec2(0.03, 0.0)) - here, lookGrain(vLook.xz + vec2(0.0, 0.03)) - here);
                        normal = normalize(normal - (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz * fade * ${turf ? '1.1' : '0.55'} * (1.0 - uWet * (0.55 + 0.45 * lookPuddle)));
                    }
                }`);
        }
    };
    material.customProgramCacheKey = () => 'look-' + kind + bumps;
}

/**
 * 나무는 사진을 붙인 평면이라 면마다 밝기가 달라 삼각형 얼룩이 보인다.
 * 모든 면이 위를 향한 것처럼 빛을 받게 해 고르게 만든다.
 */
function shadeEvenly(material) {
    material.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);');
        matte(shader);
    };
    material.customProgramCacheKey = () => 'look-tree';
}

/** 원본의 64픽셀짜리 벽돌 무늬 대신 쓰는 콘크리트 블록 벽. trim: 처마의 갈색 띠 */
function blockWall(trim, anisotropy) {
    const size = 512, rows = 16, columns = 8, canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d'), h = size / rows, w = size / columns;
    let seed = trim ? 11 : 5;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    g.fillStyle = '#7d7b76'; // 줄눈
    g.fillRect(0, 0, size, size);
    for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
        const v = 158 + random() * 26, left = (x + (y % 2) / 2) * w;
        for (const at of [left, left - size]) {
            g.fillStyle = `rgb(${v},${v - 2},${v - 8})`;
            g.fillRect(at + 1.5, y * h + 1.5, w - 3, h - 3);
            g.fillStyle = 'rgba(255,255,255,0.16)'; // 위 모서리는 밝고 아래는 어둡게
            g.fillRect(at + 1.5, y * h + 1.5, w - 3, 2);
            g.fillStyle = 'rgba(0,0,0,0.2)';
            g.fillRect(at + 1.5, y * h + h - 3.5, w - 3, 2);
        }
    }
    if (trim) { g.fillStyle = '#5b3a24'; g.fillRect(0, size * 0.05, size, size * 0.09); g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(0, size * 0.14, size, 5); }
    const map = new THREE.CanvasTexture(canvas);
    map.flipY = false;
    map.encoding = THREE.sRGBEncoding;
    map.wrapS = map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = anisotropy;
    return map;
}

/**
 * 서킷 모델의 재질을 다듬는다. 물리와 충돌에는 영향이 없다.
 * lite(휴대폰)에서는 요철 계산을 뺀다.
 */
export function enhanceTrack(root, { anisotropy, lite, trees, moved }) {
    const detail = createDetailTexture(anisotropy);
    cloudNoise(detail);
    const reflective = [];
    root.traverse(mesh => {
        if (!mesh.isMesh) return;
        const m = mesh.material, name = m.name.toLowerCase();
        const kind = surfaceOf(name);
        if (kind) addDetail(m, kind, detail, !lite, anisotropy);
        else if (/^coast/.test(name) && !/sign|glowing/.test(name)) lampLit(m);
        if (/fldgrass/.test(name)) m.color.setRGB(1.4, 1.4, 1.3); // 비탈 위 들판의 원본 그림은 길가 풀밭보다 훨씬 어둡다
        if (/bldnc|bldnd|bldgpw/.test(name)) m.map = blockWall(/bldnc/.test(name), anisotropy);
        else if (/ptenta/.test(name)) m.map = hospitality(lite, anisotropy);
        else if (/brkhsa/.test(name)) { m.map = stoneWall(lite, anisotropy); m.transparent = false; m.depthWrite = true; }
        else if (/bldgobj/.test(name)) m.map = facadeOf(name, lite, anisotropy) || m.map;
        if (kind === 'glass') { m.roughness = 0.8; m.metalness = 0; reflective.push([m, 1]); }
        else if (/grdrl/.test(name)) { m.metalness = 0.55; m.roughness = 0.42; reflective.push([m, 1]); }
        else if (/mtla/.test(name)) { m.metalness = 0.4; m.roughness = 0.5; reflective.push([m, 0.8]); }
        else if (/bld|wall/.test(name) && !/pine|twall/.test(name)) { m.roughness = 0.8; reflective.push([m, 0.35]); }
        else if (!kind) m.roughness = 1;
        if (/pine|segwide/.test(name)) {
            // 반투명 대신 잘라내기로 그려, 겹칠 때 생기는 얼룩을 없앤다.
            m.transparent = false;
            m.depthWrite = true;
            m.alphaTest = 0.45;
            m.roughness = 1;
            m.color.setRGB(1.25, 1.22, 1.05);
            shadeEvenly(m);
            mesh.receiveShadow = false;
            mesh.castShadow = !lite;
        }
        m.needsUpdate = true;
    });
    const pines = [];
    root.traverse(m => { if (m.isMesh && /pinepine|segwide/i.test(m.material.name)) pines.push(m); });
    const forest = plantForest(pines, lite, trees, moved);
    return {
        forest,
        /** 하늘 환경맵이 준비되면 금속과 건물에 비친다. */
        setEnvironment(envMap) {
            for (const [m, intensity] of reflective) { m.envMap = envMap; m.envMapIntensity = intensity; m.needsUpdate = true; }
        },
    };
}
