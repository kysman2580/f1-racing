import * as THREE from 'three';
import { outsideOfCorners } from './coast-path.js';
import { NIGHT } from './track-look.js';

// 해안 서킷의 밤을 밝히는 LED: 코너 바깥에서 도는 방향으로 흐르는 화살표 전광판과, 방호벽 위의 빛나는 띠.
const LOW = 1.9, HIGH = 6.2;
const TINTS = [[0.10, 0.55, 1.0], [0.55, 0.22, 1.0], [0.05, 0.85, 0.75], [1.0, 0.28, 0.42]]; // 코너마다 돌아가며

export function lightCorners({ centre, walls, ribbon, dark, at, pool, closed, seated }) {
    const n = centre.length, uniforms = { uTime: { value: 0 }, uNight: NIGHT, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 2 } }, meshes = [];
    const material = board => new THREE.ShaderMaterial({
        uniforms, side: THREE.DoubleSide, vertexColors: true,
        vertexShader: 'varying vec3 vColour; varying vec2 vAt; varying float vFar; void main() { vColour = color; vAt = uv; vec4 v = modelViewMatrix * vec4(position, 1.0); vFar = -v.z; gl_Position = projectionMatrix * v; }',
        fragmentShader: `varying vec3 vColour; varying vec2 vAt; varying float vFar; uniform float uTime, uNight, fogNear, fogFar; uniform vec3 fogColor;
            void main() {
                ${board ? `float up = abs(vAt.x - 0.5), run = (vAt.y + up * 5.0) / 12.0 - uTime * 0.8, w = fwidth(run) + 0.01, p = fract(run);
                float arrow = smoothstep(0.0, w, p) * (1.0 - smoothstep(0.42, 0.42 + w, p)) * (1.0 - smoothstep(0.38, 0.42, up));
                float wave = 0.7 + 0.3 * sin(vAt.y * 0.05 - uTime * 2.0);
                vec3 c = mix(vColour * 0.13, mix(vColour, vec3(1.0), 0.35) * wave * 1.6, arrow);
                // 가까이서는 LED 알갱이와 판 사이의 틈이 보인다
                vec2 dot2 = fract(vec2(vAt.y * 5.0, vAt.x * 21.0)) - 0.5;
                c *= mix(1.0, 1.35 * smoothstep(0.55, 0.2, length(dot2)), smoothstep(38.0, 12.0, vFar));
                c *= 0.55 + 0.45 * smoothstep(0.0, 0.03, abs(fract(vAt.y / 12.0) - 0.5));` : `vec3 c = mix(vColour, vec3(1.0), 0.25) * (0.75 + 0.5 * pow(0.5 + 0.5 * sin(vAt.y * 0.09 - uTime * 5.0), 4.0));`}
                gl_FragColor = vec4(mix(c * mix(0.6, 1.0, uNight), fogColor, smoothstep(fogNear, fogFar, vFar)), 1.0);
            }`,
    });
    const panel = material(true), line = material(false);
    for (const side of [-1, 1]) {
        const wall = walls(side), marks = outsideOfCorners(centre, side, seated), lit = i => marks[i] >= 0 && !closed(i, side), off = i => !lit(i) || !lit((i + 1) % n), lane = (list, tint) => list.map(([lat, up]) => [side * lat, up, tint]);
        const tint = i => TINTS[Math.max(0, marks[i]) % TINTS.length];
        meshes.push(
            ...ribbon(centre, i => lane([[wall[i] + 2.4, LOW], [wall[i] + 2.4, HIGH]], tint(i)), panel, { solid: false, v: 1, skip: off }),
            ...ribbon(centre, i => lane([[wall[i] + 2.6, -0.4], [wall[i] + 2.6, HIGH + 0.12], [wall[i] + 2.36, HIGH + 0.12]], [0.05, 0.05, 0.05]), dark, { solid: false, v: 1, skip: off }),
            ...ribbon(centre, i => lane([[wall[i] - 0.05, 1.37], [wall[i] - 0.05, 1.55]], tint(i)), line, { solid: false, v: 1, skip: off }));
        // 바닥에 번지는 색
        for (let i = 0; i < n; i += 2) if (lit(i)) { const q = at(i * 8, side * (wall[i] - 3)); pool(q.x, q.y, q.z, 9, tint(i), 1.1); }
    }
    return { meshes, update(time, fog) { uniforms.uTime.value = time % 1000; uniforms.fogColor.value.copy(fog.color); uniforms.fogNear.value = fog.near; uniforms.fogFar.value = fog.far; } };
}
