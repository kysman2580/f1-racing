import { AIRacers } from './ai-racers.js';
import { Broadcast } from './attract.js';

const NOBODY = { progress: -1e6, lateral: 1e3, speed: 0, halfWidth: 0 };

/** 첫 화면 배경에서 달리는 차들 */
export class ShowRace extends AIRacers {
    constructor(line) { super(line, 'normal'); }
    run(dt) { this.step(dt, 10, NOBODY, Infinity); }
    settle(seconds) { for (let t = 0; t < seconds; t += 1 / 30) this.run(1 / 30); }
}

/** 첫 화면 배경(실제 서킷을 달리는 차들의 중계)과 차량 쇼룸의 카메라 */
export class MenuScene {
    /** track(): 지금 서킷의 { openings, edges, ground, facing(출발선에 선 차의 방향) } */
    constructor(line, camera, track) {
        this.line = line;
        this.camera = camera;
        this.track = track;
        this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.angle = 2.5;
        this.held = 0; // 손으로 돌린 뒤 저절로 도는 빠르기가 돌아오기까지 남은 시간(초)
        this.ready = false; // 상대 차를 다 받았는가
        this.reset();
    }

    /** shown: 준비된 차의 수. 카메라는 그 차들만 찍는다 */
    reset(shown = this.broadcast?.shown) {
        this.time = 0; this.cut = true; // 장면이 바뀐 프레임인가
        this.racers = new ShowRace(this.line);
        this.broadcast = new Broadcast(this.line, this.track()); this.broadcast.shown = shown ?? Infinity;
        this.broadcast.begin(this.racers);
        this.racers.settle(1);
    }

    /** 돌려주는 값: 지금 비추는 차의 자세. 장면이 바뀐 프레임이면 cut이 true다 */
    drive(dt) {
        const { camera } = this;
        if (!this.ready) { // 차가 준비되기 전에는 높은 곳에서 코스를 훑는다
            const { line } = this, s = this.broadcast.openings[0] + (this.time += dt) * 9, a = line.sample(s, 0, {}), b = line.sample(s + 170, 0, {});
            this.cut = false; this.setFov(48); camera.position.set(a.x, a.y + 15, a.z); camera.lookAt(b.x, b.y + 9, b.z); this.offset(-0.12, 0);
            return a;
        }
        this.racers.run(dt);
        if (this.calm) { // 움직임을 줄이는 설정이면 장면을 바꾸지 않고 멀리서 따라간다
            const car = this.racers.cars[1], from = this.broadcast.along(car, -36, 0, 18);
            this.setFov(42); camera.position.set(from.x, from.y, from.z); camera.lookAt(car.pose.x, car.pose.y + 1, car.pose.z); this.offset(-0.18, 0.12);
            return car.pose;
        }
        const { from, to, fov, car, cut } = this.broadcast.step(dt, this.racers); this.cut = cut;
        this.setFov(fov);
        camera.position.set(from.x, from.y, from.z);
        camera.lookAt(to.x, to.y, to.z);
        // 차가 왼쪽 글자에 가리지 않게 화면 오른쪽에 둔다.
        this.offset(-0.18, 0.09);
        return car.pose;
    }

    /** 손으로 차를 돌린다. 놓으면 잠시 뒤 다시 천천히 돈다 */
    turn(by) { this.angle += by; this.held = 2.2; }

    /** 차 옆으로 물러설 수 있는 거리. 길이 넓은 쪽에서는 멀리 서야 차가 크게 일그러지지 않는다. side: 왼쪽이 + */
    roomBeside(car, side) {
        const { s, lateral } = this.line.locate(car.x, car.z), [left, right] = this.track().edges(s);
        return Math.max(11, Math.min(18.5, (side > 0 ? left + lateral : right - lateral) + 2.5));
    }

    showroom(dt, car, sidePanel) {
        this.held = Math.max(0, this.held - dt);
        if (!this.calm) this.angle += dt * 0.25 * Math.max(0, 1 - this.held);
        const { camera } = this;
        // 코스 옆의 기둥과 벽에 부딪히지 않게 좁은 쪽 옆으로는 가깝게 돈다. 가까워진 만큼 넓게 잡아 차의 크기는 비슷하다
        const { facing } = this.track(), turn = this.angle - facing, aside = Math.sin(turn) * this.roomBeside(car, Math.sin(turn)), ahead = Math.cos(turn) * 18.5, s = Math.sin(facing), c = Math.cos(facing);
        this.setFov(2 * Math.atan(6.3 / Math.hypot(ahead, aside)) * 180 / Math.PI);
        // 출발선은 오르막이라, 노면에 직각인 쪽을 위로 두어야 옆에서 볼 때 차와 땅이 비스듬하지 않다
        const { slope = 0 } = this.line.sample(this.line.locate(car.x, car.z).s, 0, {}), k = 1 / Math.hypot(1, slope), up = [-s * slope * k, k, -c * slope * k];
        const at = (ahead, aside, high) => [car.x + s * ahead * k + c * aside + up[0] * high, car.y + ahead * slope * k + up[1] * high, car.z + c * ahead * k - s * aside + up[2] * high];
        camera.position.set(...at(ahead, aside, 3));
        camera.up.set(...up); camera.lookAt(...at(0, 0, 0.8)); camera.up.set(0, 1, 0);
        this.offset(sidePanel / 2, -0.055);
    }

    /** x, y: 화면 크기 대비 비율. 양수면 피사체가 왼쪽/위로 간다. */
    offset(x, y) {
        const w = window.innerWidth, h = window.innerHeight;
        this.camera.setViewOffset(w, h, x * w, y * h, w, h);
    }

    setFov(fov) { this.camera.fov = fov; }

    release() {
        this.camera.clearViewOffset();
        this.camera.fov = 65;
        this.camera.updateProjectionMatrix();
    }
}
