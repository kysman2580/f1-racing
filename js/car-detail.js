import * as THREE from 'three';
import { FIRST } from './draw-order.js';
import { pickStep, pixelsPerUnit, simplify } from './detail.js';

const STEPS = [0.025, 0.05, 0.1, 0.2, 0.3], MODEL = 1.9 / 8;   // 게임 속 거리로 잰 칸의 크기, 게임 속 길이 → 모형 길이
const known = new WeakMap(), asked = new Map();                // 원본 → 줄인 모형들(바퀴 넷은 원본 둘을 나눠 쓴다), 번호 → 다 됐을 때 할 일
let helper = null, last = 0;

function answer({ data: { id, step, index } }) { asked.get(id)(step, index); if (step === STEPS.length - 1) asked.delete(id); }
function ask(shape, cells, made) {
    const id = ++last; asked.set(id, made);
    const here = () => cells.forEach((cell, step) => setTimeout(() => { if (asked.has(id)) answer({ data: { id, step, index: simplify(shape, cell) } }); }, 200 + 60 * step));
    if (helper === false) return here();
    helper ||= Object.assign(new Worker(new URL('./detail-worker.js', import.meta.url), { type: 'module' }), { onmessage: answer });
    helper.addEventListener('error', () => { helper = false; here(); }, { once: true }); // 작업자를 못 쓰는 브라우저에서는 여기서 하나씩 한다
    helper.postMessage({ id, shape, cells });
}
/** 줄인 모형은 화면이 멈추지 않게 다른 스레드에서 만든다. 다 되기 전에는 원본을 쓴다 */
function prepare(mesh, ready) {
    const { geometry } = mesh; if (known.has(geometry)) return;
    const steps = [], { position, normal, aInfo } = geometry.attributes; known.set(geometry, steps);
    ask({ position: position.array, normal: normal.array, info: aInfo.array, index: geometry.index.array }, STEPS.map(cell => cell * MODEL), async (step, index) => {
        const small = new THREE.BufferGeometry();
        for (const name in geometry.attributes) small.setAttribute(name, geometry.attributes[name]);
        small.setIndex(new THREE.BufferAttribute(index, 1)); small.boundingSphere = geometry.boundingSphere; small.boundingBox = geometry.boundingBox;
        const twin = new THREE.Mesh(small, mesh.material); twin.castShadow = mesh.castShadow; twin.receiveShadow = mesh.receiveShadow;
        await ready(twin); steps[step] = small;
    });
}

/** loadRaceCar가 만든 차 한 대. 화면에 보이는 크기에 맞춰 면을 줄인다 */
export class CarDetail {
    /** ready(메시): 줄인 모형을 쓰기 전에 그래픽 메모리에 올려 두는 일 */
    constructor(car, ready = () => {}) {
        const { shell, fittings, wheels } = car.userData.parts;
        this.car = car; this.step = -1;
        this.meshes = [shell, fittings, ...wheels.map(w => w.wheel)].map(mesh => { mesh.renderOrder = FIRST.car; mesh.geometry.computeBoundingSphere(); prepare(mesh, ready); return { mesh, full: mesh.geometry }; });
    }
    /** pixels: 그리는 화면의 높이. slack: 눈감아 줄 어긋남(점). 가까이서 찬찬히 볼 때는 작게 준다 */
    update(camera, pixels, slack) {
        const far = _at.setFromMatrixPosition(this.car.matrixWorld).distanceTo(camera.position) - 4, want = pickStep(STEPS, pixelsPerUnit(far, pixels, camera.fov), slack);
        for (const { mesh, full } of this.meshes) mesh.geometry = known.get(full)[want] || full;
    }
}
const _at = new THREE.Vector3();
