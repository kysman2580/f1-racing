// 엔진음(engine-voice.js)과 바람·타이어·충돌음을 섞어 낸다 (Web Audio 합성)
import { gearFor, gearRatio } from './engine-voice.js';

const METRES = 0.463; // 게임 거리 1 = 0.463 m (속도 60 = 100 km/h)
const RIVALS = 2;     // 엔진음을 내는 가까운 상대 차 수

export class EngineAudio {
    constructor() { this.ctx = null; this.muted = false; this.brief = new Set(); }

    /** 소리 장치를 여는 데 0.5초쯤 걸려 로딩 중에 미리 해 둔다. 소리는 start 뒤에 난다 */
    prepare() { try { if (!this.ctx) { this.build(); this.copter = this.buildChopper(); } } catch (error) { this.ctx = null; } }

    /** 브라우저 정책상 클릭/키 입력 뒤에 호출해야 한다. */
    start() {
        if (!this.ctx) this.build();
        this.ctx.resume();
    }

    build(ctx = new AudioContext()) {
        this.ctx = ctx;
        this.master = ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 1;
        // 여러 소리가 겹쳐도 찢어지지 않게 마지막에 눌러 준다
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -9;
        limiter.knee.value = 8;
        limiter.ratio.value = 8;
        limiter.attack.value = 0.004;
        limiter.release.value = 0.16;
        this.master.connect(limiter).connect(ctx.destination);

        this.engineGain = ctx.createGain();
        this.engineGain.gain.value = 0;
        this.engineGain.connect(this.master);
        this.build3d();
        ctx.audioWorklet.addModule(new URL('./engine-voice.js', import.meta.url))
            .then(() => this.startEngines()).catch(error => console.warn('engine sound unavailable', error));

        this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const data = this.noise.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
        const src = ctx.createBufferSource();
        src.buffer = this.noise;
        src.loop = true;
        this.tyreFilter = ctx.createBiquadFilter();
        this.tyreFilter.type = 'bandpass';
        this.tyreGain = ctx.createGain();
        this.tyreGain.gain.value = 0;
        src.connect(this.tyreFilter).connect(this.tyreGain).connect(this.master);
        // 벽을 긁는 소리: 벽의 종류마다 울리는 높이가 다르다
        this.scrapeFilter = ctx.createBiquadFilter();
        this.scrapeFilter.type = 'bandpass';
        this.scrapeGain = ctx.createGain();
        this.scrapeGain.gain.value = 0;
        src.connect(this.scrapeFilter).connect(this.scrapeGain).connect(this.master);
        // 바람 소리
        this.windFilter = ctx.createBiquadFilter();
        this.windFilter.type = 'bandpass';
        this.windFilter.Q.value = 0.5;
        this.windGain = ctx.createGain();
        this.windGain.gain.value = 0;
        src.connect(this.windFilter).connect(this.windGain).connect(this.master);
        // 빗소리
        const rainFilter = ctx.createBiquadFilter();
        rainFilter.type = 'highpass';
        rainFilter.frequency.value = 2200;
        this.rainGain = ctx.createGain();
        this.rainGain.gain.value = (this.rain || 0) * 0.05;
        src.connect(rainFilter).connect(this.rainGain).connect(this.master);
        src.start();
    }

    /** 중계 헬리콥터: 낮은 소음을 날개가 도는 박자로 끊는다 */
    buildChopper() {
        const { ctx } = this, src = ctx.createBufferSource(), low = ctx.createBiquadFilter(), beat = ctx.createGain(), blade = ctx.createOscillator(), depth = ctx.createGain(), level = ctx.createGain(), pan = ctx.createStereoPanner();
        src.buffer = this.noise; src.loop = true;
        low.type = 'lowpass'; low.frequency.value = 260; low.Q.value = 2;
        beat.gain.value = 0.35; blade.type = 'sawtooth'; blade.frequency.value = 17; depth.gain.value = 0.55;
        blade.connect(depth).connect(beat.gain);
        level.gain.value = 0;
        src.connect(low).connect(beat).connect(level).connect(pan).connect(this.master);
        src.start(); blade.start();
        return { level, pan };
    }
    /** distance: 듣는 사람과의 거리, side: 왼쪽 -1 ~ 오른쪽 1 */
    chopper(distance, side) {
        if (!this.ctx || (!this.copter && distance === Infinity)) return;
        const { level, pan } = this.copter ||= this.buildChopper(), t = this.ctx.currentTime;
        level.gain.setTargetAtTime(1.2 / (1 + (distance / 90) ** 2), t, 0.15);
        pan.pan.setTargetAtTime(side * 0.7, t, 0.15);
    }

