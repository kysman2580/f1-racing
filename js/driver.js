import * as THREE from 'three';

/** 조종석에 앉은 드라이버의 헬멧 [앞으로, 위로, 크기] */
const SEAT = { default: [0.1, 0.9, 0.25], kysman: [0.12, 1.02, 0.28], redBlack: [0.14, 0.84, 0.2] };
const COLOURS = { kysman: ['#0a62c8', '#f4f6f8'], redBlack: ['#d01219', '#f4f6f8'], white: ['#f4f6f8', '#12a79f'], green: ['#f4f6f8', '#4fae0a'] };

/** 헬멧을 만든다. 일반 차(실내가 안 보이는 차)에는 없다. */
export function createDriver(id) {
    const [main, stripe] = COLOURS[id] || [];
    if (!main) return null;
    // 구의 위경도 좌표에 그대로 그리면 줄무늬가 정수리에서 모이므로, 점마다 실제 방향을 구해 칠한다.
    const w = 768, h = 384, data = new Uint8Array(w * h * 4);
    const [a, b] = [main, stripe].map(c => new THREE.Color(c).toArray().map(v => v * 255));
    const black = [9, 10, 12], glass = [16, 18, 24], tear = [205, 160, 60];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const lat = (y / (h - 1)) * Math.PI, lon = x / (w - 1) * Math.PI * 2;
        const side = -Math.cos(lon) * Math.sin(lat), up = -Math.cos(lat), front = Math.sin(lon) * Math.sin(lat), off = Math.abs(side);
        let c = off < 0.07 ? black : off > 0.16 && off < 0.36 ? b : off > 0.62 && up < 0.35 && up > -0.05 ? b : a;
        if (front > 0.18 && up > -0.2 && up < 0.3) c = up > 0.24 ? tear : glass; // 바이저
        if (up < -0.62) c = black;
        data.set([...c, 255], (y * w + x) * 4);
    }
    const map = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    map.encoding = THREE.sRGBEncoding;
    map.wrapS = THREE.RepeatWrapping;
    map.magFilter = map.minFilter = THREE.LinearFilter;
    map.needsUpdate = true;
    const helmet = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 28), new THREE.MeshStandardMaterial({ map, roughness: 0.22, metalness: 0.1 }));
    const [forward, height, size] = SEAT[id] || SEAT.default;
    helmet.scale.set(size * 0.92, size * 1.04, size * 1.1);
    helmet.position.set(0, height, forward);
    return helmet;
}
