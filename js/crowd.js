import * as THREE from 'three';
import { NIGHT, WET } from './track-look.js';

const PEOPLE = 16;      // 그림 한 장에 담긴 사람 종류
const SHIRTS = ['#d8232a', '#f2f3f5', '#1f56c4', '#f0b21c', '#1e8f4e', '#20242c', '#e8641b', '#7a8796'];

/** 앉거나 서서 응원하는 사람들. 멀리서만 보이므로 색과 윤곽만 그린다. 아래 줄은 우산을 쓴 모습 */
function peopleTexture() {
    const cell = 64, canvas = document.createElement('canvas');
    canvas.width = cell * PEOPLE; canvas.height = cell * 4;
    const g = canvas.getContext('2d');
    let seed = 5;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let row = 0; row < 2; row++) for (let i = 0; i < PEOPLE; i++) {
        const x = i * cell + 32, y = row * cell * 2, skin = ['#e8b893', '#c98f66', '#8a5a3c', '#f0c9a8'][random() * 4 | 0], shirt = SHIRTS[random() * SHIRTS.length | 0], arms = random();
        g.lineCap = 'round';
        g.fillStyle = '#2a2d35';
        g.fillRect(x - 11, y + 92, 9, 34);
        g.fillRect(x + 2, y + 92, 9, 34);
        g.fillStyle = shirt;
        g.beginPath();
        g.moveTo(x - 15, y + 52); g.quadraticCurveTo(x, y + 44, x + 15, y + 52); g.lineTo(x + 13, y + 98); g.lineTo(x - 13, y + 98);
        g.fill();
        g.strokeStyle = shirt;
        g.lineWidth = 7;
        for (const side of [-1, 1]) {
            const up = arms > 0.62 || (arms > 0.4 && side > 0);
            g.beginPath();
            g.moveTo(x + side * 14, y + 56);
            g.lineTo(x + side * (up ? 22 : 19), y + (up ? 30 : 82));
            g.stroke();
            g.fillStyle = skin;
            g.beginPath(); g.arc(x + side * (up ? 22 : 19), y + (up ? 26 : 86), 4, 0, 7); g.fill();
        }
        g.fillStyle = skin;
        g.beginPath(); g.ellipse(x, y + 35, 9, 11, 0, 0, 7); g.fill();
        g.fillStyle = random() < 0.4 ? shirt : ['#2b1d14', '#12100f', '#6b4a2b'][random() * 3 | 0];
        g.beginPath(); g.ellipse(x, y + 30, 10, 8, 0, Math.PI, 0); g.fill();
        if (row) {
            g.fillStyle = SHIRTS[random() * SHIRTS.length | 0];
            g.beginPath(); g.moveTo(x - 31, y + 22); g.quadraticCurveTo(x, y - 18, x + 31, y + 22); g.fill();
        }
    }
    const map = new THREE.CanvasTexture(canvas);
    map.encoding = THREE.sRGBEncoding;
    return map;
}

/** 사람이 있을 면을 고른다: 위를 향한 면마다 { corner, size } */
function facesOf(mesh) {
    const { position } = mesh.geometry.attributes, { index } = mesh.geometry, count = index ? index.count : position.count;
    const corner = [0, 1, 2].map(() => new THREE.Vector3()), a = new THREE.Vector3(), b = new THREE.Vector3(), normal = new THREE.Vector3(), faces = [];
    for (let t = 0; t < count; t += 3) {
        corner.forEach((v, k) => v.fromBufferAttribute(position, index ? index.getX(t + k) : t + k).applyMatrix4(mesh.matrixWorld));
        normal.crossVectors(a.subVectors(corner[1], corner[0]), b.subVectors(corner[2], corner[0]));
        const size = normal.length() / 2;
        if (size > 0.4 && Math.abs(normal.y) / (size * 2) > 0.55) faces.push({ corner: corner.map(v => v.clone()), size });
    }
    return faces;
}

