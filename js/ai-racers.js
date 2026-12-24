// AI 상대 차량. 레이싱 라인을 따라 달리면서 코너마다 한 번씩 작전을 정한다.
//   defend: 뒤차가 붙으면 코너 안쪽을 막는다 (코너가 조금 느려진다)
//   dive:   앞차 안쪽으로 늦게 브레이크를 밟고 들어간다
//   mistake: 브레이크가 너무 늦어 바깥으로 밀려난다. 뒤에서 압박하면 더 자주 나온다
import { HALF_LENGTH, halfWidthOf, overlap } from './car-contact.js';
import { PIT_ENTRY_S } from './pit-lane.js';
import { Tyres } from './tyres.js';

const LEVELS = {
    easy: { top: 157, corner: 0.70, accel: 33, errors: 1.6 },
    normal: { top: 179, corner: 0.87, accel: 42, errors: 1 },
    hard: { top: 188, corner: 0.93, accel: 46, errors: 0.5 },
};
const BRAKE = 70;
const CAR_LENGTH = 8.5;
const SHOVE = 0.12;    // 옆에서 밀 때 상대가 한 스텝에 밀려나는 거리
const SIDE_ROOM = 0.7; // 나란히 달릴 때 남기는 틈
const AI_CARS = ['kysman', 'redBlack', 'white', 'green', 'kysman'];
/** pace: 기본 실력, attack·defend: 코너마다 시도할 확률, errors: 코너마다 실수할 확률 */
const DRIVERS = {
    VOLT: { pace: 0.984, attack: 0.5, defend: 0.5, errors: 0.012 },   // 빠르고 고르다
    NOVA: { pace: 0.980, attack: 0.95, defend: 0.4, errors: 0.03 },   // 공격형
    BLAZE: { pace: 0.984, attack: 0.8, defend: 0.3, errors: 0.055 },  // 빠르지만 실수가 잦다
    ORION: { pace: 0.974, attack: 0.35, defend: 0.95, errors: 0.015 }, // 길을 잘 막는다
    PIXEL: { pace: 0.972, attack: 0.5, defend: 0.5, errors: 0.008 },  // 실수가 거의 없다
};
export const AI_NAMES = Object.keys(DRIVERS);
const TIGHT_RADIUS = 210;  // 이보다 급하면 작전을 거는 코너로 본다
const DIVE_DELAY = 9;      // 늦게 브레이크를 밟는 거리
const MISTAKE_DELAY = 24;
export const GRID_GAP = 16;

export class AIRacers {
    /** grid: 출발 순서대로 적은 이름 목록. 플레이어는 'me'. 없으면 AI는 무작위, 플레이어는 맨 뒤 */
    /** pitLane을 주면 타이어가 닳고 피트에 들어간다. */
    constructor(line, level, grid = [...shuffle(AI_NAMES), 'me'], pitLane = null) {
        this.line = line;
        this.pitLane = pitLane;
        this.events = [];
        this.pitGuests = []; // 피트에 있는 플레이어
        this.corners = findCorners(line);
        const base = LEVELS[level] || LEVELS.normal;
        const mySlot = grid.indexOf('me');
        this.cars = AI_NAMES.map((name, i) => {
            // 매 판 컨디션이 조금씩 달라 순위가 고정되지 않는다.
            const traits = DRIVERS[name], skill = traits.pace + (Math.random() - 0.5) * 0.02, ahead = mySlot - grid.indexOf(name);
            return {
                name,
                attack: traits.attack,
                defend: traits.defend,
                errors: traits.errors * base.errors,
                corner: null,  // 지금 작전을 정한 코너
                plan: null,
                lockup: 0,     // 타이어가 잠겨 연기가 나는 시간(초)
                halfWidth: halfWidthOf(AI_CARS[i]),
                top: base.top * skill,
                accel: base.accel * skill,
                profile: line.speedProfile({ top: base.top * skill, corner: base.corner * skill, brake: BRAKE }),
                // 플레이어는 늘 같은 자리에서 출발하고, AI가 순서에 맞춰 그 앞뒤에 지그재그로 선다.
                progress: ahead * GRID_GAP,
                lateral: ahead % 2 ? 5 : -5,
                lane: 0,
                speed: 0,
                reaction: 0.15 + Math.random() * 0.35,
                finishTime: null,
                tyres: pitLane && new Tyres(pick({ soft: 0.35, medium: 0.45, hard: 0.2 })),
                patience: 0.62 + Math.random() * 0.25, // 이만큼 닳으면 피트에 들어간다
                box: i < 2 ? i : i + 1,  // 2번 칸은 플레이어 자리
                pit: null,
                overtake: 0, // 남은 추월 모드(초)
                pose: {},
            };
        });
        for (const c of this.cars) line.sample(c.progress, c.lateral, c.pose);
    }

