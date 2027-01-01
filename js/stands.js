import * as THREE from 'three';
import { picture } from './pit-facade.js';
import { paint, randomFrom } from './pile.js';
import { AISLE, SEAT, SECTION, fill, stepsOf } from './stand-rows.js';
import { lampLit } from './track-look.js';

const W = SECTION * 2, H = 4; // 그림 한 장: 구역 둘의 좌석, 위 절반은 단의 앞면(등받이), 아래 절반은 디딤판
const SEATS = [[['#a32b26', '#c8463d', '#611512']], [['#3a4654', '#566577', '#1f2832']]];

/** 등받이가 늘어선 단의 앞면과 콘크리트 디딤판. 칸 하나가 좌석 하나다 */
const seatRows = (lite, anisotropy) => picture(W, H, lite ? 20 : 39.38, anisotropy, (g, random) => {
    g.fillStyle = '#6f6e6a'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { g.fillStyle = random() < 0.5 ? 'rgba(255,255,250,0.07)' : 'rgba(20,20,18,0.08)'; g.fillRect(random() * W, random() * H, 0.1 + random() * 0.3, 0.05); }
    // 앞면: 등받이 아래로 그늘진 콘크리트가 보인다
    const shade = g.createLinearGradient(0, 0, 0, H / 2); shade.addColorStop(0, 'rgba(0,0,0,0.25)'); shade.addColorStop(1, 'rgba(0,0,0,0.5)'); g.fillStyle = shade; g.fillRect(0, 0, W, H / 2);
    for (let seat = 0; seat < W; seat++) {
        const section = Math.floor(seat / SECTION), cell = seat % SECTION;
        if (cell >= SECTION - AISLE) { // 통로: 반 단씩 오르는 계단과 노란 끝선
            g.fillStyle = '#85847e'; g.fillRect(seat, 0, 1, H / 2); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(seat, 1, 1, 0.14); g.fillStyle = '#c9a227'; g.fillRect(seat, 0, 1, 0.13); g.fillRect(seat, 0.9, 1, 0.12);
            continue;
        }
        const [base, light, dark] = SEATS[section][0], x = seat + 0.07, w = 0.86, y = 0.1;
        g.fillStyle = dark; g.beginPath(); g.roundRect(x, y, w, 1.34, 0.17); g.fill();
        const face = g.createLinearGradient(x, 0, x + w, 0); face.addColorStop(0, light); face.addColorStop(0.3, base); face.addColorStop(1, dark);
        g.fillStyle = face; g.beginPath(); g.roundRect(x + 0.03, y + 0.02, w - 0.08, 1.2, 0.15); g.fill();
        g.fillStyle = light; g.fillRect(x + 0.14, y + 0.03, w - 0.3, 0.07); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fillRect(x + 0.24, y + 0.3, w - 0.48, 0.13);
        g.fillStyle = `rgba(255,255,255,${random() * 0.07})`; g.fillRect(x, y, w, 1.3); // 햇빛에 바랜 정도가 제각각이다
    }
    // 디딤판: 단의 끝은 닳아 밝고, 등받이 밑은 어둡다
    const tread = g.createLinearGradient(0, H / 2, 0, H); tread.addColorStop(0, 'rgba(0,0,0,0.42)'); tread.addColorStop(0.4, 'rgba(0,0,0,0.12)'); tread.addColorStop(0.9, 'rgba(0,0,0,0.05)'); tread.addColorStop(1, 'rgba(255,255,255,0.14)'); g.fillStyle = tread; g.fillRect(0, H / 2, W, H / 2);
    for (const s of [0, 1]) { g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect((s + 1) * SECTION - AISLE, H / 2, AISLE, H / 2); }
});

/** 메시에서 비스듬한 면만 [[x, y, z] × 3]으로 꺼낸다. steep: 지붕이나 벽이 아닌 기울기(법선의 높이 성분) */
export function slopesOf(mesh, [least, most] = [0.6, 0.985]) {
    const { position } = mesh.geometry.attributes, { index } = mesh.geometry, count = index ? index.count : position.count, out = [];
    const corner = [0, 1, 2].map(() => new THREE.Vector3()), a = new THREE.Vector3(), b = new THREE.Vector3(), normal = new THREE.Vector3();
    mesh.updateWorldMatrix(true, false);
    for (let t = 0; t < count; t += 3) {
        corner.forEach((v, k) => v.fromBufferAttribute(position, index ? index.getX(t + k) : t + k).applyMatrix4(mesh.matrixWorld));
        normal.crossVectors(a.subVectors(corner[1], corner[0]), b.subVectors(corner[2], corner[0]));
        const size = normal.length(), up = Math.abs(normal.y) / (size || 1);
        if (size > 0.2 && up > least && up < most) out.push(corner.map(v => v.toArray()));
    }
    return out;
}

/** 비스듬한 판 위에 얹는 계단식 좌석과 관중. meshes: 원본의 관중석 면, share: 채우는 비율, buried(x, y, z): 땅에 묻힌 자리인가 */
export function buildStands(meshes, { share, lite, anisotropy, buried = () => false }) {
    const { faces, places } = stepsOf(meshes.flatMap(m => slopesOf(m))), position = [], normal = [], uv = [], index = [], period = SEAT * W;
    for (const { points, normal: n, along, up, front, row } of faces) {
        const first = position.length / 3;
        // 긴 면에서도 그림의 칸이 흔들리지 않게 시작을 0에 가깝게 당긴다
        const shift = Math.floor(along[0] / period);
        points.forEach((p, i) => { position.push(...p); normal.push(...n); uv.push(along[i] / period - shift, front && row ? 0.49 - up[i] * 0.48 : front ? 0.6 + up[i] * 0.05 : 0.99 - up[i] * 0.47); });
        for (let i = 2; i < points.length; i++) index.push(first, first + i - 1, first + i);
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, data, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    geometry.setIndex(index);
    const material = lampLit(paint('standrows', { map: seatRows(lite, anisotropy), side: THREE.DoubleSide })), mesh = new THREE.Mesh(geometry, material);
    mesh.receiveShadow = true;
    return { mesh, people: fill(places, share, randomFrom(67)).filter(p => !buried(...p)).map(([x, y, z]) => [x, y + 0.1, z]) };
}