    /** 관중석과 방호벽에 부딪혀 돌아오는 울림, 그리고 상대 차마다 거리·방향을 입히는 길 */
    build3d() {
        const { ctx } = this, length = Math.floor(ctx.sampleRate * 0.9);
        const impulse = ctx.createBuffer(2, length, ctx.sampleRate);
        for (let side = 0; side < 2; side++) {
            const data = impulse.getChannelData(side);
            let soft = 0;
            for (let i = Math.floor(ctx.sampleRate * (0.018 + side * 0.006)); i < length; i++) {
                soft += (Math.random() * 2 - 1 - soft) * 0.3;
                data[i] = soft * Math.exp(-i / ctx.sampleRate * 7);
            }
        }
        const echo = ctx.createConvolver();
        echo.buffer = impulse;
        this.echo = ctx.createGain();
        this.echo.gain.value = 0.16;
        this.echo.connect(echo).connect(this.master);
        this.engineGain.connect(this.echo);
        this.rivals = Array.from({ length: RIVALS }, () => {
            const far = ctx.createBiquadFilter(), gain = ctx.createGain(), pan = ctx.createStereoPanner();
            far.type = 'lowpass';
            far.frequency.value = 800;
            gain.gain.value = 0;
            far.connect(gain).connect(pan).connect(this.master);
            pan.connect(this.echo);
            return { far, gain, pan, car: null, gear: 1, distance: 0 };
        });
    }

