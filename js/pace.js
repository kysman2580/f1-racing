/**
 * 화면 간격의 잔떨림을 없앤다. 브라우저가 알려 주는 시각은 화면이 고르게 나와도 1ms쯤 흔들리고, 시속 300km에서는 그만큼 차와 배경이 떨려 보인다.
 * 늘 나오던 간격에 가까우면 그 간격을 쓰고, 모자라거나 남은 시간은 여러 장에 나눠 갚는다. 그래서 모두 더한 시간은 실제와 같다
 */
export class Pace {
    constructor() { this.beat = 1 / 60; this.debt = 0; }
    /** seconds: 앞 화면에서 지난 시간 → 이번 화면에 쓸 시간 */
    step(seconds) {
        const { beat } = this, beats = Math.round(seconds / beat), off = seconds - beats * beat;
        if (beats < 1 || beats > 4 || Math.abs(off) > beat * 0.22) { // 멈칫했거나 주사율이 바뀌었다
            if (seconds > 0.003 && seconds < 0.05) this.beat += (seconds - beat) * 0.2;
            const out = Math.max(0, seconds + this.debt); this.debt += seconds - out; return out;
        }
        if (beats === 1) this.beat += off * 0.02;
        this.debt += off;
        const pay = Math.max(-0.0004, Math.min(0.0004, this.debt * 0.1)); this.debt -= pay;
        return beats * beat + pay;
    }
}
