import * as THREE from 'three';
import { NOTED } from './car-look.js';
import { FEW, nearestLamps } from './nearest-lamps.js';

// 밤의 조명탑이 차에 하는 일 두 가지. 차체 위로 불빛이 미끄러져 지나가고, 등마다 그림자가 하나씩 생겨 여러 갈래로 돈다.

const SLICES = 5; // 차를 써는 층의 수

/** 차체 셰이더에 넣는 빛. uLamps: 등의 자리(세계)와 밝기 */
export const LAMP_HEAD = `uniform vec4 uLamps[${FEW}];`;
export const LAMP_LIGHT = `
    if (uNight > 0.01) for (int i = 0; i < ${FEW}; i++) {
        vec3 to = normalize((viewMatrix * vec4(uLamps[i].xyz, 1.0)).xyz + vViewPosition); float power = uLamps[i].w * uNight * smoothstep(0.1, 0.6, carOpen);
        reflectedLight.directDiffuse += material.diffuseColor * RECIPROCAL_PI * vec3(2.9, 3.05, 3.25) * saturate(dot(geometry.normal, to)) * power;
        // 겉칠에 비친 투광등: 또렷한 심과 엷게 번진 둘레
        float facing = saturate(dot(geometry.normal, geometry.viewDir)), away = 1.0 - dot(reflect(-geometry.viewDir, geometry.normal), to);
        reflectedLight.directSpecular += vec3(0.93, 0.97, 1.0) * (vInfo.g < 0.0137 ? 1.0 : 0.22) * (0.09 + 0.91 * pow(1.0 - facing, 5.0)) * carCoat * power * (20.0 * exp(-away * 260.0) + 5.0 * exp(-away * 34.0));
    }`;

/** 등마다 하나씩, 차에서 뻗어 나가는 그림자. 차를 높이별로 얇게 썬 모양을 빛의 반대쪽으로 밀어 겹친다. half: 차의 반폭 */
export function lampShadows(half) {
    const uniforms = { uFrom: { value: Array.from({ length: FEW }, () => new THREE.Vector4()) }, uHalf: { value: half }, uDark: { value: 0 } };
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2 * half + 7, 15), new THREE.ShaderMaterial({
        ...NOTED, uniforms, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        vertexShader: 'varying vec2 vAt; void main() { vAt = vec2(position.x, -position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vAt; uniform vec4 uFrom[${FEW}]; uniform float uHalf, uDark;
            float box(vec2 p, vec2 size, float soft) { vec2 q = abs(p) - size; return 1.0 - smoothstep(-soft, soft, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0)); }
            /** 높이 h에서 자른 차: 몸통, 바퀴 넷, 앞뒤 날개 */
            float car(vec2 p, float h, float soft) {
                float on = max(box(p + vec2(0.0, 0.4), vec2(uHalf * mix(0.6, 0.16, min(h, 1.0)), mix(3.1, 2.0, min(h, 1.0))), soft), box(vec2(abs(p.x) - uHalf * 0.8, abs(p.y + 0.2) - 2.35), vec2(uHalf * 0.19, 0.62 * sqrt(max(0.0, 1.0 - h * h * 0.9))), soft) * step(h, 1.0));
                return max(on, box(p - vec2(0.0, h < 0.4 ? 3.5 : -3.6), vec2(uHalf * (h < 0.4 ? 0.9 : 0.58), 0.3), soft));
            }
            void main() {
                float dark = 0.0;
                for (int i = 0; i < ${FEW}; i++) {
                    vec2 to = uFrom[i].xz - vAt; to *= min(1.0 / uFrom[i].y, 2.3 / max(length(to), 0.01)); // 한 뼘 오를 때마다 빛 쪽으로 가는 거리
                    float one = 0.0, gap = 1.25 / ${SLICES}.0 * length(to) * 0.55; // 층 사이가 비지 않게 가장자리를 층의 간격만큼 흐린다
                    for (int k = 0; k < ${SLICES}; k++) { float h = 1.3 * (float(k) + 0.3) / ${SLICES}.0; one = max(one, car(vAt + to * h, h, 0.09 + 0.12 * h + gap)); }
                    dark += one * uFrom[i].w;
                }
                gl_FragColor = vec4(0.0, 0.0, 0.0, dark * uDark);
            }`,
    }));
    mesh.renderOrder = 2; mesh.position.z = 0.005; mesh.visible = false;
    return { mesh, uniforms };
}

/** 차 한 대를 가까운 등 셋에 맞춘다. lamps: 차체의 uLamps, shadows: lampShadows가 만든 것 */
export function floodlight(car, weather, lamps, shadows, near) {
    const { night, wet } = weather, on = night > 0.01; shadows.mesh.visible = on && near; if (!on) return;
    const { x, y, z } = car.position, c = Math.cos(car.rotation.y), s = Math.sin(car.rotation.y), from = shadows.uniforms.uFrom.value;
    let sum = 0.35; // 등이 아닌 데서 오는 빛
    for (const { power } of nearestLamps(weather.lamps, x, z, _near)) sum += power;
    _near.forEach(({ lamp, power }, i) => {
        if (!lamp) { lamps[i].w = from[i].w = 0; return; }
        const dx = lamp.x - x, dz = lamp.z - z;
        lamps[i].set(lamp.x, lamp.y, lamp.z, power); from[i].set(dx * c - dz * s, Math.max(3, lamp.y - y), dx * s + dz * c, power / sum);
    });
    shadows.uniforms.uDark.value = 0.95 * night * (1 - 0.6 * wet);
}
const _near = Array.from({ length: FEW }, () => ({ lamp: null, power: 0 }));
