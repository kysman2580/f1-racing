// 내 최고 랩을 기록했다가 반투명 차로 다시 보여준다. 차종별로 이 브라우저에만 저장한다.
const SAMPLE = 0.1;
const key = vehicleId => `f1_ghost_v1_${vehicleId}`;

export class Ghost {
    constructor() { this.best = null; this.current = []; }

    load(vehicleId) {
        this.vehicleId = vehicleId;
        this.current = [];
        try {
            const saved = JSON.parse(localStorage.getItem(key(vehicleId)));
            this.best = saved && saved.lapTime > 0 && Array.isArray(saved.samples) && saved.samples.length > 10 ? saved : null;
        } catch (e) { this.best = null; }
    }

    record(lapTime, x, y, z, rotation) {
        if (lapTime < this.current.length * SAMPLE) return;
        this.current.push([Math.round(x * 10) / 10, Math.round(y * 10) / 10, Math.round(z * 10) / 10, Math.round(rotation * 1000) / 1000]);
    }

    startLap() { this.current = []; }

    /** 랩을 마쳤을 때 호출. 기록을 깼으면 true */
    finishLap(lapTime) {
        const samples = this.current;
        this.current = [];
        if (this.best && lapTime >= this.best.lapTime) return false;
        this.best = { lapTime, samples };
        try { localStorage.setItem(key(this.vehicleId), JSON.stringify(this.best)); } catch (e) { /* 저장 공간 부족 */ }
        return true;
    }

    poseAt(lapTime) {
        if (!this.best) return null;
        const { samples } = this.best;
        const f = lapTime / SAMPLE, i = Math.floor(f);
        if (i >= samples.length - 1) return null;
        const a = samples[i], b = samples[i + 1], k = f - i;
        return { x: a[0] + (b[0] - a[0]) * k, y: a[1] + (b[1] - a[1]) * k, z: a[2] + (b[2] - a[2]) * k, rotation: a[3] + (b[3] - a[3]) * k, slope: (b[1] - a[1]) / Math.max(1, Math.hypot(b[0] - a[0], b[2] - a[2])) };
    }
}
