// 코스 옆의 물건이 제자리에 서 있는지 페이지 안에서 재는 도구. npm run check와 tools/settle-trees.mjs가 함께 쓴다.
// 함수마다 글자로 바꿔 페이지에 넣으므로(addInitScript) 바깥의 이름을 쓰지 않는다.

/** 코스에서 시작해 벽에 막히지 않는 칸을 모두 채운다: 차가 갈 수 있는 곳. 돌려주는 has(x, z)는 그 자리가 갈 수 있는 칸인지 */
export function flood(SIZE = 4, MOST = 2e5) {
    const g = window.__game, { THREE, trackLine: line } = g;
    const seen = new Set, queue = [], A = new THREE.Vector3, B = new THREE.Vector3, key = (i, j) => i * 1e5 + j;
    const put = (i, j, y, hint) => { seen.add(key(i, j)); queue.push({ i, j, y, hint }); };
    for (let s = 0; s < line.length; s += SIZE * 2) {
        const p = line.sample(s), i = Math.round(p.x / SIZE), j = Math.round(p.z / SIZE), ground = !seen.has(key(i, j)) && g.getTrackSurfaceHit(i * SIZE, j * SIZE, p.y + 1);
        if (ground) put(i, j, ground.point.y + 0.5, line.indexAt(s));
    }
    let farthest = { lateral: 0 };
    for (let k = 0; k < queue.length && queue.length < MOST; k++) {
        const c = queue[k], x0 = c.i * SIZE, z0 = c.j * SIZE, place = line.locate(x0, z0, c.hint);
        if (Math.abs(place.lateral) > Math.abs(farthest.lateral)) farthest = place;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (seen.has(key(c.i + di, c.j + dj))) continue;
            const x = x0 + di * SIZE, z = z0 + dj * SIZE, ground = g.getTrackSurfaceHit(x, z, c.y);
            if (!ground) continue;
            // 차 폭의 양 끝과 가운데 가운데 하나라도 벽에 걸리면 지날 수 없다
            const y = ground.point.y + 0.5;
            if ([0, -2, 2].some(o => g.crossedWall(A.set(x0 - dj * o, c.y, z0 + di * o), B.set(x - dj * o, y, z + di * o)))) continue;
            put(c.i + di, c.j + dj, y, place.index);
        }
    }
    return { cells: queue.length, full: queue.length >= MOST, farthest, has: (x, z) => seen.has(key(Math.round(x / SIZE), Math.round(z / SIZE))) };
}

/**
 * 물건을 재는 자를 만든다. 벽을 1단위마다 점으로 옮겨 두고 견준다.
 *   trees: 화면에 그리는 나무 [{ x, y, z, height, wide(그리는 폭), of: 원래 자료 }]. 스파는 전부, 해안은 코스 가까이만
 *   pokes(나무, 여유): 나무의 잎이나 밑동이 방호벽, 철망, 건물을 뚫으면 참
 *   signs: 코스를 보고 서는 작은 판 [[왼쪽 아래, 오른쪽 아래]]
 *   blocked([a, b]): 판의 아랫변이 방호벽 위로 나오거나 조명탑에 걸리면 까닭, 아니면 ''
 */
