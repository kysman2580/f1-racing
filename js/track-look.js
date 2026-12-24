import * as THREE from 'three';
import { plantForest } from './forest.js';

const SIZE = 512;

/** 노면이 젖은 정도(0~1). 모든 노면 재질이 함께 쓴다. */
export const WET = { value: 0 };
/** 밤(0~1)과, 노면에 비칠 불빛. 앞의 LAMP_COUNT개는 조명탑, 나머지는 앞차의 빨간 등 */
export const NIGHT = { value: 0 };
export const LAMP_COUNT = 6;
const LIGHT_COUNT = LAMP_COUNT + 2;
export const LIGHTS = { at: { value: Array.from({ length: LIGHT_COUNT }, () => new THREE.Vector3(0, -1e4, 0)) }, colour: { value: Array.from({ length: LIGHT_COUNT }, () => new THREE.Color(0, 0, 0)) } };

/** 잎과 풀은 비스듬히 봐도 번들거리지 않는다. */
const MATTE = '#include <lights_fragment_end>\nreflectedLight.directSpecular = vec3(0.0);';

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
    texture.anisotropy = anisotropy;
    texture.needsUpdate = true;
    return texture;
}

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
    // 자갈밭, 흙 언덕, 콘크리트
    rough: `
        vec3 fine = texture2D(uDetail, vLook.xz * 0.21 + vLook.y * 0.17).rgb;
        vec3 wide = texture2D(uDetail, vLook.zx * 0.011).rgb;
        lookHeight = fine.b;
        diffuseColor.rgb *= 0.95 + (fine.r - 0.5) * 0.45 + (fine.b - 0.5) * 0.35 + (wide.g - 0.5) * 0.35;`,
    // 연석: 페인트라 색이 진하고 약간 번들거린다.
    kerb: `
        vec3 fine = texture2D(uDetail, vLook.xz * 0.3).rgb;
        vec3 wide = texture2D(uDetail, vLook.zx * 0.03).rgb;
        lookHeight = fine.r;
        diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.15)) * (1.12 - smoothstep(0.5, 0.95, wide.g) * 0.4 - (1.0 - fine.b) * 0.12);
        lookRough = 0.62;`,
    // 건물 벽: 콘크리트 결, 처마 밑으로 흘러내린 빗물 자국, 군데군데 때
    wall: `
        WALL_PLACE
        vec3 fine = texture2D(uDetail, at * 0.6).rgb;
        vec3 mid = texture2D(uDetail, at * 0.083 + 0.31).rgb;
        float run = texture2D(uDetail, vec2(at.x * 0.45, at.y * 0.018)).g * 0.6 + texture2D(uDetail, vec2(at.x * 0.13, at.y * 0.009) + 0.5).g * 0.4;
        diffuseColor.rgb *= 0.97 + (fine.r - 0.5) * 0.24 + (mid.b - 0.5) * 0.16 + (mid.g - 0.5) * 0.3;
        diffuseColor.rgb *= 1.0 - upright * smoothstep(0.5, 0.78, run) * vec3(0.3, 0.33, 0.37);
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
        lookRough = 0.4 + (wide.g - 0.5) * 0.35 + scuff * 0.3;`,
};
/** 벽면을 따라가는 좌표(at)와 서 있는 면인지(upright) */
const WALL_PLACE = `vec3 plane = normalize(vPlane);
        float upright = 1.0 - smoothstep(0.4, 0.7, abs(plane.y));
        vec2 at = abs(plane.y) > 0.7 ? vLook.xz : vec2(dot(vLook.xz, normalize(vec2(-plane.z, plane.x) + 0.0001)), vLook.y);`;
for (const kind of ['wall', 'glass', 'rail']) SURFACES[kind] = SURFACES[kind].replace('WALL_PLACE', WALL_PLACE);

/** 젖은 노면: 어두워지고, 비스듬히 볼수록 흐린 하늘과 길가의 나무가 비친다. 군데군데 물이 고인다. */
const WET_COLOUR = `
        lookPuddle = uWet * smoothstep(0.52, 0.66, texture2D(uDetail, vLook.xz * 0.0085 + 0.3).g * 0.75 + texture2D(uDetail, vLook.zx * 0.043).g * 0.3);
        diffuseColor.rgb *= 1.0 - uWet * (0.42 + 0.2 * lookPuddle);
        lookHeight = mix(lookHeight, 0.5, uWet * (0.55 + 0.45 * lookPuddle));`;
