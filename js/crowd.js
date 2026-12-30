import * as THREE from 'three';
import { randomFrom } from './pile.js';
import { GLOW_HEAD, GLOW_POOL, NIGHT, WET, useGlow } from './track-look.js';

const PEOPLE = 16;      // 그림 한 장에 담긴 사람 종류
const SHIRTS = ['#a3262a', '#d9d8d2', '#28477f', '#b98a2e', '#3b6148', '#23252b', '#a8542c', '#66707c', '#8fa3b5', '#46393a'];
const TROUSERS = ['#2b3444', '#1d1f24', '#6d6450', '#3d4a5e', '#4a4038'];
const SKINS = ['#d9a583', '#b57d58', '#7c5137', '#e2b595', '#96643f'];
const HAIR = ['#1b1512', '#2e2018', '#5a3f28', '#8a6a42', '#77736e'];

/** 색을 밝게(+) 또는 어둡게(-) */
function tone(hex, amount) {
    const n = parseInt(hex.slice(1), 16), f = 1 + amount;
    return `rgb(${[n >> 16, n >> 8 & 255, n & 255].map(v => Math.min(255, v * f) | 0)})`;
}

/**
 * 한 사람을 그린다. x: 가운데, y: 칸 위쪽 (칸은 128x256, 발은 252). 빛은 왼쪽 위에서 온다.
 * pose: 'rest' 쉬는 자세, 'cheer' 두 팔을 든 자세, 'phone' 휴대폰으로 찍는 자세
 */
