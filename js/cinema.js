import * as THREE from 'three';

const QUAD = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const PART = 'uniform vec2 uPart, uLast; vec3 shot(vec2 at) { return texture2D(map, min(at * uPart, uLast)).rgb; }'; // 버퍼에서 그림이 그려진 부분만 읽는다

// 줄여 그린 그림을 늘리면 흐릿하다. 이웃한 네 점과 견주어 경계를 살리되, 이웃의 밝기를 넘지 않게 해서 테두리가 생기지 않는다
const CRISP = `uniform vec3 uCrisp; vec3 crisp(vec2 at) {
    vec3 c = shot(at); if (uCrisp.z <= 0.0) return c;
    vec3 a = shot(at + vec2(uCrisp.x, 0.0)), b = shot(max(at - vec2(uCrisp.x, 0.0), 0.0)), d = shot(at + vec2(0.0, uCrisp.y)), e = shot(max(at - vec2(0.0, uCrisp.y), 0.0));
    return clamp(c + (c - (a + b + d + e) * 0.25) * uCrisp.z, min(c, min(min(a, b), min(d, e))), max(c, max(max(a, b), max(d, e)))); }`;

const BLUR = 4, STEPS = 6; // 또렷하게 둘 차의 수, 번질 때 읽는 점의 수

