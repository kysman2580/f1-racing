/** 잠깐 떴다 사라지는 표시들. 경주가 바뀌면 아직 떠 있는 것을 한꺼번에 거둔다 */
export class Notices {
    constructor() { this.timers = new Map(); } // 요소 → 사라질 예약

    /** ms가 지나면 사라진다. ms가 없으면 다음에 바꿀 때까지 떠 있다 */
    show(el, className, ms = 0) {
        clearTimeout(this.timers.get(el));
        el.className = className;
        this.timers.set(el, ms ? setTimeout(() => { el.className = ''; }, ms) : 0);
    }

    clear() {
        for (const [el, timer] of this.timers) { clearTimeout(timer); el.className = ''; }
        this.timers.clear();
    }
}
