import * as THREE from 'three';

const LEDS = 12;
const _wrist = new THREE.Vector3(), _along = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0), _color = new THREE.Color();
const LED_ON = ['#27e36b', '#27e36b', '#27e36b', '#27e36b', '#27e36b', '#ff3b30', '#ff3b30', '#ff3b30', '#ff3b30', '#3f7bff', '#3f7bff', '#3f7bff'];

/** 움직이지 않는 부품을 재질별로 한 덩어리로 합쳐 그리는 횟수를 줄인다. keep은 그대로 둔다. */
function mergeParts(group, keep = []) {
    group.updateMatrixWorld(true);
    const inverse = group.matrixWorld.clone().invert(), byMaterial = new Map();
    group.traverse(m => { if (m.isMesh && !keep.includes(m)) byMaterial.set(m.material, [...(byMaterial.get(m.material) || []), m]); });
    for (const [material, meshes] of byMaterial) {
        const position = [], normal = [], uv = [];
        for (const mesh of meshes) {
            const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
            g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
            position.push(...g.attributes.position.array);
            normal.push(...g.attributes.normal.array);
            uv.push(...g.attributes.uv.array);
            mesh.parent.remove(mesh);
        }
        const merged = new THREE.BufferGeometry();
        for (const [name, data, size] of [['position', position, 3], ['normal', normal, 3], ['uv', uv, 2]]) merged.setAttribute(name, new THREE.BufferAttribute(new Float32Array(data), size));
        group.add(new THREE.Mesh(merged, material));
    }
}

/**
 * 조종석: 핸들, 손, 헤일로. 세상과 따로 그려 위에 겹치므로 카메라의 near 값이나 차 모델에 영향을 받지 않는다.
 * 눈이 원점이고 -z가 앞이다. 단위는 대략 미터.
 */
