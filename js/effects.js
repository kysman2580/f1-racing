import * as THREE from 'three';

const SMOKE = 90;
const MARKS = 500;

/** 타이어 연기와 스키드 마크. 미리 만든 버퍼를 돌려 쓰므로 주행 중 메모리가 늘지 않는다. */
export class TyreEffects {
    constructor(scene) {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 64;
        const g = canvas.getContext('2d');
        const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
        grad.addColorStop(0, 'rgba(255,255,255,0.8)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        g.fillStyle = grad;
        g.fillRect(0, 0, 64, 64);
        const map = this.map = new THREE.CanvasTexture(canvas);
        this.puffs = Array.from({ length: SMOKE }, () => {
            const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
            sprite.visible = false;
            scene.add(sprite);
            return { sprite, life: 0 };
        });
        this.nextPuff = 0;
        this.sparkles = Array.from({ length: 40 }, () => {
            const sprite = this.createGlow(0xffb040, 0.45);
            sprite.visible = false;
            scene.add(sprite);
            return { sprite, life: 0, v: new THREE.Vector3() };
        });
        this.nextSpark = 0;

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
        this.last = null;
    }

    createGlow(color, size) {
        const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.map, color, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
        sprite.scale.setScalar(size);
        return sprite;
    }

    sparks(x, y, z) {
        for (let i = 0; i < 4; i++) {
            const p = this.sparkles[this.nextSpark];
            this.nextSpark = (this.nextSpark + 1) % this.sparkles.length;
            p.life = 1;
            p.sprite.visible = true;
            p.sprite.position.set(x, y, z);
            p.v.set((Math.random() - 0.5) * 24, 3 + Math.random() * 9, (Math.random() - 0.5) * 24);
        }
    }

    /** 뒷바퀴 한쪽에서 연기 한 덩이 (매 스텝 불러도 60%만 나온다) */
    smoke(x, groundY, z, rotation, color = 0xe5e7eb) {
        if (Math.random() >= 0.6) return;
        const fx = Math.sin(rotation), fz = Math.cos(rotation), side = Math.random() < 0.5 ? -1.6 : 1.6;
        const p = this.puffs[this.nextPuff];
        this.nextPuff = (this.nextPuff + 1) % SMOKE;
        p.life = 1;
        p.sprite.visible = true;
        p.sprite.material.color.setHex(color);
        p.sprite.position.set(x - fx * 2.6 - fz * side, groundY + 0.6, z - fz * 2.6 + fx * side);
    }

    /** groundY: 노면 높이, rotation: 차 방향 */
    step(x, groundY, z, rotation, { smoke, mark, dust }) {
        const fx = Math.sin(rotation), fz = Math.cos(rotation), rx = -fz, rz = fx;
        const wheels = [-1.6, 1.6].map(side => [x - fx * 2.6 + rx * side, z - fz * 2.6 + rz * side]);
        if (smoke || dust) this.smoke(x, groundY, z, rotation, dust ? 0x9c8a62 : 0xe5e7eb);
        if (mark) {
            const edge = wheels.map(([wx, wz]) => [wx - rx * 0.4, groundY + 0.06, wz - rz * 0.4, wx + rx * 0.4, groundY + 0.06, wz + rz * 0.4]);
            if (this.last) {
                for (let w = 0; w < 2; w++) {
                    this.positions.array.set([...this.last[w], ...edge[w]], this.nextMark * 12);
                    this.nextMark = (this.nextMark + 1) % MARKS;
                }
                this.positions.needsUpdate = true;
            }
            this.last = edge;
        } else {
            this.last = null;
        }
    }

    render(dt) {
        for (const p of this.sparkles) {
            if (p.life <= 0) continue;
            p.life -= dt * 2.2;
            p.v.y -= 25 * dt;
            p.sprite.position.addScaledVector(p.v, dt);
            p.sprite.visible = p.life > 0;
        }
        for (const p of this.puffs) {
            if (p.life <= 0) continue;
            p.life -= dt * 1.4;
            p.sprite.position.y += dt * 1.8;
            p.sprite.scale.setScalar(2 + (1 - p.life) * 5);
            p.sprite.material.opacity = Math.max(0, p.life * 0.4);
            p.sprite.visible = p.life > 0;
        }
    }

    clear() {
        for (const p of this.sparkles) { p.life = 0; p.sprite.visible = false; }
        for (const p of this.puffs) { p.life = 0; p.sprite.visible = false; }
        this.positions.array.fill(0);
        this.positions.needsUpdate = true;
        this.last = null;
    }
}
