import * as THREE from 'three';
import { MarkRing } from './mark-ring.js';

/** 고무가 묻은 자국: 가장자리는 옅게 풀리고, 결을 따라 줄이 지고, 군데군데 덜 묻는다 */
export function rubber() {
    const material = new THREE.MeshBasicMaterial({ color: 0x0a0a0a, transparent: true, opacity: 0.74, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    material.onBeforeCompile = shader => {
        shader.vertexShader = shader.vertexShader.replace('#include <common>', 'attribute vec3 aMark; varying vec3 vMark;\n#include <common>').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMark = aMark;');
        shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>
            varying vec3 vMark;
            float markHash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
            float markNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(markHash(i), markHash(i + vec2(1, 0)), f.x), mix(markHash(i + vec2(0, 1)), markHash(i + vec2(1, 1)), f.x), f.y); }`)
            .replace('#include <color_fragment>', `#include <color_fragment>
            float across = abs(vMark.x), along = mod(vMark.z, 512.0);
            float lines = markNoise(vec2(vMark.x * 6.0 + 9.0, along * 0.12)), grain = markNoise(vec2(vMark.x * 5.0 + 30.0, along * 2.2));
            float near = 1.0 - smoothstep(0.15, 0.6, fwidth(vMark.x)); // 멀면 결이 자글거리지 않게 고르게 칠한다
            float worn = mix(0.72, (0.5 + 0.5 * lines) * (0.72 + 0.4 * grain) * (0.85 + 0.25 * smoothstep(0.3, 0.75, across)), near);
            diffuseColor.a *= vMark.y * worn * (1.0 - smoothstep(0.62, 1.0, across));`);
    };
    material.customProgramCacheKey = () => 'rubber';
    return material;
}

/** 네 꼭짓점씩 끊어 그리는 띠의 차례 */
export function ribbon(count) { const index = []; for (let k = 0; k < count * 4; k += 4) index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); return index; }

/** 노면의 타이어 자국 */
export class TyreMarks extends MarkRing {
    constructor(scene, count, material) {
        super(count);
        const shape = new THREE.BufferGeometry(); this.parts = [['position', this.at], ['aMark', this.look]].map(([name, array]) => { const a = new THREE.BufferAttribute(array, 3); a.setUsage(THREE.DynamicDrawUsage); shape.setAttribute(name, a); return a; });
        shape.setIndex(ribbon(count));
        this.mesh = new THREE.Mesh(shape, material); this.mesh.name = 'tyre marks'; this.mesh.frustumCulled = false; scene.add(this.mesh);
    }

    /** 바뀐 칸만 그래픽 카드로 보낸다. 아직 못 보낸 것이 있으면 함께 보낸다 */
    render() {
        if (!this.dirty) return;
        const [from, to] = this.dirty; this.dirty = null;
        for (const a of this.parts) {
            const r = a.updateRange, start = r.count < 0 ? from * 12 : Math.min(r.offset, from * 12), end = r.count < 0 ? (to + 1) * 12 : Math.max(r.offset + r.count, (to + 1) * 12);
            r.offset = start; r.count = end - start; a.needsUpdate = true;
        }
    }
}
