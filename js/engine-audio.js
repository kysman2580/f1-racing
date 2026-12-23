// 회전수에 따라 변하는 엔진음과 타이어·충돌음 (Web Audio 합성)
export class EngineAudio {
    constructor() { this.ctx = null; this.muted = false; }

    /** 브라우저 정책상 클릭/키 입력 뒤에 호출해야 한다. */
    start() {
        if (!this.ctx) this.build();
        this.ctx.resume();
    }

    build() {
        const ctx = this.ctx = new AudioContext();
        this.master = ctx.createGain();
        this.master.gain.value = this.muted ? 0 : 1;
        this.master.connect(ctx.destination);

        this.engineGain = ctx.createGain();
        this.engineGain.gain.value = 0;
        this.filter = ctx.createBiquadFilter();
        this.filter.type = 'lowpass';
        this.filter.connect(this.engineGain).connect(this.master);
        this.oscs = [['sawtooth', 1, 0.5], ['sawtooth', 1.505, 0.3], ['square', 0.5, 0.35]].map(([type, ratio, level]) => {
            const osc = ctx.createOscillator(), gain = ctx.createGain();
            osc.type = type;
            gain.gain.value = level;
            osc.connect(gain).connect(this.filter);
            osc.start();
            return { osc, ratio };
        });

        this.rivalOsc = ctx.createOscillator();
        this.rivalOsc.type = 'sawtooth';
        const rivalFilter = ctx.createBiquadFilter();
        rivalFilter.type = 'lowpass';
        rivalFilter.frequency.value = 1100;
        this.rivalGain = ctx.createGain();
        this.rivalGain.gain.value = 0;
        this.rivalOsc.connect(rivalFilter).connect(this.rivalGain).connect(this.master);
        this.rivalOsc.start();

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
        src.start();
    }

    /** rpm, slip: 0~1 */
    update({ rpm, throttle, slip, grass, speed }) {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const freq = 70 + rpm * 330;
        for (const { osc, ratio } of this.oscs) osc.frequency.setTargetAtTime(freq * ratio, t, 0.03);
        this.filter.frequency.setTargetAtTime(500 + rpm * 2600 + (throttle ? 900 : 0), t, 0.05);
        this.engineGain.gain.setTargetAtTime(throttle ? 0.13 : 0.07, t, 0.06);
        const rumble = grass ? Math.min(1, speed) * 0.22 : slip * 0.16;
        this.tyreFilter.frequency.setTargetAtTime(grass ? 220 : 1500, t, 0.05);
        this.tyreGain.gain.setTargetAtTime(rumble, t, 0.05);
    }

    /** 가장 가까운 상대 차 { distance, speed } 또는 null */
    rival(near) {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const level = near ? Math.max(0, 1 - near.distance / 70) ** 2 * 0.12 : 0;
        this.rivalGain.gain.setTargetAtTime(level, t, 0.08);
        if (near) this.rivalOsc.frequency.setTargetAtTime(90 + near.speed * 1.5, t, 0.08);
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
        osc.start(t);
        osc.stop(t + 0.25);
    }

    hit(strength) {
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        const src = this.ctx.createBufferSource(), filter = this.ctx.createBiquadFilter(), gain = this.ctx.createGain();
        src.buffer = this.noise;
        filter.type = 'lowpass';
        filter.frequency.value = 700;
        gain.gain.setValueAtTime(Math.min(0.8, 0.2 + strength), t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
        src.connect(filter).connect(gain).connect(this.master);
        src.start(t);
        src.stop(t + 0.3);
    }

    stop() { this.ctx?.suspend(); }

    setMuted(muted) {
        this.muted = muted;
        if (this.master) this.master.gain.value = muted ? 0 : 1;
    }
}
