// 벽에 부딪힘: 무엇으로 된 벽인지, 얼마나 받아 주는지, 언제 소리와 파편을 낼지. 화면과는 무관하다.

/** absorb: 정면으로 박았을 때 잃는 속도, scrub: 문지르는 동안 한 스텝마다 남는 속도 */
export const WALLS = {
    steel: { absorb: 0.7, scrub: 0.992, sparks: 1, dust: 0x8f9296, dusty: 0.15, marks: true },
    concrete: { absorb: 0.7, scrub: 0.992, sparks: 0.35, dust: 0xb9b5aa, dusty: 0.7, marks: true },
    tyres: { absorb: 0.85, scrub: 0.984, sparks: 0, dust: 0x4a4744, dusty: 0.5, marks: false }, // 푹 파묻혀 더 많이 느려진다
};

/** 재질 이름 → 벽의 종류 */
export function wallKind(name = '') {
    if (/twall|walltyre/i.test(name)) return 'tyres';
    if (/grdrl|fnc|guard/i.test(name)) return 'steel';
    return 'concrete';
}

const REST = 0.3;   // 한 번 쿵 한 뒤 이만큼 쉰다(초). 벽을 따라 긁는 동안 쿵쿵거리지 않게
const LOUD = 0.05;  // 이보다 약하면 쿵 소리를 내지 않는다

export class WallFeel {
    constructor() { this.reset(); }

    reset() { this.rest = 0; this.last = 0; this.rub = 0; }

    /** strength: 이번 스텝의 충격, touching: 벽에 닿았는지, speed: 0~3.6. 쿵 소리의 세기(없으면 0)를 돌려준다 */
    step(dt, strength, touching, speed) {
        this.rest -= dt;
        // 긁는 소리는 한두 스텝 떨어졌다 붙어도 끊기지 않는다
        const to = touching ? Math.min(1, speed / 2.2) : 0;
        this.rub += (to - this.rub) * (to > this.rub ? 0.5 : 0.12);
        if (this.rub < 0.01) this.rub = 0;
        if (strength < LOUD || (this.rest > 0 && strength < this.last * 1.6)) return 0;
        this.rest = REST;
        this.last = strength;
        return strength;
    }
}