const WET_SHINE = `#include <lights_fragment_end>
        if (uWet > 0.01) {
            vec3 toEye = normalize(vViewPosition);
            vec2 ripple = texture2D(uDetail, vLook.xz * 0.21).rg - 0.5;
            vec3 surface = normalize(mix(geometry.normal, normalize((viewMatrix * vec4(ripple.x * 0.12, 1.0, ripple.y * 0.12, 0.0)).xyz), 0.75));
            vec3 mirrored = inverseTransformDirection(reflect(-toEye, surface), viewMatrix);
            float facing = clamp(dot(surface, toEye), 0.0, 1.0);
            float strength = (0.07 + 0.93 * pow(1.0 - facing, 4.0)) * mix(0.5, 1.0, lookPuddle);
            vec3 sky = mix(vec3(0.07, 0.085, 0.08), vec3(0.42, 0.46, 0.5), smoothstep(0.03, 0.26, mirrored.y));
            reflectedLight.indirectSpecular += sky * strength * uWet * mix(1.0, 0.3, uNight);
            if (uNight > 0.01) {
                // 젖은 노면에 세로로 길게 늘어지는 불빛
                vec2 way = normalize(mirrored.xz);
                for (int i = 0; i < ${LIGHT_COUNT}; i++) {
                    vec3 to = uLightAt[i] - vLook;
                    float far = length(to);
                    to /= far;
                    float across = 1.0 - dot(way, normalize(to.xz)), along = mirrored.y - to.y;
                    float streak = exp(-across * 1500.0) * exp(-along * along * (along > 0.0 ? 9.0 : 26.0)) + 0.35 * exp(-across * 160.0) * exp(-along * along * 14.0);
                    reflectedLight.indirectSpecular += uLightColour[i] * streak * (0.25 + strength) * mix(0.75, 1.25, lookPuddle) * uNight / (1.0 + far * 0.012);
                }
            }
            reflectedLight.directSpecular *= 1.0 - 0.96 * uWet; // 흐린 날에는 해가 비치지 않는다
        }`;

const POOLS = `if (uNight > 0.01) for (int i = 0; i < ${LAMP_COUNT}; i++) {
            vec3 to = uLightAt[i] - vLook;
            float flat2 = dot(to.xz, to.xz);
            reflectedLight.indirectDiffuse += diffuseColor.rgb * uLightColour[i] * uNight * 0.17 / (1.0 + flat2 * 0.0022);
        }`;

function surfaceOf(name) {
    if (/rmbl/.test(name)) return 'kerb';
    if (/roadroad|roadpit|grassxroad/.test(name)) return 'asphalt';
    if (/grass/.test(name)) return 'grass';
    if (/gar2apx|bldgtp|bldgpk|bldne/.test(name)) return 'glass';
    if (/bld|segwall/.test(name) && !/tent|gurder|gsbar|bldgpc|bldgmm|twtpa/.test(name)) return 'wall';
    if (/grdrl/.test(name)) return 'rail';
    if (/grvl|hill|gbrm/.test(name)) return 'rough';
    return null;
}

