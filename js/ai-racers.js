// AI 상대 차량. 레이싱 라인을 따라가며 앞차를 피하거나 속도를 맞춘다.
import { HALF_LENGTH, halfWidthOf, overlap } from './car-contact.js';

const LEVELS = {
    easy: { top: 148, corner: 0.62, accel: 30 },
    normal: { top: 164, corner: 0.76, accel: 36 },
    hard: { top: 184, corner: 0.9, accel: 44 },
};
const BRAKE = 70;
const CAR_LENGTH = 8.5;
const SHOVE = 0.12;    // 옆에서 밀 때 상대가 한 스텝에 밀려나는 거리
const SIDE_ROOM = 0.7; // 나란히 달릴 때 남기는 틈
const AI_CARS = ['kysman', 'redBlack', 'white', 'green', 'kysman'];
export const AI_NAMES = ['VOLT', 'NOVA', 'BLAZE', 'ORION', 'PIXEL'];
export const GRID_GAP = 16;

export class AIRacers {
    constructor(line, level) {
        this.line = line;
        const base = LEVELS[level] || LEVELS.normal;
        this.cars = AI_NAMES.map((name, i) => {
            // 매 판 컨디션이 조금씩 달라 순위가 고정되지 않는다.
            const skill = 1 - i * 0.014 - Math.random() * 0.02;
            return {
                name,
                halfWidth: halfWidthOf(AI_CARS[i]),
                top: base.top * skill,
                accel: base.accel * (1 - i * 0.02),
                profile: line.speedProfile({ top: base.top * skill, corner: base.corner * skill, brake: BRAKE }),
                // 출발선 앞쪽에 지그재그로 서고, 플레이어는 맨 뒤에서 출발한다.
                progress: (AI_NAMES.length - i) * GRID_GAP,
                lateral: i % 2 ? -5 : 5,
                lane: 0,
                speed: 0,
                reaction: 0.15 + Math.random() * 0.35,
                finishTime: null,
                overtake: 0, // 남은 추월 모드(초)
                pose: {},
            };
        });
        for (const c of this.cars) line.sample(c.progress, c.lateral, c.pose);
    }

    /** player: { progress, lateral, speed, halfWidth } (속도는 단위/초) */
    step(dt, raceTime, player, finishDistance) {
        const others = [...this.cars, player];
        for (const car of this.cars) {
            if (raceTime < car.reaction) continue;
            const s = this.line.wrap(car.progress);
            const i = this.line.indexAt(s);
            let target = car.profile[i];
            const [, , , left, right] = this.line.points[i];
            // 추월 모드는 직선에서만 쓴다.
            const boosting = car.overtake > 0 && target >= car.top * 0.99;
            const top = car.top * (boosting ? 1.05 : 1);
            if (boosting) { target = top; car.overtake -= dt; }

            // 앞차 처리
            let wanted = 0, laneMin = -left, laneMax = right;
            for (const o of others) {
                if (o === car) continue;
                const gap = this.gap(car.progress, o.progress);
                const width = car.halfWidth + o.halfWidth;
                // 옆에 나란히 있는 차 쪽으로는 파고들지 않는다.
                if (Math.abs(gap) < CAR_LENGTH + 1 && Math.abs(car.lateral - o.lateral) > width * 0.6) {
                    if (car.lateral > o.lateral) laneMin = Math.max(laneMin, o.lateral + width + SIDE_ROOM);
                    else laneMax = Math.min(laneMax, o.lateral - width - SIDE_ROOM);
                }
                if (gap <= 0 || gap > 14 + car.speed * 0.5) continue;
                const side = car.lateral - o.lateral;
                if (o.speed < car.speed + 6 && Math.abs(side) < width + 2) {
                    const goRight = o.lateral + width + 2.5, goLeft = o.lateral - width - 2.5;
                    const canRight = goRight <= right, canLeft = goLeft >= -left;
                    if (canRight && (side >= 0 || !canLeft)) wanted = goRight;
                    else if (canLeft) wanted = goLeft;
                }
                if (Math.abs(side) < width && gap < CAR_LENGTH + 4 + car.speed * 0.08) target = Math.min(target, o.speed * 0.97);
            }
            car.lane += (Math.max(-left, Math.min(right, Math.max(laneMin, Math.min(laneMax, wanted)))) - car.lane) * Math.min(1, dt * 2);
            // 멈춰 선 차 뒤에 갇히지 않도록 느릴 때도 조금은 옆으로 움직인다.
            const maxSide = Math.max(1.5, Math.min(9, car.speed * 0.12)) * dt;
            car.lateral += Math.max(-maxSide, Math.min(maxSide, car.lane - car.lateral));

            if (car.finishTime !== null) target = Math.min(target, 90);
            if (car.speed < target) car.speed = Math.min(target, car.speed + car.accel * Math.pow(Math.max(0.02, 1 - car.speed / (top * 1.02)), 0.62) * dt);
            else car.speed = Math.max(target, car.speed - BRAKE * dt);
            car.progress += car.speed * dt;

            if (car.finishTime === null && car.progress >= finishDistance) car.finishTime = raceTime;
        }
        this.separate(dt);
        for (const car of this.cars) this.line.sample(car.progress, car.lateral, car.pose);
    }