export function rulers() {
    const g = window.__game, { THREE } = g, v = new THREE.Vector3(), WIDE = 4;
    let scene = g.player; while (scene.parent) scene = scene.parent;
    const walls = new Map(), rails = new Map(), others = new Map(), put = (map, x, y0, y1, z) => { const k = `${Math.floor(x / WIDE)},${Math.floor(z / WIDE)}`; if (!map.has(k)) map.set(k, []); map.get(k).push([x, y0, y1, z]); };
    const trace = (mesh, map) => {
        const { position } = mesh.geometry.attributes, { index } = mesh.geometry, n = index ? index.count : position.count, c = [[], [], []];
        for (let t = 0; t < n; t += 3) {
            c.forEach((q, k) => { v.fromBufferAttribute(position, index ? index.getX(t + k) : t + k).applyMatrix4(mesh.matrixWorld); q[0] = v.x; q[1] = v.y; q[2] = v.z; });
            const y0 = Math.min(c[0][1], c[1][1], c[2][1]), y1 = Math.max(c[0][1], c[1][1], c[2][1]);
            for (let k = 0; k < 3; k++) { const a = c[k], b = c[(k + 1) % 3], many = Math.min(400, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]))) || 1; for (let i = 0; i < many; i++) put(map, a[0] + (b[0] - a[0]) * i / many, y0, y1, a[2] + (b[2] - a[2]) * i / many); }
        }
    };
    let forest = null, grove = null; const signs = [];
    scene.updateMatrixWorld(true);
    scene.traverse(m => {
        if (m.userData.trees) forest = m;
        if (m.name === 'grove') grove = m;
        if (!m.isMesh || m.isInstancedMesh) return;
        const name = m.material.name || '';
        if (!m.userData.decor && /grdrl|twall|segw|bld|fnc/i.test(name) && window.trackRoot.getObjectById(m.id)) { trace(m, walls); if (!/bld|fnc/i.test(name)) trace(m, rails); }
        else if (/^(prop|propsign|terrace|perch|station)$/.test(name) && m.visible) trace(m, others);
        if (name === 'propsign') { const { position } = m.geometry.attributes; for (let i = 0; i < position.count; i += 4) { const q = [0, 1, 2, 3].map(k => v.fromBufferAttribute(position, i + k).toArray()).sort((a, b) => a[1] - b[1]); if (Math.hypot(q[0][0] - q[1][0], q[0][2] - q[1][2]) < 7) signs.push([q[0], q[1]]); } }
    });
    const near = (map, x, z, r, fn) => { for (let a = Math.floor((x - r) / WIDE); a <= Math.floor((x + r) / WIDE); a++) for (let b = Math.floor((z - r) / WIDE); b <= Math.floor((z + r) / WIDE); b++) for (const q of map.get(`${a},${b}`) || []) { const d = Math.hypot(q[0] - x, q[3] - z); if (d < r && fn(q, d)) return true; } return false; };
    // 나무 그림에서 높이마다 잎이 뻗은 폭. 휴대폰은 같은 자리에 다른 종류가 설 수 있어 넓은 쪽으로 잰다
    const ROWS = 60, reach = new Float32Array(ROWS);
    if (forest) for (const m of new Set(forest.children.map(m => m.material))) {
        const image = m.map.image, canvas = document.createElement('canvas'), W = canvas.width = 128, H = canvas.height = 240, k = canvas.getContext('2d', { willReadFrequently: true }); k.drawImage(image, 0, 0, W, H);
        const { data } = k.getImageData(0, 0, W, H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (data[(y * W + x) * 4 + 3] > 115) { const row = Math.min(ROWS - 1, Math.max(0, Math.floor((0.988 - y / H) / 0.98 * ROWS))); reach[row] = Math.max(reach[row], Math.abs((x + 0.5) / W - 0.5) + 0.04); }
    }
    /** 나무 t를 (x, 땅 높이 y, z)에 세웠을 때 화면에 그려지는 모습 */
    const drawn = (t, x = t.x, y = t.y, z = t.z) => { const { tall, wide } = forest.userData.grown({ ...t, x, z }); return { of: t, x, y: y - tall * 0.02, z, height: tall, wide }; };
    const trees = forest ? forest.userData.trees.map(t => drawn(t)) : [];
    // 해안의 나무와 덤불. 덤불은 땅에서부터 잎이고, 나무는 줄기만 본다. 언덕 멀리의 숲은 볼 것이 없다
    if (grove) { const { aAt, aLook } = grove.geometry.attributes; for (let i = 0; i < aAt.count; i++) { const wide = aAt.getW(i), bush = aLook.getW(i) === 2; if (Math.abs(g.trackLine.locate(aAt.getX(i), aAt.getZ(i)).lateral) < 90) trees.push({ x: aAt.getX(i), y: aAt.getY(i), z: aAt.getZ(i), height: wide, wide, bush, out: bush ? wide * 0.42 : wide * 0.05 }); } }
    const cuts = (map, t, spare) => near(map, t.x, t.z, t.wide / 2 + spare, ([, y0, y1], d) => {
        const a = Math.max(0, Math.floor((y0 - t.y) / t.height * ROWS)), b = Math.min(ROWS - 1, Math.floor((y1 - t.y) / t.height * ROWS));
        for (let r = a; r <= b; r++) if ((t.out ?? Math.max(reach[r] * t.wide, 0.8)) + spare > d) return true;
        return false;
    });
    const lamps = g.weather.lamps;
    return {
        trees, signs, drawn, pokes: (t, spare = 0) => cuts(walls, t, spare), meets: (t, spare = 0) => cuts(others, t, spare),
        blocked([a, b]) {
            const wide = Math.hypot(b[0] - a[0], b[2] - a[2]);
            const on = (x, z, r) => near(rails, x, z, r, ([, y0, y1]) => y1 > a[1] - 5 && y0 < a[1] + 3), at = g.trackLine.locate(a[0], a[2]), c = g.trackLine.sample(at.s, 0, {}), far = q => Math.hypot(q[0] - c.x, q[2] - c.z), inner = far(a) < far(b) ? a : b;
            // 레일이 두 줄인 곳에서는 코스 쪽 레일의 뒤이기만 하면 된다
            let behind = false; for (let d = 0.6; d < 6 && !behind; d += 0.3) behind = on(inner[0] + (c.x - inner[0]) / far(inner) * d, inner[2] + (c.z - inner[2]) / far(inner) * d, 0.3);
            for (let i = 0; i <= 24 && !behind; i++) if (on(a[0] + (b[0] - a[0]) * i / 24, a[2] + (b[2] - a[2]) * i / 24, 0.35)) return '방호벽 위로 나온 판';
            return lamps.some(l => Math.hypot(l.x - (a[0] + b[0]) / 2, l.z - (a[2] + b[2]) / 2) < wide / 2 + 0.6) ? '조명탑에 걸린 판' : '';
        },
    };
}
