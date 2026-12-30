// 스파 모델의 멀리 있는 숲은 사진을 붙인 벽이다. 끝 칸에 삼각형이 한 장씩 빠져 있어 나무들이 비스듬한 직선으로 잘려 보인다.
// 끝을 땅속으로 차츰 가라앉혀, 나무 꼭대기가 온전한 채로 숲이 낮아지며 끝나게 한다. three.js 없이 숫자만 다룬다(테스트가 그대로 쓴다).
const SINK = 0.8; // 끝에서 땅속으로 내려가는 만큼(벽 높이에 대한 비율)

/**
 * position: [x, y, z]들, uv: [u, v]들, index: 삼각형. 세로로 선 모서리 하나와 꼭짓점 하나로 된 삼각형 가운데 짝이 없는 것을 찾는다
 * 돌려주는 값: 덧붙일 꼭짓점과, 고친 index. 고친 곳의 수 mended
 */
export function mendForest(position, uv, index, up) {
    const at = i => [position[i * 3], position[i * 3 + 1], position[i * 3 + 2]], key = i => at(i).map(v => Math.round(v)).join(), used = new Map(), edge = (a, b) => [key(a), key(b)].sort().join('|');
    const sub = (a, b) => a.map((v, k) => v - b[k]), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    for (let t = 0; t < index.length; t += 3) for (const [a, b] of [[0, 1], [1, 2], [2, 0]]) { const e = edge(index[t + a], index[t + b]); used.set(e, (used.get(e) || 0) + 1); }
    const more = { position: [], uv: [] }, count = position.length / 3, out = Array.from(index), mended = [];
    const add = (p, s, t) => { more.position.push(...p); more.uv.push(s, t); return count + more.position.length / 3 - 1; };
    for (let t = 0; t < index.length; t += 3) {
        for (let k = 0; k < 3; k++) {
            const [a, b, c] = [0, 1, 2].map(q => index[t + (k + q) % 3]), rise = sub(at(b), at(a)), tall = dot(rise, up), flat = Math.hypot(...sub(rise, up.map(v => v * tall)));
            if (Math.abs(tall) < 1 || flat > Math.abs(tall) * 0.02) continue;              // a와 b가 세로 모서리다
            const [low, high] = tall > 0 ? [a, b] : [b, a], h = Math.abs(tall), climb = sub(at(c), at(low)), lift = dot(climb, up);
            // c가 아래쪽 점인지 위쪽 점인지는 그림의 세로 좌표로 안다
            const top = Math.abs(uv[c * 2 + 1] - uv[high * 2 + 1]) < 0.1, bottom = Math.abs(uv[c * 2 + 1] - uv[low * 2 + 1]) < 0.1;
            if (top === bottom || used.get(edge(top ? low : high, c)) > 1) continue;          // 짝이 있다
            const foot = top ? sub(at(c), up.map(v => v * h)) : at(c), shift = s => foot.map((v, q) => v + up[q] * h * s), u = uv[c * 2];
            const under = add(shift(-SINK), u, uv[low * 2 + 1]), over = add(shift(1 - SINK), u, uv[high * 2 + 1]);
            const flip = tall > 0 ? 1 : 0; // 원래 삼각형과 같은 쪽을 보게
            const [p, q] = flip ? [low, high] : [high, low], [r, s] = flip ? [under, over] : [over, under];
            out[t] = p; out[t + 1] = q; out[t + 2] = r; out.push(q, s, r);
            mended.push({ at: at(c), lift: lift / h });
            break;
        }
    }
    return { ...more, index: out, mended };
}
