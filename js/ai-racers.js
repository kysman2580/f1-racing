// AI 상대 차량. 레이싱 라인을 따라 달리면서 코너마다 한 번씩 작전을 정한다.
//   defend: 뒤차가 붙으면 코너 안쪽을 막는다 (코너가 조금 느려진다)
//   dive:   앞차 안쪽으로 늦게 브레이크를 밟고 들어간다
//   counter: 코너에서 안쪽을 내주면 바깥으로 크게 돌아 탈출에서 되받아친다
//   mistake: 브레이크가 너무 늦어 바깥으로 밀려난다. 뒤에서 압박하면 더 자주 나온다
import { HALF_LENGTH, halfWidthOf, overlap } from './car-contact.js';
import { balancePace } from './race-pace.js';
import { YELLOW_AFTER, YELLOW_BEFORE } from './stewards.js';
import { bareGrip, SOGGY, Tyres } from './tyres.js';

const LEVELS = {
    easy: { top: 157, corner: 0.70, accel: 33, errors: 1.6 },
    normal: { top: 179, corner: 0.87, accel: 42, errors: 1 },
    hard: { top: 188, corner: 0.93, accel: 46, errors: 0.5 },
};
const BRAKE = 70;
const CAR_LENGTH = 8.5;
const SHOVE = 0.12;    // 옆에서 밀 때 상대가 한 스텝에 밀려나는 거리
const CLIP = 0.45;     // 차 폭의 이만큼 넘게 비켜나 있으면 추돌이 아니라 스친 것으로 본다
const SIDE_GRIP = 34;  // 옆으로 움직이는 속도를 바꾸는 한계 (단위/초²)
const SIDE_ROOM = 0.7; // 나란히 달릴 때 남기는 틈
export const AI_CARS = ['kysman', 'redBlack', 'white', 'green', 'turbo', 'electric', 'tcrWhite', 'classic', 'redBlack'];
/** pace: 기본 실력, attack·defend: 코너마다 시도할 확률, errors: 코너마다 실수할 확률 */
const DRIVERS = {
    VOLT: { pace: 0.984, attack: 0.5, defend: 0.5, errors: 0.012 },   // 빠르고 고르다
    NOVA: { pace: 0.980, attack: 0.95, defend: 0.4, errors: 0.03 },   // 공격형
    BLAZE: { pace: 0.984, attack: 0.8, defend: 0.3, errors: 0.055 },  // 빠르지만 실수가 잦다
    ORION: { pace: 0.974, attack: 0.35, defend: 0.95, errors: 0.015 }, // 길을 잘 막는다
    PIXEL: { pace: 0.972, attack: 0.5, defend: 0.5, errors: 0.008 },  // 실수가 거의 없다
    // 여기부터는 성능이 넉넉한 기기에서만 나온다. 뒤쪽에서 서로 다투며 길을 채운다
    COMET: { pace: 0.968, attack: 0.9, defend: 0.5, errors: 0.04 },
    RIVET: { pace: 0.964, attack: 0.4, defend: 0.85, errors: 0.015 },
    KITE: { pace: 0.960, attack: 0.7, defend: 0.35, errors: 0.03 },
    DELTA: { pace: 0.956, attack: 0.5, defend: 0.6, errors: 0.02 },
};
export const AI_NAMES = Object.keys(DRIVERS);
/** 상대가 count대일 때의 출발 순서. AI는 무작위, 플레이어는 맨 뒤 */
export const openGrid = (count = 5) => [...shuffle(AI_NAMES.slice(0, count)), 'me'];
const BOXES = [0, 1, 3, 4, 5]; // 2번 정비 칸은 플레이어 자리. 여섯째 차부터는 같은 칸을 나눠 쓰고, 먼저 온 차 뒤에서 기다린다
const TIGHT_RADIUS = 210;  // 이보다 급하면 작전을 거는 코너로 본다
const DIVE_DELAY = 9;      // 늦게 브레이크를 밟는 거리
const MISTAKE_DELAY = 24;
const COUNTER_SECONDS = 2.2, COUNTER_GRIP = 1.22; // 되받아치는 동안과, 그동안의 가속
const LATE_SECONDS = 1.1, LATE_GRIP = 0.8;        // 늦게 브레이크를 밟고 들어간 차는 탈출이 느리다
const GRID_GAP = 16;
const STOP_COST = 0.5;     // 피트에 한 번 드는 시간. Tyres.loss와 같은 단위로, 스파와 해안에서 잰 값의 사이
const SPIN_SHARE = 0.16;   // 브레이크 실수 가운데 스핀으로 번지는 몫
const SPIN_TURN = 1.7, SPIN_REST = 2.6; // 한 바퀴 도는 시간과, 다시 출발하기까지 서 있는 시간(초)

