// 타이어: 종류마다 접지력과 수명이 다르고, 달린 거리만큼 닳는다. 5랩 레이스에서만 쓴다.

/** grip: 새것일 때 접지력, life: 이만큼(바퀴) 달리면 다 닳는다 */
export const COMPOUNDS = {
    soft: { label: 'Soft', grip: 1.045, life: 2.7, color: '#ff4238' },
    medium: { label: 'Medium', grip: 1, life: 3.4, color: '#ffd23f' },
    hard: { label: 'Hard', grip: 0.965, life: 4, color: '#f2f4f7' },
    wet: { label: 'Wet', grip: 0.86, life: 4, color: '#4aa3ff' },
};
const SOAKED = { slick: -0.22, wet: 0.04 }; // 흠뻑 젖었을 때 달라지는 접지력. 물기가 절반을 조금 넘으면 빗길 타이어가 낫다
export const SOGGY = 0.54;
export const DRY_WEAR = 1.2; // 마른 길에서는 빗길 타이어가 이만큼 더 빨리 닳는다
const PLAN_STEP = 0.125; // 앞일을 내다볼 때 끊어 보는 길이(바퀴)
const gripOf = (compound, wet) => COMPOUNDS[compound].grip + (compound === 'wet' ? SOAKED.wet : SOAKED.slick) * wet;
/** 타이어를 고르지 않는 짧은 레이스: 노면에 맞는 것을 끼웠다고 본다. wet: 노면의 물기 0~1 */
export const bareGrip = (wet = 0) => Math.max(gripOf('medium', wet), gripOf('wet', wet));

export class Tyres {
    constructor(compound) { this.fit(compound); }

    wet = 0; // 지금 노면의 물기. 달리는 쪽에서 매 스텝 적어 준다

    fit(compound) {
        this.compound = compound;
        this.wear = 0;
    }

    /** laps: 달린 거리(바퀴 단위) */
    roll(laps) { this.wear += laps / COMPOUNDS[this.compound].life * (this.compound === 'wet' ? 1 + DRY_WEAR * (1 - this.wet) : 1); }

    /** 처음에는 천천히, 다 닳아 갈수록 급하게 떨어진다. */
    get grip() {
        const w = Math.min(1.5, this.wear);
        return gripOf(this.compound, this.wet) * (1 - 0.05 * w - 0.13 * w ** 3);
    }

    /** 노면에 맞는 타이어보다 모자란 접지력. 맞게 끼웠으면 0 */
    get misfit() { return Math.max(0, gripOf(this.compound === 'wet' ? 'medium' : 'wet', this.wet) - gripOf(this.compound, this.wet)); }

    /** laps바퀴를 이대로 달릴 때 접지력이 모자라 잃는 몫. 시간이 1/접지력에 비례해 늘어난다. roadAt(n): n바퀴 뒤 노면의 물기 */
    loss(laps, roadAt) {
        const t = Object.assign(new Tyres(this.compound), { wear: this.wear });
        let sum = 0;
        for (let n = 0; n < laps; n += PLAN_STEP) {
            const part = Math.min(PLAN_STEP, laps - n);
            t.wet = roadAt(n + part / 2);
            t.roll(part);
            sum += (1 / t.grip - 1) * part;
        }
        return sum;
    }

    /** 날씨가 바뀌는 중에 고르는 타이어: 남은 바퀴를 가장 덜 잃는 것 */
    static forChange(lapsLeft, roadAt) {
        const lost = Object.keys(COMPOUNDS).map(name => [name, new Tyres(name).loss(lapsLeft, roadAt)]);
        return lost.reduce((a, b) => b[1] < a[1] ? b : a)[0];
    }

    /** 남은 바퀴 수와 노면의 물기에 맞는 추천 */
    static suggest(lapsLeft, wet = 0) { return wet > SOGGY ? 'wet' : lapsLeft <= 2.2 ? 'soft' : lapsLeft <= 3.6 ? 'medium' : 'hard'; }
}
