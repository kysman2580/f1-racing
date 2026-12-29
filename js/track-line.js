// 레이싱 라인 위의 위치 계산과 AI 속도 프로필. 렌더링과 무관하다.

/** 반올림해 적어 둔 점들을 반올림한 오차 안에서만 옮겨 매끄럽게 잇는다. 그대로 두면 점을 지날 때마다 차와 카메라가 좌우로 떨린다. error: 값마다의 오차 */
export function unround(points, error = [0.05, 0.005, 0.05]) {
    const n = points.length; let now = points.map(p => [...p]);
    for (let round = 0; round < 80; round++) now = now.map((p, i) => {
        const a = now[(i - 2 + n) % n], b = now[(i - 1 + n) % n], c = now[(i + 1) % n], d = now[(i + 2) % n], next = [...p];
        for (let k = 0; k < 3; k++) { const smooth = (4 * (b[k] + c[k]) - a[k] - d[k]) / 6, was = points[i][k]; next[k] = Math.max(was - error[k], Math.min(was + error[k], (p[k] + smooth) / 2)); }
        return next;
    });
    return now;
}

export class TrackLine {
    constructor(points) {
        this.points = points;
        this.count = points.length;
        this.dist = [0];
        for (let i = 0; i < this.count; i++) {
            const a = points[i], b = points[(i + 1) % this.count];
            this.dist.push(this.dist[i] + Math.hypot(b[0] - a[0], b[2] - a[2]));
        }
        this.length = this.dist[this.count];
    }

    wrap(s) { return ((s % this.length) + this.length) % this.length; }

    indexAt(s) {
        let lo = 0, hi = this.count - 1;
        while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (this.dist[mid] <= s) lo = mid; else hi = mid - 1;
        }
        return lo;
    }

    /** s 지점에서 오른쪽으로 lateral만큼 떨어진 위치와 진행 방향 */
    sample(s, lateral = 0, out = {}) {
        s = this.wrap(s);
        const i = this.indexAt(s), p = this.points, n = this.count;
        const a = p[i], b = p[(i + 1) % n], c = p[(i + 2) % n], z = p[(i - 1 + n) % n];
        const f = (s - this.dist[i]) / (this.dist[i + 1] - this.dist[i]);
        // 앞뒤 점의 접선을 섞어 방향이 뚝뚝 끊기지 않게 한다.
        let dx = (b[0] - z[0]) * (1 - f) + (c[0] - a[0]) * f;
        let dz = (b[2] - z[2]) * (1 - f) + (c[2] - a[2]) * f;
        const len = Math.hypot(dx, dz) || 1;
        dx /= len; dz /= len;
        // 점과 점 사이를 직선이 아니라 곡선으로 잇는다. 코너에서 꺾인 자국이 보이지 않는다.
        const whole = this.dist[i + 1] - this.dist[i], q = 1 - f, before = whole * f * q * q, after = whole * f * f * q, keep = q * q * (1 + 2 * f);
        const ax = b[0] - z[0], az = b[2] - z[2], al = Math.hypot(ax, az) || 1, bx = c[0] - a[0], bz = c[2] - a[2], bl = Math.hypot(bx, bz) || 1;
        out.x = a[0] * keep + b[0] * (1 - keep) + ax / al * before - bx / bl * after - dz * lateral;
        out.y = a[1] + (b[1] - a[1]) * f;
        out.z = a[2] * keep + b[2] * (1 - keep) + az / al * before - bz / bl * after + dx * lateral;
        out.heading = Math.atan2(dx, dz);
        out.slope = ((b[1] - z[1]) * (1 - f) + (c[1] - a[1]) * f) / len;
        out.left = a[3];
        out.right = a[4];
        return out;
    }

    /** 출발 자리 두 줄의 옆 위치. ahead: 플레이어보다 몇 칸 앞인가. 라인이 길 한쪽에 붙어 있으면 두 줄을 함께 안쪽으로 옮긴다 */
    gridLateral(ahead) {
        const { left, right } = this.sample(0, 0, {}), room = 3.4, half = 5;
        return (ahead % 2 ? half : -half) + Math.min(0, right - room - half) + Math.max(0, half + room - left);
    }

    /** 가장 가까운 지점. hint(이전 인덱스)를 주면 주변만 찾는다. */
    locate(x, z, hint = -1) {
        let best = Infinity, index = 0;
        const span = hint < 0 ? this.count : 25;
        for (let k = hint < 0 ? 0 : -span; k < span; k++) {
            const i = ((hint < 0 ? k : hint + k) + this.count) % this.count;
            const d = (this.points[i][0] - x) ** 2 + (this.points[i][2] - z) ** 2;
            if (d < best) { best = d; index = i; }
        }
        if (hint >= 0 && best > 200 * 200) return this.locate(x, z);
        const a = this.points[index], b = this.points[(index + 1) % this.count];
        const len = this.dist[index + 1] - this.dist[index];
        const dx = (b[0] - a[0]) / len, dz = (b[2] - a[2]) / len;
        const along = (x - a[0]) * dx + (z - a[2]) * dz;
        return {
            index,
            s: this.wrap(this.dist[index] + along),
            lateral: (z - a[2]) * dx - (x - a[0]) * dz,
        };
    }

    /** 각 지점의 목표 속도(단위/초): 코너 한계를 정한 뒤 제동 거리만큼 앞에서부터 줄인다. */
    speedProfile({ top, corner, brake }) {
        const n = this.count, v = new Array(n);
        for (let i = 0; i < n; i++) {
            const a = this.points[(i - 3 + n) % n], b = this.points[i], c = this.points[(i + 3) % n];
            const ab = Math.hypot(b[0] - a[0], b[2] - a[2]), bc = Math.hypot(c[0] - b[0], c[2] - b[2]), ca = Math.hypot(a[0] - c[0], a[2] - c[2]);
            const area = Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0])) / 2;
            const radius = area > 1e-3 ? (ab * bc * ca) / (4 * area) : 1e6;
            // 플레이어 차의 조향 한계(속도가 오를수록 무거워짐)를 corner 비율만큼 쓴다.
            v[i] = Math.min(top, (2.688 * radius * corner) / (1 + 0.0098 * radius * corner));
        }
        for (let k = 2 * n - 1; k >= 0; k--) {
            const i = k % n, next = (i + 1) % n;
            v[i] = Math.min(v[i], Math.sqrt(v[next] ** 2 + 2 * brake * (this.dist[i + 1] - this.dist[i])));
        }
        return v;
    }
}