    /** player: { progress, lateral, speed, halfWidth } (속도는 단위/초) */
    step(dt, raceTime, player, finishDistance) {
        const others = [...this.cars, player];
        this.events = [];
        for (const car of this.cars) {
            if (raceTime < car.reaction) continue;
            if (car.pit) { this.drivePits(car, dt); continue; }
            const s = this.line.wrap(car.progress);
            if (car.tyres && s >= PIT_ENTRY_S && s < PIT_ENTRY_S + 20 && this.wantsPit(car, finishDistance)) { this.enterPits(car); continue; }
            const i = this.line.indexAt(s);
            const grip = car.tyres ? car.tyres.grip : 1;
            const [left, right] = this.roomAhead(i);
            this.planCorner(car, s, raceTime, others);
            const { corner, plan } = car, inside = corner ? corner.side : 0;
            const inCorner = !!corner && this.line.wrap(s - corner.start) < corner.length;
            // 늦게 브레이크를 밟는 것은 조금 뒤 지점의 목표 속도를 쓰는 것과 같다.
            const delay = plan === 'mistake' ? MISTAKE_DELAY : plan === 'dive' ? DIVE_DELAY : 0;
            let target = car.profile[delay ? this.line.indexAt(this.line.wrap(s - delay)) : i];
            if (inCorner && plan === 'mistake') target *= 0.8;
            else if (inCorner && plan === 'defend') target *= 0.97;
            if (target < car.top * 0.99) target *= grip;
            // 추월 모드는 직선에서만 쓴다.
            const straight = target >= car.top * 0.99, boosting = straight && car.overtake > 0;
            const towed = straight && others.some(o => { const gap = this.gap(car.progress, o.progress); return gap > 6 && gap < 48 && Math.abs(o.lateral - car.lateral) < 4; });
            const top = car.top * (1 + (boosting ? 0.05 : 0) + (towed ? 0.04 : 0));
            if (straight) target = top;
            if (boosting) car.overtake -= dt;

            // 앞차 처리
            let wanted = 0, laneMin = -left, laneMax = right, nearest = Infinity, beside = false;
            if (plan === 'defend') wanted = inside * Math.min(4.5, (inside > 0 ? right : left) * 0.6);
            else if (plan === 'mistake' && inCorner) wanted = -inside * (inside > 0 ? left : right);
            for (const o of others) {
                if (o === car) continue;
                const gap = this.gap(car.progress, o.progress);
                const width = car.halfWidth + o.halfWidth;
                // 옆에 나란히 있는 차 쪽으로는 파고들지 않는다.
                const apart = Math.abs(car.lateral - o.lateral);
                if (Math.abs(gap) < CAR_LENGTH + 1 && (apart > width * 0.6 || Math.abs(gap) < HALF_LENGTH * 2 - 0.5)) {
                    // 도로가 좁아져 상대가 곧 밀려올 자리까지 계산한다.
                    if (car.lateral > o.lateral) laneMin = Math.max(laneMin, Math.max(o.lateral, -left) + width + SIDE_ROOM);
                    else laneMax = Math.min(laneMax, Math.min(o.lateral, right) - width - SIDE_ROOM);
                    beside = true;
                }
                if (gap <= 0 || gap > 14 + car.speed * 0.8) continue;
                const side = car.lateral - o.lateral;
                if (plan !== 'mistake' && gap < nearest && o.speed < car.speed + 6 && Math.abs(side) < width + 2) {
                    nearest = gap;
                    const goRight = o.lateral + width + 2.5, goLeft = o.lateral - width - 2.5;
                    const canRight = goRight <= right, canLeft = goLeft >= -left;
                    // 코너가 다가오면 안쪽을 노리고, 아니면 가까운 쪽으로 비킨다.
                    const preferRight = inside && !inCorner ? inside > 0 : side >= 0;
                    if (canRight && (preferRight || !canLeft)) wanted = goRight;
                    else if (canLeft) wanted = goLeft;
                }
                if (Math.abs(side) < width) {
                    // 앞차에 닿기 전에 속도를 맞출 수 있을 만큼만 낸다.
                    const room = gap - CAR_LENGTH - 2;
                    target = Math.min(target, room > 0 ? Math.sqrt(o.speed ** 2 + 2 * BRAKE * 0.7 * room) : o.speed * 0.95);
                }
            }
            // 옆 차가 비켜 주기 전에는 연석을 밟더라도 안으로 밀고 들어가지 않는다.
            const lo = Math.min(-left, Math.max(car.lateral, laneMax)), hi = Math.max(right, Math.min(car.lateral, laneMin));
            car.lane += (Math.max(lo, Math.min(hi, Math.max(laneMin, Math.min(laneMax, wanted)))) - car.lane) * Math.min(1, dt * (beside ? 6 : 2));
            // 멈춰 선 차 뒤에 갇히지 않도록 느릴 때도 조금은 옆으로 움직인다.
            const maxSide = Math.max(1.5, Math.min(9, car.speed * 0.12)) * dt;
            car.lateral += Math.max(-maxSide, Math.min(maxSide, car.lane - car.lateral));

            if (car.finishTime !== null) target = Math.min(target, 90);
            if (car.speed < target) car.speed = Math.min(target, car.speed + car.accel * grip * Math.pow(Math.max(0.02, 1 - car.speed / (top * 1.02)), 0.62) * dt);
            else {
                if (plan === 'mistake' && !car.lockup && car.speed > target + 8) {
                    car.lockup = 0.9;
                    this.events.push({ type: 'mistake', racer: car });
                }
                car.speed = Math.max(target, car.speed - BRAKE * dt);
            }
            if (car.lockup > 0) car.lockup = Math.max(0.001, car.lockup - dt);
            car.progress += car.speed * dt;
            car.tyres?.roll(car.speed * dt / this.line.length);

            if (car.finishTime === null && car.progress >= finishDistance) car.finishTime = raceTime;
        }
        this.separate(dt);
        for (const car of this.cars) this.place(car);
    }

