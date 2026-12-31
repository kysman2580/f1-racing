// 휴대폰의 조향 계산. 화면과 떼어 두어 node에서 시험한다. 값은 모두 왼쪽 -1 ~ 오른쪽 1.

const DEAD = 0.06;
const REACH = { low: 86, normal: 66, high: 50 };   // 끝까지 꺾는 데 미는 거리(px)
const LEAN = { low: 32, normal: 24, high: 17 };    // 끝까지 꺾는 데 기울이는 각도
const LEVEL = 2;                                   // 이만큼(도)은 똑바로 든 것으로 본다
const EDGE = 6, LEAST = 30;                        // 화면 가장자리에서 띄우는 틈, 가장자리에 붙어 눌러도 남기는 거리(px)
const clamp = (v, limit = 1) => Math.max(-limit, Math.min(limit, v));

/** 가운데 근처는 완만하게 해서 직선에서 미세하게 맞추기 쉽게 한다 */
const ease = v => Math.sign(v) * Math.max(0, (Math.abs(v) - DEAD) / (1 - DEAD)) ** 1.35;

/** 밀기: 처음 닿은 곳이 가운데다. 끝을 넘겨 밀면 가운데가 손가락을 따라와, 되돌리는 순간 바로 풀린다 */
export class Slide {
    start(x, left, sensitivity = 'normal') {
        this.reach = REACH[sensitivity];
        this.left = Math.min(this.reach, Math.max(LEAST, x - left - EDGE)); // 왼쪽 끝을 눌러도 남은 자리로 다 꺾을 수 있다
        this.origin = x;
        return this.move(x);
    }
    /** 손잡이의 자리(knob)와 꺾는 세기(steer) */
    move(x) {
        this.origin = Math.min(x + this.left, Math.max(x - this.reach, this.origin));
        const far = x - this.origin;
        this.knob = clamp(far / (far < 0 ? this.left : this.reach));
        return this.steer = ease(this.knob);
    }
}

/** 기울이기: 화면을 핸들처럼 돌린 각도(도). beta, gamma는 deviceorientation의 값, turned는 화면이 돌아간 각도 */
export function leanOf(beta, gamma, turned) {
    const r = Math.PI / 180, b = beta * r, g = gamma * r, t = turned * r;
    const up = [-Math.cos(b) * Math.sin(g), Math.sin(b)]; // 기기에서 본 하늘 쪽
    return -Math.asin(clamp(up[0] * Math.cos(t) - up[1] * Math.sin(t))) / r;
}
export const tilt = (lean, sensitivity = 'normal') => ease(clamp(Math.sign(lean) * Math.max(0, Math.abs(lean) - LEVEL) / (LEAN[sensitivity] - LEVEL)) * (1 - DEAD) + Math.sign(lean) * (Math.abs(lean) > LEVEL ? DEAD : 0));

/**
 * 조향 도움: 손을 놓거나 살짝만 꺾고 있으면 차를 길과 나란히 세워 준다. 가운데로 끌어당기지는 않는다.
 * 핸들의 일부만 쓰므로 코너는 직접 돌아야 한다. off: 차가 길에서 오른쪽으로 벗어나 향한 각도(라디안)
 */
const HELP = 0.28, GAIN = 3, HANDS_OFF = 0.5;
export function straighten(steer, off) {
    const angle = Math.atan2(Math.sin(off), Math.cos(off));
    if (Math.abs(angle) > 1) return steer; // 돌아 버렸을 때는 맡긴다
    return clamp(steer - clamp(angle * GAIN, HELP) * Math.max(0, 1 - Math.abs(steer) / HANDS_OFF));
}

/**
 * 방향키: 톡 누르면 살짝, 누르고 있으면 점점 많이 꺾는다. held: 누르고 있은 시간(초)
 * 도움을 켜면 길에 견주어 누른 쪽으로 ASIDE만큼 향할 때까지만 꺾는다. 코너에서 너무 돌거나 직선에서 벽으로 꺾이지 않는다.
 */
const TAP = 0.3, FULL = 0.4, ASIDE = 0.1, FIRM = 9;
export function press(side, held, off, help) {
    const strength = TAP + (1 - TAP) * Math.min(1, held / FULL);
    const past = Math.atan2(Math.sin(off), Math.cos(off)) * side; // 누른 쪽으로 이미 더 향한 각도
    if (!help || Math.abs(past) > 1) return side * strength;
    return side * Math.max(0, Math.min(strength, (ASIDE - past) * FIRM));
}

/**
 * 끌기: 차가 레이싱 라인을 따라 스스로 돌고, 손가락으로 끈 만큼만 옆으로 옮긴다. 놓으면 천천히 라인으로 돌아온다.
 * aim: 라인에서 오른쪽으로 떨어져 달릴 거리. left, right: 라인에서 길의 양 끝까지
 */
const PULL = { low: 0.11, normal: 0.16, high: 0.23 }; // 1px을 끌면 옮겨 가는 거리
const VERGE = 2.6, HOME = 5, LINGER = 0.5;            // 길 끝에서 띄우는 거리, 라인으로 돌아오는 빠르기(초당), 놓은 뒤 머무는 시간(초)
export class Drag {
    constructor() { this.reset(); }
    reset() { this.aim = this.pulled = this.idle = 0; this.held = false; this.fresh = true; }
    start(x) { this.x = x; this.pulled = 0; this.held = this.fresh = true; }
    move(x, sensitivity = 'normal') { this.pulled += (x - this.x) * PULL[sensitivity]; this.x = x; }
    end() { this.held = false; this.idle = 0; }
    /** lateral: 지금 차가 있는 곳. 끝을 넘겨 끈 것은 버려서, 되돌리는 순간 바로 움직인다 */
    step(dt, lateral, left, right) {
        const low = Math.min(0, VERGE - left), high = Math.max(0, right - VERGE);
        if (this.fresh) { this.aim = lateral; this.fresh = false; }
        this.leftward = this.held && this.pulled < -0.2;
        if (this.held) { this.aim += this.pulled; this.pulled = 0; }
        else if ((this.idle += dt) > LINGER) this.aim -= Math.sign(this.aim) * Math.min(Math.abs(this.aim), HOME * dt);
        this.atRight = this.aim > high - 1;
        return this.aim = Math.max(low, Math.min(high, this.aim));
    }
}
/** 앞의 한 점을 향해 꺾는다. off: 그 점이 차의 방향에서 벗어난 각도(라디안, 왼쪽이 +) */
export const ahead = speed => 10 + speed * 0.24;
export const follow = off => clamp(-Math.atan2(Math.sin(off), Math.cos(off)) * 7);

/** 제동 도움: 코너에 맞는 속도(limit)보다 빠르면 먼저 가속을 놓고, 더 빠르면 밟는다. 밟기 시작하면 다 줄일 때까지 밟는다 */
export const slowing = (speed, limit, braking) => ({ lift: speed > limit + 1, brake: speed > limit + (braking ? 1 : 4) });
