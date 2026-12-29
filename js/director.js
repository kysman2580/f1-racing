// 중계 카메라: 출발 전 그리드 소개, 피트스톱, 결승 장면. 장면마다 카메라를 어디에 두고 어디를 볼지만 정한다.

export const INTRO_SECONDS = 6.2, FINALE_SECONDS = 5.2;
const ease = t => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;

/** 차 기준 자리(오른쪽, 위, 앞) → 월드 좌표 */
const beside = (p, right, up, front) => { const s = Math.sin(p.heading), c = Math.cos(p.heading); return [p.x - c * right + s * front, p.y + up, p.z + s * right + c * front]; };

export class Director {
    constructor(camera) { this.camera = camera; this.scene = null; }

    /** scene: { kind, line, ... }. 한 장면이 끝나면 done()을 부른다 */
    play(scene) { this.scene = { time: 0, shot: -1, ...scene }; this.cut = true; }
    stop() { this.scene = null; this.cut = true; }
    is(kind) { return this.scene?.kind === kind; }

    /** 카메라를 맡고 있으면 true. me: 플레이어 차의 { x, y, z, heading } */
    step(dt, me) {
        const { scene } = this;
        if (!scene) return false;
        scene.time += dt;
        const view = this[scene.kind](scene, me, scene.time);
        if (!view) { this.stop(); scene.done?.(); return false; }
        const [shot, from, to, fov] = view, { camera } = this;
        if (shot !== scene.shot) { scene.shot = shot; this.cut = true; }
        camera.position.set(...from);
        camera.lookAt(...to);
        if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); }
        return true;
    }

    /** 맨 앞줄 → 그리드 위 → 내 차 뒤 */
    intro({ line, front }, me, t) {
        if (t >= INTRO_SECONDS) return null;
        if (t < 2.3) {
            const k = t / 2.3, p = line.sample(front + mix(15, 24, k), mix(-7.5, 1, k)), q = line.sample(front - 14, 0);
            return [0, [p.x, p.y + mix(1.1, 2, k), p.z], [q.x, q.y + 1.2, q.z], 38];
        }
        if (t < 4.2) {
            const k = (t - 2.3) / 1.9, s = mix(front + 8, front - 62, ease(k)), p = line.sample(s, -9), q = line.sample(s - 34, 2);
            return [1, [p.x, p.y + mix(13, 9, k), p.z], [q.x, q.y, q.z], 52];
        }
        const k = ease((t - 4.2) / 2), a = mix(2.5, Math.PI, k), far = mix(9, 15, k);
        const [x, , z] = beside(me, -Math.sin(a) * far, 0, Math.cos(a) * far), ahead = beside(me, 0, mix(0.7, 1.6, k), mix(0, 22, k));
        return [2, [x, me.y + mix(1.3, 5, k), z], ahead, mix(44, 62, k)];
    }

    /** 정비 칸 옆에서. 차가 떠나면 끝난다. low: 휴대폰은 아래쪽에 타이어 고르는 창이 있어 차를 위로 올려 잡는다 */
    pitstop({ box, run, low }, me, t) {
        if (run().stage !== 'stop') return null;
        const k = Math.min(1, t / 2.6), down = low ? 0.3 : 0; // 망원으로 사람 눈높이에서 당겨 잡는다. 위에서 내려다보면 장난감처럼 보인다
        if (run().timer < 1.3) { const j = Math.min(1, (1.3 - run().timer) / 1.3); return [1, beside(box, mix(-9.5, -8.2, j), 1.15, mix(-9, -8, j)), beside(box, mix(-0.9, -0.6, j), 1.25 - down, mix(-1.8, -0.8, j)), 37]; }
        return [0, beside(box, mix(-9.6, -8.4, k), mix(1.75, 1.55, k), mix(15, 13.6, k)), beside(box, -0.4, 1.85 - down, 1.7), 29];
    }

    /** 결과 창이 떠 있는 동안. 창이 왼쪽을 쓰므로 차는 오른쪽에 두고 앞을 천천히 오간다. 카메라는 늘 길 안쪽의 넓은 쪽에 선다. shift: 차를 오른쪽으로 미는 만큼 */
    result(scene, me, t) {
        const { line, shift } = scene, { s, lateral } = line.locate(me.x, me.z), a = 0.62 + 0.2 * Math.sin(t * 0.16), side = scene.side ||= lateral > 0 ? -1 : 1;
        const p = line.sample(s + Math.cos(a) * 11.5, 0), edge = side > 0 ? p.right : p.left, q = line.sample(s + Math.cos(a) * 11.5, side * Math.min(edge - 2.5, side * lateral + Math.sin(a) * 11.5));
        const dx = me.x - q.x, dz = me.z - q.z, far = Math.hypot(dx, dz);
        return [2, [q.x, q.y + 1.5, q.z], [me.x + dz / far * shift, me.y + 1.25, me.z - dx / far * shift], 40];
    }

    /** 결승선을 넘는 차를 길가에서 잡고, 이어서 차 앞에서 함께 달린다 */
    finale({ line, s }, me, t) {
        if (t < 1.5) {
            const p = line.sample(s + 175, -6);
            return [0, [p.x, p.y + 1.7, p.z], [me.x, me.y + 0.8, me.z], mix(30, 46, t / 1.5)];
        }
        const a = 0.42 - (t - 1.5) * 0.13; // 앞에서 뒤를 보면 직선 위 하늘이 열려 불꽃이 보인다
        return [1, beside(me, Math.sin(a) * 13, 1.2, Math.cos(a) * 14), [me.x, me.y + 3.4, me.z], 58];
    }
}