    place(car) {
        if (car.pit) this.pitLane.pose(car.pit, car.pose);
        else this.line.sample(car.progress, car.lateral, car.pose);
    }

    wantsPit(car, finishDistance) {
        const lapsLeft = (finishDistance - car.progress) / this.line.length;
        // 마지막 바퀴를 앞두고는 완전히 닳았을 때만 들어간다.
        if (car.finishTime !== null || lapsLeft < 0.9 || car.tyres.wear < (lapsLeft < 1.5 ? 1.15 : car.patience)) return false;
        car.next = Tyres.suggest(lapsLeft);
        return true;
    }

    enterPits(car) {
        const d = this.line.wrap(car.progress) - PIT_ENTRY_S;
        car.pit = this.pitLane.start({ d, lateral: car.lateral - 3, speed: car.speed, box: car.box });
        car.pit.progress = car.progress - d;
        car.corner = car.plan = null;
        car.lockup = 0;
        this.events.push({ type: 'pit', racer: car });
    }

    drivePits(car, dt) {
        const { pit } = car, lane = this.pitLane;
        if (lane.step(dt, pit, [...this.cars.map(c => c.pit).filter(Boolean), ...this.pitGuests], { top: car.top * 0.75, accel: car.accel })) car.tyres.fit(car.next);
        car.speed = pit.speed;
        car.progress = pit.progress + lane.progress(pit.d);
        // 본선의 차들이 보기에는 오른쪽 멀리 있다가 합류할 때 다가온다.
        const left = lane.length - pit.d;
        car.lateral = left < 150 ? 4 + 26 * left / 150 : Math.min(30, 3 + pit.d * 0.15);
        if (left <= 0.5) { car.pit = null; car.lane = car.lateral = 4; }
    }

    /** 지금부터 약 40 앞까지 가장 좁은 곳의 [왼쪽, 오른쪽] 여유 */
    roomAhead(i) {
        let left = Infinity, right = Infinity;
        for (let k = 0; k < 4; k++) {
            const p = this.line.points[(i + k) % this.line.count];
            left = Math.min(left, p[3]);
            right = Math.min(right, p[4]);
        }
        return [left, right];
    }

