// 타이어: 종류마다 접지력과 수명이 다르고, 달린 거리만큼 닳는다. 5랩 레이스에서만 쓴다.

/** grip: 새것일 때 접지력, life: 이만큼(바퀴) 달리면 다 닳는다 */
export const COMPOUNDS = {
    soft: { label: 'Soft', grip: 1.045, life: 2.7, color: '#ff4238' },
    medium: { label: 'Medium', grip: 1, life: 3.4, color: '#ffd23f' },
    hard: { label: 'Hard', grip: 0.965, life: 4, color: '#f2f4f7' },
};

export class Tyres {
    constructor(compound) { this.fit(compound); }

    fit(compound) {
        this.compound = compound;
        this.wear = 0;
    }

    /** laps: 달린 거리(바퀴 단위) */
    roll(laps) { this.wear += laps / COMPOUNDS[this.compound].life; }

    /** 처음에는 천천히, 다 닳아 갈수록 급하게 떨어진다. */
    get grip() {
        const w = Math.min(1.5, this.wear);
        return COMPOUNDS[this.compound].grip * (1 - 0.05 * w - 0.13 * w ** 3);
    }

    /** 남은 바퀴 수에 맞는 추천 */
    static suggest(lapsLeft) { return lapsLeft <= 2.2 ? 'soft' : lapsLeft <= 3.6 ? 'medium' : 'hard'; }
}
