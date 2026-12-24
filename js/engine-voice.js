// 엔진 한 대의 소리를 표본 하나하나 계산한다 (V6 터보 하이브리드).
// 실린더가 터질 때마다 압력파를 하나 만들고, 배기관을 지나며 울리게 한다. 오디오 스레드에서 돈다.
const FIRING = [0, 90, 240, 330, 480, 570].map(a => a / 720); // 90도 V6: 90도와 150도가 번갈아 온다
const CYLINDER = [1, 0.86, 0.97, 0.9, 1.04, 0.83];            // 실린더마다 조금씩 다른 세기
const GEARS = [0.30, 0.52, 0.68, 1.00, 1.42, 1.90, 2.50, 3.6];
const IDLE = 4200;

/** 기어 한계까지의 비율(0~1) → 분당 회전수 */
export const revs = ratio => 3500 + 10000 * ratio;

/** 상대 차처럼 기어를 모를 때, 속도(100km/h 단위)로 짐작한 비율. 가속 중 변속 시점은 플레이어와 같다. */
export function gearFor(speed, last = 1) {
    let gear = last;
    while (gear < 8 && speed > GEARS[gear - 1] * 0.8) gear++;
    while (gear > 1 && speed < GEARS[gear - 2] * 0.68) gear--;
    return gear;
}
export const gearRatio = (speed, gear) => Math.min(1, speed / (GEARS[gear - 1] || 0.25));

/** 관 끝에서 뒤집혀 돌아오는 압력파. 회전수가 변해도 울림의 높이는 그대로라 금속관처럼 들린다. */
class Pipe {
    constructor(rate, seconds, feedback, damping) {
        this.line = new Float32Array(Math.max(2, Math.round(rate * seconds)));
        this.at = 0; this.low = 0; this.feedback = feedback; this.damping = damping;
    }
    run(x) {
        const back = this.line[this.at];
        this.low += (back - this.low) * this.damping;
        const y = x - this.low * this.feedback;
        this.line[this.at] = y;
        if (++this.at === this.line.length) this.at = 0;
        return y;
    }
}

export class EngineVoice {
    constructor(rate, seed = 1) {
        this.rate = rate;
        this.seed = (seed * 7919 + 17) >>> 0;
        this.phase = 0; this.next = 0;
        this.rpm = IDLE; this.load = 0; this.spool = 0; this.boost = 0;
        this.gear = 1; this.cut = 0; this.blip = 0; this.overrun = 0; this.pops = 0; this.hiss = 0;
        this.fast = 0; this.slow = 0; this.air = 0;   // 압력파의 앞뒤 경사와 가스 소음
        this.pipes = [new Pipe(rate, 0.00115, 0.55, 0.62), new Pipe(rate, 0.0029, 0.42, 0.4), new Pipe(rate, 0.0071, 0.24, 0.25)];
        this.dc = 0; this.tone = 0; this.tone2 = 0; this.intake = 0; this.breath = 0;
        this.turbo = 0; this.mesh = 0; this.motor = 0; this.wander = 0; this.hunt = 0; this.rev = 0;
    }

    noise() {
        this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
        return this.seed / 2147483648 - 1;
    }

