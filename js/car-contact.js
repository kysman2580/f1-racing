// 차끼리 부딪힘: 차 모양대로 기울어진 직사각형으로 겹침을 찾고, 밀어낼 방향과 깊이를 구한다.

export const HALF_LENGTH = 4;
/** 바퀴까지 포함한 차 폭의 절반 */
const HALF_WIDTH = { electric: 1.78, turbo: 1.97, classic: 1.75 };
export const halfWidthOf = id => HALF_WIDTH[id] ?? 1.6;

/**
 * a, b: { x, z, heading, halfWidth }. 겹치지 않으면 null.
 * nx, nz는 b에서 a로 향하는 가장 얕은 방향, depth는 그 방향으로 겹친 깊이.
 */
export function overlap(a, b) {
    const dx = a.x - b.x, dz = a.z - b.z;
    if (dx * dx + dz * dz > 100) return null;
    let best = null;
    const as = Math.sin(a.heading), ac = Math.cos(a.heading), bs = Math.sin(b.heading), bc = Math.cos(b.heading);
    for (const [x, z] of [[as, ac], [-ac, as], [bs, bc], [-bc, bs]]) {
        const reachA = HALF_LENGTH * Math.abs(as * x + ac * z) + a.halfWidth * Math.abs(-ac * x + as * z);
        const reachB = HALF_LENGTH * Math.abs(bs * x + bc * z) + b.halfWidth * Math.abs(-bc * x + bs * z);
        const d = dx * x + dz * z, depth = reachA + reachB - Math.abs(d);
        if (depth <= 0) return null;
        if (!best || depth < best.depth) best = { nx: d < 0 ? -x : x, nz: d < 0 ? -z : z, depth };
    }
    return best;
}
