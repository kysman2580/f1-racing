import * as THREE from 'three';
import { NIGHT, WET } from './track-look.js';
import { sharing } from './pile.js';
import { SHADE_HEAD, useShade } from './shade.js';

const CELL = 520, FAR = 420; // 화면 밖의 숲을 건너뛰려고 나누는 구역의 크기, 이보다 먼 구역은 판자가 적은 나무로 그린다

/**
 * 높이 1, 폭 1인 나무 한 그루. 사진 판자를 여러 각도로 세우되 한 축에 모이지 않게 조금씩 어긋나게 한다.
 * 어느 쪽에서 봐도 십자 모양이 드러나지 않고 가지가 겹쳐 부피가 생긴다.
 */
function treeGeometry(cards) {
    const position = [], normal = [], uv = [], color = [], index = [];
    for (let c = 0; c < cards; c++) {
        const a = c / cards * Math.PI + 0.2, x = Math.cos(a), z = Math.sin(a), off = (c % 2 ? 1 : -1) * 0.05 * (1 + c % 3 * 0.5), base = position.length / 3, flip = c % 2;
        for (const [side, y] of [[-0.5, 0], [0.5, 0], [-0.5, 1], [0.5, 1]]) {
            // 위로 갈수록 어긋난 거리를 줄여 꼭대기는 한 점에 모은다
            const shift = off * (1 - y);
            position.push(x * side - z * shift, y, z * side + x * shift);
            normal.push(x * side * 0.8, 0.85, z * side * 0.8);
            uv.push(flip ? 0.5 - side : side + 0.5, 0.988 - y * 0.98); // 모델의 그림은 위아래가 뒤집혀 있지 않다(v=0이 꼭대기). 끝까지 쓰면 반복되는 밑동이 꼭대기에 비친다
            const shade = 0.72 + 0.28 * y;
            color.push(shade, shade, shade);
        }
        index.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
    const g = new THREE.BufferGeometry();
    for (const [name, data, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2], ['color', color, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, size));
    g.setIndex(index);
    return g;
}

/** 판자로 된 나무 메시에서 나무마다 밑동 위치와 키를 읽는다. */
function readTrees(meshes) {
    const trees = [], grid = new Map(), v = new THREE.Vector3();
    meshes.forEach((mesh, kind) => {
        const { position } = mesh.geometry.attributes, { index } = mesh.geometry, n = position.count;
        const parent = Int32Array.from({ length: n }, (_, i) => i);
        const find = i => { while (parent[i] !== i) i = parent[i] = parent[parent[i]]; return i; };
        const spot = new Map();
        for (let i = 0; i < n; i++) {
            const key = position.getX(i).toFixed(3) + ',' + position.getY(i).toFixed(3) + ',' + position.getZ(i).toFixed(3);
            if (spot.has(key)) parent[find(i)] = find(spot.get(key)); else spot.set(key, i);
        }
        const count = index ? index.count : n, at = i => index ? index.getX(i) : i;
        for (let t = 0; t < count; t += 3) for (const k of [1, 2]) parent[find(at(t + k))] = find(at(t));
        const cards = new Map();
        for (let i = 0; i < n; i++) {
            v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld);
            const root = find(i);
            if (!cards.has(root)) cards.set(root, new THREE.Box3());
            cards.get(root).expandByPoint(v);
        }
        for (const box of cards.values()) {
            const x = (box.min.x + box.max.x) / 2, z = (box.min.z + box.max.z) / 2, height = box.max.y - box.min.y;
            if (height < 4) continue;
            // 십자로 겹친 두 장은 한 그루다
            const cx = Math.round(x / 4), cz = Math.round(z / 4);
            let same = null;
            for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const o of grid.get((cx + a) + ',' + (cz + b)) || []) if (Math.hypot(o.x - x, o.z - z) < 3.4) same = o;
            if (same) { same.wide = Math.max(same.wide, box.max.x - box.min.x, box.max.z - box.min.z); same.y = Math.min(same.y, box.min.y); same.height = Math.max(same.height, height); continue; }
            const tree = { kind, x, y: box.min.y, z, height, wide: Math.max(box.max.x - box.min.x, box.max.z - box.min.z) };
            const key = cx + ',' + cz;
            grid.set(key, [...(grid.get(key) || []), tree]);
            trees.push(tree);
        }
    });
    return trees;
}

/** 나무마다 조금씩 다른 키와 폭. 자리가 정하므로 늘 같다 */
export function grown(t) {
    const r = Math.abs(Math.sin(t.x * 12.9898 + t.z * 78.233) * 43758.5453) % 1, q = (r * 17.3) % 1, tall = t.height * (0.94 + r * 0.16);
    return { r, q, tall, wide: Math.min(tall * 1.15, Math.max(tall * 0.46, t.wide)) * (1 + q * 0.18) };
}