export class AIRacers {
    /** grid: 출발 순서대로 적은 이름 목록. 플레이어는 'me'. 적힌 AI만 나온다 */
    /** pitLane을 주면 타이어가 닳고 피트에 들어간다. wet: 출발할 때 노면의 물기 0~1. 달리는 동안에는 this.wet을 바꾼다 */
    constructor(line, level, grid = openGrid(), pitLane = null, wet = 0) {
        this.wet = wet;
        this.sky = null; // 도중에 날씨가 바뀌는 레이스에서는 Forecast를 넣어 준다
        this.line = line;
        this.level = level;
        this.pitLane = pitLane;
        this.events = [];
        this.pitGuests = []; // 피트에서 자동으로 달리는 플레이어
        this.nearPits = [];  // 피트 길에 바짝 붙어 있는 본선의 차들
        this.corners = findCorners(line);
        const base = LEVELS[level] || LEVELS.normal;
        const mySlot = grid.indexOf('me');
        this.cars = AI_NAMES.filter(name => grid.includes(name)).map((name, i) => {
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
                lateral: line.gridLateral(ahead),
                lane: 0,
                speed: 0,
                reaction: 0.15 + Math.random() * 0.35,
                finishTime: null,
                tyres: pitLane && new Tyres(wet > SOGGY ? 'wet' : pick({ soft: 0.35, medium: 0.45, hard: 0.2 })),
                nerve: Math.random() * 0.2, // 날씨가 바뀔 때 이만큼 더 버틴다
                patience: 0.62 + Math.random() * 0.25, // 이만큼 닳으면 피트에 들어간다
                box: BOXES[i % BOXES.length],
                pit: null,
                effort: 1,   // 멀리 떨어졌을 때 서두르거나 여유를 부리는 몫 (race-pace.js)
                stops: 0,    // 피트에 들른 횟수
                chased: null, // 코너에 들어설 때 바로 뒤에 있던 차
                counter: 0,  // 되받아치는 남은 시간(초)
                late: 0,     // 늦은 브레이크 탓에 탈출이 느린 남은 시간(초)
                overtake: 0, // 남은 추월 모드(초)
                nudged: 0,   // 플레이어가 뒤에서 받은 뒤 남은 시간(초). 같은 충돌을 여러 번 세지 않는다
                pose: {},
                spin: null,  // 스핀 중이면 { time, dir, out }
                yaw: 0,      // 스핀으로 돌아간 각도
                dodging: null, // 비켜 가고 있는 앞차
                aim: 0,      // 비켜 가려고 정한 자리
                doubt: 0,    // 다른 자리가 나아 보인 지 지난 시간(초)
                side: 0,     // 옆으로 움직이는 속도
                view: null,  // 화면에 보일 자세(관성이 있는 값)
            };
        });
        for (const c of this.cars) this.place(c);
    }

    /** player: { progress, lateral, speed, halfWidth } (속도는 단위/초). x, z를 주면 피트 길에서도 플레이어를 피한다 */
    step(dt, raceTime, player, finishDistance) {
        this.events = [];
        if (!(dt > 0)) return; // 화면이 같은 시각에 두 번 불리면 0으로 나누게 된다. 그러면 차가 사라지고, 차를 따라가던 카메라에는 하늘만 남는다
        const others = [...this.cars, player];
        if (player.me) balancePace(this.cars, player, this.level, dt);
        this.nearPits = this.cars.some(c => c.pit) ? this.watchPits(player) : [];
        for (const car of this.cars) {
            if (car.nudged > 0) car.nudged -= dt;
            if (car.counter > 0) car.counter -= dt;
            if (car.late > 0) car.late -= dt;
            if (car.chased?.me) car.chased = player; // 플레이어 정보는 스텝마다 새로 온다. 코너에 들어설 때의 것을 계속 보면 앞질린 줄 모른다
            if (car.tyres) car.tyres.wet = this.wet;
            if (raceTime < car.reaction) continue;
            if (car.pit) { this.drivePits(car, dt); continue; }
            const s = this.line.wrap(car.progress);
            if (car.tyres && s >= this.pitLane.entry && s < this.pitLane.entry + 20 && this.wantsPit(car, finishDistance)) { this.enterPits(car); continue; }
            if (car.spin) { this.spinning(car, s, dt, others); continue; }
            const yellow = this.underYellow(s);
            const i = this.line.indexAt(s);
            const grip = car.tyres ? car.tyres.grip : bareGrip(this.wet);
            const [left, right] = this.roomAhead(i);
            this.planCorner(car, s, raceTime, others);
            const { corner, plan } = car, inside = corner ? corner.side : 0;
            const inCorner = !!corner && this.line.wrap(s - corner.start) < corner.length;
            // 늦게 브레이크를 밟는 것은 조금 뒤 지점의 목표 속도를 쓰는 것과 같다.
            const delay = plan === 'mistake' ? MISTAKE_DELAY : plan === 'dive' ? DIVE_DELAY : 0;
            let target = car.profile[delay ? this.line.indexAt(this.line.wrap(s - delay)) : i];
            if (inCorner && plan === 'mistake') target *= 0.8;
            else if (inCorner && plan === 'defend') target *= 0.97;
            if (target < car.top * 0.99) target *= grip * car.effort;
            if (yellow) target = Math.min(target * 0.86, car.top * 0.8);
            // 추월 모드는 직선에서만 쓴다.
            const straight = !yellow && target >= car.top * 0.99, boosting = straight && car.overtake > 0;
            const towed = straight && others.some(o => { const gap = this.gap(car.progress, o.progress); return gap > 6 && gap < 48 && Math.abs(o.lateral - car.lateral) < 4; });
            const top = car.top * (1 + (boosting ? 0.05 : 0) + (towed ? 0.04 : 0)) * (1 + (car.effort - 1) * 0.7);
            if (straight) target = top;
            if (boosting) car.overtake -= dt;

            // 앞차 처리
            let wanted = 0, laneMin = -left, laneMax = right, nearest = Infinity, beside = false, dodging = null;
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
                if (plan !== 'mistake' && (!yellow || o.spin) && o.speed < car.speed + 6) {
                    // 비켜 가려고 정한 자리를 지킨다. 앞차가 조금 흔들리거나 거리가 벌어질 때마다 다시 정하면 좌우로 흔들린다
                    const keep = Math.max(-left, Math.min(right, car.aim)), spare = Math.abs(keep - o.lateral) - width, settled = car.dodging === o && spare > 0.9 && spare < 6 && Math.sign(keep - o.lateral) === Math.sign(side);
                    if (gap < nearest && Math.abs(side) < width + 2) {
                        nearest = gap; dodging = o;
                        const goRight = o.lateral + width + 2.5, goLeft = o.lateral - width - 2.5;
                        const canRight = goRight <= right, canLeft = goLeft >= -left;
                        // 코너가 다가오면 안쪽을 노리고, 아니면 가까운 쪽으로 비킨다.
                        const preferRight = inside && !inCorner ? inside > 0 : side >= 0;
                        if (settled) wanted = keep;
                        else if (canRight && (preferRight || !canLeft)) wanted = goRight;
                        else if (canLeft) wanted = goLeft;
                    } else if (settled && nearest === Infinity) { wanted = keep; dodging = o; } // 이미 비켜선 차보다 지금 막고 있는 차가 먼저다
                }
                if (Math.abs(side) < width) {
                    // 앞차에 닿기 전에 속도를 맞출 수 있을 만큼만 낸다.
                    const room = gap - CAR_LENGTH - 2;
                    target = Math.min(target, room > 0 ? Math.sqrt(o.speed ** 2 + 2 * BRAKE * 0.7 * room) : o.speed * 0.95);
                }
            }
            // 앞이 막히지 않았으면, 다른 자리가 잠깐이 아니라 계속 나을 때만 옮긴다
            if (Math.abs(wanted - car.aim) < (dodging ? 0.9 : 0.2)) { wanted = car.aim; car.doubt = 0; }
            else if (nearest > 25 && (car.doubt += dt) < 0.3) { wanted = car.aim; dodging = car.dodging; }
            else car.doubt = 0;
            car.dodging = dodging; car.aim = wanted;
            // 옆 차가 비켜 주기 전에는 연석을 밟더라도 안으로 밀고 들어가지 않는다.
            const lo = Math.min(-left, Math.max(car.lateral, laneMax)), hi = Math.max(right, Math.min(car.lateral, laneMin));
            car.lane += (Math.max(lo, Math.min(hi, Math.max(laneMin, Math.min(laneMax, wanted)))) - car.lane) * Math.min(1, dt * (beside ? 6 : 2));
            // 멈춰 선 차 뒤에 갇히지 않도록 느릴 때도 조금은 옆으로 움직인다.
            const maxSide = Math.max(1.5, Math.min(9, car.speed * 0.12)) * dt;
            // 옆으로 움직이는 데도 관성이 있어, 속도를 조금씩만 바꾼다. 끝에 가까우면 미리 늦춘다.
            const away = car.lane - car.lateral, limit = maxSide / dt;
            const goal = Math.sign(away) * Math.min(limit, Math.sqrt(2 * SIDE_GRIP * 0.6 * Math.abs(away)), Math.abs(away) * 5);
            car.side += Math.max(-SIDE_GRIP * dt, Math.min(SIDE_GRIP * dt, goal - car.side));
            car.lateral += car.side * dt;

            if (car.finishTime !== null) target = Math.min(target, 90);
            if (car.speed < target) car.speed = Math.min(target, car.speed + car.accel * grip * (car.counter > 0 ? COUNTER_GRIP : car.late > 0 ? LATE_GRIP : 1) * Math.pow(Math.max(0.02, 1 - car.speed / (top * 1.02)), 0.62) * dt);
            else {
                if (plan === 'mistake' && !car.lockup && car.speed > target + 8) {
                    car.lockup = 0.9;
                    if (raceTime > 20 && !this.cars.some(c => c.spin) && Math.random() < SPIN_SHARE) this.startSpin(car);
                    this.events.push({ type: car.spin ? 'spin' : 'mistake', racer: car });
                }
                car.speed = Math.max(target, car.speed - BRAKE * dt);
            }
            if (car.lockup > 0) car.lockup = Math.max(0.001, car.lockup - dt);
            car.progress += car.speed * dt;
            car.tyres?.roll(car.speed * dt / this.line.length);

            if (car.finishTime === null && car.progress >= finishDistance) car.finishTime = raceTime;
        }
        this.separate(dt);
        for (const car of this.cars) this.place(car, dt);
    }

    /**
     * 화면에 놓을 자세. 계산 위치를 그대로 쓰면 미세한 보정까지 보여 떨리므로 짧은 관성을 둔다.
     * dt가 0이면(접촉으로 밀린 직후) 관성은 그대로 두고 위치만 다시 잡는다.
     */
    place(car, dt = 0) {
        const { pose } = car;
        let v = car.view;
        if (car.pit) {
            this.pitLane.pose(car.pit, pose);
            car.view = { lat: car.lateral, latSpeed: 0, heading: pose.heading, slope: pose.slope, turn: 0, speed: car.speed, roll: 0, pitch: 0 };
            pose.roll = pose.pitch = pose.steer = 0;
            return;
        }
        this.line.sample(car.progress, v ? v.lat : car.lateral, pose);
        if (!v || Math.abs(angle(pose.heading - v.heading)) > 0.6) {
            v = car.view = { lat: car.lateral, latSpeed: 0, heading: pose.heading, slope: pose.slope, turn: 0, speed: car.speed, roll: 0, pitch: 0 };
            this.line.sample(car.progress, v.lat, pose);
        } else if (dt > 0) {
            // 옆 위치: 임계 감쇠 스프링이라 넘치지 않고 따라붙는다.
            const w = 14, pull = (car.lateral - v.lat) * w * w - v.latSpeed * 2 * w;
            v.latSpeed += pull * dt;
            v.lat += v.latSpeed * dt;
            // 방향: 경로의 꺾인 마디를 부드럽게 잇고, 차선을 바꾸는 쪽으로 앞머리를 돌린다.
            const facing = pose.heading - Math.atan2(v.latSpeed, Math.max(25, car.speed)) * 0.9;
            const h = 16, turnPull = angle(facing - v.heading) * h * h - v.turn * 2 * h;
            v.turn += turnPull * dt;
            v.heading = angle(v.heading + v.turn * dt);
            const ease = Math.min(1, dt * 9);
            v.slope += (pose.slope - v.slope) * ease;
            const push = (car.speed - v.speed) / dt;
            v.speed = car.speed;
            v.pitch += (Math.max(-0.014, Math.min(0.03, -push * 0.0005)) - v.pitch) * Math.min(1, dt * 6);
            v.roll += (Math.max(-0.045, Math.min(0.045, v.turn * car.speed * 0.0006)) - v.roll) * Math.min(1, dt * 6);
            this.line.sample(car.progress, v.lat, pose);
        }
        pose.heading = v.heading + car.yaw;
        pose.slope = v.slope * Math.cos(car.yaw);
        pose.roll = v.roll;
        pose.pitch = v.pitch;
        pose.steer = Math.max(-1, Math.min(1, -v.turn * 1.1)); // 앞바퀴가 꺾인 정도
    }

    /** 황색기 구간: 스핀한 차의 조금 앞에서부터 */
    underYellow(s) {
        return this.cars.some(c => { if (!c.spin) return false; const d = this.line.wrap(this.line.wrap(c.progress) - s); return d < YELLOW_BEFORE || d > this.line.length - YELLOW_AFTER; });
    }

    /** 황색기를 부른 차들 */
    get incidents() { return this.cars.filter(c => c.spin).map(c => ({ racer: c, at: this.line.wrap(c.progress) })); }

    startSpin(car) {
        const out = car.corner ? -car.corner.side : Math.sign(car.lateral) || 1;
        car.spin = { time: 0, out, dir: out };
        car.lockup = SPIN_TURN;
    }

    /** 한 바퀴 돌며 코너 바깥 가장자리에 섰다가, 뒤가 비면 다시 달린다 */
    spinning(car, s, dt, others) {
        const { spin } = car, t = spin.time += dt, [left, right] = this.roomAhead(this.line.indexAt(s));
        car.lockup = Math.max(0, SPIN_TURN - t);
        const k = Math.min(1, t / SPIN_TURN);
        car.yaw = spin.dir * Math.PI * 2 * (1 - (1 - k) ** 2.2);
        const edge = spin.out > 0 ? right - 0.5 : -(left - 0.5);
        car.speed = Math.max(0, car.speed - BRAKE * 0.75 * dt);
        const drift = Math.max(-1, Math.min(1, edge - car.lateral)) * Math.min(9, car.speed * 0.16) * dt;
        car.lateral += drift;
        car.lane = car.lateral; car.side = 0;
        car.progress += car.speed * dt;
        if (k < 1 || t < SPIN_TURN + SPIN_REST || car.speed > 0.5) return;
        // 달려오는 차가 있으면 보내고 나간다. 끝없이 기다리지는 않는다
        const coming = others.some(o => { const gap = this.gap(car.progress, o.progress); return o !== car && !o.pit && o.speed > 15 && gap < 4 && gap > -150; });
        if (coming && t < 14) return;
        car.spin = null; car.yaw = 0; car.lockup = 0;
        car.corner = car.plan = null;
    }

    wantsPit(car, finishDistance) {
        const lapsLeft = (finishDistance - car.progress) / this.line.length;
        // 마지막 바퀴를 앞두고는 완전히 닳았을 때만 들어간다.
        if (car.finishTime !== null || lapsLeft < 0.9) return false;
        // 날씨가 바뀌는 중이거나 타이어가 노면에 안 맞으면, 닳은 정도가 아니라 남은 랩에서 피트에 드는 시간보다 더 버는지로 정한다
        const roadAt = this.sky ? n => this.sky.ahead(n) : () => this.wet;
        const turning = !!this.sky?.changing || car.tyres.misfit > 0, next = turning ? Tyres.forChange(lapsLeft, roadAt) : Tyres.suggest(lapsLeft, this.wet);
        if (turning ? car.tyres.loss(lapsLeft, roadAt) - new Tyres(next).loss(lapsLeft, roadAt) < STOP_COST + car.nerve : car.tyres.wear < (lapsLeft < 1.5 ? 1.15 : car.patience)) return false;
        car.next = next;
        return true;
    }

    enterPits(car) {
        const d = this.line.wrap(car.progress) - this.pitLane.entry;
        car.pit = this.pitLane.start({ d, lateral: car.lateral - 3, speed: car.speed, box: car.box });
        car.pit.progress = car.progress - d;
        car.stops++; car.chased = null;
        car.corner = car.plan = null;
        car.lockup = 0;
        this.events.push({ type: 'pit', racer: car });
    }

    /** 피트에서 드나드는 차들이 살펴야 할 본선의 차와, 손으로 피트 길을 달리는 플레이어 */
    watchPits(player) {
        const lane = this.pitLane, exit = this.line.wrap(lane.plan.exit), all = this.cars.filter(c => !c.pit).map(c => [c.pose, c]);
        if (!player.pit && player.x !== undefined) all.push([player, player]);
        return all.map(([at, c]) => lane.guest(at, c.speed, this.line.wrap(exit - c.progress), c === player)).filter(Boolean);
    }

    drivePits(car, dt) {
        const { pit } = car, lane = this.pitLane;
        if (lane.step(dt, pit, [...this.cars.map(c => c.pit).filter(Boolean), ...this.pitGuests, ...this.nearPits], { top: car.top * 0.75, accel: car.accel })) car.tyres.fit(car.next);
        car.speed = pit.speed;
        car.progress = pit.progress + lane.progress(pit.d);
        car.lateral = Math.min(30, lane.away(pit.d) + pit.lateral);
        if (lane.length - pit.d <= 0.5) { car.pit = null; car.lane = car.lateral = 4 + pit.lateral; car.side = 0; }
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
            // 안쪽으로 들어온 차가 앞으로 나갔으면, 그 차가 바깥으로 밀리는 사이 빨리 가속한다
            if (car.chased && past < car.corner.length + 40 && car.counter <= 0 && car.plan !== 'mistake' && !car.chased.pit) {
                const lost = this.gap(car.progress, car.chased.progress);
                if (lost > 1 && lost < 22) { car.counter = COUNTER_SECONDS; this.events.push({ type: 'counter', racer: car, against: car.chased }); car.chased = null; }
            }
            if (past > car.corner.length && past < this.line.length / 2) {
                if (car.plan === 'dive') car.late = LATE_SECONDS;
                car.corner = car.plan = car.chased = null;
                car.lockup = 0;
            }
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
        car.chased = pressed ? behind : null;
        if (Math.random() < car.errors * (pressed ? 1.8 : 1) * (1 + 0.6 * this.wet)) car.plan = 'mistake';
        else if (!this.underYellow(s) && ahead < 12 + car.speed * 0.2 && Math.random() < car.attack) car.plan = 'dive';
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
                if (a.pit && b.pit) continue;
                const gap = this.gap(a.progress, b.progress), side = a.lateral - b.lateral;
                const deepLong = HALF_LENGTH * 2 - Math.abs(gap), deepSide = a.halfWidth + b.halfWidth + 0.1 - Math.abs(side);
                if (deepLong <= 0 || deepSide <= 0) continue;
                if (deepSide < deepLong || a.pit || b.pit) { // 피트에 드나드는 차는 제 길을 가고, 본선의 차가 비켜난다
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
    shift(car, amount, seen = false) {
        if (car.pit) return amount;
        const { 3: left, 4: right } = this.line.points[this.line.indexAt(this.line.wrap(car.progress))];
        const from = car.lateral;
        car.lateral = Math.max(Math.min(from, -left - 2), Math.min(Math.max(from, right + 2), from + amount));
        if (seen && car.view) car.view.lat += car.lateral - from; // 플레이어와 닿았을 때는 보이는 위치도 바로 밀린다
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
                } else if (result.speed > car.speed) {
                    const excess = result.speed - car.speed, first = car.nudged <= 0;
                    car.nudged = 0.3;
                    // 상대 기준 옆으로 비켜난 거리. 뒷모서리에만 걸렸으면 추돌이 아니라 스치고 지나간다.
                    const aside = (body.z - car.pose.z) * fx - (body.x - car.pose.x) * fz;
                    if (Math.abs(aside) > (body.halfWidth + car.halfWidth) * CLIP) {
                        if (first) result.strength = Math.max(result.strength, Math.min(0.3, excess / 240));
                        result.speed -= excess * 0.04 * trait.hold;
                        const out = Math.sign(aside) * 0.3;
                        if (move(-fz * out, fx * out)) { body.x -= fz * out; body.z += fx * out; }
                        else this.shift(car, -out, true);
                        mine = 0;
                    } else {
                        if (first) result.strength = Math.max(result.strength, (excess + car.speed * 0.08) / 120);
                        if (trait.bump) {
                            car.speed += Math.min(12, excess * 0.5); // 앞차를 앞으로 튕겨 낸다
                            result.speed = car.speed * (1 - 0.08 * trait.hold);
                        } else {
                            // 앞차를 조금 밀어 주고, 내 속도는 뚝 끊기지 않고 앞차에 맞춰 빠르게 줄어든다.
                            if (first) car.speed += Math.min(8, excess * 0.25);
                            result.speed = Math.max(car.speed * 0.98, result.speed - Math.max(1, excess * 0.18));
                        }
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
                const moved = theirs - Math.abs(this.shift(car, -Math.sign(across) * theirs, true));
                mine -= moved * Math.abs(across); // 비스듬히 닿으면 옆으로 민 만큼 다 벌어지지는 않는다
            }
            if (mine > 0) {
                if (move(hit.nx * mine, hit.nz * mine)) { body.x += hit.nx * mine; body.z += hit.nz * mine; }
                else {
                    // 벽에 끼면 상대가 비켜나고, 상대도 더 갈 곳이 없으면 앞이나 뒤로 빠진다.
                    const rest = Math.abs(this.shift(car, -across * mine, true));
                    if (rest > 0.01) car.progress -= (along < 0 ? -1 : 1) * Math.min(rest, 0.6);
                }
            }
            if (car.pit?.stage === 'in' || car.pit?.stage === 'out') car.pit.speed = Math.min(car.pit.speed, car.speed); // 피트에서는 pit의 속도로 달린다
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

const angle = a => Math.atan2(Math.sin(a), Math.cos(a));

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
export function simulateQualifying(line, level, splits, count = 5, wet = 0) {
    const dt = 1 / 30, nobody = { progress: -1e6, lateral: 1e3, speed: 0, halfWidth: 0 };
    return AI_NAMES.slice(0, count).map((name, i) => {
        const solo = new AIRacers(line, level, openGrid(count), null, wet), car = solo.cars[i], marks = [];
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