function drawPerson(g, x, y, pose, seed, umbrella) {
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let i = 0; i < 3; i++) random();
    const pick = list => list[random() * list.length | 0];
    const skin = pick(SKINS), shirt = pick(SHIRTS), trousers = pick(TROUSERS), hair = pick(HAIR);
    const build = 0.88 + random() * 0.26, jacket = random() < 0.4, cap = random() < 0.42, long = !cap && random() < 0.4, glasses = random() < 0.4, sleeves = jacket || random() < 0.25, folded = random() < 0.4, bag = random() < 0.3;
    const shade = (x0, x1, colour, lit = 0.22, dark = -0.45) => { const f = g.createLinearGradient(x0, 0, x1, 0); f.addColorStop(0, tone(colour, lit * 0.6)); f.addColorStop(0.3, tone(colour, lit)); f.addColorStop(1, tone(colour, dark)); return f; };
    const limb = (points, width, colour, end = width) => {
        // 어두운 테두리를 먼저 깔고 그 위에 밝은 면을 조금 비껴 겹쳐 둥글게 보이게 한다
        for (const [w, dx, amount] of [[1, 0, -0.42], [0.74, -1.2, 0], [0.34, -2.4, 0.2]]) {
            g.strokeStyle = tone(colour, amount);
            for (let i = 0; i < points.length - 1; i++) {
                g.lineWidth = (i === points.length - 2 ? end : width) * w;
                g.beginPath(); g.moveTo(x + points[i][0] + dx, y + points[i][1]); g.lineTo(x + points[i + 1][0] + dx, y + points[i + 1][1]); g.stroke();
            }
        }
    };
    g.lineCap = g.lineJoin = 'round';
    // 다리와 신발
    for (const side of [1, -1]) {
        limb([[side * 8 * build, 158], [side * 9.5 * build, 204], [side * 10 * build, 242]], 16 * build, trousers, 12.5 * build);
        g.fillStyle = side > 0 ? '#17181b' : '#24262b';
        g.beginPath(); g.ellipse(x + side * 11 * build, y + 248, 8, 4.5, 0, 0, 7); g.fill();
    }
    const w = 23 * build, arm = sleeves ? shirt : skin;
    const drawArm = side => {
        const shoulder = [side * (w - 3), 92];
        let elbow, hand;
        if (pose === 'cheer') { elbow = [side * (w + 11), 66 - random() * 6]; hand = [side * (w + 4 + random() * 9), 32 + random() * 8]; }
        else if (pose === 'phone') { elbow = [side * (w + 3), 118]; hand = [side * 7, 78]; }
        else if (folded) { elbow = [side * (w + 4), 126]; hand = [-side * 9, 121 + side * 3]; }
        else { elbow = [side * (w + 5), 126]; hand = [side * (w + 3), 160]; }
        limb([elbow, hand], 9.5 * build, arm, 8 * build);
        limb([shoulder, elbow], 13 * build, shirt, 12 * build);
        g.fillStyle = tone(skin, side < 0 ? 0.08 : -0.18);
        g.beginPath(); g.ellipse(x + hand[0], y + hand[1], 4.8, 5.8, 0, 0, 7); g.fill();
    };
    if (pose === 'cheer') { drawArm(1); drawArm(-1); }
    // 몸통
    g.fillStyle = shade(x - w, x + w, shirt);
    g.beginPath();
    g.moveTo(x - 8, y + 80); g.quadraticCurveTo(x - w, y + 83, x - w, y + 96); g.lineTo(x - w * 0.86, y + 128); g.lineTo(x - w * 0.9, y + 166);
    g.quadraticCurveTo(x, y + 172, x + w * 0.9, y + 166); g.lineTo(x + w * 0.86, y + 128); g.lineTo(x + w, y + 96); g.quadraticCurveTo(x + w, y + 83, x + 8, y + 80);
    g.fill();
    g.lineWidth = 2; // 옷 주름
    for (let i = 0; i < 6; i++) {
        const fy = y + 104 + random() * 54, fx = x + (random() - 0.5) * w * 1.3;
        g.strokeStyle = i % 2 ? 'rgba(0,0,0,0.2)' : 'rgba(255,255,255,0.1)';
        g.beginPath(); g.moveTo(fx - 8, fy); g.quadraticCurveTo(fx, fy + 5, fx + 9, fy - 2 + random() * 6); g.stroke();
    }
    if (jacket) {
        g.fillStyle = tone(pick(SHIRTS), 0); g.beginPath(); g.moveTo(x - 6, y + 81); g.lineTo(x + 6, y + 81); g.lineTo(x + 3, y + 122); g.lineTo(x - 3, y + 122); g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, y + 120); g.lineTo(x, y + 168); g.stroke();
    } else if (random() < 0.5) { g.fillStyle = 'rgba(240,240,236,0.6)'; g.fillRect(x - 9, y + 104, 18, 6 + random() * 9); }
    if (bag) { g.strokeStyle = '#1c1a18'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(x - w * 0.72, y + 84); g.lineTo(x + w * 0.8, y + 156); g.stroke(); }
    if (pose !== 'cheer') { drawArm(1); drawArm(-1); }
    // 목과 머리
    g.fillStyle = tone(skin, -0.38);
    g.fillRect(x - 5.5, y + 70, 11, 13);
    if (long) { g.fillStyle = tone(hair, -0.1); g.beginPath(); g.ellipse(x, y + 66, 15, 23, 0, 0, 7); g.fill(); }
    const face = g.createRadialGradient(x - 5, y + 54, 2, x, y + 60, 18);
    face.addColorStop(0, tone(skin, 0.16)); face.addColorStop(0.6, skin); face.addColorStop(1, tone(skin, -0.42));
    g.fillStyle = face;
    g.beginPath(); g.ellipse(x, y + 60, 11.5, 15.5, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(30,16,10,0.6)';
    if (glasses) { g.fillStyle = '#0e1013'; g.fillRect(x - 10, y + 55, 20, 5.5); }
    else for (const side of [-1, 1]) g.fillRect(x + side * 4.6 - 1.8, y + 57, 3.6, 2.4);
    g.fillStyle = 'rgba(60,20,15,0.42)';
    g.fillRect(x - 3.5, y + 67.5, 7, pose === 'cheer' ? 3.6 : 1.6);
    g.fillStyle = 'rgba(0,0,0,0.13)'; g.beginPath(); g.moveTo(x + 1, y + 58); g.lineTo(x + 4, y + 65); g.lineTo(x, y + 65); g.fill();
    g.fillStyle = cap ? shade(x - 13, x + 13, random() < 0.5 ? shirt : '#23252b') : shade(x - 13, x + 13, hair, 0.35);
    g.beginPath(); g.ellipse(x, y + 53, 13, 12.5, 0, Math.PI, 0); g.fill();
    if (cap) { g.fillStyle = 'rgba(12,12,14,0.9)'; g.beginPath(); g.ellipse(x - 1, y + 53.5, 13.5, 3.2, 0, 0, 7); g.fill(); }
    else { g.beginPath(); g.moveTo(x - 12, y + 60); g.quadraticCurveTo(x - 11, y + 48, x + 2, y + 49); g.quadraticCurveTo(x + 11, y + 49, x + 12, y + 60); g.lineTo(x + 13, y + 50); g.lineTo(x - 13, y + 50); g.fill(); }
    if (pose === 'phone') { g.fillStyle = '#0c0d10'; g.fillRect(x - 10, y + 63, 20, 12); g.fillStyle = '#39424f'; g.fillRect(x - 3, y + 65, 3, 3); }
    if (umbrella) {
        g.strokeStyle = '#15161a'; g.lineWidth = 2.4; g.beginPath(); g.moveTo(x + 14, y + 128); g.lineTo(x + 4, y + 12); g.stroke();
        const top = pick(SHIRTS), f = g.createLinearGradient(x - 58, y, x + 58, y + 44);
        f.addColorStop(0, tone(top, 0.3)); f.addColorStop(0.55, top); f.addColorStop(1, tone(top, -0.5));
        g.fillStyle = f;
        g.beginPath(); g.moveTo(x - 60, y + 46); g.quadraticCurveTo(x - 46, y + 6, x, y + 4); g.quadraticCurveTo(x + 46, y + 6, x + 60, y + 46);
        for (let k = 3; k > -3; k--) g.quadraticCurveTo(x + k * 20 - 10, y + 36, x + (k - 1) * 20, y + 46);
        g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.28)'; g.lineWidth = 1.4;
        for (const k of [-20, 0, 20]) { g.beginPath(); g.moveTo(x, y + 4); g.quadraticCurveTo(x + k * 0.8, y + 18, x + k, y + 42); g.stroke(); }
    }
}