/** 카메라가 앞으로 나아간 만큼, 화면의 점은 나아가는 곳(uGoal)에서 멀어진다. 멀수록 덜 움직이므로 거리로 나누면 실제 번짐이 된다. */
const MOVING = `
    uniform sampler2D uDepth; uniform vec4 uLens; uniform vec3 uGoal; uniform mat4 uCars[${BLUR}]; uniform vec3 uSize[${BLUR}]; uniform vec2 uCast[${BLUR}]; uniform float uMany, uFan, uFar; uniform vec2 uPan, uShift;
    const float MOST = 0.085;
    float lit(vec2 at) { return max(texture2D(map, min(at * uPart, uLast)).a, 0.2); }
    float away(vec2 at) { float d = texture2D(uDepth, min(at * uPart, uLast)).r; return uLens.x * uLens.y / (uLens.y - d * (uLens.y - uLens.x)); }
    /** 화면의 점 → 카메라 앞 z만큼 떨어진 자리. uShift: 화면을 옆으로 밀어 그린 만큼 */
    vec4 place(vec2 at, float z) { return vec4((at * 2.0 - 1.0 + uShift) * uLens.zw * z, -z, 1.0); }
    /** 나와 나란히 달리는 차인가. 화면의 점을 그 차의 자리로 옮겨, 차를 감싼 상자 안인지 본다 */
    float riding(vec2 at, float z) {
        if (z > uFar) return 0.0;
        vec4 p = place(at, z); float on = 0.0, loose = 1.0 + max(0.0, z - 70.0) * 0.0016; // 멀수록 깊이가 성글다
        for (int i = 0; i < ${BLUR}; i++) { if (float(i) >= uMany) break; vec3 q = abs((uCars[i] * p).xyz) / uSize[i] / loose; on = max(on, 1.0 - smoothstep(0.94, 1.06, max(q.x, max(q.y, q.z)))); }
        return on;
    }
    /** 차의 그림자가 떨어지는 바닥인가. 낮에는 해의 반대쪽으로 치우쳐 있고, 밤에는 등마다 하나씩 사방으로 뻗는다(uFan) */
    float shaded(vec2 at, float z) {
        if (z > 70.0) return 0.0;
        vec4 p = place(at, z); float on = 0.0;
        for (int i = 0; i < ${BLUR}; i++) {
            if (float(i) >= uMany) break;
            vec3 q = (uCars[i] * p).xyz; vec2 off = abs(q.xz - uCast[i]) / (uSize[i].xz + abs(uCast[i]) + 0.4 + uFan);
            on = max(on, (1.0 - smoothstep(0.85, 1.15, max(off.x, off.y))) * (1.0 - smoothstep(0.3, 0.45, abs(q.y + uSize[i].y + 0.1))));
        }
        return on;
    }
    vec3 moving(vec2 at, vec3 sharp, float noise) {
        vec2 way = at - uGoal.xy; float z = away(at), still = riding(at, z), mine = min(uGoal.z / z, MOST) * (1.0 - still), reach = mine, turn = 1.0 - still, span = length(way), push = length(uPan);
        // 바로 옆의 가까운 물건이 이 점까지 번져 올 수 있다
        for (int i = 0; i < 4; i++) { vec2 near = at + way * MOST * (i < 2 ? 0.44 : 0.18) * (i == 0 || i == 2 ? 1.0 : -1.0); float d = away(near); if (d < z) reach = max(reach, min(uGoal.z / d, MOST)); }
        vec2 flow = way * reach + uPan * turn; float total = length(flow); // 나아가서 생긴 흐름과, 카메라가 고개를 돌려 생긴 흐름
        if (total < 0.0012) return sharp;
        // 차 밑의 그림자는 차와 함께 간다. 그림자가 덮은 만큼(알파)을 걷어 낸 노면만 흘려보내고, 다 번진 뒤에 제자리에 다시 입힌다
        float dark = shaded(at, z), veil = mix(1.0, lit(at), dark); sharp /= veil;
        vec3 sum = sharp;
        for (int i = 0; i < ${STEPS}; i++) {
            float t = (float(i) + noise) / ${STEPS}.0 - 0.5; vec2 from = at + flow * t;
            float d = away(from), rides = riding(from, d), theirs = (min(uGoal.z / d, MOST) * span + push) * (1.0 - rides), cover = max((mine * span + push * turn) * (1.0 - rides), d < z ? theirs : 0.0);
            float w = clamp((cover * 0.5 - abs(t) * total) / (max(MOST * span, total) * 0.08) + 1.0, 0.0, 1.0);
            sum += mix(sharp, shot(from) / mix(1.0, lit(from), dark), w); // 번져 오지 않는 자리는 제 색으로 채워야 경계가 비쳐 보인다
        }
        sum /= ${STEPS + 1}.0;
        if (dark < 0.01) return sum;
        sum *= veil; sharp *= veil; if (uFan > 0.0) return sum;
        // 해 그림자는 노면을 칠할 때 이미 섞여 있다. 밝기가 크게 달라지는 경계만 지킨다
        float was = dot(sharp, vec3(0.333)), now = dot(sum, vec3(0.333));
        return mix(sum, sharp, dark * smoothstep(0.16, 0.42, abs(was - now) / max(max(was, now), 0.02)));
    }`;

/**
 * 영화 같은 마무리: 빛 번짐, 움직임의 흐림, 색 보정, 비네트, 필름 입자.
 * 화면과 버퍼는 가장 좋은 화질의 크기로 한 번만 만든다. 화질을 낮출 때는 버퍼의 일부에만 그려 늘려 보인다. 크기를 바꿔 다시 만들면 그때마다 화면이 멈칫한다
 */
