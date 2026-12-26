import * as THREE from 'three';

const QUAD = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

const PART = 'uniform vec2 uPart, uLast; vec3 shot(vec2 at) { return texture2D(map, min(at * uPart, uLast)).rgb; }'; // 버퍼에서 그림이 그려진 부분만 읽는다

/**
 * 영화 같은 마무리: 빛 번짐, 빠를 때 가장자리 흐림, 색 보정, 비네트, 필름 입자.
 * 화면과 버퍼는 가장 좋은 화질의 크기로 한 번만 만든다. 화질을 낮출 때는 버퍼의 일부에만 그려 늘려 보인다. 크기를 바꿔 다시 만들면 그때마다 화면이 멈칫한다
 */
export class Cinema {
    constructor(renderer, lite) {
        this.renderer = renderer;
        this.lite = lite;
        this.samples = 4;
        this.share = 1;                                  // 가로세로를 얼마나 줄여 그릴지
        this.size = new THREE.Vector2(); this.view = new THREE.Vector2(); // 버퍼의 크기, 그중 그림을 그리는 크기
        this.scene = new THREE.Scene();
        this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
        this.quad.frustumCulled = false;
        this.scene.add(this.quad);
        const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: QUAD, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false });
        const part = { uPart: { value: new THREE.Vector2(1, 1) }, uLast: { value: new THREE.Vector2(1, 1) } }; this.part = part;
        this.bright = pass({ ...part, map: { value: null }, uCut: { value: 0.6 } }, `varying vec2 vUv; uniform sampler2D map; uniform float uCut; ${PART}
            void main() { vec3 c = shot(vUv); float l = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(c * smoothstep(uCut, 1.0, l), 1.0); }`);
        this.blur = pass({ map: { value: null }, uStep: { value: new THREE.Vector2() } }, `varying vec2 vUv; uniform sampler2D map; uniform vec2 uStep;
            void main() { vec3 c = texture2D(map, vUv).rgb * 0.227; 
                c += (texture2D(map, vUv + uStep * 1.385).rgb + texture2D(map, vUv - uStep * 1.385).rgb) * 0.316;
                c += (texture2D(map, vUv + uStep * 3.231).rgb + texture2D(map, vUv - uStep * 3.231).rgb) * 0.0703; gl_FragColor = vec4(c, 1.0); }`);
        this.plain = pass({ ...part, map: { value: null } }, `varying vec2 vUv; uniform sampler2D map; ${PART} void main() { gl_FragColor = vec4(shot(vUv), 1.0); }`);
        this.finish = pass({ ...part, map: { value: null }, uGlow: { value: null }, uWide: { value: null }, uSpeed: { value: 0 }, uTime: { value: 0 }, uNight: { value: 0 }, uKeep: { value: 0 }, uFair: { value: 0 } }, `
            varying vec2 vUv; uniform sampler2D map, uGlow, uWide; uniform float uSpeed, uTime, uNight, uKeep, uFair; ${PART}
            float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
            void main() {
                vec2 out2 = vUv - vec2(0.5, 0.54);
                vec3 c = shot(vUv);
                ${lite ? '' : `// 화면 한가운데와 내 차(아래 가운데)는 또렷하게, 바깥일수록 달리는 방향으로 흐리게
                float own = smoothstep(0.62, 0.2, length((vUv - vec2(0.5, 0.0)) * vec2(1.15, 0.95))) * uKeep;
                float amount = uSpeed * smoothstep(0.16, 0.75, length(out2 * vec2(1.0, 1.25))) * (1.0 - own);
                if (amount > 0.01) {
                    float jitter = hash(gl_FragCoord.xy) - 0.5; vec3 sum = c;
                    for (int i = 1; i <= 7; i++) sum += shot(vUv - out2 * amount * 0.085 * (float(i) + jitter) / 7.0);
                    c = sum / 8.0;
                }`}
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
        if (target.width === view.x && target.height === view.y) return;
        fit(view.x, view.y);
        part.uPart.value.copy(view).divide(size); part.uLast.value.set((view.x - 0.5) / size.x, (view.y - 0.5) / size.y);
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

    /** speed: 0~1, night: 0~1, keep: 아래쪽에 내 차가 보이는 시점이면 1 */
    end({ speed, night, fair, keep, time }) {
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
        u.uSpeed.value = speed;
        u.uNight.value = night;
        u.uFair.value = fair;
        u.uKeep.value = keep;
        u.uTime.value = time;
        this.draw(finish, null);
    }
}
const _size = new THREE.Vector2();
