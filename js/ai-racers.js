// AI 상대 차량. 레이싱 라인을 따라가며 앞차를 피하거나 속도를 맞춘다.
const LEVELS = {
    easy: { top: 148, corner: 0.62, accel: 30 },
    normal: { top: 164, corner: 0.76, accel: 36 },
    hard: { top: 184, corner: 0.9, accel: 44 },
};
const BRAKE = 70;
const CAR_LENGTH = 8.5;
const CAR_WIDTH = 4.2;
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

    /**
     * player: { progress, lateral, speed } (속도는 단위/초). 추돌하면 { playerSpeed }를 돌려준다.
     */
    step(dt, raceTime, player, finishDistance) {
        let playerSpeed = null;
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
            let wanted = 0;
            for (const o of others) {
                if (o === car) continue;
                const gap = this.gap(car.progress, o.progress);
                if (gap <= 0 || gap > 14 + car.speed * 0.5) continue;
                const side = car.lateral - o.lateral;
                if (o.speed < car.speed + 6 && Math.abs(side) < CAR_WIDTH + 2.5) {
                    const goRight = o.lateral + CAR_WIDTH + 3, goLeft = o.lateral - CAR_WIDTH - 3;
                    const canRight = goRight <= right, canLeft = goLeft >= -left;
                    if (canRight && (side >= 0 || !canLeft)) wanted = goRight;
                    else if (canLeft) wanted = goLeft;
                }
                if (Math.abs(side) < CAR_WIDTH && gap < CAR_LENGTH + 4 + car.speed * 0.08) target = Math.min(target, o.speed * 0.97);
            }
            car.lane += (Math.max(-left, Math.min(right, wanted)) - car.lane) * Math.min(1, dt * 2);
            const maxSide = Math.min(9, car.speed * 0.12) * dt;
            car.lateral += Math.max(-maxSide, Math.min(maxSide, car.lane - car.lateral));

            if (car.finishTime !== null) target = Math.min(target, 90);
            if (car.speed < target) car.speed = Math.min(target, car.speed + car.accel * Math.pow(Math.max(0.02, 1 - car.speed / (top * 1.02)), 0.62) * dt);
            else car.speed = Math.max(target, car.speed - BRAKE * dt);
            car.progress += car.speed * dt;

            // 플레이어와 접촉: 뒤에서 들이받은 쪽이 느려진다.
            const gap = this.gap(car.progress, player.progress);
            const side = car.lateral - player.lateral;
            if (Math.abs(gap) < CAR_LENGTH && Math.abs(side) < CAR_WIDTH) {
                if (gap > 0) car.speed = Math.min(car.speed, Math.max(0, player.speed * 0.9));
                else if (player.speed > car.speed) playerSpeed = car.speed * 0.92;
                car.lateral += Math.sign(side || 1) * 4 * dt;
                car.lateral = Math.max(-left - 2, Math.min(right + 2, car.lateral));
            }

            if (car.finishTime === null && car.progress >= finishDistance) car.finishTime = raceTime;
            this.line.sample(car.progress, car.lateral, car.pose);
        }
        return { playerSpeed };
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
