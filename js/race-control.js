// 레이스 운영: 통과 시간으로 재는 간격, 섹터·패스티스트 랩, 추월 모드 배정, 팀 라디오.

const MARK = 50;                    // 간격을 재는 지점 사이 거리
const DETECT_SECONDS = 1;           // 섹터 끝에서 앞차와 이 시간 안이면 추월 모드를 받는다
export const OVERTAKE_SECONDS = 4;

export class RaceControl {
    /** splits: S1·S2가 끝나는 위치(s) */
    constructor(line, splits) {
        this.length = line.length;
        this.cuts = [...splits, line.length];
        this.entries = new Map();
        this.bestSectors = [null, null, null]; // 상대 차들의 최고 기록
        this.fastest = null;                   // { key, name, time }
    }

    key(r) { return r.me ? 'me' : r; }

    entry(r) {
        const key = this.key(r);
        if (!this.entries.has(key)) this.entries.set(key, { marks: [], sectors: 0, sectorStart: 0, lapStart: 0, bestLap: null });
        return this.entries.get(key);
    }

    /** standings: 순위대로 정렬된 { me?, name, progress, finishTime }. 이번 스텝에 일어난 일을 돌려준다. */
    step(time, standings) {
        const events = [];
        for (const r of standings) {
            const e = this.entry(r), k = Math.floor(r.progress / MARK);
            while (e.marks.length <= k) e.marks.push(time);
        }
        standings.forEach((r, i) => {
            if (r.finishTime !== null) return;
            const e = this.entry(r), sector = e.sectors % 3;
            if (r.progress < Math.floor(e.sectors / 3) * this.length + this.cuts[sector]) return;
            const sectorTime = time - e.sectorStart;
            e.sectors++;
            e.sectorStart = time;
            if (!r.me && (this.bestSectors[sector] === null || sectorTime < this.bestSectors[sector])) this.bestSectors[sector] = sectorTime;
            if (sector === 2) {
                const lap = time - e.lapStart;
                if (this.lap(r, time)) events.push({ type: 'fastest', racer: r, time: lap });
            }
            const gap = i > 0 ? this.gap(standings[i - 1], r) : null;
            events.push({ type: 'detect', racer: r, granted: gap !== null && gap < DETECT_SECONDS, ahead: standings[i - 1], behindMe: !!standings[i - 1]?.me });
        });
        return events;
    }

    /** 한 바퀴를 마친 기록을 남긴다. 전체에서 가장 빠르면 true */
    lap(r, time) {
        const e = this.entry(r), lap = time - e.lapStart;
        e.lapStart = time;
        if (e.bestLap === null || lap < e.bestLap) e.bestLap = lap;
        if (this.fastest && lap >= this.fastest.time) return false;
        this.fastest = { key: this.key(r), name: r.name, time: lap };
        return true;
    }

    /** ahead가 같은 지점을 몇 초 먼저 지났는지. 아직 잴 수 없으면 null */
    gap(ahead, behind) {
        const a = this.entry(ahead).marks, b = this.entry(behind).marks, k = b.length - 1;
        // 출발 위치가 서로 다른 첫 지점들은 비교하지 않는다.
        return k < 3 || k >= a.length ? null : Math.max(0, b[k] - a[k]); // 막 순위가 바뀐 순간의 음수는 0으로
    }

    get myBestLap() { return this.entries.get('me')?.bestLap ?? null; }
}

/** 짧은 무전. 너무 자주 나오지 않게 하고, 급한 것(urgent)은 앞의 말이 읽힐 만큼 지나면 바로 이어 보여 준다. */
export class TeamRadio {
    constructor(el, beep) {
        this.el = el;
        this.beep = beep;
        this.reset();
    }

    reset() {
        this.quiet = 0;
        this.left = 0;
        this.waiting = null;
        this.said = new Map();
        this.el.classList.remove('show');
    }

    /** topic이 같은 말은 every초 안에 되풀이하지 않는다. */
    say(topic, text, { urgent = false, every = 12 } = {}) {
        if ((this.said.get(topic) ?? 0) > 0 || (this.quiet > 0 && !urgent)) return;
        this.said.set(topic, every);
        if (this.left > 1.6) { this.waiting = text; return; }
        this.show(text);
    }

    show(text) {
        this.waiting = null;
        this.quiet = 5;
        this.left = 3.8;
        this.el.querySelector('span').textContent = text;
        this.el.classList.add('show');
        this.beep();
    }

    step(dt) {
        this.quiet -= dt;
        for (const [topic, t] of this.said) this.said.set(topic, t - dt);
        if (this.waiting && this.left <= 1.6) this.show(this.waiting);
        if (this.left > 0 && (this.left -= dt) <= 0) this.el.classList.remove('show');
    }
}