export class Cinema {
    constructor(renderer, lite) {
        this.renderer = renderer;
        this.lite = lite;
        this.samples = 4;
        this.sharpest = renderer.getPixelRatio();
        this.share = 1;                                  // 가로세로를 얼마나 줄여 그릴지
        this.size = new THREE.Vector2(); this.view = new THREE.Vector2(); // 버퍼의 크기, 그중 그림을 그리는 크기
        this.scene = new THREE.Scene();
        this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
        this.quad.frustumCulled = false;
        this.scene.add(this.quad);
        const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
        const part = { uPart: { value: new THREE.Vector2(1, 1) }, uLast: { value: new THREE.Vector2(1, 1) }, uCrisp: { value: new THREE.Vector3() } }; this.part = part;
        this.bright = pass({ ...part, map: { value: null }, uCut: { value: 0.6 } }, `varying vec2 vUv; uniform sampler2D map; uniform float uCut; ${PART}
            void main() { vec3 c = shot(vUv); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(uCut, 1.0, l), 1.0); }`);
        this.blur = pass({ map: { value: null }, uStep: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D map; uniform vec2 uStep;
            void main() { vec3 c = texture2D(map, vUv).rgb * 0.227; 
                c += (texture2D(map, vUv + uStep * 1.385).rgb + texture2D(map, vUv - uStep * 1.385).rgb) * 0.316;
                c += (texture2D(map, vUv + uStep * 3.231).rgb + texture2D(map, vUv - uStep * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }`);
        this.plain = pass({ ...part, map: { value: null } }, `varying vec2 vUv; uniform sampler2D map; ${PART} ${CRISP} void main() { gl_FragColor = vec4(crisp(vUv), 1.0); }`);
        this.finish = pass({ ...part, map: { value: null }, uGlow: { value: null }, uWide: { value: null }, uTime: { value: 0 }, uNight: { value: 0 }, uFair: { value: 0 },
            ...(lite ? {} : { uDepth: { value: null }, uLens: { value: new THREE.Vector4(1, 2, 1, 1) }, uGoal: { value: new THREE.Vector3() }, uCars: { value: Array.from({ length: BLUR }, () => new THREE.Matrix4()) }, uSize: { value: Array.from({ length: BLUR }, () => new THREE.Vector3(1, 1, 1)) }, uMany: { value: 0 }, uFan: { value: 0 }, uFar: { value: 70 }, uPan: { value: new THREE.Vector2() }, uShift: { value: new THREE.Vector2() }, uCast: { value: Array.from({ length: BLUR }, () => new THREE.Vector2()) } }) }, `
            varying vec2 vUv; uniform sampler2D map, uGlow, uWide; uniform float uTime, uNight, uFair; ${PART} ${CRISP}
            float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }${lite ? '' : MOVING}
            void main() {
                vec2 out2 = vUv - vec2(0.5, 0.54);
                vec3 c = crisp(vUv);
                ${lite ? '' : 'if (uGoal.z > 0.0 || uPan != vec2(0.0)) c = moving(vUv, c, hash(gl_FragCoord.xy));'}
                vec3 glow = texture2D(uGlow, vUv).rgb, wide = texture2D(uWide, vUv).rgb;
                c = 1.0 - (1.0 - c) * (1.0 - glow * mix(0.35, 0.75, uNight) * (1.0 - 0.45 * uFair)) * (1.0 - wide * mix(0.3, 0.9, uNight));
                float l = dot(c, vec3(0.299, 0.587, 0.114));
                c = mix(vec3(l), c, mix(mix(0.9, 0.94, uFair), 0.82, uNight));                    // 색을 조금 뺀다
                // 맑은 날: 밝은 곳은 따뜻하게, 그늘은 푸르게
                c += (vec3(0.022, 0.008, -0.02) * l + vec3(-0.012, -0.001, 0.014) * (1.0 - l)) * uFair;
                c += (vec3(-0.012, 0.004, 0.016) * (1.0 - l)) * uNight;            // 어두운 곳은 차갑게
                c = mix(c, c * c * (3.0 - 2.0 * c), 0.35 + 0.15 * uNight);            // 대비
                c *= 1.0 - dot(out2, out2) * mix(0.35, 0.75, uNight) * (1.0 - 0.25 * uFair);
                c += (hash(gl_FragCoord.xy + fract(uTime) * 91.7) - 0.5) * mix(0.028, 0.012, uFair);
                gl_FragColor = vec4(c, 1.0);
            }`);
    }

    resize() {
        this.renderer.getDrawingBufferSize(_size);
        if (_size.equals(this.size)) return this.frame();
        this.size.copy(_size);
        this.dispose();
        const { x, y } = _size, options = { encoding: THREE.sRGBEncoding, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false };
        this.target = this.renderer.capabilities.isWebGL2 ? new THREE.WebGLMultisampleRenderTarget(x, y, { ...options, format: THREE.RGBAFormat }) : new THREE.WebGLRenderTarget(x, y, options);
        if ('samples' in this.target) this.target.samples = this.samples;
        const small = n => [0, 1].map(() => new THREE.WebGLRenderTarget(Math.max(8, x / n | 0), Math.max(8, y / n | 0), { ...options, encoding: THREE.LinearEncoding, depthBuffer: false }));
        // 거리를 읽을 수 있게 둔다. 정밀도는 그림을 그리는 깊이와 같다
        if (!this.lite && this.renderer.capabilities.isWebGL2) this.target.depthTexture = new THREE.DepthTexture(x, y, THREE.UnsignedShortType);
        this.near = small(this.lite ? 6 : 4);
        this.wide = small(this.lite ? 20 : 14);
        this.stale = true;
        this.frame();
    }

    /** 버퍼에서 그림을 그릴 부분을 정한다 */
    frame() {
        const { target, size, view, part } = this, fit = (x, y) => { target.width = x; target.height = y; target.viewport.set(0, 0, x, y); target.scissor.set(0, 0, x, y); };
        if (this.stale) { this.stale = false; const before = this.renderer.getRenderTarget(); fit(size.x, size.y); this.renderer.setRenderTarget(target); this.renderer.setRenderTarget(before); } // 만들 때는 늘 가장 큰 크기로
        view.copy(size).multiplyScalar(this.share).floor();
        // 읽을 부분은 늘 새로 맞춘다. 버퍼를 새로 만든 뒤에 옛 값이 남으면 화면의 왼쪽 아래만 확대되어 길이 비스듬해 보인다
        part.uPart.value.copy(view).divide(size); part.uLast.value.set((view.x - 0.5) / size.x, (view.y - 0.5) / size.y);
        const shrunk = this.renderer.getPixelRatio() * this.share / this.sharpest; // 가장 좋은 화질에 견준 크기
        part.uCrisp.value.set(1 / view.x, 1 / view.y, Math.min(1, Math.max(0, 1 - shrunk) * 2));
        if (target.width !== view.x || target.height !== view.y) fit(view.x, view.y);
    }

    /** 가장자리를 다듬는 정도 (1이면 최대). 버퍼를 새로 만드느라 멈칫하므로 장면이 바뀔 때나, 이미 많이 느릴 때만 부른다 */
    smooth(share) {
        this.samples = Math.max(2, 4 * share);
        if (this.target && 'samples' in this.target && this.target.samples !== this.samples) { this.target.samples = this.samples; this.target.dispose(); this.stale = true; }
    }

    dispose() { for (const t of [this.target, ...(this.near || []), ...(this.wide || [])]) t?.dispose(); }

    /** 이 다음에 그리는 장면은 화면 대신 버퍼로 간다. */
    begin() {
        this.resize();
        this.renderer.setRenderTarget(this.target);
    }

    draw(material, target) {
        this.quad.material = material;
        this.renderer.setRenderTarget(target);
        this.renderer.render(this.scene, this.camera);
    }

    /** 쓸 셰이더를 미리 준비한다 */
    warm(warmShaders) {
        const cards = list => list.map(material => new THREE.Mesh(this.quad.geometry, material));
        return Promise.all([warmShaders(this.renderer, this.scene, this.camera, cards([this.bright, this.blur]), { target: this.near[0] }), warmShaders(this.renderer, this.scene, this.camera, cards([this.finish, this.plain]))]);
    }

    /** 꾸미지 않고 그대로 내보낸다 */
    show() { this.plain.uniforms.map.value = this.target.texture; this.draw(this.plain, null); }

    /**
     * 이번 화면의 움직임. eye: 카메라, velocity: 나아가는 속도(단위/스텝), cars: 나란히 달려 또렷할 차 [{ body, size }]. sun: 그림자를 만드는 빛의 방향(없으면 null), fan: 밤에 조명탑의 그림자가 차 밖으로 뻗는 길이
     * pan: 카메라가 고개를 돌려 화면이 움직인 만큼(화면 크기 대비, 한 스텝), far: 이보다 먼 차는 또렷하게 두지 않는다
     */
    travel(eye, velocity, cars, sun, { fan = 0, pan = null, far = 70 } = {}) {
        const u = this.finish.uniforms, speed = velocity.length(), depth = this.target.depthTexture; u.uGoal?.value.set(0.5, 0.5, 0); u.uPan?.value.set(0, 0);
        if (!u.uGoal || !depth || speed < 0.15 && !pan) return;
        const { elements: e } = eye.projectionMatrix;
        if (speed >= 0.15) _goal.copy(velocity).transformDirection(eye.matrixWorldInverse);
        if (speed >= 0.15 && Math.abs(_goal.z) >= 0.3) { const ahead = -_goal.z; u.uGoal.value.set(0.5 + (_goal.x / ahead * e[0] - e[8]) / 2, 0.5 + (_goal.y / ahead * e[5] - e[9]) / 2, speed * Math.abs(ahead) * SHUTTER); } // 옆으로 갈 때는 없다. 뒤돌아볼 때는 같은 점으로 모여든다
        if (pan) u.uPan.value.copy(pan).multiplyScalar(SHUTTER).clampLength(0, 0.07);
        u.uFar.value = far; u.uShift.value.set(e[8], e[9]);
        u.uDepth.value = depth; u.uLens.value.set(eye.near, eye.far, 1 / e[0], 1 / e[5]);
        u.uMany.value = Math.min(BLUR, cars.length); u.uFan.value = fan;
        for (let i = 0; i < u.uMany.value; i++) {
            const car = cars[i], [wide, tall, long, low] = car.size; u.uSize.value[i].set(wide, tall / 2, long);
            u.uCars.value[i].makeTranslation(0, -low - tall / 2, 0).multiply(_into.copy(car.body.matrixWorld).invert()).multiply(eye.matrixWorld);
            const cast = u.uCast.value[i].set(0, 0); if (sun) { _goal.copy(sun).transformDirection(_into); cast.set(_goal.x, _goal.z).multiplyScalar(-0.9 / Math.max(0.3, _goal.y)); }
        }
    }

    /** night: 0~1, fair: 맑은 정도 0~1 */
    end({ night, fair, time }) {
        const { near, wide, bright, blur, finish } = this;
        bright.uniforms.map.value = this.target.texture;
        bright.uniforms.uCut.value = 0.6 + 0.27 * fair;
        this.draw(bright, near[0]);
        for (const [pair, from] of [[near, near[0]], [wide, near[0]]]) {
            let source = from;
            for (let i = 0; i < 2; i++) {
                blur.uniforms.map.value = source.texture;
                blur.uniforms.uStep.value.set((i + 1) / pair[0].width, 0);
                this.draw(blur, pair[1]);
                blur.uniforms.map.value = pair[1].texture;
                blur.uniforms.uStep.value.set(0, (i + 1) / pair[0].height);
                this.draw(blur, pair[0]);
                source = pair[0];
            }
        }
        const u = finish.uniforms;
        u.map.value = this.target.texture;
        u.uGlow.value = near[0].texture;
        u.uWide.value = wide[0].texture;
        u.uNight.value = night;
        u.uFair.value = fair;
        u.uTime.value = time;
        this.draw(finish, null);
    }
}
const _size = new THREE.Vector2(), _goal = new THREE.Vector3(), _into = new THREE.Matrix4();
const SHUTTER = 0.62; // 한 장을 찍는 동안 셔터가 열린 시간(스텝)
