import * as THREE from 'three';
import { SEAT } from './seat.js';

const COLOURS = {
    kysman: ['#0a3bb5', '#f4f6f8'], tcrWhite: ['#f4f6f8', '#c60f18'], redBlack: ['#d01219', '#f4f6f8'], white: ['#0c1a3c', '#12a79f'],
    green: ['#4fae0a', '#0d0f0c'], electric: ['#2a0a78', '#19d3e6'], turbo: ['#e04a05', '#f0e4cc'], classic: ['#0b3a21', '#f2ab04'],
};

const W = 768, H = 384, PLAIN = 0, STRIPE = 1, BLACK = 2, GLASS = 3, TEAR = 4;
let plan = null;
/** 헬멧의 어디를 무슨 색으로 칠할지. 모두 같으므로 한 번만 정한다. 구의 위경도 좌표에 그대로 그리면 줄무늬가 정수리에서 모이므로, 점마다 실제 방향을 구한다 */
function paintPlan() {
    if (plan) return plan;
    plan = new Uint8Array(W * H);
    const cos = new Float64Array(W), sin = new Float64Array(W); for (let x = 0; x < W; x++) { const lon = x / (W - 1) * Math.PI * 2; cos[x] = Math.cos(lon); sin[x] = Math.sin(lon); }
    for (let y = 0; y < H; y++) {
        const lat = (y / (H - 1)) * Math.PI, wide = Math.sin(lat), up = -Math.cos(lat);
        for (let x = 0; x < W; x++) {
            const front = sin[x] * wide, off = Math.abs(cos[x] * wide);
            let c = off < 0.07 ? BLACK : off > 0.16 && off < 0.36 || off > 0.62 && up < 0.35 && up > -0.05 ? STRIPE : PLAIN;
            if (front > 0.18 && up > -0.2 && up < 0.3) c = up > 0.24 ? TEAR : GLASS; // 바이저
            if (up < -0.62) c = BLACK;
            plan[y * W + x] = c;
        }
    }
    return plan;
}

export function createDriver(id) {
    const [main, stripe] = COLOURS[id].map(c => new THREE.Color(c).toArray().map(v => v * 255));
    const pots = new Uint32Array(new Uint8Array([main, stripe, [9, 10, 12], [16, 18, 24], [205, 160, 60]].flatMap(c => [...c, 255])).buffer), where = paintPlan(), cells = new Uint32Array(W * H);
    for (let i = 0; i < cells.length; i++) cells[i] = pots[where[i]];
    const map = new THREE.DataTexture(new Uint8Array(cells.buffer), W, H, THREE.RGBAFormat);
    map.encoding = THREE.sRGBEncoding;
    map.wrapS = THREE.RepeatWrapping;
    map.magFilter = THREE.LinearFilter; map.minFilter = THREE.LinearMipmapLinearFilter; map.generateMipmaps = true; map.anisotropy = 4;
    map.needsUpdate = true;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), new THREE.MeshStandardMaterial({ map, roughness: 0.22, metalness: 0.1 }));
    const [forward, height, size] = SEAT[id];
    helmet.scale.set(size * 0.92, size * 1.04, size * 1.1);
    helmet.position.set(0, height, forward);
    return helmet;
}