/** 모델의 나무를 옮긴다. moves: [[원래 x, z, 옮긴 x, y, z]]. 옮긴 자리가 없으면 뺀다 */
export function shiftTrees(trees, moves) {
    for (const [x, z, toX, toY, toZ] of moves) { const t = trees.find(t => Math.hypot(t.x - x, t.z - z) < 1.6); if (t) { t.x = toX; t.y = toY; t.z = toZ; t.gone = toX === undefined; } }
    return trees.filter(t => !t.gone);
}

/** 판자 나무를 입체 전나무로 바꾼다. 원래 메시는 숨긴다. */
export function plantForest(meshes, lite, more = [], moves = []) {
    const pines = meshes.map((m, i) => /pinepine/i.test(m.material.name) ? i : -1).filter(i => i >= 0);
    const trees = [...shiftTrees(readTrees(meshes), moves), ...(meshes.length ? more.map(([x, y, z, height], i) => ({ kind: pines[i % pines.length] || 0, x, y, z, height, wide: height * 0.5 })) : [])], group = new THREE.Group(), cells = new Map();
    for (const t of trees) {
        const key = t.kind + ',' + Math.floor(t.x / CELL) + ',' + Math.floor(t.z / CELL);
        cells.set(key, [...(cells.get(key) || []), t]);
    }
    const shapes = [treeGeometry(lite ? 3 : 5), treeGeometry(3)], blocks = [];
    // 원본 메시가 쓰던 두 가지 나무 사진을 그대로 쓴다
    const materials = meshes.map(m => {
        const material = new THREE.MeshLambertMaterial({ map: m.material.map, vertexColors: true, alphaTest: 0.45, side: THREE.DoubleSide, color: new THREE.Color(1.75, 1.7, 1.42) });
        // 뒷면도 앞면처럼 빛을 받게 해 판자마다 밝기가 튀지 않게 한다
        material.onBeforeCompile = shader => { useShade(shader); shader.uniforms.uWet = WET; shader.uniforms.uNight = NIGHT; shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWet, uNight;\n' + SHADE_HEAD).replace('#include <lights_lambert_vertex>', '#include <lights_lambert_vertex>\nvLightFront *= mix(1.0, cloudShade((modelMatrix * instanceMatrix[3]).xz), (1.0 - uWet) * (1.0 - uNight));\n#ifdef DOUBLE_SIDED\nvLightBack = vLightFront;\nvIndirectBack = vIndirectFront;\n#endif'); };
        return material;
    });
    // 그림자를 그릴 때도 잎 사이를 비운다. 없으면 네모난 판자 그대로 그림자가 진다
    const outlines = lite ? [] : meshes.map(m => new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: m.material.map, alphaTest: 0.45 }));
    const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3(), tint = new THREE.Color();
    for (const list of cells.values()) {
        const mesh = new THREE.InstancedMesh(shapes[0], materials[list[0].kind], list.length), box = new THREE.Box3(), middle = new THREE.Vector3();
        // 구역의 한가운데를 원점으로 삼아야 가까운 숲부터 그린다. 뒤에 가린 나무는 칠하지 않게 된다
        for (const t of list) middle.add(at.set(t.x, t.y, t.z)); mesh.position.copy(middle.divideScalar(list.length));
        list.forEach((t, i) => {
            const { r, q, tall, wide } = grown(t);
            matrix.compose(at.set(t.x, t.y - tall * 0.02, t.z).sub(middle), turn.setFromAxisAngle(up, r * 6.28), size.set(wide, tall, wide));
            mesh.setMatrixAt(i, matrix);
            mesh.setColorAt(i, tint.setRGB(0.84 + q * 0.26, 0.86 + r * 0.22, 0.84 + q * 0.16));
            box.expandByPoint(at).expandByPoint(at.setY(at.y + tall * 1.02));
        });
        // 구역 전체가 화면 밖이면 그리지 않도록 경계를 직접 정한다
        const ball = box.getBoundingSphere(new THREE.Sphere()); ball.radius += 12;
        const [close, away] = shapes.map(shape => sharing(shape, ball));
        mesh.geometry = close; blocks.push({ mesh, close, away, reach: ball.radius + FAR });
        mesh.frustumCulled = true; // InstancedMesh는 기본으로 꺼져 있다
        mesh.castShadow = !lite; if (!lite) mesh.customDepthMaterial = outlines[list[0].kind];
        group.add(mesh);
    }
    for (const m of meshes) m.visible = false;
    group.userData.trees = trees; group.userData.grown = grown;
    /** 보는 자리(eye)에서 먼 구역은 가벼운 나무로 바꾼다 */
    group.userData.view = eye => { for (const b of blocks) b.mesh.geometry = b.mesh.position.distanceTo(eye) > b.reach ? b.away : b.close; };
    return group;
}
