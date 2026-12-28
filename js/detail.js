// 멀리 있어 작게 보이는 모형은 촘촘한 면을 다 그려도 차이가 안 보인다. 화면에서 점 하나보다 작은 자리에 모인 꼭짓점을
// 하나로 묶은 면 목록을 미리 만들어 두고, 화면에 보이는 크기에 맞춰 바꿔 끼운다. 꼭짓점 자료는 함께 쓰므로 메모리는 거의 늘지 않는다.

/**
 * position: 좌표 [x, y, z, …], normal: 법선 [x, y, z, w, …], info: 꼭짓점마다 네 값(둘째 값이 재질), index: 면, cell: 묶을 칸의 크기
 * 돌려주는 것은 줄어든 면 목록. 방향이나 재질이 다른 꼭짓점은 같은 칸이라도 묶지 않아 모서리와 도색이 살아 있다.
 * 모서리에서는 방향만 다른 점이 한자리에 겹쳐 있다. 그런 묶음끼리는 같은 자리로 모아 틈이 벌어지지 않게 한다
 */
export function simplify({ position, normal, info, index }, cell) {
    const count = position.length / 3, low = [Infinity, Infinity, Infinity], to = new Uint32Array(count), out = [], cells = new Map();
    let span = 0;
    for (let i = 0; i < position.length; i++) low[i % 3] = Math.min(low[i % 3], position[i]);
    for (let i = 0; i < position.length; i++) span = Math.max(span, position[i] - low[i % 3]);
    const fine = 65535 / (span || 1);
    for (let i = 0; i < count; i++) {
        const X = position[i * 3] - low[0], Y = position[i * 3 + 1] - low[1], Z = position[i * 3 + 2] - low[2], nx = normal[i * 4], ny = normal[i * 4 + 1], nz = normal[i * 4 + 2], ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
        const way = ax > ay && ax > az ? (nx > 0 ? 0 : 1) : ay > az ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5, box = (Math.floor(X / cell) * 4096 + Math.floor(Y / cell)) * 4096 + Math.floor(Z / cell);
        let groups = cells.get(box); if (!groups) cells.set(box, groups = new Map());
        const kind = way * 256 + info[i * 4 + 1], list = groups.get(kind); if (list) list.push(i); else groups.set(kind, [i]);
    }
    const spot = i => (Math.round((position[i * 3] - low[0]) * fine) * 65536 + Math.round((position[i * 3 + 1] - low[1]) * fine)) * 65536 + Math.round((position[i * 3 + 2] - low[2]) * fine);
    /** 점 i로 모두 모으면 원래 면에서 얼마나 떨어지는가 */
    const gap = (i, list) => {
        let sum = 0; const step = Math.max(1, Math.floor(list.length / 12));
        for (let k = 0; k < list.length; k += step) { const j = list[k]; let d = 0, far = 0; for (let q = 0; q < 3; q++) { const e = position[i * 3 + q] - position[j * 3 + q]; d += e * normal[j * 4 + q] / 127; far += e * e; } sum += d * d + far * 0.02; }
        return sum;
    };
    for (const groups of cells.values()) {
        let left = [...groups.values()];
        while (left.length) {
            // 가장 많은 묶음이 함께 가진 자리를 고르고, 같으면 덜 어긋나는 쪽
            const spots = new Map();
            if (left.length > 1) left.forEach((list, g) => { for (const i of list) { const key = spot(i); let at = spots.get(key); if (!at) spots.set(key, at = new Map()); if (!at.has(g)) at.set(g, i); } });
            let most = 1; for (const at of spots.values()) most = Math.max(most, at.size);
            if (most === 1) { for (const list of left) { let best = list[0], least = Infinity; const step = Math.max(1, Math.floor(list.length / 16)); for (let k = 0; k < list.length; k += step) { const e = gap(list[k], list); if (e < least) { least = e; best = list[k]; } } for (const i of list) to[i] = best; } break; }
            let best = null, least = Infinity;
            for (const at of spots.values()) if (at.size === most) { let e = 0; for (const [g, i] of at) e += gap(i, left[g]); if (e < least) { least = e; best = at; } }
            for (const [g, i] of best) for (const j of left[g]) to[j] = i;
            left = left.filter((_, g) => !best.has(g));
        }
    }
    for (let k = 0; k < index.length; k += 3) { const a = to[index[k]], b = to[index[k + 1]], c = to[index[k + 2]]; if (a !== b && b !== c && c !== a) out.push(a, b, c); }
    return new Uint32Array(out);
}

/** 화면 높이가 pixels이고 시야각이 fov(도)일 때, distance만큼 떨어진 곳의 거리 1이 화면에서 몇 점인가 */
export const pixelsPerUnit = (distance, pixels, fov) => pixels / (2 * Math.tan(fov * Math.PI / 360) * Math.max(0.5, distance));
/** steps: 단계마다 묶은 칸의 크기(고운 것부터). 묶은 티가 나지 않는 가장 거친 단계, 없으면 -1(원본) */
export function pickStep(steps, scale, slack = 1.25) { let best = -1; steps.forEach((cell, i) => { if (cell * scale <= slack) best = i; }); return best; }
