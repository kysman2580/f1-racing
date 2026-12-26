// 멀리 있어 작게 보이는 모형은 촘촘한 면을 다 그려도 차이가 안 보인다. 화면에서 점 하나보다 작은 자리에 모인 꼭짓점을
// 하나로 묶은 면 목록을 미리 만들어 두고, 화면에 보이는 크기에 맞춰 바꿔 끼운다. 꼭짓점 자료는 함께 쓰므로 메모리는 거의 늘지 않는다.

/**
 * position: 좌표 [x, y, z, …], normal: 법선 [x, y, z, w, …], info: 꼭짓점마다 네 값(둘째 값이 재질), index: 면, cell: 묶을 칸의 크기
 * 돌려주는 것은 줄어든 면 목록. 방향이나 재질이 다른 꼭짓점은 같은 칸이라도 묶지 않아 모서리와 도색이 살아 있다
 */
export function simplify({ position, normal, info, index }, cell) {
    const count = position.length / 3, low = [Infinity, Infinity, Infinity], seen = new Map(), to = new Uint32Array(count), out = [];
    for (let i = 0; i < position.length; i++) low[i % 3] = Math.min(low[i % 3], position[i]);
    for (let i = 0; i < count; i++) {
        const [x, y, z] = [0, 1, 2].map(k => Math.floor((position[i * 3 + k] - low[k]) / cell)), nx = normal[i * 4], ny = normal[i * 4 + 1], nz = normal[i * 4 + 2], ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
        const way = ax > ay && ax > az ? (nx > 0 ? 0 : 1) : ay > az ? (ny > 0 ? 2 : 3) : nz > 0 ? 4 : 5;
        const key = ((((x * 4096 + y) * 4096 + z) * 6 + way) * 256) + info[i * 4 + 1];
        const first = seen.get(key); if (first === undefined) { seen.set(key, i); to[i] = i; } else to[i] = first;
    }
    for (let k = 0; k < index.length; k += 3) { const a = to[index[k]], b = to[index[k + 1]], c = to[index[k + 2]]; if (a !== b && b !== c && c !== a) out.push(a, b, c); }
    return new Uint32Array(out);
}

/** 화면 높이가 pixels이고 시야각이 fov(도)일 때, distance만큼 떨어진 곳의 거리 1이 화면에서 몇 점인가 */
export const pixelsPerUnit = (distance, pixels, fov) => pixels / (2 * Math.tan(fov * Math.PI / 360) * Math.max(0.5, distance));
/** steps: 단계마다 묶은 칸의 크기(고운 것부터). 묶은 티가 나지 않는 가장 거친 단계, 없으면 -1(원본) */
export function pickStep(steps, scale, slack = 1.25) { let best = -1; steps.forEach((cell, i) => { if (cell * scale <= slack) best = i; }); return best; }
