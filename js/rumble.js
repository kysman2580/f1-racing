// 손에 전해지는 진동. 게임패드는 두 모터로, 진동을 지원하는 휴대폰은 연석을 밟을 때 짧게 톡톡 울린다.

const EVERY = 90; // 새 진동을 보내는 간격(ms)

/** 두 모터의 세기 [무거운, 가벼운]. rough: 연석 0.6·잔디 1, slide: 미끄러짐, hit: 부딪힘, jolt: 변속 */
export function motors({ speed, rough, slide, hit, jolt }) {
    const ratio = Math.min(1, Math.abs(speed) / 3.3), kerb = rough > 0 ? Math.min(1, ratio * 2.5) : 0;
    const clamp = v => Math.max(0, Math.min(1, v));
    return [clamp(hit * 1.6 + kerb * (rough === 1 ? 0.4 : 0.22) + Math.abs(jolt) * 0.18), clamp(hit * 0.8 + kerb * (rough === 1 ? 0.2 : 0.5) + slide * 0.28 + ratio ** 4 * 0.05 + Math.abs(jolt) * 0.3)];
}

export class Rumble {
    /** pad: 지금 쓰는 게임패드를 돌려주는 함수, buzz: 휴대폰 진동 */
    constructor(pad, buzz) { this.pad = pad; this.buzz = buzz; this.next = 0; this.on = false; this.most = [0, 0]; }

    step(now, state) {
        const [heavy, light] = motors(state); this.most = [Math.max(this.most[0], heavy), Math.max(this.most[1], light)];
        if (now < this.next) return;
        this.next = now + EVERY;
        const [strong, weak] = this.most; this.most = [0, 0];
        if (state.rough === 0.6 && Math.abs(state.speed) > 0.6) this.buzz(12);
        const motor = this.pad()?.vibrationActuator;
        if (strong + weak < 0.03) return this.stop();
        this.on = true;
        motor?.playEffect?.('dual-rumble', { duration: EVERY * 1.6, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {});
    }
    stop() {
        if (!this.on) return;
        this.on = false; this.most = [0, 0]; this.pad()?.vibrationActuator?.reset?.()?.catch?.(() => {});
    }
}