    /** 코너에 다가갈 때 한 번만 작전을 정하고, 코너를 빠져나가면 푼다. */
    planCorner(car, s, raceTime, others) {
        if (car.corner) {
            const past = this.line.wrap(s - car.corner.start);
            if (past > car.corner.length && past < this.line.length / 2) { car.corner = car.plan = null; car.lockup = 0; }
            // 막으려는 쪽에 뒤차가 이미 들어와 있으면 비워 둔다.
            else if (car.plan === 'defend' && others.some(o => {
                const gap = this.gap(car.progress, o.progress);
                return o !== car && gap < 0 && gap > -16 && (o.lateral - car.lateral) * car.corner.side > 2;
            })) car.plan = null;
            return;
        }
        const corner = this.corners.find(c => this.line.wrap(c.start - s) < 25 + car.speed * 1.1);
        if (!corner || car.finishTime !== null) return;
        car.corner = corner;
        if (raceTime < 12) return; // 출발 직후 뭉쳐 있을 때는 얌전히
        let ahead = Infinity, behind = null, close = Infinity;
        for (const o of others) {
            if (o === car) continue;
            const gap = this.gap(car.progress, o.progress);
            if (gap > 0) ahead = Math.min(ahead, gap);
            else if (-gap < close) { close = -gap; behind = o; }
        }
        const pressed = close < 10 + car.speed * 0.45;
        if (Math.random() < car.errors * (pressed ? 1.8 : 1)) car.plan = 'mistake';
        else if (ahead < 12 + car.speed * 0.2 && Math.random() < car.attack) car.plan = 'dive';
        else if (pressed && Math.random() < car.defend) {
            car.plan = 'defend';
            this.events.push({ type: 'defend', racer: car, against: behind });
        }
    }

    /** AI끼리 겹치면 얕은 쪽으로 떼어 놓는다. */
    separate(dt) {
        for (let i = 1; i < this.cars.length; i++) {
            for (let j = 0; j < i; j++) {
                const a = this.cars[i], b = this.cars[j];
                if (a.pit || b.pit) continue;
                const gap = this.gap(a.progress, b.progress), side = a.lateral - b.lateral;
                const deepLong = HALF_LENGTH * 2 - Math.abs(gap), deepSide = a.halfWidth + b.halfWidth + 0.1 - Math.abs(side);
                if (deepLong <= 0 || deepSide <= 0) continue;
                if (deepSide < deepLong) {
                    const push = Math.min(deepSide, 12 * dt) / 2 * (side < 0 ? -1 : 1);
                    const rest = this.shift(a, push);
                    this.shift(b, -push - rest);
                } else {
                    const [rear, front] = gap > 0 ? [a, b] : [b, a];
                    rear.speed = Math.min(rear.speed, front.speed * 0.95);
                    rear.progress -= Math.min(deepLong, 6 * dt);
                }
            }
        }
    }

    /** 도로 안에서만 옆으로 민다. 밀지 못하고 남은 거리를 돌려준다. */
    shift(car, amount) {
        if (car.pit) return amount;
        const { 3: left, 4: right } = this.line.points[this.line.indexAt(this.line.wrap(car.progress))];
        const from = car.lateral;
        car.lateral = Math.max(Math.min(from, -left - 2), Math.min(Math.max(from, right + 2), from + amount));
        return amount - (car.lateral - from);
    }

    /**
     * 플레이어와 부딪힌 차를 처리한다. body: { x, z, heading, halfWidth, speed, vx, vz, trait }
     * move(dx, dz)는 플레이어를 실제로 민 뒤 성공 여부를 돌려준다(벽이면 false).
     * 결과: 플레이어의 새 속도와 충격 세기. 닿지 않았으면 null
     */
    contact(body, move) {
        let result = null;
        const { trait } = body;
        for (const car of this.cars) {
            const hit = overlap(body, { x: car.pose.x, z: car.pose.z, heading: car.pose.heading, halfWidth: car.halfWidth });
            if (!hit) continue;
            result ||= { speed: body.speed, strength: 0, nx: 0, nz: 0 };
            const fx = Math.sin(car.pose.heading), fz = Math.cos(car.pose.heading);
            const along = hit.nx * fx + hit.nz * fz, across = -hit.nx * fz + hit.nz * fx;
            const depth = Math.min(hit.depth + 0.02, 2.5);
            let mine = depth;
            if (Math.abs(along) > Math.abs(across)) {
                // 앞뒤로 닿음: 들이받은 쪽이 느려진다.
                if (along > 0) {
                    car.speed = Math.min(car.speed, Math.max(0, body.speed * 0.9));
                    car.progress -= depth;
                    mine = 0;
                } else {
                    if (result.speed > car.speed) {
                        result.strength = Math.max(result.strength, (result.speed - car.speed * 0.92) / 120);
                        if (trait.bump) car.speed += Math.min(12, (result.speed - car.speed) * 0.5); // 앞차를 앞으로 튕겨 낸다
                        result.speed = car.speed * (1 - 0.08 * trait.hold);
                    }
                }
            } else {
                // 옆으로 닿음: 상대는 조금만 밀리고 나머지는 내가 튕겨 나온다.
                const closing = Math.max(0, -(body.vx * hit.nx + body.vz * hit.nz));
                result.strength = Math.max(result.strength, Math.min(0.5, closing / 60));
                result.speed *= 1 - Math.min(0.02, closing / 1500) * trait.hold;
                car.speed *= 1 - 0.001 * (trait.shove - 1); // 힘에서 밀리면 휘청한다
                result.nx = hit.nx;
                result.nz = hit.nz;
                const theirs = Math.min(SHOVE * trait.shove, depth * (trait.shove > 1 ? 0.8 : 0.5));
                const moved = theirs - Math.abs(this.shift(car, -Math.sign(across) * theirs));
                mine -= moved * Math.abs(across); // 비스듬히 닿으면 옆으로 민 만큼 다 벌어지지는 않는다
            }
            if (mine > 0) {
                if (move(hit.nx * mine, hit.nz * mine)) { body.x += hit.nx * mine; body.z += hit.nz * mine; }
                else {
                    // 벽에 끼면 상대가 비켜나고, 상대도 더 갈 곳이 없으면 앞이나 뒤로 빠진다.
                    const rest = Math.abs(this.shift(car, -across * mine));
                    if (rest > 0.01) car.progress -= (along < 0 ? -1 : 1) * Math.min(rest, 0.6);
                }
            }
            this.place(car);
        }
        return result;
    }

