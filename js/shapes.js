import * as THREE from 'three';

// 1인칭 조종석과 차에 앉은 드라이버를 빚는 도구

/** 움직이지 않는 부품을 재질별로 한 덩어리로 합쳐 그리는 횟수를 줄인다. keep은 그대로 둔다. */
export function mergeParts(group, keep = []) {
    group.updateMatrixWorld(true);
    const inverse = group.matrixWorld.clone().invert(), byMaterial = new Map();
    group.traverse(m => { if (m.isMesh && !keep.includes(m)) byMaterial.set(m.material, [...(byMaterial.get(m.material) || []), m]); });
    for (const [material, meshes] of byMaterial) {
        const parts = { position: [], normal: [], uv: [], color: [] };
        for (const mesh of meshes) {
            const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone(), tint = mesh.userData.tint || [1, 1, 1];
            g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
            for (const name of ['position', 'normal', 'uv']) for (const v of g.attributes[name].array) parts[name].push(v);
            for (let i = 0; i < g.attributes.position.count; i++) parts.color.push(...tint);
            mesh.parent.remove(mesh);
        }
        const merged = new THREE.BufferGeometry();
        for (const name in parts) merged.setAttribute(name, new THREE.BufferAttribute(new Float32Array(parts[name]), name === 'uv' ? 2 : 3));
        const mesh = new THREE.Mesh(merged, material);
        mesh.castShadow = mesh.receiveShadow = !material.isMeshBasicMaterial;
        group.add(mesh);
    }
}

/**
 * 길을 따라 단면을 밀어 만든 면. section(t)은 [바깥쪽, 위쪽] 점들이고, 바깥쪽은 길의 수평 법선 방향이다.
 * uv는 미터 단위라 카본 결의 크기가 어디서나 같다.
 */
export function sweep(points, section, material, { steps = 64, closed = false } = {}) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed), position = [], uv = [], index = [], length = curve.getLength();
    let across = 0;
    for (let i = 0; i <= steps; i++) {
        const t = i / steps, p = curve.getPointAt(t), d = curve.getTangentAt(t), l = Math.hypot(d.x, d.z) || 1, ring = section(t);
        across = ring.length;
        let run = 0;
        ring.forEach(([out, up], k) => {
            if (k) run += Math.hypot(out - ring[k - 1][0], up - ring[k - 1][1]);
            position.push(p.x + d.z / l * out, p.y + up, p.z - d.x / l * out);
            uv.push(t * length, run);
        });
        if (i) for (let k = 0; k < across - 1; k++) { const a = (i - 1) * across + k, b = i * across + k; index.push(a, a + 1, b, b, a + 1, b + 1); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return new THREE.Mesh(g, material);
}
export const oval = (wide, high, n = 18) => Array.from({ length: n + 1 }, (_, i) => { const a = i / n * Math.PI * 2; return [Math.cos(a) * wide, Math.sin(a) * high]; });

/** 모서리가 둥근 사각형 */
export function rounded(w, h, r) {
    const s = new THREE.Shape();
    s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h);
    s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
    return s;
}
