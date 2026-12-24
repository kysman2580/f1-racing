import { AIRacers } from './ai-racers.js';

const SHOT_SECONDS = 7;

/** 첫 화면 배경(실제 서킷을 달리는 차들)과 차량 쇼룸의 카메라 */
export class MenuScene {
    constructor(line, camera) {
        this.line = line;
        this.camera = camera;
        this.calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
        this.angle = 2.5;
        this.spin = true;
        this.reset();
    }

    reset() {
        this.racers = new AIRacers(this.line, 'normal');
        // 이미 달리고 있는 상태로 시작한다. 코스 앞부분의 긴 구간에 흩어 놓는다.
        this.racers.cars.forEach((c, i) => { c.progress = 2700 - i * 26; c.speed = 120; });
        this.time = 0;
        this.shot = -1;
    }

    drive(dt) {
        this.time += dt;
        this.racers.step(dt, 10, { progress: -1e6, lateral: 1e3, speed: 0, halfWidth: 0 }, Infinity);
        const target = this.racers.cars[1].pose;
        const shot = Math.floor(this.time / SHOT_SECONDS) % 3;
        const cut = shot !== this.shot;
        this.shot = shot;
        const { camera } = this;
        this.setFov(this.calm ? 50 : [38, 55, 46][shot]);
        if (this.calm || shot === 2) {
            // 헬리콥터 시점
            const a = target.heading + 2.4 + (this.calm ? 0 : this.time * 0.05);
            camera.position.set(target.x + Math.sin(a) * 34, target.y + 19, target.z + Math.cos(a) * 34);
        } else if (shot === 0) {
            // 코스 옆에 세워 둔 카메라가 지나가는 차를 따라 돈다.
            if (cut) this.post = this.line.sample(this.racers.cars[1].progress + 330, -7);
            camera.position.set(this.post.x, this.post.y + 2.2, this.post.z);
        } else {
            // 앞에서 끌고 가는 카메라
            camera.position.set(target.x + Math.sin(target.heading + 0.32) * 17, target.y + 2.6, target.z + Math.cos(target.heading + 0.32) * 17);
        }
        camera.lookAt(target.x, target.y + 1.2, target.z);
        // 차가 왼쪽 글자에 가리지 않게 화면 오른쪽에 둔다.
        this.offset(-0.18, 0.12);
        return target;
    }

    showroom(dt, car, sidePanel) {
        if (this.spin && !this.calm) this.angle += dt * 0.25;
        const { camera } = this;
        this.setFov(36);
        const r = 16.5;
        camera.position.set(car.x + Math.sin(this.angle) * r, car.y + 3.6, car.z + Math.cos(this.angle) * r);
        camera.lookAt(car.x, car.y + 0.8, car.z);
        this.offset(sidePanel / 2, -0.01);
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
