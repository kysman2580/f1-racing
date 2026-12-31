// 피트 레인: 제한 속도, 정비 칸에 서기, 다시 출발하기. 플레이어와 AI가 같은 규칙으로 움직인다.
// 서킷마다 다른 길과 정비 칸은 circuits.js의 pits에 있다.

const PIT_LIMIT = 48;        // 단위/초 (80 km/h)
export const STOP_SECONDS = 2.3;
const BOX_SIDE = 16;                // 중심선에서 정비 칸까지
const SPACING = 10.5;               // 줄을 설 때 앞차 가운데까지의 거리 (차 길이 8)
const WIDTH = 4.6;                  // 옆으로 이만큼 떨어져 있으면 스치지 않고 지나간다
const FOLLOW = 45, BRAKE = 70;      // 앞차를 보고 미리 늦추는 세기와, 가장 세게 멈추는 세기 (단위/초²)
const SIGHT = 500;                  // 합류할 때 본선에서 이 거리 안에 다가온 차를 본다
const SLIDE = 90;                   // 들어온 자리에서 레인 가운데까지 옮겨 가는 거리
const MERGE_PACE = 25;              // 합류할 틈을 기다리는 속도
const GIVE_WAY = 25, SPLIT = 17;    // 본선의 차를 먼저 보낼 때 늦추는 만큼과, 본선에서 이만큼 멀어지기 전에는 본선과 나란히 간다
const PARKED = 4, PATIENCE = 1.5;   // 이보다 느린 플레이어 뒤에서 이만큼(초) 기다렸으면 옆으로 돌아 나간다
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
        this.meet = this.dist.find((d, i) => d > this.release && line.locate(path[i][0], path[i][2]).lateral < 4 + WIDTH); // 합류하는 길이 본선과 닿기 시작하는 곳
        const out = this.sample(this.release);
        this.joined = line.wrap(line.locate(out.x, out.z).s - plan.entry); // 출구를 나온 곳은 본선의 어디쯤인지
        this.aside = path.map(([x, , z]) => line.locate(x, z).lateral); // 레이싱 라인에서 옆으로 떨어진 거리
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

    /** 입구 쪽에서 가장 가까운 레인 위의 자리 */
    near(x, z) {
        let best = Infinity, at = 0;
        for (let i = 0; i < this.dist.length && this.dist[i] < this.limitFrom; i++) { const p = this.plan.path[i], away = Math.hypot(p[0] - x, p[2] - z); if (away < best) { best = away; at = this.dist[i]; } }
        return at;
    }

    /** d 지점의 레인 가운데가 레이싱 라인에서 오른쪽으로 떨어진 거리 */
    away(d) {
        const i = Math.max(1, this.dist.findIndex(v => v >= Math.min(d, this.length))), f = Math.max(0, Math.min(1, (d - this.dist[i - 1]) / (this.dist[i] - this.dist[i - 1])));
        return this.aside[i - 1] * (1 - f) + this.aside[i] * f;
    }

    /** 본선의 차나 손으로 모는 플레이어를 레인 위의 자리로 옮긴다. 관계없이 멀면 null. left: 본선으로 합류 지점까지 남은 거리, manual: 플레이어 */
    guest({ x, z }, speed, left, manual = false) {
        let best = Infinity, i = 0;
        for (let k = 0; k < this.dist.length; k++) { const p = this.plan.path[k], d = (p[0] - x) ** 2 + (p[2] - z) ** 2; if (d < best) { best = d; i = k; } }
        const { x: px, z: pz, heading } = this.sample(this.dist[i]), fx = Math.sin(heading), fz = Math.cos(heading), lateral = (z - pz) * fx - (x - px) * fz;
        if (best < 26 * 26 && Math.abs(lateral) < 22) return { d: this.dist[i] + (x - px) * fx + (z - pz) * fz, lateral, speed, left, manual, stage: 'road' };
        return left < SIGHT ? { d: this.length - left, lateral: -99, speed, left, manual, stage: 'road' } : null; // 멀리서 합류 지점으로 달려오는 차
    }

    /** 피트 주행 하나. lateral: 들어올 때 중심선에서 벗어나 있던 거리 */
    start({ d = 0, lateral = 0, speed, box }) {
        return { d, from: d, offset: lateral, lateral, speed, box: this.boxes[box], stage: 'in', timer: STOP_SECONDS, turn: 0, held: 0, around: 0, dodge: 0 };
    }

    /** 본선 기준으로 얼마나 나아간 셈인지 */
    progress(d) {
        const part = (a, b, from, to) => from + (d - a) / (b - a) * (to - from);
        return d <= this.parallel ? d : d < this.release ? part(this.parallel, this.release, this.parallel, this.joined) : part(this.release, this.length, this.joined, this.span);
    }

    /** run이 d 지점에 갔을 때의 옆 위치. 정비 칸으로 들어갔다가 나온다 */
    lateralAt(run, d) {
        const side = run.stage === 'out' ? 1 - ease((d - run.box - 4) / 34) : ease((d - run.box + 48) / 38);
        return run.offset * (1 - ease((d - run.from) / SLIDE)) + BOX_SIDE * side + run.dodge;
    }

    /** 앞에 있는 o가 run이 지나갈 길에 있거나 곧 들어오는지 */
    inWay(run, o) {
        const mine = [this.lateralAt(run, o.d)], theirs = [o.lateral];
        if (o.d - run.d < SPACING) mine.push(run.lateral);
        if (o.stage === 'out' || o.stage === 'in' && o.d < o.box - 48) theirs.push(0); // 곧 레인 가운데로 온다
        return Math.max(...mine) > Math.min(...theirs) - WIDTH && Math.min(...mine) < Math.max(...theirs) + WIDTH;
    }

    /** 정비 칸의 크루가 맡을 차인지: 같은 칸을 쓰는 앞차가 떠날 때까지 뒤차는 기다린다 */
    static served(run, runs) { return !runs.some(o => o !== run && o.box === run.box && o.d > run.d && o.d < o.box + SPACING); }

    /** 정비 칸을 나와도 되는지: 뒤에서 와서 지나갈 차가 멈출 거리는 남아 있어야 한다 */
    mayLeave(run, traffic) {
        return !traffic.some(o => o !== run && o.stage !== 'stop' && !(o.stage === 'in' && o.box <= run.box) && Math.abs(o.lateral) < BOX_SIDE + 1
            && o.d < run.d + 8 && o.d > run.d - SPACING - 2 - o.speed ** 2 / BRAKE / 2);
    }

    /**
     * 규칙은 하나다: 내가 지나갈 길에 있는 앞차 뒤에 줄을 선다. 입구, 레인, 같은 칸을 쓰는 차, 합류가 모두 이것을 쓴다.
     * traffic: 피트에 있는 다른 차들과 guest()로 옮긴 차들. 타이어를 다 갈면 true를 한 번 돌려준다.
     */
    step(dt, run, traffic, { top = 110, accel = 36 } = {}) {
        const before = run.lateral;
        if (run.stage === 'stop') {
            run.speed = 0;
            const done = run.timer > 0 && (run.timer -= dt) <= 0;
            if (run.timer <= 0 && this.mayLeave(run, traffic)) run.stage = 'out';
            return done;
        }
        let target = run.d < this.limitFrom ? Math.min(this.plan.entryPace, Math.sqrt(PIT_LIMIT ** 2 + 110 * (this.limitFrom - run.d))) : run.d < this.limitTo ? PIT_LIMIT : run.d < this.release ? this.plan.exitPace : top;
        if (run.stage === 'in') target = Math.min(target, Math.sqrt(60 * Math.max(0, run.box - run.d)) + 1);
        const left = this.meet - run.d;
        let ahead = null, parked = null, beside = false;
        for (const o of traffic) {
            const gap = o.d - run.d;
            if (o === run) continue;
            // 옆에 있는(뒤에서 곧 옆으로 올) 차 쪽으로는 옮겨 가지 않는다
            const apart = Math.abs(run.lateral - o.lateral), reach = SPACING + Math.max(0, o.speed - run.speed) * 0.6;
            if (gap < SPACING && gap > -reach && o.stage !== 'stop' && apart > WIDTH / 2 && Math.abs(this.lateralAt(run, run.d + run.speed * dt) - o.lateral) < Math.min(WIDTH, apart)) {
                beside = true;
                if (o.stage === 'road' && gap > 0) target = Math.min(target, Math.max(GIVE_WAY, o.speed - GIVE_WAY)); // 본선의 차가 조금이라도 앞섰으면 먼저 보낸다
            }
            if (gap > 0 && this.inWay(run, o)) {
                target = Math.min(target, gap < SPACING ? o.speed * 0.7 : Math.sqrt(o.speed ** 2 + 2 * FOLLOW * (gap - SPACING)));
                if (!ahead || o.d < ahead.d) ahead = o;
                if (o.manual && o.speed < PARKED && gap < SPACING * 6) parked = o;
            }
            // 합류: 본선의 차와 같은 때에 만날 것 같으면, 그 차가 지나간 뒤에 닿게 늦춘다. 멀리서 오는 빠른 차에게는 늦출 거리를 남긴다
            if (o.stage === 'road' && run.stage === 'out' && run.d > this.release && left > 0 && o.speed > 15 && o.left < SIGHT) {
                const far = o.left - (this.length - this.meet), passed = (far + SPACING + 2) / o.speed, mine = left / Math.max(run.speed, 1), room = SPACING * 1.5 + Math.max(0, o.speed ** 2 - run.speed ** 2) / BRAKE / 2;
                if (passed > 0 && mine < passed + 0.2 && mine > (far - room) / o.speed) target = Math.min(target, Math.max(MERGE_PACE, left / passed));
            }
        }
        // 길에 세워 둔 플레이어의 차는 한쪽으로 돌아서 지나간다. 뒤에 줄을 선 차도 함께 비켜선다
        run.held = parked && run.speed < PARKED ? run.held + dt : Math.max(0, run.held - dt / 4);
        if (parked && run.held > PATIENCE) {
            run.around = parked.lateral + (parked.lateral > 0 ? -1 : 1) * (WIDTH + 0.6);
            if (ahead === parked) target = Math.max(target, 2);
        } else if (!run.held) run.around = 0;
        target = Math.max(0, target);
        run.dodge += Math.max(-5 * dt, Math.min(5 * dt, run.around - run.dodge));
        run.speed = run.speed < target ? Math.min(target, run.speed + accel * dt) : Math.max(target, run.speed - BRAKE * dt);
        const from = run.d;
        run.d += run.speed * dt;
        if (beside) { // 가운데로 옮기는 것을 미룬다. 아직 본선 곁이면 본선과 나란히 간다
            run.offset *= 1 - ease((from - run.from) / SLIDE);
            if (this.away(run.d) < SPLIT) run.offset -= Math.max(0, this.away(run.d) - this.away(from));
            run.from = run.d;
        }
        if (run.stage === 'in' && run.d >= run.box - 0.4) { run.d = run.box; run.stage = 'stop'; }
        run.lateral = this.lateralAt(run, run.d);
        run.turn = run.speed > 1 ? Math.atan2(run.lateral - before, run.speed * dt) : 0; // 옆으로 옮겨 가는 만큼 차를 돌려 보인다
        return false;
    }

    pose(run, out = {}) {
        this.sample(run.d, run.lateral, out);
        out.heading -= run.turn;
        return out;
    }
}
