import * as THREE from 'three';
import { NIGHT, WET, GLOW_POOL, useGlow } from './track-look.js';

// 진짜 나무 모델을 여덟 방향에서 찍어 둔 그림(tools/bake-nature.mjs)으로 숲을 그린다.
// 한 그루가 판 하나다. 보는 방향에 맞는 두 장을 섞어 돌려 보여주고, 그림에 담긴 면의 방향과 그늘로 빛을 계산한다.

/** 종류: 그림에서의 [위쪽 여백, 칸 크기, 한 줄의 칸 수] (2048×2304 기준)와 칸의 실제 크기(m) */
const KINDS = [[0, 512, 4, 5.194], [1024, 512, 4, 4.66], [2048, 256, 8, 0.975]];
export const OLIVE = 0, ASH = 1, BUSH = 2;

/** places: [[x, y, z, 종류, 배율]] */
export function plantGrove(places, { lite, anisotropy, random }) {
    const tail = lite ? '-s' : '', loader = new THREE.TextureLoader(), blank = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat); blank.needsUpdate = true;
    const uniforms = {
        uColour: { value: blank }, uAlpha: { value: blank }, uShape: { value: blank }, uNight: NIGHT, uWet: WET,
        uSunAt: { value: new THREE.Vector3(0, 1, 0) }, uSun: { value: new THREE.Color() }, uSky: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
        fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 2 },
    };
    useGlow({ uniforms });
    for (const [key, name] of [['uColour', 'trees'], ['uAlpha', 'trees-a'], ['uShape', 'trees-n']]) loader.load(`assets/nature/${name}${tail}.webp`, map => { map.anisotropy = Math.min(4, anisotropy); uniforms[key].value = map; });
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3)); geometry.setIndex([0, 1, 2, 1, 3, 2]);
    const at = new Float32Array(places.length * 4), look = new Float32Array(places.length * 4), cell = new Float32Array(places.length * 3);
    places.forEach(([x, y, z, kind, scale], i) => { const [top, size, columns, metres] = KINDS[kind]; at.set([x, y, z, metres / 0.371 * scale], i * 4); look.set([random() * 8, 0.8 + random() * 0.4, random(), kind], i * 4); cell.set([top / 2304, size / 2048, columns], i * 3); });
    geometry.setAttribute('aAt', new THREE.InstancedBufferAttribute(at, 4)); geometry.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 4)); geometry.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 3)); geometry.instanceCount = places.length;
    const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
        uniforms, side: THREE.DoubleSide,
        vertexShader: `attribute vec4 aAt, aLook; attribute vec3 aCell; uniform sampler2D uGlow; uniform vec4 uGlowArea; uniform vec2 uGlowGround; uniform float uNight;
            varying vec2 vA, vB; varying float vMix, vFar, vTint, vWarm; varying vec3 vRight, vToward, vPool, vLamp;
            vec2 spot(float k, vec2 p) { k = mod(k, 8.0); vec2 c = vec2(mod(k, aCell.z), floor(k / aCell.z)); p = mix(vec2(0.004), vec2(0.996), p); return vec2((c.x + p.x) * aCell.y, 1.0 - aCell.x - (c.y + 1.0 - p.y) * aCell.y * ${(2048 / 2304).toFixed(6)}); }
            vec3 glowAt(vec2 p) { vec3 g = texture2D(uGlow, (p - uGlowArea.xy) * uGlowArea.zw).rgb; return g * g; }
            void main() {
                vec3 toEye = cameraPosition - aAt.xyz; vFar = length(toEye); vec2 d = normalize(toEye.xz + vec2(1e-4, 0.0));
                vToward = vec3(d.x, 0.0, d.y); vRight = vec3(d.y, 0.0, -d.x);
                float k = atan(d.x, d.y) / 6.2831853 * 8.0 + aLook.x, f = fract(k); k = floor(k);
                vec2 p = vec2(position.x + 0.5, position.y); vA = spot(k, p); vB = spot(k + 1.0, p); vMix = smoothstep(0.3, 0.7, f);
                vTint = aLook.y; vWarm = aLook.z;
                // 불빛이 어느 쪽에서 오는지는 불빛 지도의 기울기로 안다
                vPool = vec3(0.0); vLamp = vec3(0.0, 1.0, 0.0);
                if (uNight > 0.01) { vPool = (glowAt(aAt.xz) + glowAt(aAt.xz + vec2(9.0, 0.0)) + glowAt(aAt.xz - vec2(9.0, 0.0)) + glowAt(aAt.xz + vec2(0.0, 9.0)) + glowAt(aAt.xz - vec2(0.0, 9.0))) * 0.2 * ${GLOW_POOL};
                    vec2 slope = vec2(glowAt(aAt.xz + vec2(12.0, 0.0)).g - glowAt(aAt.xz - vec2(12.0, 0.0)).g, glowAt(aAt.xz + vec2(0.0, 12.0)).g - glowAt(aAt.xz - vec2(0.0, 12.0)).g); vLamp = normalize(vec3(slope.x, 0.35 * length(slope) + 0.002, slope.y)); }
                gl_Position = projectionMatrix * viewMatrix * vec4(aAt.xyz + vRight * position.x * aAt.w + vec3(0.0, position.y * aAt.w, 0.0), 1.0);
            }`,
        fragmentShader: `uniform sampler2D uColour, uAlpha, uShape; uniform vec3 uSunAt, uSun, uSky, uGround, fogColor; uniform float uNight, uWet, fogNear, fogFar;
            varying vec2 vA, vB; varying float vMix, vFar, vTint, vWarm; varying vec3 vRight, vToward, vPool, vLamp;
            // 한 그루 안에서는 vMix가 같다. 섞을 필요가 없으면 한 장만 읽는다
            vec3 seen(sampler2D map) { return vMix <= 0.0 ? texture2D(map, vA).rgb : vMix >= 1.0 ? texture2D(map, vB).rgb : mix(texture2D(map, vA).rgb, texture2D(map, vB).rgb, vMix); }
            void main() {
                float a = seen(uAlpha).r;
                if (a < mix(0.46, 0.2, smoothstep(40.0, 320.0, vFar))) discard;
                vec3 c = seen(uColour), s = seen(uShape);
                c = pow(c, vec3(2.2)); c = mix(c, vec3(dot(c, vec3(0.3, 0.59, 0.11))) * vec3(1.06, 1.0, 0.86), 0.42 * uNight); // 전등 아래의 잎은 낮처럼 짙은 초록이 아니다
                c *= vTint * mix(vec3(0.9, 1.0, 0.95), vec3(1.16, 1.02, 0.8), vWarm);
                vec2 n = s.xy * 2.0 - 1.0; vec3 normal = normalize(vRight * n.x + vec3(0.0, n.y + 0.25, 0.0) + vToward * sqrt(max(0.05, 1.0 - dot(n, n))));
                float open = s.z, thin = 0.35; // 잎은 빛을 조금 통과시킨다
                vec3 light = mix(uGround, uSky, normal.y * 0.5 + 0.5) * mix(1.0, 0.42, uNight) * (0.25 + 0.75 * open);
                light += uSun * mix(1.0, 0.1, uNight) * max(0.0, (dot(normal, uSunAt) + thin) / (1.0 + thin)) * open;
                light += vPool * uNight * 0.72 * (0.3 + 2.3 * max(0.0, (dot(normal, vLamp) + thin) / (1.0 + thin))) * (0.3 + 0.7 * open);
                gl_FragColor = vec4(c * light * (1.0 - 0.25 * uWet), 1.0);
                #include <tonemapping_fragment>
                #include <encodings_fragment>
                gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, vFar)); // three.js처럼 안개는 맨 나중에
            }`,
    }));
    mesh.frustumCulled = false; mesh.userData.decor = true; mesh.name = 'grove';
    return {
        mesh,
        update(fog, sun, ambient) {
            uniforms.fogColor.value.copy(fog.color); uniforms.fogNear.value = fog.near; uniforms.fogFar.value = fog.far;
            uniforms.uSunAt.value.subVectors(sun.position, sun.target.position).normalize(); uniforms.uSun.value.copy(sun.color).multiplyScalar(sun.intensity);
            uniforms.uSky.value.copy(ambient.color).multiplyScalar(ambient.intensity); uniforms.uGround.value.copy(ambient.groundColor).multiplyScalar(ambient.intensity);
        },
    };
}

