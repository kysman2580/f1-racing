// 심판: 트랙 이탈, 질러가기, 부정 출발, 황색기 추월을 보고 경고와 시간 페널티를 준다. 화면과는 무관하다.

const PENALTY = 5;           // 초
const OFF_ROOM = 0.5;               // 차 전체가 흰 선을 이만큼 더 벗어나야 이탈로 본다
const OFF_SECONDS = 0.3;            // 이보다 짧게 스친 것은 넘어간다
const LOST_SPEED = 0.62;            // 이탈하는 동안 이만큼까지 느려졌으면 얻은 것이 없으니 봐준다
const BLAME_SECONDS = 1.5;          // 상대와 부딪힌 직후의 이탈은 봐준다
const CALM = 8;                     // 한 번 지적한 뒤 이 시간(초) 안의 이탈은 다시 세지 않는다
const CUT = 30;                     // 달린 거리보다 이만큼 더 나아갔으면 질러간 것
const GIVE_BACK_SECONDS = 9;        // 황색기에서 추월한 자리를 돌려줄 시간
export const YELLOW_BEFORE = 420, YELLOW_AFTER = 45; // 사고 지점 앞뒤로 황색기가 흔들리는 구간

/** 진행 방향으로 from에서 to까지의 거리(-절반 ~ +절반) */
const along = (from, to, length) => { const d = (((to - from) % length) + length) % length; return d > length / 2 ? d - length : d; };

export class Stewards {
    /** laps가 있으면 레이스(경고 뒤 페널티), 없으면 기록 주행(랩 삭제). lenient: 경고를 더 준다 */
    constructor(length, laps = 0, lenient = false) {
        this.length = length;
        this.race = laps > 0;
        this.allowed = (laps >= 5 ? 3 : laps >= 3 ? 2 : 1) + (lenient ? 2 : 0); // 봐주는 경고 수
        this.calm = 0;
        this.most = lenient ? 3 : Infinity; // 트랙 이탈로 받는 페널티의 최대 횟수
        this.warnings = 0;
        this.total = 0;      // 받은 페널티(초)
        this.served = 0;     // 피트에서 치른 페널티
        this.voided = false; // 지금 랩의 기록이 삭제됐는지
        this.off = null;
        this.blame = 0;
        this.owed = null;    // { racer, left }: 돌려줘야 할 자리
        this.flag = false;
        this.waved = 0;      // 황색기 구간에 들어온 뒤 지난 시간
        this.sides = new Map();
    }

    get pending() { return this.total - this.served; }

    /** 피트에서 치른다. 더 서 있어야 할 시간을 돌려준다 */
    serve() { const seconds = this.pending; this.served = this.total; return seconds; }

    punish(why, events) { this.total += PENALTY; events.push({ type: 'penalty', why, seconds: PENALTY }); }

    /** 사고 난 차 근처인지 */
    inYellow(s, incidents) { return incidents.some(c => { const d = along(s, c.at, this.length); return d < YELLOW_BEFORE && d > -YELLOW_AFTER; }); }

    /**
     * me: { s, lateral, left, right, halfWidth, speed, moved, hit, excused }  excused: 피트에 있거나 막 나온 동안
     * rivals: [{ racer, gap, s, pit }] gap은 앞이면 양수, incidents: [{ racer, at }]
     */
    step(dt, me, rivals = [], incidents = []) {
        const events = [];
        this.blame = me.hit ? BLAME_SECONDS : Math.max(0, this.blame - dt);
        this.watchLimits(dt, me, events);
        if (this.race) this.watchYellow(dt, me, rivals, incidents, events);
        return events;
    }

    watchLimits(dt, me, events) {
        this.calm -= dt;
        const over = Math.abs(me.lateral) - (me.lateral < 0 ? me.left : me.right) - me.halfWidth - OFF_ROOM;
        if (me.excused) { this.off = null; return; }
        if (over > 0) {
            this.off ||= { time: 0, from: me.s, speed: me.speed, slowest: me.speed, driven: 0, blamed: this.blame > 0 };
            const o = this.off;
            o.time += dt; o.driven += me.moved; o.slowest = Math.min(o.slowest, me.speed); o.blamed ||= this.blame > 0;
            if (!this.race && !this.voided && o.time > OFF_SECONDS) { this.voided = true; events.push({ type: 'void' }); }
            return;
        }
        const o = this.off;
        if (!o) return;
        this.off = null;
        if (!this.race || o.blamed || o.time <= OFF_SECONDS) return;
        if (along(o.from, me.s, this.length) > o.driven + CUT) return this.punish('cut', events);
        if (o.slowest < o.speed * LOST_SPEED || o.speed < 48 || this.calm > 0) return;
        this.calm = CALM;
        this.warnings++;
        if (this.warnings > this.allowed + this.most) return;
        if (this.warnings > this.allowed) this.punish('limits', events);
        else events.push({ type: 'warning', count: this.warnings, of: this.allowed });
    }

    watchYellow(dt, me, rivals, incidents, events) {
        const flag = !me.excused && this.inYellow(me.s, incidents);
        if (flag !== this.flag) { this.flag = flag; events.push({ type: flag ? 'yellow' : 'green' }); }
        this.waved = flag ? this.waved + dt : 0;
        for (const { racer, gap, pit, s } of rivals) {
            const side = gap > 2 ? 1 : gap < -6 ? -1 : 0, before = this.sides.get(racer);
            if (!side) continue;
            this.sides.set(racer, side);
            const stricken = incidents.some(c => c.racer === racer);
            if (before === 1 && side === -1 && Math.abs(gap) < 60 && this.waved > 1.2 && !pit && !stricken && !this.owed) {
                this.owed = { racer, left: GIVE_BACK_SECONDS };
                events.push({ type: 'giveback', racer, seconds: GIVE_BACK_SECONDS });
            }
        }
        if (!this.owed) return;
        const them = rivals.find(r => r.racer === this.owed.racer);
        if (!them || them.pit || incidents.some(c => c.racer === this.owed.racer)) { this.owed = null; return; }
        if (them.gap > 2) { this.owed = null; events.push({ type: 'returned', racer: them.racer }); return; }
        if ((this.owed.left -= dt) <= 0) { this.owed = null; this.punish('yellow', events); }
    }

    /** 결승선을 넘을 때 아직 돌려주지 않은 자리는 페널티로 바꾼다 */
    close() { const events = []; if (this.owed) { this.owed = null; this.punish('yellow', events); } return events; }

    /** 새 랩 */
    lap() { const was = this.voided; this.voided = false; if (this.off) this.off.time = 0; return was; }
}
