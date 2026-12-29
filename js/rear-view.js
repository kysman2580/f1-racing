import * as THREE from 'three';

/** 거울에서는 알아보기 어려운 건물과 철조망 기둥 */
const SKIP = /bldg|bldn|brkhs|tent|fncposts|gurder|concrt|mtla/i;
const SKY = new THREE.Color(0x9cc3e6);
const WIDE = Math.tan(41 * Math.PI / 180); // 가로로 82도
const _offset = new THREE.Vector3(), _clear = new THREE.Color();

/** 거울에 비칠 뒤쪽 화면과, 버튼을 누르는 동안의 뒤돌아보기 */
export class RearView {
    constructor(renderer, lite) {
        this.renderer = renderer;
        this.interval = lite ? 3 : 2;   // 몇 프레임마다 한 번 그릴지
        this.frame = 0;
        this.target = new THREE.WebGLRenderTarget(lite ? 512 : 896, lite ? 88 : 154);
        this.target.texture.encoding = THREE.sRGBEncoding;
        // 가까운 뒤차가 중요하므로 멀리 있는 산과 하늘은 그리지 않는다.
        this.mirror = new THREE.PerspectiveCamera(15, 5.8, 0.5, 1100);
        this.behind = new THREE.PerspectiveCamera(66, 1, 0.5, 90000);
        this.behind.layers.enable(1);
        this.steady = null; // 뒤돌아보는 동안의 방향. 차의 잔떨림을 거른다
    }

    /** 모델은 +z가 앞이고 카메라는 -z를 보므로, 차와 같은 방향이면 뒤를 본다. */
    place(camera, car, height, forward) {
        camera.quaternion.copy(car.quaternion);
        camera.position.copy(car.position).add(_offset.set(0, height, forward).applyQuaternion(car.quaternion));
    }

    /** slow: 기기가 버거워하면 더 띄엄띄엄 그린다. */
    renderMirror(scene, car, slow) {
        if (this.frame++ % (this.interval + (slow ? 2 : 0))) return;
        const { renderer } = this, shadows = renderer.shadowMap.autoUpdate, alpha = renderer.getClearAlpha(), background = scene.background;
        renderer.getClearColor(_clear);
        const before = renderer.getRenderTarget();
        this.place(this.mirror, car, 1.35, 0.6);
        if (!this.skipped?.length) {
            this.skipped = [];
            scene.traverse(m => { if (m.isMesh && !Array.isArray(m.material) && SKIP.test(m.material.name)) this.skipped.push(m); });
        }
        // 비구름은 거울이 보는 거리보다 멀리 있다. 맑은 하늘을 감추고 안개색으로 채운다.
        const stormy = scene.fog.near < 200, sky = this.sky ||= scene.getObjectByName('clear sky'), shown = sky?.visible;
        if (sky) sky.visible = shown && !stormy;
        for (const m of this.skipped) m.visible = false;
        car.visible = false;
        scene.background = null;
        renderer.shadowMap.autoUpdate = false; // 그림자는 본 화면 것을 그대로 쓴다
        renderer.setClearColor(shown && !stormy ? SKY : scene.fog.color, 1); // 밤에는 낮 하늘이 꺼져 있다
        renderer.setRenderTarget(this.target);
        renderer.render(scene, this.mirror);
        renderer.setRenderTarget(before);
        renderer.setClearColor(_clear, alpha);
        renderer.shadowMap.autoUpdate = shadows;
        scene.background = background;
        if (sky) sky.visible = shown;
        car.visible = true;
        for (const m of this.skipped) m.visible = true;
    }

    /** 뒷날개 위에서 뒤를 본다. 넓은 화면에서도 뒤차가 작아지지 않게 가로로 보는 폭을 맞춘다. dt: 앞 화면에서 지난 시간 */
    renderBehind(scene, car, aspect, dt) {
        this.behind.aspect = aspect; this.behind.fov = Math.min(56, 2 * Math.atan(WIDE / aspect) * 180 / Math.PI);
        this.behind.updateProjectionMatrix();
        this.place(this.behind, car, 2.2, -2.9);
        // 뒤차는 멀리 있어 내 차가 조금만 틀어져도 화면에서 크게 흔들린다. 방향만 한 박자 늦게 따라간다
        if (!this.steady || this.steady.angleTo(this.behind.quaternion) > 0.5) this.steady = this.behind.quaternion.clone();
        else this.behind.quaternion.copy(this.steady.slerp(this.behind.quaternion, 1 - Math.exp(-dt * 7)));
        this.renderer.render(scene, this.behind);
    }
}