    startEngines() {
        const voice = seed => new AudioWorkletNode(this.ctx, 'engine-voice', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: { seed } });
        this.engine = voice(1);
        this.engine.connect(this.engineGain);
        this.rivals.forEach((r, i) => { r.voice = voice(i + 2); r.voice.connect(r.far); });
    }

    drive(node, values) {
        if (node) for (const name in values) node.parameters.get(name).value = values[name];
    }

    /** rpm, slip: 0~1. inside: 차에 붙은 시점(바람과 엔진이 더 크게 들린다) */
    update({ rpm, throttle, slip, grass, speed, gear = 1, boost = false, kerb = false, inside = false, tow = 0, launch = false }) {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        this.drive(this.engine, { ratio: rpm, throttle: Number(throttle), speed, gear, boost: Number(boost), inside: Number(inside), launch: Number(launch) });
        this.launch = Number(launch);
        this.engineGain.gain.setTargetAtTime(inside ? 0.25 : 0.21, t, 0.06);
        const wind = Math.min(1, speed / 3.3);
        this.windFilter.frequency.setTargetAtTime((350 + wind * 900) * (1 - 0.45 * tow), t, 0.1);
        this.windGain.gain.setTargetAtTime(wind ** 2.4 * (inside ? 0.16 : 0.07) * (1 - 0.75 * tow), t, 0.1);
        const rumble = grass ? Math.min(1, speed) * 0.22 : kerb ? Math.min(1, speed) * 0.3 : slip * 0.16;
        this.tyreFilter.frequency.setTargetAtTime(grass ? 220 : kerb ? 110 + 45 * Math.sign(Math.sin(t * 160)) : 1500, t, kerb ? 0.004 : 0.05);
        this.tyreGain.gain.setTargetAtTime(rumble, t, 0.05);
    }

    setRain(level) {
        this.rain = level;
        this.rainGain?.gain.setTargetAtTime(level * 0.05, this.ctx.currentTime, 0.4);
    }

    /** 변속할 때 차체를 치는 소리 (엔진이 끊기고 튀는 소리는 engine-voice.js가 낸다) */
    shift(up) { this.burst(up ? 0.12 : 0.09, up ? 190 : 260, 0.06); }

    /** 옆 차를 지나칠 때 */
    whoosh(strength) { this.burst(Math.min(0.3, 0.1 + strength * 0.25), 700, 0.35, 0.1); }

    burst(level, frequency, seconds, attack = 0.004) {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const src = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter(), gain = this.ctx.createGain();
        src.buffer = this.noise;
        filter.type = 'bandpass';
        filter.frequency.value = frequency;
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.linearRampToValueAtTime(level, t + attack);
        gain.gain.exponentialRampToValueAtTime(0.001, t + attack + seconds);
        src.connect(filter).connect(gain).connect(this.master);
        this.once(src, t, t + attack + seconds, Math.random() * 0.5);
    }

    /** 상대 차들 [{ car, x, z, speed }]. x, z: 듣는 사람 기준 오른쪽·앞쪽 거리, speed: 100 km/h 단위 */
    others(cars, dt) {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        for (const c of cars) c.distance = Math.hypot(c.x, c.z);
        const near = cars.filter(c => c.distance < 130).sort((a, b) => a.distance - b.distance).slice(0, RIVALS);
        // 소리가 이 차 저 차로 튀지 않게, 이미 맡은 차는 계속 맡는다
        for (const r of this.rivals) if (!near.some(c => c.car === r.car)) r.car = null;
        for (const c of near) {
            let r = this.rivals.find(r => r.car === c.car);
            if (!r) {
                r = this.rivals.find(r => !r.car);
                r.car = c.car;
                r.distance = c.distance;
                r.gear = gearFor(c.speed, 1);
                r.last = c.speed;
                r.push = 1;
            }
            const closing = (r.distance - c.distance) / dt * METRES; // m/s. 다가오면 높게, 멀어지면 낮게
            const change = c.speed - r.last;
            if (Math.abs(change) > 0.0005) r.push += ((change > 0 ? 1 : 0) - r.push) * 0.2;
            r.distance = c.distance;
            r.last = c.speed;
            r.gear = gearFor(c.speed, r.gear);
            this.drive(r.voice, { ratio: gearRatio(c.speed, r.gear), throttle: r.push, speed: c.speed, gear: r.gear, launch: this.launch || 0 });
            r.voice?.parameters.get('pitch').setTargetAtTime(Math.max(0.8, Math.min(1.25, 343 / (343 - Math.max(-85, Math.min(68, closing))))), t, 0.05);
            r.gain.gain.setTargetAtTime(0.23 * Math.max(0, 1 - c.distance / 130) / (1 + c.distance / 14), t, 0.05);
            r.far.frequency.setTargetAtTime(1100 + 9000 / (1 + c.distance / 14), t, 0.05);
            r.pan.pan.setTargetAtTime(0.8 * c.x / Math.max(9, c.distance), t, 0.05);
        }
        for (const r of this.rivals) if (!r.car) r.gain.gain.setTargetAtTime(0, t, 0.06);
    }

    /** 휠건: 공기로 도는 거친 떨림 */
    wheelGun(seconds = 0.36) {
        if (!this.ctx) return;
        const t = this.ctx.currentTime, end = t + seconds, spin = this.ctx.createOscillator(), beat = this.ctx.createOscillator(), depth = this.ctx.createGain(), gain = this.ctx.createGain(), filter = this.ctx.createBiquadFilter();
        spin.type = 'sawtooth'; spin.frequency.setValueAtTime(150, t); spin.frequency.linearRampToValueAtTime(330, t + 0.08); spin.frequency.linearRampToValueAtTime(230, end);
        beat.type = 'square'; beat.frequency.value = 34; depth.gain.value = 0.05;
        filter.type = 'bandpass'; filter.frequency.value = 1500; filter.Q.value = 0.8;
        gain.gain.setValueAtTime(0.001, t); gain.gain.linearRampToValueAtTime(0.1, t + 0.02); gain.gain.setValueAtTime(0.1, end - 0.05); gain.gain.linearRampToValueAtTime(0.001, end);
        beat.connect(depth).connect(gain.gain);
        spin.connect(filter).connect(gain).connect(this.master);
        for (const o of [spin, beat]) this.once(o, t, end);
        this.burst(0.09, 2600, seconds, 0.02);
    }

    /** 무전이 열리는 짧은 두 음 */
    radio() {
        if (!this.ctx) return;
        const t = this.ctx.currentTime, osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
        osc.frequency.setValueAtTime(1150, t);
        osc.frequency.setValueAtTime(1500, t + 0.07);
        gain.gain.setValueAtTime(0.05, t);
        gain.gain.setTargetAtTime(0, t + 0.12, 0.015);
        osc.connect(gain).connect(this.master);
        this.once(osc, t, t + 0.25);
    }

    /** 벽에 문지르는 동안 매 스텝. rub: 0~1 */
    scrape(kind, rub) {
        if (!this.ctx || (!rub && !this.scraping)) return;
        this.scraping = rub > 0;
        const t = this.ctx.currentTime, [pitch, narrow, level] = { steel: [2300, 5, 0.6], concrete: [900, 0.9, 0.3], tyres: [260, 1.2, 0.45] }[kind];
        this.scrapeFilter.frequency.setTargetAtTime(pitch * (0.75 + 0.35 * rub) * (0.94 + 0.12 * Math.random()), t, 0.02);
        this.scrapeFilter.Q.value = narrow;
        this.scrapeGain.gain.setTargetAtTime(level * rub * (0.8 + 0.4 * Math.random()), t, 0.03);
    }

    /** 부딪히는 소리. 철판은 땡 울리고, 콘크리트는 짧게 부서지고, 타이어는 둔하게 먹힌다 */
    hit(strength, kind = 'car') {
        if (!this.ctx) return;
        const t = this.ctx.currentTime, loud = Math.min(1, 0.25 + strength);
        const ring = (from, to, level, seconds, type = 'sine') => {
            const osc = this.ctx.createOscillator(), gain = this.ctx.createGain();
            osc.type = type;
            osc.frequency.setValueAtTime(from, t);
            osc.frequency.exponentialRampToValueAtTime(to, t + seconds);
            gain.gain.setValueAtTime(level * loud, t);
            gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
            osc.connect(gain).connect(this.master);
            this.once(osc, t, t + seconds);
        };
        if (kind === 'steel') { const bend = 0.94 + Math.random() * 0.12; [[212, 0.16, 0.5], [437, 0.1, 0.38], [731, 0.07, 0.3], [1187, 0.04, 0.2]].forEach(([f, level, seconds]) => ring(f * bend, f * bend * 0.985, level, seconds, 'triangle')); }
        if (kind === 'concrete') this.burst(0.35 * loud, 1700, 0.12);
        if (kind !== 'car') ring(kind === 'tyres' ? 85 : 120, 38, kind === 'tyres' ? 0.6 : 0.4, 0.22);
        const muffled = kind === 'tyres';
        const src = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter(), gain = this.ctx.createGain();
        src.buffer = this.noise;
        filter.type = 'lowpass';
        filter.frequency.value = muffled ? 300 : 700;
        gain.gain.setValueAtTime(Math.min(0.8, 0.2 + strength), t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        src.connect(filter).connect(gain).connect(this.master);
        this.once(src, t, t + 0.3);
    }

    /** 한 번 나고 끝나는 소리. 끝나기 전에 clear가 멈출 수 있게 적어 둔다 */
    once(node, from, to, ...offset) {
        node.start(from, ...offset);
        node.stop(to);
        this.brief.add(node);
        node.onended = () => this.brief.delete(node);
    }

    /** 앞 경주의 소리를 모두 거둔다. 멈춰 둔 동안에도 듣고, 다시 켜면 조용한 데서 시작한다. 빗소리는 지금 날씨에 맞춘다 */
    clear() {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        for (const node of this.brief) node.stop();
        this.brief.clear();
        for (const r of this.rivals) r.car = null;
        const loops = [this.engineGain, this.tyreGain, this.scrapeGain, this.windGain, this.copter?.level, ...this.rivals.map(r => r.gain)].filter(Boolean);
        for (const [node, level] of [...loops.map(node => [node, 0]), [this.rainGain, (this.rain || 0) * 0.05]]) {
            node.gain.cancelScheduledValues(t);
            node.gain.setTargetAtTime(level, t, 0.01); // 뚝 끊기는 소리가 나지 않을 만큼만
        }
        this.scraping = false;
    }

    stop() { this.ctx?.suspend(); }

    setMuted(muted) {
        this.muted = muted;
        if (this.master) this.master.gain.value = muted ? 0 : 1;
    }
}