    /** p: { ratio, throttle, speed, gear, boost, inside, pitch, launch } */
    render(out, p) {
        const { rate } = this, n = out.length, dt = n / rate;
        const gear = Math.round(p.gear);
        if (gear !== this.gear) {
            if (gear > this.gear) { this.cut = 0.038; this.hiss = Math.max(this.hiss, 0.35 * this.spool); }
            else { this.blip = 0.11; this.pops += this.rpm > 7500 ? 1 + Math.floor(Math.abs(this.noise()) * 2.5) : 0; }
            this.gear = gear;
        }
        // 회전수: 바퀴와 물려 있지만 출발할 때는 클러치가 미끄러지고, 내릴 때는 회전을 맞추느라 튄다
        const slipping = gear <= 1 && p.speed < 0.3 ? p.throttle * (0.62 - p.speed) : 0;
        this.hunt += (this.noise() * 9 - this.hunt) * (1 - Math.exp(-dt / 0.16));
        let target = Math.max(IDLE + this.hunt * 850, revs(Math.max(p.ratio, slipping)));
        // 출발 신호를 기다릴 때: 회전을 올려 놓고 가속 페달을 불규칙하게 톡톡 밟는다
        const waiting = p.launch > 0.5 && p.speed < 0.02;
        if (waiting) {
            this.rev -= dt;
            if (this.rev < -0.12) this.rev = 0.08 + 0.45 * this.noise() ** 2;
            target = this.rev > 0 ? 10600 + this.hunt * 500 : 8300;
        }
        if (this.blip > 0) { target += 1300 * Math.min(1, this.blip / 0.08); this.blip -= dt; }
        this.wander += (this.noise() - this.wander) * 0.02;
        const settle = this.cut > 0 ? 0.02 : this.blip > 0 ? 0.022 : slipping ? 0.12 : waiting ? 0.09 : p.speed < 0.02 ? 0.16 : 0.03;
        const from = this.rpm;
        this.rpm += (target - this.rpm) * (1 - Math.exp(-dt / settle));

        const pushing = this.cut > 0 ? 0.04 : this.blip > 0 ? Math.max(0.7, p.throttle) : waiting ? (this.rev > 0 ? 0.75 : 0.15) : p.throttle;
        if (this.load > 0.6 && pushing < 0.3 && this.cut <= 0 && this.rpm > 8000) { this.overrun = 0.9; this.hiss = this.spool; }
        const fromLoad = this.load;
        this.load += (pushing - this.load) * (1 - Math.exp(-dt / (pushing > this.load ? 0.028 : 0.022)));
        if (this.cut > 0 && (this.cut -= dt) <= 0) this.pops++; // 점화가 돌아올 때 배기관에 남은 연료가 터진다
        if (this.overrun > 0) {
            this.overrun -= dt;
            if (Math.abs(this.noise()) < dt * 11 * this.overrun) this.pops++;
        }
        this.spool += ((0.25 + 0.75 * p.throttle) * Math.min(1, this.rpm / 10500) - this.spool) * (1 - Math.exp(-dt / (p.throttle > 0.3 ? 0.35 : 0.8)));
        this.boost += (p.boost - this.boost) * (1 - Math.exp(-dt / 0.06));
        this.hiss *= Math.exp(-dt / 0.13);

        const inside = p.inside, bright = 0.2 + 0.36 * inside;
        const turboStep = (2300 + 4300 * this.spool) * p.pitch / rate, meshStep = p.speed * 1050 * p.pitch / rate;
        const motorStep = (1900 + p.speed * 700) * p.pitch / rate, TAU = 2 * Math.PI;
        for (let i = 0; i < n; i++) {
            const k = i / n, rpm = from + (this.rpm - from) * k, load = fromLoad + (this.load - fromLoad) * k;
            const step = rpm * p.pitch / 120 / rate * (1 + this.wander * 0.03);
            this.phase += step;
            if (this.phase >= 1) this.phase -= 1;
            // 다음 실린더 차례가 되면 압력파를 하나 더한다. 표본 사이의 어긋남까지 맞춰야 쇳소리가 안 난다.
            let since = this.phase - FIRING[this.next];
            if (since < -0.5) since += 1;
            if (since >= 0 && since < 0.5) {
                const uneven = 1 + this.noise() * (0.13 + 0.2 * (1 - load));
                let push = (0.2 + 0.8 * load) * CYLINDER[this.next] * uneven, spit = 0;
                if (this.pops > 0) { this.pops--; push += 0.9 + 0.5 * Math.abs(this.noise()); spit = 1.6; }
                const late = since / step;
                this.fast += push * (1 - 0.3 * late);
                this.slow += push * (1 - 0.06 * late);
                this.air += push * (0.35 + 0.3 * load) + spit;
                this.next = (this.next + 1) % 6;
            }
            this.fast *= 0.7;
            this.slow *= 1 - Math.min(0.5, step * 26);
            this.air *= 1 - Math.min(0.5, step * 17);
            const white = this.noise();
            let x = this.slow - this.fast + white * this.air * 0.3;
            this.dc += (x - this.dc) * 0.004;
            x -= this.dc;
            const a = this.pipes[0].run(x), b = this.pipes[1].run(x), c = this.pipes[2].run(x);
            let y = 0.5 * a + 0.42 * b + 0.38 * c;
            y = Math.tanh(y * (0.75 + 0.75 * load));
            this.tone += (y - this.tone) * (bright + 0.22 * load);
            this.tone2 += (this.tone - this.tone2) * (bright + 0.3 + 0.12 * load);
            // 흡기: 공기가 빨려 들어가는 거친 숨소리 (운전석 바로 위에 있다)
            this.breath += (white - this.breath) * 0.16;
            this.intake += (this.breath * (0.35 + this.slow) - this.intake) * 0.5;
            // 터보 · 기어 · 모터의 높은 울음
            this.turbo += turboStep; if (this.turbo >= 1) this.turbo -= 1;
            this.mesh += meshStep; if (this.mesh >= 1) this.mesh -= 1;
            this.motor += motorStep; if (this.motor >= 1) this.motor -= 1;
            const whine = Math.sin(TAU * this.turbo) * this.spool * this.spool * 0.02
                + (Math.sin(TAU * this.mesh) + 0.4 * Math.sin(2 * TAU * this.mesh)) * Math.min(1, p.speed) * (0.008 + 0.014 * inside)
                + (Math.sin(TAU * this.motor) + 0.5 * Math.sin(1.5 * TAU * this.motor)) * this.boost * 0.022;
            out[i] = this.tone2 + this.intake * load * (0.16 + 0.3 * inside) + whine + (white - this.breath) * this.hiss * 0.07;
        }
    }
}

if (typeof registerProcessor === 'function') {
    const NAMES = ['ratio', 'throttle', 'speed', 'gear', 'boost', 'inside', 'pitch', 'launch'];
    registerProcessor('engine-voice', class extends AudioWorkletProcessor {
        static get parameterDescriptors() {
            return NAMES.map(name => ({ name, defaultValue: name === 'gear' || name === 'pitch' ? 1 : 0, automationRate: 'k-rate' }));
        }
        constructor(options) {
            super();
            this.voice = new EngineVoice(sampleRate, options.processorOptions?.seed);
            this.now = {};
        }
        process(inputs, [[out]], params) {
            for (const name of NAMES) this.now[name] = params[name][0];
            this.voice.render(out, this.now);
            return true;
        }
    });
}
