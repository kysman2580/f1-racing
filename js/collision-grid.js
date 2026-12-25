import * as THREE from 'three';

const CELL = 200;
/** 넘어갈 수 없는 것: 가드레일, 방호벽, 건물, 철망 */
const WALL = /grdrl|twall|segw|bld|fnc|guard/i;
/** 올라설 수 없는 것: 윗면을 땅으로 치면 차가 벽을 타고 넘는다 */
const RAIL = /grdrl|twall|segw|guard/i;
const SLACK = 0.05; // 삼각형을 감싼 상자의 여유

/**
 * 맵 메시를 격자 칸으로 나눠 두고, 레이캐스트할 때 해당 칸의 삼각형만 검사한다.
 * 맵 전체(삼각형 약 6만 개)를 매번 검사하던 것과 결과는 같고 훨씬 빠르다.
 */
export class CollisionGrid {
    constructor(meshes) {
        this.cells = new Map();
        const v = new THREE.Vector3();
        for (const mesh of meshes) {
            const { position } = mesh.geometry.attributes;
            const { index } = mesh.geometry;
            const count = index ? index.count : position.count;
            const buckets = new Map();
            for (let i = 0; i < count; i += 3) {
                let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
                const tri = [0, 1, 2].map(k => (index ? index.getX(i + k) : i + k));
                for (const vi of tri) {
                    v.fromBufferAttribute(position, vi).applyMatrix4(mesh.matrixWorld);
                    x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x);
                    y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
                    z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z);
                }
                this.eachCell(x0, z0, x1, z1, key => {
                    if (!buckets.has(key)) buckets.set(key, { tris: [], boxes: [] });
                    const bucket = buckets.get(key);
                    bucket.tris.push(...tri);
                    bucket.boxes.push(x0 - SLACK, y0 - SLACK, z0 - SLACK, x1 + SLACK, y1 + SLACK, z1 + SLACK);
                });
            }
            for (const [key, { tris, boxes }] of buckets) {
                const geometry = new THREE.BufferGeometry();
                geometry.setAttribute('position', position);
                geometry.setIndex(tris);
                geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);
                const part = new THREE.Mesh(geometry, mesh.material);
                part.matrixAutoUpdate = false;
                part.matrixWorld.copy(mesh.matrixWorld);
                part.userData.source = mesh;
                part.isWall = WALL.test(mesh.material.name);
                part.isRail = RAIL.test(mesh.material.name);
                part.boxes = new Float32Array(boxes);
                if (!this.cells.has(key)) this.cells.set(key, []);
                this.cells.get(key).push(part);
            }
        }
    }

    eachCell(x0, z0, x1, z1, fn) {
        for (let cx = Math.floor(x0 / CELL); cx <= Math.floor(x1 / CELL); cx++) {
            for (let cz = Math.floor(z0 / CELL); cz <= Math.floor(z1 / CELL); cz++) fn(cx * 10000 + cz);
        }
    }

    /** 가장 가까운 충돌 하나. hit.object는 원래 맵 메시다. only: 'walls'면 벽만, 'ground'면 방호벽을, 'open'이면 벽과 건물을 모두 빼고 찾는다 */
    cast(raycaster, only = '') {
        const { origin, direction } = raycaster.ray;
        const reach = Math.min(raycaster.far, 1e5);
        const ex = origin.x + direction.x * reach, ey = origin.y + direction.y * reach, ez = origin.z + direction.z * reach;
        const x0 = Math.min(origin.x, ex), x1 = Math.max(origin.x, ex), y0 = Math.min(origin.y, ey), y1 = Math.max(origin.y, ey), z0 = Math.min(origin.z, ez), z1 = Math.max(origin.z, ez);
        let best = null;
        this.eachCell(x0, z0, x1, z1, key => {
            const parts = this.cells.get(key);
            if (!parts) return;
            for (const part of parts) {
                if (only === 'walls' ? !part.isWall : only === 'ground' ? part.isRail : only === 'open' && part.isWall) continue;
                const b = part.boxes;
                for (let i = 0; i < b.length; i += 6) {
                    // 대부분의 삼각형은 상자만 보고 넘기고, 닿을 수 있는 것만 정확히 계산한다.
                    if (b[i] > x1 || b[i + 3] < x0 || b[i + 2] > z1 || b[i + 5] < z0 || b[i + 1] > y1 || b[i + 4] < y0) continue;
                    part.geometry.setDrawRange(i / 2, 3);
                    _hits.length = 0;
                    part.raycast(raycaster, _hits);
                    if (_hits.length && (!best || _hits[0].distance < best.distance)) best = _hits[0];
                }
            }
        });
        if (best) {
            best.normal = best.face.normal.clone().transformDirection(best.object.matrixWorld);
            best.object = best.object.userData.source;
        }
        return best;
    }
}
const _hits = [];