/** 네 줄: 쉬는 자세, 같은 사람이 팔을 든 자세, 휴대폰으로 찍는 자세, 우산을 쓴 자세 */
function peopleTexture(lite) {
    const canvas = document.createElement('canvas'), scale = lite ? 0.5 : 1;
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
                vFlash = step(0.9985, fract(sin(beat * 12.9898 + aLook.x * 3.1 + aLook.z * 911.0) * 43758.5453));
                gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
            }`,
        // 밤에는 어둡고, 드문드문 카메라 플래시가 터진다
        fragmentShader: `uniform sampler2D map; uniform vec3 fogColor; uniform float fogNear, fogFar, uWet, uNight; varying vec2 vUv; varying vec3 vPool; varying float vFar, vShade, vFlash;
            void main() {
                vec4 c = texture2D(map, vUv);
                if (c.a < mix(0.5, 0.28, smoothstep(40.0, 220.0, vFar))) discard;
                vec3 colour = c.rgb * c.rgb * vShade * mix(vec3(mix(1.0, 0.55, uWet)), 0.14 + min(vec3(0.8), vPool * 0.75), uNight);
                colour = mix(colour, vec3(1.6), vFlash * mix(0.0, 1.0, max(uNight, 0.25)) * step(0.72, fract(vUv.y * 4.0)) * step(0.12, fract(vUv.x * 16.0)));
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
