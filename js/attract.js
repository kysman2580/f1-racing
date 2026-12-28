// 첫 화면의 중계 카메라. 붙어 달리는 두 차를 골라, 앞이 가리지 않는 자리에서만 찍는다.
// 카메라는 늘 양쪽 방호벽 사이에 둔다. 그 밖은 나무와 울타리라 화면이 가린다. 그림과 상관없는 계산이라 테스트에서도 그대로 쓴다.

const GRID = [0, 15, 48, 62, 104];       // 한 구간을 시작할 때 차들이 벌어진 거리
const TOUR = 24;                         // 한 구간에 머무는 시간(초). 지나면 다음 볼거리로 옮긴다
const ORDER = ['lead', 'post', 'onboard', 'heli', 'kerb', 'chase', 'post', 'crane', 'front'];
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), ease = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const DEGREES = 180 / Math.PI;

export class Broadcast {
    /** openings: 구간을 시작할 자리 [s], edges(s): 레이싱 라인에서 도로 끝까지 [왼쪽, 오른쪽], ground(x, z): 땅 높이나 null */
    constructor(line, { openings, edges, ground = () => null }) {
        Object.assign(this, { line, openings, edges, ground });
        this.stop = 0; this.turn = 0; this.shot = null; this.shown = Infinity;
    }

    /** 다음 볼거리로 차들을 옮긴다 */
    begin(racers) {
        const at = this.openings[this.stop++ % this.openings.length];
        racers.cars.forEach((c, i) => { c.progress = at - GRID[i]; c.lateral = i % 2 ? 1.5 : -1.5; c.view = null; c.spin = null; c.speed = c.profile[this.line.indexAt(this.line.wrap(c.progress))] * 0.92; });
        this.toured = 0; this.shot = null;
    }

    gap(from, to) { const d = this.line.wrap(to - from); return d > this.line.length / 2 ? d - this.line.length : d; }

    /** 가장 가까이 붙은 두 차 [앞, 뒤] */
    battle(cars) {
        const running = cars.filter(c => !c.spin && c.speed > 20).sort((a, b) => this.gap(a.progress, b.progress));
        let best = null, least = Infinity;
        for (let i = 0; i + 1 < running.length; i++) { const d = this.gap(running[i + 1].progress, running[i].progress); if (d > 6 && d < least) { least = d; best = [running[i], running[i + 1]]; } }
        return best || [running[0] || cars[0], running[1] || cars[1]];
    }

    /** 카메라와 차 사이가 트여 있는가: 이은 선이 방호벽 안쪽과 길 위에만 있어야 한다 */
    clear(from, to) {
        const far = Math.hypot(to.x - from.x, to.z - from.z), steps = Math.ceil(far / 12); let hint = this.line.locate(from.x, from.z).index;
        for (let k = 0; k <= steps; k++) {
            const f = k / Math.max(1, steps), at = this.line.locate(mix(from.x, to.x, f), mix(from.z, to.z, f), hint), [left, right] = this.edges(at.s); hint = at.index;
            if (at.lateral < -left - 4.5 || at.lateral > right + 4.5) return false;
            if (mix(from.y, to.y, f) < this.line.points[at.index][1] + 0.35) return false;
        }
        return true;
    }

    /** 길가의 카메라 자리. lead만큼 앞에서부터 차가 지나갈 때까지 계속 보여야 한다 */
    post(car, { high, out, leads, trail }) {
        for (const lead of leads) for (const side of this.turn % 2 ? [1, -1] : [-1, 1]) {
            const s = car.progress + lead, [left, right] = this.edges(this.line.wrap(s)), at = this.line.sample(s, side * ((side < 0 ? left : right) + out), {});
            const near = this.line.locate(at.x, at.z), [l, r] = this.edges(near.s); if (near.lateral >= -l && near.lateral <= r) continue; // 헤어핀에서는 길가가 건너편 도로 위일 수 있다
            const floor = this.ground(at.x, at.z); if (floor !== null && Math.abs(floor - at.y) > 1.6) continue;
            const from = { x: at.x, y: Math.max(at.y, floor ?? at.y) + high, z: at.z };
            let seen = true; for (let d = 0; seen && d <= lead + trail; d += 25) { const p = this.line.sample(car.progress + d, 0, {}); seen = this.clear(from, { x: p.x, y: p.y + 1, z: p.z }); }
            if (seen) return { from, end: s + trail };
        }
        return null;
    }

    /** 함께 달리는 장면이 앞으로 seconds초 동안 막히지 않을지 내다본다 */
    lasts(shot, seconds = 4) {
        const { car } = shot, lat = car.view?.lat ?? car.lateral;
        for (let t = 0; t <= seconds; t += 0.4) {
            const progress = car.progress + car.speed * t, pose = this.line.sample(progress, lat, {}), view = this.frame({ ...shot, time: shot.time + t, car: { progress, lateral: lat, pose } });
            if (!this.clear(view.from, view.to)) return false;
        }
        return true;
    }