    /** 트랙 위에서 a 기준 b까지의 거리(앞이면 양수). 바퀴 수가 달라도 실제 위치로 비교한다. */
    gap(a, b) {
        const d = this.line.wrap(b - a);
        return d > this.line.length / 2 ? d - this.line.length : d;
    }
}

/** { 이름: 확률 } 중 하나 */
function pick(odds) {
    let r = Math.random();
    for (const k in odds) if ((r -= odds[k]) < 0) return k;
    return Object.keys(odds)[0];
}

function shuffle(list) {
    const out = [...list];
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
}

/** AI가 한 대씩 혼자 달린 예선 기록: [{ name, time, sectors }]. splits: S1·S2가 끝나는 위치 */
export function simulateQualifying(line, level, splits) {
    const dt = 1 / 30, nobody = { progress: -1e6, lateral: 1e3, speed: 0, halfWidth: 0 };
    return AI_NAMES.map((name, i) => {
        const solo = new AIRacers(line, level), car = solo.cars[i], marks = [];
        solo.cars = [car];
        Object.assign(car, { progress: 0, lateral: 0, reaction: 0 });
        const cuts = [...splits, line.length];
        for (let t = dt; marks.length < 3; t += dt) {
            solo.step(dt, t, nobody, Infinity);
            const cut = cuts[marks.length];
            if (car.progress >= cut) marks.push(t - (car.progress - cut) / car.speed);
        }
        return { name, time: marks[2], sectors: [marks[0], marks[1] - marks[0], marks[2] - marks[1]] };
    });
}

/** 급한 코너들: { start, length, side } (side는 안쪽 방향, 오른쪽이 1) */
function findCorners(line) {
    const n = line.count, corners = [], a = {}, b = {};
    const bend = i => {
        line.sample(line.dist[i] - 18, 0, a);
        line.sample(line.dist[i] + 18, 0, b);
        const turn = b.heading - a.heading;
        return -Math.atan2(Math.sin(turn), Math.cos(turn)) / 36;
    };
    let current = null;
    for (let i = 0; i < n; i++) {
        const k = bend(i), side = Math.abs(k) > 1 / TIGHT_RADIUS ? Math.sign(k) : 0;
        if (!side) continue;
        if (current && side === current.side && line.dist[i] - current.end < 30) current.end = line.dist[i];
        else corners.push(current = { start: line.dist[i], end: line.dist[i], side });
    }
    return corners.map(c => ({ start: c.start, length: c.end - c.start + 12, side: c.side })).filter(c => c.length > 30);
}

/** 완주한 차는 완주 순서대로, 나머지는 진행 거리순 */
export function rankRacers(entries) {
    return [...entries].sort((a, b) => {
        if (a.finishTime !== null && b.finishTime !== null) return a.finishTime - b.finishTime;
        if (a.finishTime !== null) return -1;
        if (b.finishTime !== null) return 1;
        return b.progress - a.progress;
    });
}
