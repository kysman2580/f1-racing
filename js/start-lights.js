import * as THREE from 'three';
import { lampLit } from './track-look.js';
import { Pile, paint } from './pile.js';

// 그리드 앞 코스 위에 걸린 출발 신호등. 화면의 신호와 같은 순서로 켜진다.
const COLUMNS = 5, HIGH = 12.5, METAL = [0.2, 0.215, 0.235], DARK = [0.025, 0.027, 0.032];

/** l, r: 코스 양쪽 방호벽 바로 뒤의 자리 { x, y, z }, heading: 코스 진행 방향 */
export function buildStartLights(l, r, heading) {
    const frame = new Pile(), lamps = new Pile(), group = new THREE.Group(), c = Math.cos(heading), s = Math.sin(heading), x = (l.x + r.x) / 2, y = Math.max(l.y, r.y), z = (l.z + r.z) / 2, W = Math.hypot(l.x - r.x, l.z - r.z) + 2;
    const at = (a, b, e) => [x + a * c + e * s, y + b, z - a * s + e * c], box = (a, b, e, w, h, d, shade) => frame.box(...at(a, b, e), w, h, d, heading, shade), rod = (a, b, k) => frame.rod(at(...a), at(...b), k, METAL);
    for (const a of [-W / 2, W / 2]) { for (const p of [-0.7, 0.7]) for (const e of [-0.7, 0.7]) rod([a + p, -5, e], [a + p, HIGH + 1.8, e], 0.12); for (let k = 0; k < 7; k++) { const q = k % 2 ? 0.7 : -0.7, b = k * 2 - 0.5; for (const e of [-0.7, 0.7]) rod([a - q, b, e], [a + q, b + 2, e], 0.06); } }
    for (const [b, e] of [[HIGH, -0.7], [HIGH, 0.7], [HIGH + 1.8, -0.7], [HIGH + 1.8, 0.7]]) rod([-W / 2, b, e], [W / 2, b, e], 0.12);
    const bays = Math.round(W / 2); for (let k = 0; k < bays; k++) { const a = (k / bays - 0.5) * W, b = a + W / bays, up = k % 2; for (const e of [-0.7, 0.7]) rod([a, HIGH + (up ? 1.8 : 0), e], [b, HIGH + (up ? 0 : 1.8), e], 0.06); }
    for (let k = 0; k < COLUMNS; k++) {
        const a = -(k - (COLUMNS - 1) / 2) * 2.5;   // 달려오는 차에서 보아 왼쪽부터
        box(a, HIGH - 3.7, -0.5, 1.95, 4.2, 0.7, DARK); box(a, HIGH + 0.4, -0.1, 0.3, 0.7, 0.3, METAL);
        for (let row = 0; row < 2; row++) for (const wide of [false, true]) {
            const size = wide ? 2.6 : 0.74, b = HIGH - 0.75 - row * 1.85, e = wide ? -1.02 : -0.95;
            const q = [[1, -1], [-1, -1], [1, 1], [-1, 1]].map(([i, j]) => lamps.point(...at(a + i * size, b + j * size, e), i, j, [k, wide ? 1 : 0, 0])); lamps.quad(...q);
        }
    }
    const uniforms = { uLit: { value: 0 } }, bulbs = lamps.mesh(new THREE.ShaderMaterial({
        uniforms, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: 'varying vec2 vAt; varying vec2 vKind; void main() { vAt = uv; vKind = color.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 vAt, vKind; uniform float uLit;
            void main() {
                float r = length(vAt), on = step(vKind.x + 0.5, uLit); if (r > 1.0) discard;
                if (vKind.y > 0.5) { gl_FragColor = vec4(vec3(1.0, 0.05, 0.03) * on * 0.55 * pow(1.0 - r, 2.5), 0.0); return; }
                // 꺼진 등은 어두운 붉은 유리, 켜지면 가운데가 하얗게 달아오른다
                vec3 glass = vec3(0.11, 0.012, 0.012) * (1.15 - r) + vec3(0.09) * smoothstep(0.25, 0.0, length(vAt - vec2(-0.3, 0.4)));
                float edge = 1.0 - smoothstep(0.92, 1.0, r);
                gl_FragColor = vec4(mix(glass, mix(vec3(1.0, 0.06, 0.03), vec3(1.0, 0.72, 0.55), smoothstep(0.6, 0.0, r)), on) * edge, edge);
            }`,
    }));
    bulbs.renderOrder = 4;
    group.add(frame.mesh(lampLit(paint('startframe', { vertexColors: true, roughness: 0.6 }))), bulbs);
    return { group, show(lit) { uniforms.uLit.value = lit; } };
}
