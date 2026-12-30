// 프레임이 밀리면 화질을 단계적으로 낮추고, 여유가 있으면 다시 올린다. 눈에 덜 띄면서 많이 가벼워지는 것부터 줄인다.
// ratio: 해상도, smooth: 가장자리를 다듬는 정도, crowd·trees: 그리는 비율, blur: 속도에 따른 흐림, film: 빛 번짐과 색 보정, shadow: 그림자
const TIERS = [
    { ratio: 1, smooth: 1, crowd: 1, trees: 1, blur: true, film: true, shadow: true },
    { ratio: 0.86, smooth: 0.5, crowd: 1, trees: 1, blur: true, film: true, shadow: true },
    { ratio: 0.75, smooth: 0.5, crowd: 1, trees: 1, blur: true, film: true, shadow: true },
    { ratio: 0.66, smooth: 0.5, crowd: 0.9, trees: 0.8, blur: false, film: true, shadow: true },
    { ratio: 0.58, smooth: 0.5, crowd: 0.75, trees: 0.65, blur: false, film: true, shadow: false },
    { ratio: 0.5, smooth: 0.5, crowd: 0.6, trees: 0.5, blur: false, film: false, shadow: false },
];
// 휴대폰은 화면의 점이 촘촘해서 해상도를 낮추면 차의 가장자리가 계단처럼 깨져 보인다. 해상도는 끝까지 아끼고 다른 것부터 줄인다
const TOUCH_TIERS = [
    { ratio: 1, smooth: 1, crowd: 1, trees: 1, blur: false, film: true, shadow: true },
    { ratio: 0.92, smooth: 0.5, crowd: 1, trees: 1, blur: false, film: true, shadow: true },
    { ratio: 0.84, smooth: 0.5, crowd: 0.9, trees: 0.8, blur: false, film: true, shadow: true },
    { ratio: 0.8, smooth: 0.5, crowd: 0.75, trees: 0.65, blur: false, film: true, shadow: false },
    { ratio: 0.76, smooth: 0.5, crowd: 0.6, trees: 0.5, blur: false, film: false, shadow: false },
    { ratio: 0.66, smooth: 0.5, crowd: 0.5, trees: 0.4, blur: false, film: false, shadow: false },
    { ratio: 0.5, smooth: 0.5, crowd: 0.4, trees: 0.35, blur: false, film: false, shadow: false },
];
const KEY = 'f1_quality2', REMEMBER = 3, SLOW = 0.0183, FAST = 0.0174, WINDOW = 1.2, ROUGH = 3; // ROUGH: 이 단계를 넘어서면 흐려진 것이 눈에 띈다. 초. 60Hz에서 한 프레임은 0.0167

export class Quality {
    /** apply(단계 설정): 화면에 반영한다 */
    constructor(apply, touch = false) {
        this.apply = apply;
        this.tiers = touch ? TOUCH_TIERS : TIERS;
        this.level = 0;        // 이 기기에 맞는다고 잰 단계
        this.worst = Infinity; // 지금 화면에서 이보다 낮추지 않는다
        this.best = 0;         // 지금 화면에서 이보다 높이지 않는다
        // 아주 낮은 단계는 다음 접속 때 이어 쓰지 않는다. 그날만 기기가 뜨거웠을 수 있다
        try { this.level = Math.max(0, Math.min(REMEMBER, Number(localStorage.getItem(KEY)) || 0)); } catch (e) {}
        this.ceiling = 0;      // 이보다 좋은 화질은 버거웠다
        this.raised = Infinity; // 화질을 올린 뒤 지난 시간
        this.restart();
    }
    get shown() { return Math.max(this.best, Math.min(this.level, this.worst)); }
    get tier() { return this.tiers[this.shown]; }
    /** 차고처럼 매끄러움보다 또렷함이 중요한 화면에서 화질의 바닥을 정한다. best: 글자 뒤의 배경처럼 매끄러움이 먼저인 화면의 천장. 잰 단계는 그대로 둔다 */
    hold(worst = Infinity, best = 0) {
        const before = this.shown; this.worst = worst; this.best = best;
        if (this.shown !== before) this.apply(this.tier);
        this.restart(2.5);
    }
    /** 레이스를 시작할 때: 처음 몇 초는 준비 때문에 들쭉날쭉하니 재지 않는다 */
    restart(rest = 1.5) { this.rest = rest; this.list = []; this.time = 0; this.calm = 0; this.strained = 0; }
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
            const last = this.tiers.length - 1, { shown } = this;
            if (++this.strained < (shown >= ROUGH ? 3 : 2)) return; // 한 번 버벅인 것은 무언가를 준비하느라 그랬을 수 있다. 눈에 띄게 흐려지는 단계로는 더 오래 보고 내린다
            if (this.level >= Math.min(this.worst, last)) return;
            if (this.raised < 12) this.ceiling = this.level + 1; // 올렸더니 버거웠다. 다시 시도하지 않는다
            const next = shown + (average > 0.0235 ? 2 : 1); // 많이 느리면 두 단계씩 내리되, 눈에 띄게 흐려지는 단계부터는 하나씩
            this.set(Math.min(this.worst, last, shown < ROUGH ? Math.min(next, ROUGH) : shown + 1));
        } else if (average < FAST) {
            this.strained = 0; this.calm += WINDOW;
            if (this.calm < (this.shown > ROUGH ? 4.5 : 9) || this.level <= this.ceiling || this.level <= this.best) return;
            this.raised = 0;
            this.set(this.level - 1);
        } else this.calm = 0;
    }
}
