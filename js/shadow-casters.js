import * as THREE from 'three';

const CELL = 260;

/**
 * 서킷의 불투명한 조각 수십 개가 따로따로 만들던 그림자를, 구역마다 한 덩어리로 합쳐 그린다.
 * 그림자 모양은 같고 그리기 호출만 줄어든다. 화면에는 보이지 않는다.
 */
export class ShadowCasters {
    constructor(meshes) {
        this.group = new THREE.Group();
        const cells = new Map(), v = [0, 1, 2].map(() => new THREE.Vector3());
        for (const mesh of meshes) {
            const m = mesh.material;
            if (!mesh.castShadow || !mesh.visible || m.transparent || m.alphaTest > 0) continue; // 철망처럼 뚫린 것은 그대로 둔다
            const { position } = mesh.geometry.attributes, { index } = mesh.geometry, count = index ? index.count : position.count;
            for (let i = 0; i < count; i += 3) {
                v.forEach((p, k) => p.fromBufferAttribute(position, index ? index.getX(i + k) : i + k).applyMatrix4(mesh.matrixWorld));
                const key = Math.floor((v[0].x + v[1].x + v[2].x) / 3 / CELL) + ',' + Math.floor((v[0].z + v[1].z + v[2].z) / 3 / CELL) + ',' + m.side;
                if (!cells.has(key)) cells.set(key, []);
                cells.get(key).push(v[0].x, v[0].y, v[0].z, v[1].x, v[1].y, v[1].z, v[2].x, v[2].y, v[2].z);
            }
            mesh.castShadow = false;
        }
        const materials = new Map();
        for (const [key, points] of cells) {
            const side = Number(key.split(',')[2]);
            if (!materials.has(side)) materials.set(side, new THREE.MeshBasicMaterial({ side, colorWrite: false, depthWrite: false, fog: false }));
            const geometry = new THREE.BufferGeometry();
            geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
            geometry.computeBoundingSphere();
            const mesh = new THREE.Mesh(geometry, materials.get(side));
            mesh.castShadow = true;
            mesh.matrixAutoUpdate = false;
            this.group.add(mesh);
        }
    }

    /** 그림자를 만드는 곳(at) 둘레의 구역만 켠다. reach: 그림자 상자의 반경 */
    update(at, reach) {
        for (const mesh of this.group.children) {
            const { center, radius } = mesh.geometry.boundingSphere;
            mesh.visible = Math.hypot(center.x - at.x, center.z - at.z) < radius + reach;
        }
    }
}
