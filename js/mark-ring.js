const STEP = 0.5;   // 자국 한 칸의 최소 길이
const GAP = 9;      // 이보다 멀리 떨어졌으면 이어 긋지 않는다
const RISE = 3;     // 짙어지는 데 드는 거리
const FALL = 6;     // 끝이 옅어지는 거리
const TRACK = 1.6;  // 차 가운데에서 뒷바퀴까지
const HALF = 0.46;  // 자국 폭의 절반

/**
 * 타이어 자국을 칸칸이 이어 담는 버퍼. 가득 차면 가장 오래된 칸부터 덮어쓴다.
 * at: 꼭짓점의 자리, look: 꼭짓점마다 (폭의 어디인지 -1~1, 짙기 0~1, 차가 끌고 온 거리)
 */
export class MarkRing {
    constructor(count) {
        this.count = count; this.at = new Float32Array(count * 12); this.look = new Float32Array(count * 12);
        this.made = 0; this.trails = new Map(); this.dirty = null;
    }

    touch(quad) { const d = this.dirty; this.dirty = d ? [Math.min(d[0], quad), Math.max(d[1], quad)] : [quad, quad]; }

    /** key: 차마다 하나, strength: 얼마나 짙게 0~1 */
    lay(key, x, y, z, rotation, strength = 1) {
        let last = this.trails.get(key); const moved = last ? Math.hypot(x - last.x, z - last.z) : 0;
        if (last && moved < STEP) return;
        if (last && moved > GAP) last = null;
        const fx = Math.sin(rotation), fz = Math.cos(rotation), dark = last ? Math.min(strength, last.dark + moved / RISE) : 0, far = last ? last.far + moved : 0;
        const edges = [-TRACK, TRACK].map(side => { const wx = x - fx * 2.6 - fz * side, wz = z - fz * 2.6 + fx * side; return [wx + fz * HALF, y + 0.06, wz - fx * HALF, wx - fz * HALF, y + 0.06, wz + fx * HALF]; });
        const tail = last ? last.tail : [];
        if (last) {
            const pair = [];
            edges.forEach((edge, w) => {
                const quad = this.made % this.count; pair.push(this.made++);
                this.at.set(last.edges[w], quad * 12); this.at.set(edge, quad * 12 + 6);
                this.look.set([-1, last.dark, last.far, 1, last.dark, last.far, -1, dark, far, 1, dark, far], quad * 12); this.touch(quad);
            });
            tail.push({ pair, from: last.far, to: far });
            while (far - tail[0].to > FALL) tail.shift();
        }
        this.trails.set(key, { x, z, edges, dark, far, tail });
    }

    /** 자국을 끊는다. 끝은 칼로 자른 듯하지 않고 옅어진다 */
    lift(key) {
        const last = this.trails.get(key); if (!last) return;
        this.trails.delete(key);
        const left = far => Math.min(1, (last.far - far) / FALL);
        for (const { pair, from, to } of last.tail) for (const id of pair) {
            if (this.made - id > this.count) continue; // 이미 다른 자국이 덮어썼다
            const quad = id % this.count, k = quad * 12;
            this.look[k + 1] *= left(from); this.look[k + 4] *= left(from); this.look[k + 7] *= left(to); this.look[k + 10] *= left(to); this.touch(quad);
        }
    }

    clear() { this.at.fill(0); this.look.fill(0); this.trails.clear(); this.made = 0; this.dirty = [0, this.count - 1]; }
}
