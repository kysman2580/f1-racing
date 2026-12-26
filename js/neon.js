import * as THREE from 'three';
import { outsideOfCorners, straightBoards } from './coast-path.js';
import { NIGHT } from './track-look.js';

import { canvasMap } from './pile.js';

// 해안 서킷의 밤을 밝히는 LED: 코너 바깥에서 도는 방향으로 흐르는 화살표 전광판과 방호벽 위의 빛나는 띠, 곧은 길의 광고 전광판.
const LOW = 1.9, HIGH = 6.2;
const TINTS = [[0.10, 0.55, 1.0], [0.55, 0.22, 1.0], [0.05, 0.85, 0.75], [1.0, 0.28, 0.42]]; // 코너마다 돌아가며

const ADS = [['LATE BRAKE CLUB', '#d8141c', [1, 0.10, 0.10]], ['PITWALL RADIO', '#1450d0', [0.12, 0.34, 1]], ['RACE.KYSMAN', '#e8eaee', [0.8, 0.86, 1]], ['SECTOR PURPLE', '#7526d6', [0.5, 0.16, 1]], ['FULL SEND', '#0b9a55', [0.06, 0.8, 0.4]]];
const AD_LOW = 1.42, AD_HIGH = 2.95, AD_LONG = 26;     // 광고판의 아래와 위, 광고 한 번의 길이
const drawAds = (g, w, h) => ADS.forEach(([text, back], i) => {
    const y = i * h / 5, t = h / 5, pale = back === '#e8eaee'; g.fillStyle = back; g.fillRect(0, y, w, t);
    g.fillStyle = pale ? '#0c0e14' : '#fff'; g.font = `italic 900 ${t * 0.7}px "Titillium Web", "Arial Black", sans-serif`; g.textBaseline = 'middle'; g.textAlign = 'center'; g.fillText(text, w * 0.46, y + t * 0.54, w * 0.78);
    for (let k = 0; k < 3; k++) { const x = w * 0.89 + k * w * 0.03; g.beginPath(); g.moveTo(x, y + t * 0.25); g.lineTo(x + w * 0.012, y + t * 0.25); g.lineTo(x + w * 0.03, y + t * 0.5); g.lineTo(x + w * 0.012, y + t * 0.75); g.lineTo(x, y + t * 0.75); g.lineTo(x + w * 0.018, y + t * 0.5); g.fill(); }
});

export function lightCorners({ centre, walls, ribbon, dark, at, pool, closed, seated, anisotropy }) {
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
    const panel = material(true), line = material(false), advert = new THREE.ShaderMaterial({
        uniforms: { ...uniforms, uAds: { value: canvasMap(1024, 320, drawAds, anisotropy) } }, side: THREE.DoubleSide, vertexColors: true, vertexShader: panel.vertexShader,
        fragmentShader: `varying vec3 vColour; varying vec2 vAt; varying float vFar; uniform sampler2D uAds; uniform float uTime, uNight, fogNear, fogFar; uniform vec3 fogColor;
            void main() {
                // 색의 빨강에 광고 번호를, 초록에 읽는 방향을 담아 두었다
                float row = floor(vColour.r * 8.0 + 0.5), run = vAt.y / ${AD_LONG.toFixed(1)}, x = mix(-run, run, vColour.g) - uTime * 0.05;
                vec2 at = vec2(fract(x), 1.0 - (row + 0.06 + 0.88 * (1.0 - vAt.x)) / 5.0), way = vec2(dFdx(run), dFdy(run)), up = vec2(dFdx(vAt.x), dFdy(vAt.x)) * 0.176;
                vec3 c = textureGrad(uAds, at, vec2(way.x, up.x), vec2(way.y, up.y)).rgb; c *= c;
                c *= 0.8 + 0.5 * pow(0.5 + 0.5 * sin(vAt.y * 0.12 - uTime * 2.4), 10.0);
                vec2 dot2 = fract(vec2(vAt.y * 7.0, vAt.x * 11.0)) - 0.5;
                c *= mix(1.0, 1.35 * smoothstep(0.6, 0.2, length(dot2)), smoothstep(30.0, 9.0, vFar));
                gl_FragColor = vec4(mix(sqrt(c) * mix(0.75, 0.95, uNight), fogColor, smoothstep(fogNear, fogFar, vFar)), 1.0);
            }`,
    });
    for (const side of [-1, 1]) {
        const wall = walls(side), marks = outsideOfCorners(centre, side, seated), lit = i => marks[i] >= 0 && !closed(i, side), off = i => !lit(i) || !lit((i + 1) % n), lane = (list, tint) => list.map(([lat, up]) => [side * lat, up, tint]);
        const tint = i => TINTS[Math.max(0, marks[i]) % TINTS.length];
        meshes.push(
            ...ribbon(centre, i => lane([[wall[i] + 2.4, LOW], [wall[i] + 2.4, HIGH]], tint(i)), panel, { solid: false, v: 1, skip: off }),
            ...ribbon(centre, i => lane([[wall[i] + 2.6, -0.4], [wall[i] + 2.6, HIGH + 0.12], [wall[i] + 2.36, HIGH + 0.12]], [0.05, 0.05, 0.05]), dark, { solid: false, v: 1, skip: off }),
            ...ribbon(centre, i => lane([[wall[i] - 0.05, 1.37], [wall[i] - 0.05, 1.55]], tint(i)), line, { solid: false, v: 1, skip: off }));
        // 곧은 길의 광고 전광판. 방호벽 위에 얹는다
        const ads = straightBoards(centre, side, i => marks[i] >= 0 || closed(i, side) || seated.some(([from, to, where]) => where === side && i * 8 > from - 40 && i * 8 < to + 40)), bare = i => ads[i] < 0 || ads[(i + 1) % n] < 0;
        const face = i => { const shade = [Math.max(0, ads[i]) / 8, side < 0 ? 1 : 0, 0]; return [[side * (wall[i] - 0.02), AD_LOW, shade], [side * (wall[i] - 0.02), AD_HIGH, shade]]; };
        meshes.push(...ribbon(centre, face, advert, { solid: false, v: 1, skip: bare }),
            ...ribbon(centre, i => lane([[wall[i] + 0.3, 0.9], [wall[i] + 0.3, AD_HIGH + 0.1], [wall[i] - 0.05, AD_HIGH + 0.1]], [0.05, 0.05, 0.05]), dark, { solid: false, v: 1, skip: bare }));
        for (let i = 0; i < n; i += 2) if (ads[i] >= 0) { const q = at(i * 8, side * (wall[i] - 4)); pool(q.x, q.y, q.z, 8, ADS[ads[i]][2], 0.85); }
        // 바닥에 번지는 색
        for (let i = 0; i < n; i += 2) if (lit(i)) { const q = at(i * 8, side * (wall[i] - 3)); pool(q.x, q.y, q.z, 9, tint(i), 1.1); }
    }
    return { meshes, update(time, fog) { uniforms.uTime.value = time % 1000; uniforms.fogColor.value.copy(fog.color); uniforms.fogNear.value = fog.near; uniforms.fogFar.value = fog.far; } };
}