/** 월드 좌표 기준으로 세밀한 질감을 덧입힌다. 원본 텍스처의 색과 차선은 그대로 남는다. */
function addDetail(material, kind, detail, bumps) {
    material.onBeforeCompile = shader => {
        shader.uniforms.uDetail = { value: detail };
        shader.uniforms.uWet = WET;
        shader.uniforms.uNight = NIGHT;
        shader.uniforms.uLightAt = LIGHTS.at;
        shader.uniforms.uLightColour = LIGHTS.colour;
        const standing = kind === 'wall' || kind === 'glass' || kind === 'rail';
        const paved = kind === 'asphalt' || kind === 'kerb';
        shader.vertexShader = shader.vertexShader
            .replace('#include <common>', '#include <common>\nvarying vec3 vLook, vPlane;')
            .replace('#include <project_vertex>', '#include <project_vertex>\nvLook = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvPlane = mat3(modelMatrix) * objectNormal;');
        shader.fragmentShader = shader.fragmentShader
            .replace('#include <common>', `#include <common>\nvarying vec3 vLook, vPlane;\nfloat lookGlass = 0.0;\nuniform sampler2D uDetail;\nuniform float uWet, uNight;\nuniform vec3 uLightAt[${LIGHT_COUNT}], uLightColour[${LIGHT_COUNT}];\nfloat lookPuddle = 0.0;\nfloat lookHeight = 0.5;\nfloat lookRough = -1.0;\nfloat lookGrain(vec2 p) { vec3 f = texture2D(uDetail, p * ${kind === 'grass' ? 'vec2(0.42, 0.23)' : '0.33'}).rgb; return f.r * 0.45 + f.b * 0.55; }`)
            .replace('#include <map_fragment>', '#include <map_fragment>\n{' + SURFACES[kind] + (paved ? WET_COLOUR : 'diffuseColor.rgb *= 1.0 - uWet * 0.22;') + '}')
            .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (lookRough >= 0.0) roughnessFactor = mix(lookRough, 0.3, uWet * ' + (paved ? '1.0' : '0.0') + ');')
            .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, 0.85, lookGlass);');
        if (kind === 'grass' || kind === 'rough') shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', MATTE);
        if (paved) shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', WET_SHINE);
        // 조명탑 아래만 둥글게 밝다
        shader.fragmentShader = shader.fragmentShader.replace('#include <aomap_fragment>', POOLS + '\n#include <aomap_fragment>');
        // 밤에는 몇몇 방에 불이 켜져 있다
        if (kind === 'glass') shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
            if (uNight > 0.01) {
                vec2 room = floor(vec2(vLook.x + vLook.z, vLook.y) / vec2(9.0, 4.5));
                float lit = fract(sin(dot(room, vec2(12.9898, 78.233))) * 43758.5453);
                totalEmissiveRadiance += vec3(1.0, 0.6, 0.24) * lookGlass * uNight * step(0.66, lit) * (lit * lit) * 0.42;
            }`);
        if (bumps && !standing) {
            // 가까운 곳만 요철을 준다. 멀리서는 반짝거리는 노이즈가 되기 때문이다.
            shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
                {
                    // 질감에서 직접 기울기를 잰다. 화면 픽셀 차이(dFdx)로 재면 2x2칸씩 뭉쳐 모래알처럼 자글거린다.
                    float fade = 1.0 - smoothstep(10.0, 60.0, length(vViewPosition));
                    if (fade > 0.0) {
                        float here = lookGrain(vLook.xz);
                        vec2 slope = vec2(lookGrain(vLook.xz + vec2(0.03, 0.0)) - here, lookGrain(vLook.xz + vec2(0.0, 0.03)) - here);
                        normal = normalize(normal - (viewMatrix * vec4(slope.x, 0.0, slope.y, 0.0)).xyz * fade * ${kind === 'grass' ? '1.1' : '0.55'} * (1.0 - uWet * (0.55 + 0.45 * lookPuddle)));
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
        shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);')
            .replace('#include <lights_fragment_end>', MATTE);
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

/** 레이싱 라인의 타이어 자국. 제동하는 곳일수록 진하다. */
function createRubber(line) {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 256;
    const g = canvas.getContext('2d');
    let seed = 3;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 90; i++) {
        // 좌우 바퀴가 지나는 두 곳에 몰리게 한다.
        const x = 64 + (random() < 0.5 ? -1 : 1) * (22 + (random() + random() - 1) * 26);
        g.fillStyle = `rgba(0,0,0,${0.03 + random() * 0.09})`;
        g.fillRect(x, 0, 1 + random() * 5, 256);
    }
    const map = new THREE.CanvasTexture(canvas);
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = 8;

    const profile = line.speedProfile({ top: 185, corner: 0.7, brake: 62 });
    const n = line.count, position = [], uv = [], color = [], index = [], p = {};
    for (let i = 0; i <= n; i++) {
        const s = line.dist[i % n] + (i === n ? 0.01 : 0);
        line.sample(s, 0, p);
        const rx = -Math.cos(p.heading) * 3.4, rz = Math.sin(p.heading) * 3.4;
        position.push(p.x - rx, p.y + 0.05, p.z - rz, p.x + rx, p.y + 0.05, p.z + rz);
        const v = line.dist[i] / 40;
        uv.push(0, v, 1, v);
        const slowing = Math.max(0, profile[i % n] - profile[(i + 4) % n]) / 14;
        const cornering = 1 - profile[i % n] / 185;
        const a = Math.min(1, 0.4 + slowing * 0.6 + cornering * 0.5);
        color.push(1, 1, 1, a, 1, 1, 1, a);
        if (i < n) { const k = i * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
        map, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
        polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
    mesh.renderOrder = 1;
    return mesh;
}

/**
 * 서킷 모델의 재질을 다듬는다. 물리와 충돌에는 영향이 없다.
 * lite(휴대폰)에서는 요철 계산을 뺀다.
 */
export function enhanceTrack(root, line, { anisotropy, lite }) {
    const detail = createDetailTexture(anisotropy);
    const reflective = [];
    root.traverse(mesh => {
        if (!mesh.isMesh) return;
        const m = mesh.material, name = m.name.toLowerCase();
        const kind = surfaceOf(name);
        if (kind) addDetail(m, kind, detail, !lite);
        if (/bldnc|bldnd|bldgpw/.test(name)) m.map = blockWall(/bldnc/.test(name), anisotropy);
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
    const forest = plantForest(pines, lite);
    const rubber = createRubber(line);
    return {
        rubber,
        forest,
        /** 하늘 환경맵이 준비되면 금속과 건물에 비친다. */
        setEnvironment(envMap) {
            for (const [m, intensity] of reflective) { m.envMap = envMap; m.envMapIntensity = intensity; m.needsUpdate = true; }
        },
    };
}
