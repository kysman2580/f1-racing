import * as THREE from 'three';

// 코드로 만드는 모형에 쓰는 도구

export const randomFrom = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

export function canvasMap(w, h, draw, anisotropy) {
    const canvas = document.createElement('canvas'); canvas.width = w; canvas.height = h;
    draw(canvas.getContext('2d'), w, h);
    const map = new THREE.CanvasTexture(canvas);
    map.encoding = THREE.sRGBEncoding; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = anisotropy;
    return map;
}
export const paint = (name, options) => Object.assign(new THREE.MeshStandardMaterial({ roughness: 0.9, ...options }), { name });

/** 꼭짓점 자료는 함께 쓰고 경계만 따로 갖는 모형. 구역마다 화면 밖인지 따로 가릴 때 쓴다 */
export function sharing(geometry, boundingSphere) {
    const own = new THREE.BufferGeometry(); own.index = geometry.index; Object.assign(own.attributes, geometry.attributes);
    return Object.assign(own, { boundingSphere });
}

/** 점과 면을 모아 메시 하나로 만든다 */
export class Pile {
    constructor() { this.p = []; this.uv = []; this.c = []; this.i = []; }
    point(x, y, z, u = 0, v = 0, shade = 1) { this.p.push(x, y, z); this.uv.push(u, v); this.c.push(...(Array.isArray(shade) ? shade : [shade, shade, shade])); return this.p.length / 3 - 1; }
    quad(a, b, c, d) { this.i.push(a, b, c, b, d, c); }
    /** 상자. 옆면의 uv는 월드 좌표라 이웃한 면과 무늬가 이어진다 */
    box(x, y, z, w, h, d, turn = 0, shade = 1, unit = 1) {
        const cos = Math.cos(turn), sin = Math.sin(turn), at = (a, b, e) => [x + a * w / 2 * cos + e * d / 2 * sin, y + b * h, z - a * w / 2 * sin + e * d / 2 * cos];
        for (const [corners, wide] of [[[[-1, 1], [1, 1]], w], [[[1, 1], [1, -1]], d], [[[1, -1], [-1, -1]], w], [[[-1, -1], [-1, 1]], d]]) {
            const q = corners.flatMap(([a, e], k) => [0, 1].map(b => this.point(...at(a, b, e), k * wide / unit, b * h / unit, shade)));
            this.quad(q[0], q[2], q[1], q[3]);
        }
        const t = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([a, e]) => this.point(...at(a, 1, e), 0, 0, shade));
        this.quad(t[0], t[1], t[2], t[3]);
        const u = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([a, e]) => this.point(...at(a, 0, e), 0, 0, shade));
        this.quad(u[0], u[2], u[1], u[3]);
    }
    /** 두 점을 잇는 네모난 막대 */
    rod(a, b, r, shade = 1) {
        const [dx, dy, dz] = [0, 1, 2].map(k => b[k] - a[k]), l = Math.hypot(dx, dy, dz) || 1, flat = Math.hypot(dx, dz), side = flat > 0.01 ? [-dz / flat, 0, dx / flat] : [1, 0, 0];
        const up = [side[1] * dz / l - side[2] * dy / l, side[2] * dx / l - side[0] * dz / l, side[0] * dy / l - side[1] * dx / l];
        const ring = p => [[1, 1], [-1, 1], [-1, -1], [1, -1]].map(([u, v]) => this.point(...p.map((q, k) => q + (side[k] * u + up[k] * v) * r), 0, 0, shade)), A = ring(a), B = ring(b);
        for (let k = 0; k < 4; k++) this.quad(A[k], B[k], A[(k + 1) % 4], B[(k + 1) % 4]);
    }
    mesh(material, solid = false) {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
        if (material.vertexColors) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
        g.setIndex(this.i); g.computeVertexNormals();
        const m = new THREE.Mesh(g, material); m.userData.decor = !solid; return m;
    }
}