export class Cockpit {
    /** mirrorTexture: 뒤쪽을 찍은 화면 */
    constructor(mirrorTexture) {
        this.mirrorMaterial = new THREE.MeshBasicMaterial({ map: mirrorTexture, toneMapped: false });
        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(62, 1, 0.02, 10);
        this.scene.add(new THREE.HemisphereLight(0xdfeaff, 0x33302c, 0.34));
        const sun = new THREE.DirectionalLight(0xfff1dc, 0.62);
        sun.position.set(-1.2, 2, 0.8);
        this.scene.add(sun);
        this.carbon = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.42, metalness: 0.35 });
        this.matte = new THREE.MeshStandardMaterial({ color: 0x0c0d0f, roughness: 0.95 });
        this.paint = new THREE.MeshStandardMaterial({ color: 0x0a62c8, roughness: 0.28, metalness: 0.4 });
        this.glove = new THREE.MeshStandardMaterial({ color: 0x0b0c0f, roughness: 0.85 });
        this.body = new THREE.Group();   // 차체에 붙은 것
        this.scene.add(this.body);
        this.formula = this.buildFormula();
        this.coupe = this.buildCoupe();
        mergeParts(this.formula);
        mergeParts(this.coupe);
        this.body.add(this.formula, this.coupe);
        this.sleeve = new THREE.MeshStandardMaterial({ color: 0x0e121c, roughness: 0.9 });
        this.arms = [];
        this.buildWheel();
        this.last = '';
        this.lit = -1;
    }

    tube(points, radius, material, closed = false) {
        const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)), closed);
        return new THREE.Mesh(new THREE.TubeGeometry(curve, 48, radius, 10, closed), material);
    }

    /** 뒤쪽 화면을 비추는 거울. from~to: 화면의 가로 범위(좌우가 뒤집혀 있다) */
    glass(width, height, from, to) {
        const geometry = new THREE.PlaneGeometry(width, height), uv = geometry.attributes.uv;
        for (let i = 0; i < uv.count; i++) uv.setX(i, from + (to - from) * uv.getX(i));
        return new THREE.Mesh(geometry, this.mirrorMaterial);
    }

    buildFormula() {
        const g = new THREE.Group();
        // 헤일로: 눈높이보다 조금 위를 도는 고리와 가운데 기둥
        g.add(this.tube([[-0.36, 0.1, 0.25], [-0.36, 0.17, -0.1], [-0.27, 0.205, -0.42], [0, 0.215, -0.6], [0.27, 0.205, -0.42], [0.36, 0.17, -0.1], [0.36, 0.1, 0.25]], 0.026, this.carbon));
        // 실제로는 가운데 기둥이 있지만, 화면에서는 두 눈으로 볼 때처럼 비쳐 보이지 않고 앞을 가려 뺐다.
        // 콕핏 테두리와 앞쪽 덮개
        g.add(this.tube([[-0.4, -0.2, 0.2], [-0.41, -0.235, -0.25], [-0.31, -0.262, -0.68], [0, -0.27, -0.86], [0.31, -0.262, -0.68], [0.41, -0.235, -0.25], [0.4, -0.2, 0.2]], 0.045, this.matte));
        for (const side of [-1, 1]) {
            const mirror = new THREE.Group();
            const shell = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.096, 0.035), this.paint);
            const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.13, 6), this.carbon);
            stalk.position.set(-side * 0.05, -0.08, 0);
            stalk.rotation.z = side * 0.5;
            const glass = this.glass(0.232, 0.08, side < 0 ? 1 : 0.5, side < 0 ? 0.5 : 0);
            glass.position.z = 0.0185;
            mirror.add(shell, stalk, glass);
            mirror.position.set(side * 0.6, -0.15, -0.72);
            mirror.rotation.y = -side * 0.35;
            g.add(mirror);
        }
        return g;
    }

    buildCoupe() {
        const g = new THREE.Group();
        for (const side of [-1, 1]) g.add(this.tube([[side * 0.62, 0.36, -0.35], [side * 0.74, 0.05, -0.8], [side * 0.82, -0.2, -1.12]], 0.035, this.matte));
        const roof = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.05, 0.4), this.matte);
        roof.position.set(0, 0.38, -0.42);
        const dash = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 2, 24, 1), this.matte);
        dash.rotation.z = Math.PI / 2;
        dash.position.set(0, -0.44, -0.86);
        g.add(roof, dash);
        const mirror = new THREE.Group();
        const shell = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.092, 0.03), this.matte);
        const glass = this.glass(0.384, 0.076, 1, 0);
        glass.position.z = 0.016;
        mirror.add(shell, glass);
        mirror.position.set(0, 0.235, -0.66);
        g.add(mirror);
        return g;
    }

    buildWheel() {
        const wheel = this.wheel = new THREE.Group();
        // 몸통: 모서리가 둥근 판
        const s = new THREE.Shape(), w = 0.092, h = 0.062, r = 0.022;
        s.moveTo(-w + r, -h); s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r); s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h);
        s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r); s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
        const plate = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.016, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }), this.carbon);
        plate.position.z = -0.016;
        wheel.add(plate);
        // 화면
        const canvas = document.createElement('canvas');
        canvas.width = 256; canvas.height = 150;
        this.ctx = canvas.getContext('2d');
        this.texture = new THREE.CanvasTexture(canvas);
        const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.098, 0.0575), new THREE.MeshBasicMaterial({ map: this.texture, toneMapped: false }));
        screen.position.set(0, 0.012, 0.0052);
        wheel.add(screen);
        this.leds = new THREE.InstancedMesh(new THREE.CircleGeometry(0.0034, 12), new THREE.MeshBasicMaterial({ toneMapped: false }), LEDS);
        for (let i = 0; i < LEDS; i++) {
            this.leds.setMatrixAt(i, new THREE.Matrix4().makeTranslation((i - (LEDS - 1) / 2) * 0.0098, 0.051, 0.0052));
            this.leds.setColorAt(i, _color.set('#20242b'));
        }
        wheel.add(this.leds);
        // 버튼과 다이얼
        const knob = (x, y, color, radius = 0.0068) => {
            const b = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.008, 16), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
            b.rotation.x = Math.PI / 2;
            b.position.set(x, y, 0.007);
            wheel.add(b);
        };
        for (const [x, y, c] of [[-0.075, 0.034, 0xd92b2b], [0.075, 0.034, 0x2b7bd9], [-0.075, 0.008, 0xe8c12a], [0.075, 0.008, 0x35b55a], [-0.066, -0.018, 0xe6e8eb], [0.066, -0.018, 0xe07a1f]]) knob(x, y, c);
        for (const x of [-0.034, 0, 0.034]) knob(x, -0.041, 0x2c3038, 0.0105);
        // 손잡이와 장갑 낀 손
        for (const side of [-1, 1]) {
            wheel.add(this.tube([[side * 0.088, 0.055, -0.006], [side * 0.122, 0.058, -0.004], [side * 0.137, 0.02, 0], [side * 0.134, -0.035, 0], [side * 0.112, -0.064, -0.004], [side * 0.08, -0.055, -0.006]], 0.0135, this.matte));
            const hand = new THREE.Group();
            for (let f = 0; f < 4; f++) {
                const finger = new THREE.Mesh(new THREE.TorusGeometry(0.021, 0.0098, 8, 16, Math.PI * 1.25), this.glove);
                finger.rotation.set(Math.PI / 2, side > 0 ? -0.3 : Math.PI + 0.3, 0, 'YXZ');
                finger.position.set(0, 0.03 - f * 0.0185, 0);
                hand.add(finger);
            }
            const palm = new THREE.Mesh(new THREE.SphereGeometry(0.034, 18, 14), this.glove);
            palm.scale.set(0.62, 1.2, 0.85);
            palm.position.set(side * 0.026, 0, 0.016);
            const thumb = this.tube([[side * 0.02, 0.012, 0.03], [side * 0.002, 0.026, 0.03], [-side * 0.02, 0.032, 0.022]], 0.0098, this.glove);
            hand.add(palm, thumb);
            hand.position.set(side * 0.136, -0.004, 0.002);
            wheel.add(hand);
            // 팔: 손목은 핸들을 따라가고 팔꿈치는 몸에 붙어 있다.
            const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.027, 0.045, 1, 16), this.sleeve);
            this.scene.add(arm);
            this.arms.push({ arm, wrist: new THREE.Vector3(side * 0.17, -0.02, 0.035), elbow: new THREE.Vector3(side * 0.24, -0.5, -0.12) });
        }
        mergeParts(wheel, [this.leds, screen]);
        this.scene.add(wheel);
    }

    setVehicle(color, coupe) {
        this.paint.color.set(color).convertSRGBToLinear();
        this.formula.visible = !coupe;
        this.coupe.visible = coupe;
    }

    /** state: { steer, rpm(0~1), gear, speed, ers(0~1), boost, position }, sway: { x, y, roll } 고개 쏠림 */
    update({ steer, rpm, gear, speed, ers, boost, position }, sway, time) {
        this.wheel.rotation.set(-0.36, 0, -steer * 0.95, 'XYZ');
        // 고개가 쏠리면 조종석은 반대로 움직여 보인다.
        this.body.position.set(-sway.x, -sway.y, 0);
        this.wheel.position.set(-sway.x, -0.212 - sway.y, -0.53);
        this.wheel.updateMatrixWorld();
        for (const { arm, wrist, elbow } of this.arms) {
            const at = this.wheel.localToWorld(_wrist.copy(wrist));
            _along.subVectors(at, elbow);
            arm.position.copy(elbow).addScaledVector(_along, 0.5);
            arm.scale.y = _along.length();
            arm.quaternion.setFromUnitVectors(_up, _along.normalize());
        }
        const lit = rpm > 0.985 && Math.floor(time * 14) % 2 ? 0 : Math.round(Math.max(0, (rpm - 0.35) / 0.63) * LEDS);
        if (lit !== this.lit) {
            this.lit = lit;
            for (let i = 0; i < LEDS; i++) this.leds.setColorAt(i, _color.set(i < lit ? LED_ON[i] : '#20242b'));
            this.leds.instanceColor.needsUpdate = true;
        }
        const text = [gear, speed, Math.round(ers * 25), boost, position].join();
        if (text === this.last) return;
        this.last = text;
        const c = this.ctx;
        c.fillStyle = '#050709';
        c.fillRect(0, 0, 256, 150);
        c.textAlign = 'center';
        c.fillStyle = '#fff';
        c.font = '900 92px "Titillium Web", sans-serif';
        c.fillText(gear, 128, 100);
        c.font = '700 40px "Titillium Web", sans-serif';
        c.fillText(speed, 48, 62);
        c.fillStyle = '#8f99a8';
        c.font = '600 17px "Titillium Web", sans-serif';
        c.fillText('KM/H', 48, 84);
        c.fillStyle = '#ffd23f';
        c.font = '700 40px "Titillium Web", sans-serif';
        c.fillText(position, 210, 62);
        c.fillStyle = '#8f99a8';
        c.font = '600 17px "Titillium Web", sans-serif';
        c.fillText('POS', 210, 84);
        c.fillStyle = '#1b2027';
        c.fillRect(14, 120, 228, 16);
        c.fillStyle = boost ? '#ffd23f' : '#38d27a';
        c.fillRect(14, 120, 228 * ers, 16);
        this.texture.needsUpdate = true;
    }

    render(renderer, aspect, fov, roll) {
        this.camera.aspect = aspect;
        this.camera.fov = fov;
        this.camera.rotation.z = roll;
        this.camera.updateProjectionMatrix();
        renderer.autoClear = false;
        renderer.clearDepth();
        renderer.render(this.scene, this.camera);
        renderer.autoClear = true;
    }
}
