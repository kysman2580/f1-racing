// 피트 레인: 제한 속도, 정비 칸에 서기, 다시 출발하기. 플레이어와 AI가 같은 규칙으로 움직인다.
// 서킷마다 다른 길과 정비 칸은 circuits.js의 pits에 있다.

const PIT_LIMIT = 48;        // 단위/초 (80 km/h)
export const STOP_SECONDS = 2.3;
const BOX_SIDE = 16;                // 중심선에서 정비 칸까지
const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };

export class PitLane {
    constructor(line, plan) {
        const { path } = this.plan = plan;
        this.entry = plan.entry;
        this.dist = [0];
        for (let i = 1; i < path.length; i++) this.dist.push(this.dist[i - 1] + Math.hypot(path[i][0] - path[i - 1][0], path[i][2] - path[i - 1][2]));
        this.length = this.dist[this.dist.length - 1];
        this.span = line.wrap(plan.exit - plan.entry); // 같은 구간의 본선 길이
        this.limitFrom = this.atX(plan.limit[0]);
        this.limitTo = this.atX(plan.limit[1]);
        this.parallel = this.limitTo;               // 여기까지는 본선과 나란하다
        this.release = this.limitTo + plan.release; // 출구를 빠져나온 곳. 여기서 플레이어에게 조작을 돌려준다
        this.boxes = plan.boxes.map(x => this.atX(x));
    }

    atX(x) { const { path, dir } = this.plan; return this.dist[path.findIndex(p => p[0] * dir >= x * dir)]; }

    sample(d, lateral = 0, out = {}) {
        d = Math.max(0, Math.min(this.length - 0.01, d));
        let lo = 0, hi = this.dist.length - 2;
        while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (this.dist[mid] <= d) lo = mid; else hi = mid - 1; }
        const p = this.plan.path, a = p[lo], b = p[lo + 1], z = p[Math.max(0, lo - 1)], c = p[Math.min(p.length - 1, lo + 2)];
        const f = (d - this.dist[lo]) / (this.dist[lo + 1] - this.dist[lo]);
        let dx = (b[0] - z[0]) * (1 - f) + (c[0] - a[0]) * f, dz = (b[2] - z[2]) * (1 - f) + (c[2] - a[2]) * f;
        const len = Math.hypot(dx, dz) || 1;
        dx /= len; dz /= len;
        out.x = a[0] + (b[0] - a[0]) * f - dz * lateral;
        out.y = a[1] + (b[1] - a[1]) * f;
        out.z = a[2] + (b[2] - a[2]) * f + dx * lateral;
        out.heading = Math.atan2(dx, dz);
        out.slope = (b[1] - a[1]) / (this.dist[lo + 1] - this.dist[lo]);
        out.left = out.right = 8;
        return out;
    }

    /** 지금 위치가 피트 레인 입구 구간 안이면 { d, lateral }, 아니면 null */
    entryAt(x, z) {
        const { gate, dir } = this.plan;
        if (x < gate.x[0] || x > gate.x[1] || z < gate.z[0] || z > gate.z[1]) return null;
        const d = this.atX(x), p = this.sample(d);
        return { d, lateral: (z - p.z) * dir };
    }

    /** 피트 주행 하나. lateral: 들어올 때 중심선에서 벗어나 있던 거리 */
    start({ d = 0, lateral = 0, speed, box }) {
        return { d, from: d, offset: lateral, lateral, speed, box: this.boxes[box], stage: 'in', timer: STOP_SECONDS, turn: 0 };
    }

    /** 본선 기준으로 얼마나 나아간 셈인지 */
    progress(d) {
        return d <= this.parallel ? d : this.parallel + (d - this.parallel) / (this.length - this.parallel) * (this.span - this.parallel);
    }

    /** traffic: 피트에 있는 다른 차들. 타이어를 다 갈면 true를 한 번 돌려준다. */
    step(dt, run, traffic, { top = 110, accel = 36 } = {}) {
        const before = run.lateral;
        if (run.stage === 'stop') {
            run.speed = 0;
            const done = run.timer > 0 && (run.timer -= dt) <= 0;
            // 지나가는 차가 있으면 보내고 나간다.
            if (run.timer <= 0 && !traffic.some(o => o !== run && o.stage !== 'stop' && o.lateral < 9 && o.d > run.d - 34 && o.d < run.d + 8)) run.stage = 'out';
            return done;
        }
        let target = run.d < this.limitFrom ? Math.min(this.plan.entryPace, Math.sqrt(PIT_LIMIT ** 2 + 110 * (this.limitFrom - run.d))) : run.d < this.limitTo ? PIT_LIMIT : run.d < this.release ? this.plan.exitPace : top;
        if (run.stage === 'in') target = Math.min(target, Math.sqrt(60 * Math.max(0, run.box - run.d)) + 1);
        for (const o of traffic) {
            const gap = o.d - run.d;
            if (o !== run && gap > 0 && gap < 10 + run.speed * 0.4 && Math.abs(o.lateral - run.lateral) < 5) target = Math.min(target, gap < 10 ? o.speed * 0.7 : Math.max(o.speed, 12));
        }
        run.speed = run.speed < target ? Math.min(target, run.speed + accel * dt) : Math.max(target, run.speed - 70 * dt);
        run.d += run.speed * dt;
        if (run.stage === 'in' && run.d >= run.box - 0.4) { run.d = run.box; run.stage = 'stop'; }
        const side = run.stage === 'out' ? 1 - ease((run.d - run.box - 4) / 34) : ease((run.d - run.box + 48) / 38);
        run.lateral = run.offset * (1 - ease((run.d - run.from) / 90)) + BOX_SIDE * side;
        run.turn = run.speed > 1 ? Math.atan2(run.lateral - before, run.speed * dt) : 0; // 옆으로 옮겨 가는 만큼 차를 돌려 보인다
        return false;
    }

    pose(run, out = {}) {
        this.sample(run.d, run.lateral, out);
        out.heading -= run.turn;
        return out;
    }
}
