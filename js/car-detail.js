import * as THREE from 'three';
import { FIRST } from './draw-order.js';
import { pickStep, pixelsPerUnit, simplify } from './detail.js';

const STEPS = [0.025, 0.05, 0.1, 0.2, 0.3], MODEL = 1.9 / 8;   // 게임 속 거리로 잰 칸의 크기, 게임 속 길이 → 모형 길이
const known = new WeakMap(), waiting = [];                     // 원본 → 줄인 모형들. 바퀴 넷은 원본 둘을 나눠 쓴다
let busy = false;

function work() {
    const job = waiting.shift(); if (!job) { busy = false; return; }
    job(); setTimeout(work, 30);
}
/** 줄인 모형은 화면이 멈추지 않게 한 단계씩 뒤에서 만든다. 다 되기 전에는 원본을 쓴다 */
function prepare(geometry) {
    if (known.has(geometry)) return;
    const steps = [], { position, normal, aInfo } = geometry.attributes; known.set(geometry, steps);
    STEPS.forEach((cell, i) => waiting.push(() => {
        const index = simplify({ position: position.array, normal: normal.array, info: aInfo.array, index: geometry.index.array }, cell * MODEL), small = new THREE.BufferGeometry();
        for (const name in geometry.attributes) small.setAttribute(name, geometry.attributes[name]);
        small.setIndex(new THREE.BufferAttribute(index, 1)); small.boundingSphere = geometry.boundingSphere; small.boundingBox = geometry.boundingBox;
        steps[i] = small;
    }));
    if (!busy) { busy = true; setTimeout(work, 200); }
}

/** loadRaceCar가 만든 차 한 대. 화면에 보이는 크기에 맞춰 면을 줄인다 */
export class CarDetail {
    constructor(car) {
        const { shell, fittings, wheels } = car.userData.parts;
        this.car = car; this.step = -1;
        this.meshes = [shell, fittings, ...wheels.map(w => w.wheel)].map(mesh => { mesh.renderOrder = FIRST.car; mesh.geometry.computeBoundingSphere(); prepare(mesh.geometry); return { mesh, full: mesh.geometry }; });
    }
    /** pixels: 그리는 화면의 높이. slack: 눈감아 줄 어긋남(점). 가까이서 찬찬히 볼 때는 작게 준다 */
    update(camera, pixels, slack) {
        const far = _at.setFromMatrixPosition(this.car.matrixWorld).distanceTo(camera.position) - 4, want = pickStep(STEPS, pixelsPerUnit(far, pixels, camera.fov), slack);
        for (const { mesh, full } of this.meshes) mesh.geometry = known.get(full)[want] || full;
    }
}
const _at = new THREE.Vector3();
