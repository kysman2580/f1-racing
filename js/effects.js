import * as THREE from 'three';
import { Smoke } from './smoke.js';

const _piece = new THREE.Object3D();
/** 벽을 뚫고 가지 않게, 벽으로 파고드는 속도를 뺀다 */
const glance = (vx, vz, n) => { const into = Math.min(0, vx * n.x + vz * n.z); return [vx - n.x * into, vz - n.z * into]; };
const SMOKE = [280, 150]; // PC, 휴대폰
const MARKS = 1000;
const SPARKS = 1000;
const SCUFFS = 240;  // 벽에 남는 자국
const SHARDS = 28;   // 깨져 나가는 조각

/** 타이어 연기와 스키드 마크. 미리 만든 버퍼를 돌려 쓰므로 주행 중 메모리가 늘지 않는다. */
export class TyreEffects {
    constructor(scene, lite) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 64;
        const g = canvas.getContext('2d');
        const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, 'rgba(255,255,255,0.8)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
        this.map = new THREE.CanvasTexture(canvas);
        this.clouds = new Smoke(scene, SMOKE[Number(!!lite)]);
        this.sparkles = Array.from({ length: SPARKS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), base: new THREE.Vector3(), ground: -1e9, fade: 1, size: 1 }));
        this.nextSpark = 0;
        this.streaks = this.createStreaks();
        scene.add(this.streaks);
        // 긁히는 자리의 빛: 노면에 번지는 주황빛과 눈부신 점
        this.scrapes = Array.from({ length: 6 }, () => {
            const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: this.map, color: 0xff4a0c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }));
            pool.rotation.order = 'YXZ';
            const core = this.createGlow(0xffa050, 1);
            pool.visible = core.visible = false;
            scene.add(pool, core);
            return { pool, core, life: 0 };
        });

        this.marks = new THREE.BufferGeometry();
        this.positions = new THREE.BufferAttribute(new Float32Array(MARKS * 4 * 3), 3);
        this.marks.setAttribute('position', this.positions);
        const index = [];
        for (let i = 0; i < MARKS; i++) { const k = i * 4; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
        this.marks.setIndex(index);
        const mesh = new THREE.Mesh(this.marks, new THREE.MeshBasicMaterial({
            color: 0x0a0a0a, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide,
            polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
        }));
        mesh.frustumCulled = false;
        scene.add(mesh);
        this.nextMark = 0;
        this.trails = new Map(); // 차 → 자국이 이어지는 자리

        // 벽을 긁고 간 검은 자국. 타이어 자국과 같은 재질이다
        this.scuffs = new THREE.BufferAttribute(new Float32Array(SCUFFS * 4 * 3), 3);
        const walls = new THREE.BufferGeometry();
        walls.setAttribute('position', this.scuffs);
        walls.setIndex(index.slice(0, SCUFFS * 6));
        this.scuffMesh = new THREE.Mesh(walls, mesh.material);
        this.scuffMesh.frustumCulled = this.scuffMesh.visible = false;
        scene.add(this.scuffMesh);
        this.nextScuff = 0;
        this.lastScuff = null;

        // 세게 박았을 때 튀는 카본 조각
        this.shards = Array.from({ length: SHARDS }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), turn: new THREE.Euler(), spin: new THREE.Vector3(), size: 1, ground: 0 }));
        this.shardMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.08, 0.5), new THREE.MeshBasicMaterial({ color: 0x141518 }), SHARDS);
        this.shardMesh.frustumCulled = this.shardMesh.visible = false;
        scene.add(this.shardMesh);
        this.nextShard = 0;
    }

    createGlow(color, size) {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        sprite.scale.setScalar(size);
        return sprite;
    }

    /** 불꽃 하나하나를 화면을 향한 가는 띠로 그린다. 전부 합쳐 한 번에 그린다. */
    createStreaks() {
        const geometry = new THREE.BufferGeometry(), corner = new Float32Array(SPARKS * 8), index = [];
        for (let i = 0; i < SPARKS; i++) {
            corner.set([0, -1, 0, 1, 1, -1, 1, 1], i * 8);
            const k = i * 4;
            index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        }
        for (const name of ['position', 'aTail']) geometry.setAttribute(name, new THREE.BufferAttribute(new Float32Array(SPARKS * 12), 3).setUsage(THREE.DynamicDrawUsage));
        geometry.setAttribute('aHeat', new THREE.BufferAttribute(new Float32Array(SPARKS * 8), 2).setUsage(THREE.DynamicDrawUsage));
        geometry.setAttribute('aCorner', new THREE.BufferAttribute(corner, 2));
        geometry.setIndex(index);
        const mesh = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
            transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
            vertexShader: `
attribute vec3 aTail; attribute vec2 aCorner, aHeat;
varying float vHeat, vNear; varying vec2 vAt;
void main() {
    vec4 head = modelViewMatrix * vec4(position, 1.0), tail = modelViewMatrix * vec4(aTail, 1.0);
    vec4 spot = mix(head, tail, aCorner.x);
    vec2 way = head.xy * tail.z - tail.xy * head.z; // 화면에서 본 띠의 방향
    way = length(way) > 0.0001 ? normalize(way) : vec2(1.0, 0.0);
    spot.xy += vec2(-way.y, way.x) * aCorner.y * max(0.011 * aHeat.y, -spot.z * 0.0011);
    vHeat = aHeat.x; vAt = aCorner;
    vNear = smoothstep(2.5, 7.0, -head.z); // 카메라 앞을 지나는 불티가 굵은 줄로 보이지 않게
    gl_Position = head.z > -0.5 || tail.z > -0.5 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * spot;
}`,
            fragmentShader: `
varying float vHeat, vNear; varying vec2 vAt;
void main() {
    float body = 1.0 - vAt.x, core = 1.0 - vAt.y * vAt.y;
    // 튀는 순간은 거의 흰색, 식으면서 주황에서 붉은색으로
    vec3 colour = mix(vec3(0.9, 0.1, 0.01), vec3(1.0, 0.36, 0.05), smoothstep(0.0, 0.45, vHeat));
    colour = mix(colour, vec3(1.0, 0.86, 0.66), smoothstep(0.5, 0.95, vHeat) * body);
    gl_FragColor = vec4(colour, body * core * min(1.0, vHeat * 3.0) * vNear);
}`,
        }));
        mesh.frustumCulled = false;
        mesh.visible = false;
        return mesh;
    }

    spark(ground) {
        const p = this.sparkles[this.nextSpark];
        this.nextSpark = (this.nextSpark + 1) % SPARKS;
        p.ground = ground;
        p.base.set(0, 0, 0);
        p.fade = 1.5;
        p.size = 0.6 + Math.random() ** 3 * 1.6;
        return p;
    }

    sparks(x, y, z) {
        for (let i = 0; i < 26; i++) {
            const p = this.spark(-1e9);
            p.life = 0.5 + Math.random() * 0.5;
            p.p.set(x, y, z);
            p.v.set((Math.random() - 0.5) * 30, 3 + Math.random() * 10, (Math.random() - 0.5) * 30);
        }
    }

    /** 벽에 닿은 자리. at: 닿은 점, n: 벽에서 차 쪽으로, (vx, vz): 차의 속도(초당), amount: 0~1, look: WALLS의 한 줄 */
    wall(at, n, ground, vx, vz, amount, look, burst) {
        const [gx, gz] = glance(vx, vz, n), count = Math.round(look.sparks * (burst ? 12 + 60 * amount : 5 * amount));
        for (let i = 0; i < count; i++) {
            const p = this.spark(ground + 0.05), keep = 0.55 + Math.random() * 0.4, out = 1 + Math.random() ** 2 * (burst ? 14 : 6);
            p.life = 0.6 + Math.random() * 0.4; p.fade = 1.5 + Math.random() * 2;
            p.base.set(vx, 0, vz);
            p.p.set(at.x + n.x * 0.1 - vx * Math.random() / 60, ground + 0.35 + Math.random() * 0.5, at.z + n.z * 0.1 - vz * Math.random() / 60);
            p.v.set(gx * keep + n.x * out + (Math.random() - 0.5) * 3, 0.5 + Math.random() * 3 + Math.random() ** 3 * 7, gz * keep + n.z * out + (Math.random() - 0.5) * 3);
        }
        const clouds = burst ? Math.round(1 + 7 * amount * look.dusty) : Math.random() < 0.5 * amount * look.dusty ? 1 : 0;
        for (let i = 0; i < clouds; i++) this.clouds.puff(at.x + n.x * (0.4 + Math.random()), ground + Math.random() * 0.6, at.z + n.z * (0.4 + Math.random()), look.dust, { vx: gx * 0.35 + n.x * 3, vz: gz * 0.35 + n.z * 3, seconds: 1.1 });
    }

    /** 벽을 따라 이어지는 자국. 매 스텝 부르고, 멀리 떨어졌으면 새로 시작한다 */
    scuff(at, n, ground) {
        const x = at.x + n.x * 0.09, z = at.z + n.z * 0.09, last = this.lastScuff;
        const moved = last ? Math.hypot(x - last.x, z - last.z) : 0;
        if (last && moved < 0.5) return;
        if (last && moved < 9) {
            for (const [low, high] of [[0.38, 0.5], [0.6, 0.78]]) {
                this.scuffs.array.set([last.x, last.y + low, last.z, last.x, last.y + high, last.z, x, ground + low, z, x, ground + high, z], this.nextScuff * 12);
                this.nextScuff = (this.nextScuff + 1) % SCUFFS;
            }
            this.scuffs.needsUpdate = this.scuffMesh.visible = true;
        }
        this.lastScuff = { x, y: ground, z };
    }

    shatter(at, n, ground, vx, vz, strength) {
        const [gx, gz] = glance(vx, vz, n);
        for (let i = 0, count = Math.min(SHARDS, Math.round(strength * 26)); i < count; i++) {
            const s = this.shards[this.nextShard], r = () => Math.random() - 0.5, keep = 0.2 + Math.random() * 0.5, out = 3 + Math.random() * 9;
            this.nextShard = (this.nextShard + 1) % SHARDS;
            s.life = 2 + Math.random(); s.ground = ground + 0.04; s.size = 0.1 + Math.random() ** 2 * 0.4;
            s.p.set(at.x + n.x * 0.4, ground + 0.4 + Math.random() * 0.5, at.z + n.z * 0.4);
            s.v.set(gx * keep + n.x * out + r() * 5, 3 + Math.random() * 7, gz * keep + n.z * out + r() * 5);
            s.turn.set(r() * 6, r() * 6, r() * 6); s.spin.set(r() * 30, r() * 30, r() * 30);
        }
    }

    /** 휠 너트에서 튀는 작은 불꽃. (ox, oz): 바퀴 바깥쪽 */
    nut(x, y, z, ox, oz) {
        for (let i = 0; i < 9; i++) {
            const p = this.spark(y - 0.5), a = Math.random() * Math.PI * 2, r = 1.5 + Math.random() * 4;
            p.life = 0.55 + Math.random() * 0.35; p.fade = 2.4; p.size *= 0.5;
            p.p.set(x, y, z);
            p.v.set(ox * 2 + -oz * Math.cos(a) * r, Math.sin(a) * r + 1.5, oz * 2 + ox * Math.cos(a) * r);
        }
    }

    /** 차 바닥이 긁히는 동안 매 스텝 부른다. speed: 초당 이동 거리, power: 0~1, slope: 오르막 기울기 */
    scrape(x, groundY, z, rotation, speed, power = 1, slot = 0, slope = 0) {
        const fx = Math.sin(rotation), fz = Math.cos(rotation), count = Math.round(4 + 22 * power);
        for (let i = 0; i < count; i++) {
            const p = this.spark(groundY + 0.03 - slope * 3), side = (Math.random() < 0.5 ? -0.42 : 0.42) + (Math.random() - 0.5) * 0.5;
            // 대부분은 낮게 깔리고 몇 개만 높이 튄다
            const wild = Math.random() ** 3, keep = speed * (0.95 - Math.random() * 0.22), spread = side * 3 + (Math.random() - 0.5) * (4 + wild * 14), up = 0.6 + Math.random() * 2.6 + wild * 9, age = Math.random() / 60;
            p.life = 1;
            p.fade = 1.6 + Math.random() * 3.4;
            p.base.set(fx * speed, 0, fz * speed);
            p.v.set(fx * keep - fz * spread, up, fz * keep + fx * spread);
            const back = 1.6 + Math.random() * 0.9 - keep * age;
            p.p.set(x - fx * (back + speed * age * 2) - fz * side, groundY + 0.05 - slope * back, z - fz * (back + speed * age * 2) + fx * side);
        }
        const light = this.scrapes[slot % this.scrapes.length], flicker = 0.7 + Math.random() * 0.5;
        light.life = power * flicker;
        light.pool.rotation.set(-Math.PI / 2 - Math.atan(slope), rotation, 0);
        light.pool.position.set(x - fx * 3.2, groundY + 0.32 - slope * 3.2, z - fz * 3.2);
        light.core.position.set(x - fx * 2.5, groundY + 0.42 - slope * 2.5, z - fz * 2.5);
        light.pool.scale.setScalar(5 + 3 * flicker);
        light.core.scale.setScalar(0.35 + 0.45 * flicker);
    }

    /** 뒷바퀴에서 나는 연기나 먼지. 매 스텝 부른다. speed: 차의 빠르기(단위/초). 빠를수록 차를 따라 길게 이어진다 */
    smoke(x, groundY, z, rotation, color = 0xe5e7eb, speed = 0) {
        const fx = Math.sin(rotation), fz = Math.cos(rotation), fast = Math.min(1, speed / 150);
        for (const side of [-1.6, 1.6]) if (Math.random() < 0.35 + 0.55 * fast) this.clouds.puff(x - fx * 2.8 - fz * side, groundY, z - fz * 2.8 + fx * side, color, { vx: fx * speed * 0.5, vz: fz * speed * 0.5, stretch: speed * 0.034, size: 0.6 + 0.2 * fast, grow: 2.4 + 1.4 * fast, seconds: 0.9 - 0.35 * fast, strength: 0.4 - 0.12 * fast });
    }

    /** 출발할 때 헛도는 뒷바퀴: 바퀴 뒤에 낮게 깔렸다 곧 흩어지는 연기와 노면의 자국. 여러 대가 함께 출발해도 앞차가 비쳐 보일 만큼 옅다. 매 스텝 부른다. amount: 헛도는 정도 0~1, dry: 마른 노면 */
    burnout(key, x, groundY, z, rotation, amount, dry) {
        if (amount < 0.05) return this.lift(key);
        const fx = Math.sin(rotation), fz = Math.cos(rotation);
        if (dry) this.lay(key, x, groundY, z, rotation);
        for (const side of [-1.6, 1.6]) if (Math.random() < 0.34 * amount) this.clouds.puff(x - fx * 3.1 - fz * side, groundY, z - fz * 3.1 + fx * side, 0xdfe2e6, { vx: -fx * 5 * amount - fz * side * 0.7, vz: -fz * 5 * amount + fx * side * 0.7, stretch: 1, size: 0.55, grow: 2.2, seconds: 1.1, up: 0.1, fall: 0.4, strength: (dry ? 0.38 : 0.18) * (0.4 + 0.6 * amount) });
    }

    /** 뒷바퀴 둘의 타이어 자국을 잇는다. key: 차마다 하나 */
    lay(key, x, groundY, z, rotation) {
        const fx = Math.sin(rotation), fz = Math.cos(rotation), rx = -fz, rz = fx, last = this.trails.get(key);
        if (last && Math.hypot(x - last.x, z - last.z) < 0.35) return;
        const edges = [-1.6, 1.6].map(side => { const wx = x - fx * 2.6 + rx * side, wz = z - fz * 2.6 + rz * side; return [wx - rx * 0.4, groundY + 0.06, wz - rz * 0.4, wx + rx * 0.4, groundY + 0.06, wz + rz * 0.4]; });
        if (last) {
            edges.forEach((edge, w) => { this.positions.array.set([...last.edges[w], ...edge], this.nextMark * 12); this.nextMark = (this.nextMark + 1) % MARKS; });
            this.positions.needsUpdate = true;
        }
        this.trails.set(key, { x, z, edges });
    }
    /** 자국을 끊는다 */
    lift(key) { this.trails.delete(key); }

    /** groundY: 노면 높이, rotation: 차 방향 */
    step(x, groundY, z, rotation, { smoke, mark, dust, speed = 0 }) {
        if (smoke || dust) this.smoke(x, groundY, z, rotation, dust ? 0x9c8a62 : 0xe5e7eb, speed);
        if (mark) this.lay('me', x, groundY, z, rotation); else this.lift('me');
    }

    render(dt) {
        const { position, aTail, aHeat } = this.streaks.geometry.attributes;
        let alive = false;
        this.sparkles.forEach((p, i) => {
            if (p.life <= 0 && !aHeat.array[i * 8]) return;
            alive = true;
            p.life = Math.max(0, p.life - dt * p.fade);
            const drag = Math.exp(-1.1 * dt);
            p.v.x *= drag;
            p.v.z *= drag;
            p.v.y -= 22 * dt;
            p.p.addScaledVector(p.v, dt);
            if (p.p.y < p.ground && p.v.y < 0) { p.p.y = p.ground; p.v.y *= -0.45; }
            for (let k = i * 4; k < i * 4 + 4; k++) {
                position.setXYZ(k, p.p.x, p.p.y, p.p.z);
                // 카메라가 차와 함께 움직이므로 차에 대한 상대 속도만큼 꼬리가 생긴다
                aTail.setXYZ(k, p.p.x - (p.v.x - p.base.x) * 0.016, p.p.y - p.v.y * 0.016, p.p.z - (p.v.z - p.base.z) * 0.016);
                aHeat.setXY(k, p.life, p.size);
            }
        });
        for (const light of this.scrapes) {
            light.life = Math.max(0, light.life - dt * 7);
            light.pool.visible = light.core.visible = light.life > 0;
            light.pool.material.opacity = light.life * 0.42;
            light.core.material.opacity = Math.min(1, light.life);
        }
        this.streaks.visible = alive;
        if (alive) position.needsUpdate = aTail.needsUpdate = aHeat.needsUpdate = true;
        this.tumble(dt);
        this.clouds.render(dt);
    }

    tumble(dt) {
        if (!this.shardMesh.visible && !this.shards.some(s => s.life > 0)) return;
        let alive = false;
        this.shards.forEach((s, i) => {
            if (s.life > 0) {
                alive = true;
                s.life -= dt;
                s.v.y -= 26 * dt;
                s.p.addScaledVector(s.v, dt);
                s.turn.x += s.spin.x * dt; s.turn.y += s.spin.y * dt; s.turn.z += s.spin.z * dt;
                if (s.p.y < s.ground) { s.p.y = s.ground; s.v.y *= -0.35; s.v.x *= 0.55; s.v.z *= 0.55; s.spin.multiplyScalar(0.5); }
            }
            _piece.position.copy(s.p);
            _piece.rotation.copy(s.turn);
            _piece.scale.setScalar(s.life > 0 ? s.size * Math.min(1, s.life * 3) : 0);
            _piece.updateMatrix();
            this.shardMesh.setMatrixAt(i, _piece.matrix);
        });
        this.shardMesh.instanceMatrix.needsUpdate = true;
        this.shardMesh.visible = alive;
    }

    clear() {
        for (const s of this.shards) s.life = 0;
        this.shardMesh.visible = this.scuffMesh.visible = false;
        this.scuffs.array.fill(0);
        this.scuffs.needsUpdate = true;
        this.lastScuff = null;
        for (const p of this.sparkles) p.life = 0;
        this.streaks.geometry.attributes.aHeat.array.fill(0);
        this.streaks.visible = false;
        for (const light of this.scrapes) { light.life = 0; light.pool.visible = light.core.visible = false; }
        this.clouds.clear();
        this.positions.array.fill(0);
        this.positions.needsUpdate = true;
        this.trails.clear();
    }
}