    /** 다음 장면을 고른다. 조건이 맞지 않는 장면은 건너뛴다 */
    pick(cars) {
        const [front, back] = this.battle(cars), alone = (car, from, to) => !cars.some(c => { const g = this.gap(car.progress, c.progress); return c !== car && g > from && g < to; });
        for (let k = 0; k < ORDER.length; k++) {
            const kind = ORDER[this.turn++ % ORDER.length], shot = { kind, time: 0, seconds: 6, car: front, side: this.turn % 2 ? 1 : -1 };
            if (kind === 'post') { const p = this.post(front, { high: 2.1, out: 3, leads: [420, 330, 260, 200, 150], trail: 110 }); if (p) return Object.assign(shot, p, { seconds: 8 }); }
            else if (kind === 'crane') { const p = this.post(front, { high: 9, out: 2.5, leads: [300, 230, 170], trail: 110 }); if (p) return Object.assign(shot, p, { seconds: 8 }); }
            else if (kind === 'kerb') { const p = front.speed < 125 && this.post(front, { high: 0.8, out: 1.6, leads: [220, 160, 120], trail: 70 }); if (p) return Object.assign(shot, p, { seconds: 8 }); }
            else if (kind === 'lead') { if (alone(front, 0, 50) && this.lasts(shot)) return shot; }
            else if (kind === 'front') { if (alone(front, 0, 70) && this.lasts(shot)) return Object.assign(shot, { seconds: 6.5 }); }
            else if (kind === 'chase') { shot.car = back; if (alone(back, -40, 0) && this.lasts(shot)) return shot; }
            else if (kind === 'onboard') { const g = this.gap(back.progress, front.progress); if (g > 9 && g < 45) return Object.assign(shot, { car: back }); }
            else if (this.lasts(shot)) return Object.assign(shot, { seconds: 6.5 });
        }
        return { kind: 'onboard', time: 0, seconds: 6, car: front, side: 1 };
    }

    /** 달리는 차와 함께 움직이는 자리. 도로 밖으로 나가지 않는다 */
    along(car, ahead, aside, up) {
        const s = car.progress + ahead, [left, right] = this.edges(this.line.wrap(s)), p = this.line.sample(s, clamp((car.view?.lat ?? car.lateral) + aside, -left - 1, right + 1), {});
        return { x: p.x, y: p.y + up, z: p.z };
    }

    frame(shot) {
        const { kind, car, side, time } = shot, { pose } = car, k = ease(time / shot.seconds), at = (up, ahead = 0) => ({ x: pose.x + Math.sin(pose.heading) * ahead, y: pose.y + up + pose.slope * ahead, z: pose.z + Math.cos(pose.heading) * ahead });
        if (kind === 'lead') return { from: this.along(car, mix(15, 11.5, k), side * mix(2.2, 5, k), mix(1.5, 2.2, k)), to: at(1), fov: 46 };
        if (kind === 'front') return { from: this.along(car, mix(46, 36, k), side * 2, mix(11, 6, k)), to: at(1, -6), fov: 34 };
        if (kind === 'chase') return { from: this.along(car, -mix(13, 16, k), side * mix(3.4, 1, k), mix(2.3, 4.2, k)), to: at(1.2, 7), fov: 52 };
        if (kind === 'heli') return { from: this.along(car, -mix(40, 30, k), side * mix(5, 1, k), mix(21, 16, k)), to: at(0.5, 9), fov: 40 };
        if (kind === 'onboard') { const eye = at(2.75, -1.1); return { from: eye, to: at(1.7, 14), fov: 64 }; }
        // 길가의 카메라: 멀리 있을 때는 당기고, 지나갈 때는 넓게 잡는다
        const { from } = shot, to = at(0.9), far = Math.hypot(to.x - from.x, to.y - from.y, to.z - from.z), wide = kind === 'kerb' ? 11 : kind === 'crane' ? 15 : 12;
        return { from, to, fov: clamp(2 * Math.atan(wide / far) * DEGREES, 5.5, kind === 'kerb' ? 62 : 48) };
    }

    /** 다른 차가 카메라에 닿을 만큼 가까운가 */
    crowded(shot, { from }, cars) { return shot.kind !== 'onboard' && cars.some(c => Math.hypot(c.pose.x - from.x, c.pose.y + 0.6 - from.y, c.pose.z - from.z) < 5.2); }
    blocked(shot, { from, to }) { return shot.kind !== 'onboard' && !this.clear(from, to); }

    /** 한 프레임. racers는 이미 움직인 뒤다. { from, to, fov, cut, car } */
    step(dt, racers) {
        const cars = racers.cars.slice(0, this.shown); this.toured += dt;
        const { shot } = this;
        if (shot) {
            shot.time += dt;
            const view = this.frame(shot), past = shot.end !== undefined && this.gap(shot.end, shot.car.progress) > 0;
            // 잠깐 스치는 것은 봐주고, 계속 막히면 끝낸다. 장면이 깜빡이듯 바뀌지 않게 한다
            shot.hidden = this.blocked(shot, view) ? (shot.hidden || 0) + dt : 0;
            const over = past || (shot.time > 1.5 && (shot.car.spin || shot.hidden > 0.5));
            if (shot.time < shot.seconds && !over && !this.crowded(shot, view, cars)) return { ...view, cut: false, car: shot.car, kind: shot.kind };
        }
        if (this.toured > TOUR) { this.begin(racers); racers.settle(1); }
        // 새 장면의 첫 화면부터 깨끗해야 한다
        for (let k = 0; k < ORDER.length; k++) { this.shot = this.pick(cars); const view = this.frame(this.shot); if (!this.crowded(this.shot, view, cars) && !this.blocked(this.shot, view) || k === ORDER.length - 1) return { ...view, cut: true, car: this.shot.car, kind: this.shot.kind }; }
    }
}
