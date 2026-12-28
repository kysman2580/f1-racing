// 레이스의 날씨: 하늘에서 내리는 비(rain)와 노면의 물기(road)를 따로 잰다. 비가 그쳐도 노면은 한참 젖어 있다. 화면과는 무관하다.

const FALL = 14, SOAK = 28, DRY = 60; // 비가 쏟아지기까지, 노면이 다 젖기까지, 다 마르기까지 걸리는 시간(초)
const LAP = 112;                      // 앞일을 내다볼 때 치는 한 바퀴(초)
const NOTICE = 0.4;                   // 바뀌기 이만큼(랩) 전에 알려 준다

export class Forecast {
    /** kind: clear, rain, night, mixed(맑게 시작해 도중에 비). laps: 레이스의 랩 수 */
    constructor(kind = 'clear', laps = 0, random = Math.random) {
        this.rain = this.road = kind === 'rain' || kind === 'night' ? 1 : 0;
        this.changes = [];
        this.laps = laps;
        this.share = 0;
        if (kind !== 'mixed' || !laps) return;
        const first = 0.2 + random() * 0.25;
        this.changes.push({ at: first, rain: 1, notice: NOTICE / laps });
        if (laps >= 5 && random() < 0.5) this.changes.push({ at: first + 0.3 + random() * 0.1, rain: 0, notice: NOTICE / laps }); // 비가 그치기도 한다
    }

    /** laps바퀴 뒤 노면의 물기. 이미 알린 변화까지만 안다 */
    ahead(laps) {
        const next = this.changes[0], wait = next?.told ? Math.max(0, (next.at - this.share) * this.laps) : Infinity;
        const move = (road, to, n) => to > road ? Math.min(to, road + n * LAP / SOAK) : Math.max(to, road - n * LAP / DRY);
        const now = move(this.road, this.to ?? this.rain, Math.min(laps, wait));
        return laps > wait ? move(now, next.rain, laps - wait) : now;
    }

    /** 노면이 바뀌는 중이거나, 곧 바뀐다고 알렸다 */
    get changing() { return this.road !== (this.to ?? this.rain) || !!this.changes[0]?.told; }

    /** share: 레이스를 얼마나 달렸는지(0~1). 알릴 일을 돌려준다: rain-soon, rain, dry-soon, dry */
    step(dt, share) {
        this.share = share;
        const next = this.changes[0], events = [];
        if (next && !next.told && share > next.at - next.notice) { next.told = true; events.push(next.rain ? 'rain-soon' : 'dry-soon'); }
        if (next && share > next.at) { this.changes.shift(); this.to = next.rain; events.push(next.rain ? 'rain' : 'dry'); }
        const move = (now, to, seconds) => now + Math.max(-dt / seconds, Math.min(dt / seconds, to - now));
        this.rain = move(this.rain, this.to ?? this.rain, FALL);
        this.road = this.rain > this.road ? move(this.road, this.rain, SOAK) : move(this.road, this.rain, DRY);
        return events;
    }
}