    /** AI끼리 겹치면 얕은 쪽으로 떼어 놓는다. */
    separate(dt) {
        for (let i = 1; i < this.cars.length; i++) {
            for (let j = 0; j < i; j++) {
                const a = this.cars[i], b = this.cars[j];
                const gap = this.gap(a.progress, b.progress), side = a.lateral - b.lateral;
                const deepLong = HALF_LENGTH * 2 - Math.abs(gap), deepSide = a.halfWidth + b.halfWidth + 0.1 - Math.abs(side);
                if (deepLong <= 0 || deepSide <= 0) continue;
                if (deepSide < deepLong) {
                    const push = Math.min(deepSide, 6 * dt) / 2 * (side < 0 ? -1 : 1);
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
        const { 3: left, 4: right } = this.line.points[this.line.indexAt(this.line.wrap(car.progress))];
        const from = car.lateral;
        car.lateral = Math.max(Math.min(from, -left - 2), Math.min(Math.max(from, right + 2), from + amount));
        return amount - (car.lateral - from);
    }

    /**
     * 플레이어와 부딪힌 차를 처리한다. body: { x, z, heading, halfWidth, speed }
     * move(dx, dz)는 플레이어를 실제로 민 뒤 성공 여부를 돌려준다(벽이면 false).
     * 결과: 플레이어의 새 속도와 충격 세기. 닿지 않았으면 null
     */
    contact(body, move) {
        let result = null;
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
                        result.speed = car.speed * 0.92;
                    }
                }
            } else {
                // 옆으로 닿음: 상대는 조금만 밀리고 나머지는 내가 튕겨 나온다.
                const closing = Math.max(0, -(body.vx * hit.nx + body.vz * hit.nz));
                result.strength = Math.max(result.strength, Math.min(0.5, closing / 60));
                result.speed *= 1 - Math.min(0.02, closing / 1500);
                result.nx = hit.nx;
                result.nz = hit.nz;
                const theirs = Math.min(SHOVE, depth / 2);
                mine -= theirs - Math.abs(this.shift(car, -Math.sign(across) * theirs));
            }
            if (mine > 0) {
                if (move(hit.nx * mine, hit.nz * mine)) { body.x += hit.nx * mine; body.z += hit.nz * mine; }
                else this.shift(car, -across * mine); // 벽에 끼면 상대가 비켜난다
            }
            this.line.sample(car.progress, car.lateral, car.pose);
        }
        return result;
    }

    /** 트랙 위에서 a 기준 b까지의 거리(앞이면 양수). 바퀴 수가 달라도 실제 위치로 비교한다. */
    gap(a, b) {
        const d = this.line.wrap(b - a);
        return d > this.line.length / 2 ? d - this.line.length : d;
    }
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