/** 야자수: 갈라진 잎이 늘어선 가지를 휘어 붙인다. pile에 모양을 쌓고, 그림은 palmMap으로 만든다 */
export function growPalm(palm, random, lite) {
    const H = 14, rings = lite ? 6 : 10, sides = lite ? 6 : 8, lean = t => t * t * 1.5;
    for (let k = 0; k <= rings; k++) { const t = k / rings, w = 0.27 + 0.2 * (1 - t) ** 3 + (t > 0.93 ? 0.1 : 0); for (let j = 0; j <= sides; j++) { const a = j / sides * Math.PI * 2; palm.point(lean(t) + Math.cos(a) * w, t * H, Math.sin(a) * w, 0.02 + j / sides * 0.2, t * 7 % 7, 0.9); } }
    for (let k = 0; k < rings; k++) for (let j = 0; j < sides; j++) { const a = k * (sides + 1) + j; palm.quad(a, a + sides + 1, a + 1, a + sides + 2); }
    const fronds = lite ? 13 : 24, parts = lite ? 4 : 7;
    for (let f = 0; f < fronds; f++) {
        const t = f / fronds, a = f * 2.39996 + random() * 0.4, lift = 1.25 - t * 1.75 + random() * 0.15, len = 5.2 + random() * 1.3 - Math.max(0, t - 0.75) * 3, ca = Math.cos(a), sa = Math.sin(a), old = t > 0.86, tone = old ? [1.5, 1.0, 0.6] : [1.0 + 0.8 * (1 - t), 1.15 + 0.7 * (1 - t), 0.9 + 0.3 * (1 - t)];
        let out = 0.15, y = H + 0.1, tilt = lift, last = null;
        for (let k = 0; k <= parts; k++) {
            const u = k / parts, w = 1.15 * (0.55 + 0.45 * Math.sin(Math.PI * Math.min(1, u * 1.15 + 0.1))), drop = 0.38 + 0.35 * u;
            const row = [[-w, -w * drop], [0, 0], [w, -w * drop]].map(([s, d], q) => palm.point(1.5 + ca * out - sa * s, y + d, sa * out + ca * s, 0.27 + u * 0.7, [0.02, 0.5, 0.98][q] * 1, tone.map(v => v * (0.72 + 0.28 * u))));
            if (last) for (const q of [0, 1]) palm.quad(last[q], last[q + 1], row[q], row[q + 1]);
            last = row; const step = len / parts; out += Math.cos(tilt) * step; y += Math.sin(tilt) * step; tilt -= (1.5 + 0.35 * random()) / parts;
        }
    }
}
/** 왼쪽 1/4은 나무껍질, 나머지는 갈라진 잎 한 장 */
export function drawPalm(g, w, h) {
    let seed = 41; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647, bark = w * 0.25;
    g.clearRect(0, 0, w, h); g.fillStyle = '#6d5a45'; g.fillRect(0, 0, bark, h);
    for (let y = 0; y < h; y += h / 8) { g.fillStyle = '#3b2f24'; g.fillRect(0, y, bark, h / 40); g.fillStyle = 'rgba(190,165,130,0.5)'; g.fillRect(0, y + h / 38, bark, h / 60); }
    for (let i = 0; i < 260; i++) { const v = r(); g.fillStyle = v < 0.5 ? 'rgba(30,22,16,0.35)' : 'rgba(200,175,140,0.25)'; g.fillRect(r() * bark, r() * h, 1.5 + r() * 2, 4 + r() * 16); }
    const x0 = w * 0.265, x1 = w * 0.985, n = 46; g.lineCap = 'round';
    for (const side of [-1, 1]) for (let i = 0; i < n; i++) { const t = i / n, x = x0 + (x1 - x0) * t, reach = h * 0.47 * (0.82 + 0.18 * r()), slant = w * (0.035 + 0.03 * t), v = 0.75 + 0.4 * r(); g.fillStyle = `rgb(${52 * v},${88 * v},${34 * v})`; const wide = (x1 - x0) / n * 0.43, tip = Math.min(x1, x + slant); g.beginPath(); g.moveTo(x - wide, h / 2); g.quadraticCurveTo(x + slant * 0.4 - wide, h / 2 + side * reach * 0.6, tip, h / 2 + side * reach); g.quadraticCurveTo(x + slant * 0.4 + wide * 1.3, h / 2 + side * reach * 0.5, x + wide, h / 2); g.fill(); }
    g.strokeStyle = '#8a8a4a'; g.lineWidth = h * 0.022; g.beginPath(); g.moveTo(x0, h / 2); g.lineTo(x1, h / 2); g.stroke();
}