/** places: [[메시, 사람 수]]. 메시의 윗면에 사람을 고르게 흩어 놓는다. */
export function seatCrowd(places) {
    let seed = 23;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const seats = [];
    for (const [mesh, most] of places) {
        const faces = facesOf(mesh), area = faces.reduce((sum, f) => sum + f.size, 0), wanted = Math.min(most, area / 1.9);
        for (const face of faces) {
            let n = face.size / area * wanted;
            n = Math.floor(n) + (random() < n % 1 ? 1 : 0);
            for (let i = 0; i < n; i++) {
                let u = random(), v = random();
                if (u + v > 1) { u = 1 - u; v = 1 - v; }
                const [p, q, r] = face.corner;
                seats.push([p.x + (q.x - p.x) * u + (r.x - p.x) * v, p.y + (q.y - p.y) * u + (r.y - p.y) * v, p.z + (q.z - p.z) * u + (r.z - p.z) * v]);
            }
        }
    }
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
    geometry.setIndex([0, 1, 2, 1, 3, 2]);
    const seat = new Float32Array(seats.length * 3), look = new Float32Array(seats.length * 3);
    seats.forEach((s, i) => { seat.set(s, i * 3); look.set([Math.floor(random() * PEOPLE), random(), 0.9 + random() * 0.22], i * 3); });
    geometry.setAttribute('aSeat', new THREE.InstancedBufferAttribute(seat, 3));
    geometry.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 3));
    geometry.instanceCount = seats.length;
    const material = new THREE.ShaderMaterial({
        uniforms: { map: { value: peopleTexture() }, uTime: { value: 0 }, uWet: WET, uNight: NIGHT, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 2 } },
        vertexShader: `attribute vec3 aSeat, aLook; uniform float uTime, uWet; varying vec2 vUv; varying float vFar, vShade, vFlash;
            void main() {
                float umbrella = step(aLook.y, uWet * 0.55), cheer = step(0.62, aLook.y);
                vUv = vec2((aLook.x + uv.x) / ${PEOPLE}.0, 1.0 - umbrella * 0.5 - 0.5 + uv.y * 0.5);
                vec3 toEye = cameraPosition - aSeat; vFar = length(toEye);
                vec2 side = normalize(vec2(toEye.z, -toEye.x));
                float hop = cheer * abs(sin(uTime * (4.0 + aLook.z * 2.5) + aLook.y * 40.0)) * 0.22;
                vec3 p = aSeat + vec3(side.x, 0.0, side.y) * position.x * 1.05 * aLook.z + vec3(0.0, position.y * 2.05 * aLook.z - 0.35 + hop, 0.0);
                vShade = 0.72 + 0.3 * uv.y;
                float beat = floor(uTime * 9.0 + aLook.y * 77.0);
                vFlash = step(0.9985, fract(sin(beat * 12.9898 + aLook.x * 3.1 + aLook.z * 911.0) * 43758.5453));
                gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
            }`,
        // 밤에는 어둡고, 드문드문 카메라 플래시가 터진다
        fragmentShader: `uniform sampler2D map; uniform vec3 fogColor; uniform float fogNear, fogFar, uWet, uNight; varying vec2 vUv; varying float vFar, vShade, vFlash;
            void main() {
                vec4 c = texture2D(map, vUv);
                if (c.a < 0.45) discard;
                vec3 colour = c.rgb * c.rgb * vShade * mix(mix(1.0, 0.55, uWet), 0.2, uNight);
                colour = mix(colour, vec3(1.6), vFlash * mix(0.0, 1.0, max(uNight, 0.25)) * step(0.72, vUv.y * 2.0 - floor(vUv.y * 2.0)));
                gl_FragColor = vec4(mix(colour, fogColor, smoothstep(fogNear, fogFar, vFar)), 1.0);
                #include <encodings_fragment>
            }`,
    });
    const crowd = new THREE.Mesh(geometry, material);
    crowd.frustumCulled = false;
    crowd.userData.count = seats.length;
    return crowd;
}

/** 실제 상표가 아닌, 게임 안의 가상 광고 [글자, 바탕, 글자색] */
const BOARDS = [['RACE.KYSMAN', '#0d0f13', '#ff3a2f'], ['LATE BRAKE CLUB', '#e8eaed', '#14171c'], ['TURN TEN', '#c8161d', '#ffffff'], ['PITWALL RADIO', '#12408f', '#ffffff'], ['GRAVEL TRAP', '#d9a514', '#14171c'], ['BOX BOX BOX', '#14171c', '#f4f5f6'], ['SECTOR PURPLE', '#5c2a9d', '#ffffff'], ['FULL SEND', '#157a48', '#ffffff']];

/** 가드레일 뒤에 세우는 광고판. places: [{ x, y, z, heading }] (heading은 판이 바라보는 방향) */
export function raiseBoards(places) {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 128 * BOARDS.length;
    const g = canvas.getContext('2d');
    BOARDS.forEach(([text, back, ink], i) => {
        g.fillStyle = back;
        g.fillRect(0, i * 128, 1024, 128);
        g.fillStyle = ink;
        g.globalAlpha = 0.14;
        for (let k = -2; k < 12; k++) { g.beginPath(); g.moveTo(k * 100, i * 128 + 128); g.lineTo(k * 100 + 60, i * 128); g.lineTo(k * 100 + 96, i * 128); g.lineTo(k * 100 + 36, i * 128 + 128); g.fill(); }
        g.globalAlpha = 1;
        g.font = 'italic 900 88px "Titillium Web", "Arial Black", sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(text, 512, i * 128 + 68, 960);
    });
    const map = new THREE.CanvasTexture(canvas);
    map.encoding = THREE.sRGBEncoding;
    map.anisotropy = 8;
    const position = [], normal = [], uv = [], index = [], W = 6.6, H = 1.65;
    places.forEach(({ x, y, z, heading }, i) => {
        const c = Math.cos(heading), s = Math.sin(heading), n = position.length / 3, row = (i * 5 + (i / 9 | 0)) % BOARDS.length;
        for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            const side = (u - 0.5) * W;
            position.push(x + c * side, y + v * H, z - s * side);
            normal.push(s, 0, c);
            uv.push(u, 1 - (row + 1 - v) / BOARDS.length);
        }
        index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2);
    });
    const geometry = new THREE.BufferGeometry();
    for (const [name, data, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    geometry.setIndex(index);
    return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ map, roughness: 0.55, side: THREE.DoubleSide }));
}
