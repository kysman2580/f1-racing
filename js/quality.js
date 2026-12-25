// 프레임이 밀리면 화질을 단계적으로 낮추고, 여유가 있으면 다시 올린다. 눈에 덜 띄면서 많이 가벼워지는 것부터 줄인다.
// ratio: 해상도, smooth: 가장자리를 다듬는 정도, crowd·trees: 그리는 비율, blur: 속도에 따른 흐림, film: 빛 번짐과 색 보정, shadow: 그림자
export const TIERS = [
    { ratio: 1, smooth: 1, crowd: 1, trees: 1, blur: true, film: true, shadow: true },
    { ratio: 0.86, smooth: 0.5, crowd: 1, trees: 1, blur: true, film: true, shadow: true },
    { ratio: 0.75, smooth: 0.5, crowd: 0.8, trees: 1, blur: true, film: true, shadow: true },
    { ratio: 0.66, smooth: 0.5, crowd: 0.6, trees: 0.8, blur: false, film: true, shadow: true },
    { ratio: 0.58, smooth: 0.5, crowd: 0.4, trees: 0.65, blur: false, film: true, shadow: false },
    { ratio: 0.5, smooth: 0.5, crowd: 0.25, trees: 0.5, blur: false, film: false, shadow: false },
];
const KEY = 'f1_quality', SLOW = 0.0183, FAST = 0.0174, WINDOW = 1.2; // 초. 60Hz에서 한 프레임은 0.0167

export class Quality {
    /** apply(단계 설정): 화면에 반영한다 */
    constructor(apply) {
        this.apply = apply;
        this.level = 0;
        try { this.level = Math.max(0, Math.min(TIERS.length - 1, Number(localStorage.getItem(KEY)) || 0)); } catch (e) {}
        this.ceiling = 0;      // 이보다 좋은 화질은 버거웠다
        this.raised = Infinity; // 화질을 올린 뒤 지난 시간
        this.restart();
    }
    get tier() { return TIERS[this.level]; }
    /** 레이스를 시작할 때: 처음 몇 초는 준비 때문에 들쭉날쭉하니 재지 않는다 */
    restart(rest = 1.5) { this.rest = rest; this.list = []; this.time = 0; this.calm = 0; }
    set(level) {
        this.level = level;
        try { localStorage.setItem(KEY, level); } catch (e) {}
        this.apply(this.tier);
        this.restart(0.6);
    }
    frame(dt) {
        if (dt >= 0.1) return; // 탭 전환 같은 일시적인 멈춤
        this.raised += dt;
        if (this.rest > 0) { this.rest -= dt; return; }
        this.list.push(dt); this.time += dt;
        if (this.time < WINDOW) return;
        const list = this.list.sort((a, b) => a - b), kept = list.slice(0, Math.ceil(list.length * 0.92)), average = kept.reduce((sum, v) => sum + v, 0) / kept.length, at = f => list[Math.floor(f * (list.length - 1))];
        this.list = []; this.time = 0; // 드문드문 튀는 프레임은 뺀 평균이다. 무언가를 준비하느라 생긴 것이지 화질 탓이 아니다
        // 절전 모드에서는 기기가 초당 30장으로 묶는다. 화질을 낮춰도 빨라지지 않는다
        if (at(0.1) > 0.031 && at(0.9) < 0.0355) return;
        if (average > SLOW) {
            this.calm = 0;
            if (this.level === TIERS.length - 1) return;
            if (this.raised < 12) this.ceiling = this.level + 1; // 올렸더니 버거웠다. 다시 시도하지 않는다
            this.set(Math.min(TIERS.length - 1, this.level + (average > 0.034 ? 3 : average > 0.0235 ? 2 : 1)));
        } else if (average < FAST) {
            this.calm += WINDOW;
            if (this.calm < 9 || this.level <= this.ceiling) return;
            this.raised = 0;
            this.set(this.level - 1);
        } else this.calm = 0;
    }
}
