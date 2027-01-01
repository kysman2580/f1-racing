import * as THREE from 'three';
import { randomFrom } from './pile.js';
import { drawPerson } from './spectator.js';
import { GLOW_HEAD, GLOW_POOL, NIGHT, WET, useGlow } from './track-look.js';

const PEOPLE = 16;      // 그림 한 장에 담긴 사람 종류

/** 네 줄: 쉬는 자세, 같은 사람이 팔을 든 자세, 휴대폰으로 찍는 자세, 우산을 쓴 자세 */
function peopleTexture(lite) {
    const canvas = document.createElement('canvas'), scale = lite ? 0.75 : 1;
    canvas.width = 128 * PEOPLE * scale; canvas.height = 256 * 4 * scale;
    const g = canvas.getContext('2d');
    g.scale(scale, scale);
    ['rest', 'cheer', 'phone', 'rest'].forEach((pose, row) => {
        for (let i = 0; i < PEOPLE; i++) {
            g.save();
            g.beginPath(); g.rect(i * 128 + 2, row * 256 + 1, 124, 254); g.clip();
            drawPerson(g, i * 128 + 64, row * 256, pose, 101 + (row < 2 ? i : i + row * 40) * 733, row === 3);
            g.restore();
        }
    });
    const map = new THREE.CanvasTexture(canvas);
    map.encoding = THREE.sRGBEncoding;
    map.anisotropy = 4;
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

/** places: [[메시, 사람 수]]. 메시의 윗면에 사람을 고르게 흩어 놓는다. settle(자리)는 자리를 고쳐 놓거나, 비워 둘 곳이면 거짓을 돌려준다. */
export function seatsOn(places, settle) {
    const random = randomFrom(23), seats = [];
    for (const [mesh, most] of places) {
        const faces = facesOf(mesh), area = faces.reduce((sum, f) => sum + f.size, 0), wanted = Math.min(most, area / 1.9);
        for (const face of faces) {
            let n = face.size / area * wanted;
            n = Math.floor(n) + (random() < n % 1 ? 1 : 0);
            for (let i = 0; i < n; i++) {
                let u = random(), v = random();
                if (u + v > 1) { u = 1 - u; v = 1 - v; }
                const [p, q, r] = face.corner;
                const seat = [p.x + (q.x - p.x) * u + (r.x - p.x) * v, p.y + (q.y - p.y) * u + (r.y - p.y) * v, p.z + (q.z - p.z) * u + (r.z - p.z) * v];
                if (settle(seat)) seats.push(seat);
            }
        }
    }
    return seats;
}

const BLOCK = 420, SPARSE = 700; // 구역의 크기, 이보다 먼 구역은 멀수록 성기게 그린다
/** 돌려주는 묶음의 share는 그리는 비율. seats: [[x, y, z, 키 배율]] 자리마다 한 사람씩. 배율이 없으면 앉은 사람, 다섯째가 참이면 응원하지 않는다 */
export function seatCrowd(seats, lite) {
    const random = randomFrom(29);
    for (let i = seats.length - 1; i > 0; i--) { const k = random() * (i + 1) | 0; [seats[i], seats[k]] = [seats[k], seats[i]]; } // 섞어 두면 일부만 그려도 고르게 줄어든다
    const material = new THREE.ShaderMaterial({
        uniforms: { map: { value: peopleTexture(lite) }, uTime: { value: 0 }, uWet: WET, uNight: NIGHT, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 2 } },
        vertexShader: `attribute vec3 aSeat, aLook; uniform float uTime, uWet, uNight; ${GLOW_HEAD} varying vec2 vUv; varying vec3 vPool; varying float vFar, vShade, vFlash;
            void main() {
                float umbrella = step(aLook.y, uWet * 0.6), cheer = step(0.68, aLook.y);
                // 응원하는 사람은 팔을 올렸다 내렸다 하고, 몇몇은 휴대폰을 들고 있다
                float raised = cheer * step(0.1, sin(uTime * (1.4 + aLook.z * 1.6) + aLook.y * 90.0));
                float row = umbrella > 0.5 ? 3.0 : aLook.y < 0.12 ? 2.0 : raised;
                float mirror = step(0.5, fract(aLook.y * 37.0));
                vUv = vec2((aLook.x + mix(uv.x, 1.0 - uv.x, mirror)) / ${PEOPLE}.0, 1.0 - (row + 1.0 - uv.y) / 4.0);
                vec3 toEye = cameraPosition - aSeat; vFar = length(toEye);
                vec2 side = normalize(vec2(toEye.z, -toEye.x));
                float hop = raised * abs(sin(uTime * (4.0 + aLook.z * 2.5) + aLook.y * 40.0)) * 0.22;
                vec3 p = aSeat + vec3(side.x, 0.0, side.y) * position.x * 1.22 * aLook.z + vec3(0.0, position.y * 2.44 * aLook.z - 0.35 + hop, 0.0);
                vShade = (0.62 + 0.42 * smoothstep(0.0, 0.75, uv.y)) * (0.86 + 0.28 * fract(aLook.y * 91.0));
                vec3 glow = uNight > 0.01 ? texture2D(uGlow, (aSeat.xz - uGlowArea.xy) * uGlowArea.zw).rgb : vec3(0.0);
                vPool = glow * glow * ${GLOW_POOL};
                float beat = floor(uTime * 9.0 + aLook.y * 77.0);
                vFlash = step(0.9985, fract(sin(beat * 12.9898 + aLook.x * 3.1 + aLook.z * 911.0) * 43758.5453)) * max(float(row == 2.0), smoothstep(50.0, 90.0, vFar));
                gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
            }`,
        // 밤에는 어둡고, 드문드문 카메라 플래시가 터진다. 멀면 머리만 한 점으로, 가까우면 휴대폰에서 작게 빛난다
        fragmentShader: `uniform sampler2D map; uniform vec3 fogColor; uniform float fogNear, fogFar, uWet, uNight; varying vec2 vUv; varying vec3 vPool; varying float vFar, vShade, vFlash;
            void main() {
                vec4 c = texture2D(map, vUv);
                if (c.a < mix(0.5, 0.28, smoothstep(40.0, 220.0, vFar))) discard;
                vec3 colour = c.rgb * c.rgb * vShade * mix(vec3(mix(1.0, 0.55, uWet)), 0.14 + min(vec3(0.8), vPool * 0.75), uNight);
                colour = mix(colour, vec3(1.6), vFlash * mix(0.0, 1.0, max(uNight, 0.25)) * smoothstep(1.0, 0.4, length((fract(vec2(vUv.x * 16.0, vUv.y * 4.0)) - vec2(0.5, 0.727)) * vec2(1.0, 2.0)) / mix(0.07, 0.34, smoothstep(25.0, 120.0, vFar))));
                gl_FragColor = vec4(colour, 1.0);
                #include <encodings_fragment>
                gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, smoothstep(fogNear, fogFar, vFar));
            }`,
    });
    useGlow(material);
    // 구역마다 나눠 두고 화면에 들어온 구역만 그린다
    const crowd = new THREE.Group(), blocks = new Map(), corner = new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0], 3), uv = new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2);
    for (const s of seats) { const key = `${Math.floor(s[0] / BLOCK)},${Math.floor(s[2] / BLOCK)}`; if (!blocks.has(key)) blocks.set(key, []); blocks.get(key).push(s); }
    for (const list of blocks.values()) {
        const geometry = new THREE.InstancedBufferGeometry(), seat = new Float32Array(list.length * 3), look = new Float32Array(list.length * 3), box = new THREE.Box3(), at = new THREE.Vector3();
        list.forEach((s, i) => { seat.set(s.slice(0, 3), i * 3); box.expandByPoint(at.set(s[0], s[1], s[2])); look.set([Math.floor(random() * PEOPLE), s[4] ? 0.13 + random() * 0.5 : random(), (0.9 + random() * 0.22) * (s[3] || 1)], i * 3); });
        geometry.setAttribute('position', corner); geometry.setAttribute('uv', uv); geometry.setIndex([0, 1, 2, 1, 3, 2]);
        geometry.setAttribute('aSeat', new THREE.InstancedBufferAttribute(seat, 3)); geometry.setAttribute('aLook', new THREE.InstancedBufferAttribute(look, 3));
        geometry.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); geometry.boundingSphere.radius += 5;
        const block = new THREE.Mesh(geometry, material); block.name = 'crowd'; crowd.add(block);
        // 한 사람이 몇 점밖에 안 되는 먼 관중석은 듬성듬성 그려도 차이가 없다
        block.onBeforeRender = (r, s, camera) => { const { center, radius } = geometry.boundingSphere, far = at.setFromMatrixPosition(camera.matrixWorld).distanceTo(center) - radius; geometry.instanceCount = Math.ceil(list.length * crowd.share * Math.min(1, SPARSE / Math.max(1, far))); };
    }
    return Object.assign(crowd, { seats, material, share: 1 });
}

/** 실제 상표가 아닌, 게임 안의 가상 광고 [글자, 바탕, 글자색] */
const BOARDS = [['RACE.KYSMAN', '#0d0f13', '#ff3a2f'], ['LATE BRAKE CLUB', '#e8eaed', '#14171c'], ['TURN TEN', '#c8161d', '#ffffff'], ['PITWALL RADIO', '#12408f', '#ffffff'], ['GRAVEL TRAP', '#d9a514', '#14171c'], ['BOX BOX BOX', '#14171c', '#f4f5f6'], ['SECTOR PURPLE', '#5c2a9d', '#ffffff'], ['FULL SEND', '#157a48', '#ffffff']];

/** 가드레일 뒤에 세우는 광고판. places: [{ x, y, z, heading, size }] (heading은 판이 바라보는 방향) */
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
    places.forEach(({ x, y, z, heading, size = 1 }, i) => {
        const c = Math.cos(heading), s = Math.sin(heading), n = position.length / 3, row = (i * 5 + (i / 9 | 0)) % BOARDS.length;
        for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            const side = (u - 0.5) * W * size;
            position.push(x + c * side, y + v * H * size, z - s * side);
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
