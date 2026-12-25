// 나무 모델을 여덟 방향에서 찍은 그림으로, 바닥 사진을 게임용 크기로 바꾼다. 원본은 Poly Haven (CC0).
// 사용법: node tools/bake-nature.mjs <원본 폴더> <출력 폴더>   (playwright-core가 있는 폴더에서 실행, 크롬 필요)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { createRequire } from 'node:module';
const { chromium } = createRequire(path.resolve('x.js'))('playwright-core');
const [, , source, out] = process.argv, only = process.argv[4]; fs.mkdirSync(out, { recursive: true });
const PAGE = `<script type="importmap">{"imports":{"three":"https://cdn.jsdelivr.net/npm/three@0.128.0/build/three.module.js"}}</script><script type="module">
import * as THREE from 'three'; import { GLTFLoader } from 'https://cdn.jsdelivr.net/npm/three@0.128.0/examples/jsm/loaders/GLTFLoader.js';
window.trees = async () => {
    const SS = 2048, renderer = new THREE.WebGLRenderer({ preserveDrawingBuffer: true }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
    const flat = new THREE.WebGLRenderTarget(SS, SS), W = 2048, H = 2304, colour = new ImageData(W, H), shape = new ImageData(W, H);
    for (let i = 0; i < W * H; i++) { shape.data[i * 4] = shape.data[i * 4 + 1] = 128; shape.data[i * 4 + 2] = 160; shape.data[i * 4 + 3] = 255; }
    const load = async id => (await new GLTFLoader().loadAsync('/' + id + '/' + id + '.gltf')).scene, report = [];
    const kinds = [['island_tree_02', 512, 0], ['tree_small_02', 512, 1024], ['shrub_03', 256, 2048]];
    for (const [id, cell, top] of kinds) {
        let model = await load(id);
        if (id === 'shrub_03') { const clump = new THREE.Group(), parts = model.children.slice(); let seed = 9; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647; for (let i = 0; i < 46; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 0.34, m = parts[i % 4].clone(); m.position.set(Math.cos(a) * d, -0.02, Math.sin(a) * d); m.rotation.set((r() - 0.5) * 0.5, r() * 6.28, (r() - 0.5) * 0.5); m.scale.setScalar(1.15 - d * 1.3 + r() * 0.3); clump.add(m); } model = clump; }
        model.updateMatrixWorld(true); const box = new THREE.Box3().setFromObject(model), mid = box.getCenter(new THREE.Vector3()); let reach = 0; const v = new THREE.Vector3();
        model.traverse(m => { if (!m.isMesh) return; const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i += 7) { v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld); reach = Math.max(reach, Math.hypot(v.x - mid.x, v.z - mid.z)); } });
        const tall = box.max.y, size = Math.max(reach * 2, tall) * 1.02, centre = new THREE.Vector3(mid.x, size / 2 + Math.max(0, box.min.y), mid.z); report.push([id, +size.toFixed(3), +tall.toFixed(3), +reach.toFixed(3)]);
        const scene = new THREE.Scene(); scene.add(model); const cam = new THREE.OrthographicCamera(-size / 2, size / 2, size / 2, -size / 2, 0.1, size * 4), meshes = []; model.traverse(m => m.isMesh && meshes.push(m));
        const looks = { colour: [], normal: [], lit: [] };
        for (const m of meshes) { const s = m.material, leafy = /leaves|shrub/.test(s.name), map = s.map, test = leafy ? 0.5 : 0; m.castShadow = m.receiveShadow = true;
            looks.colour.push(new THREE.MeshBasicMaterial({ map, alphaTest: test, side: 2 }));
            looks.normal.push(Object.assign(new THREE.MeshNormalMaterial({ side: 2 }), { onBeforeCompile: sh => { sh.uniforms.map = { value: map }; sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec2 vU; void main() { vU = uv;'); sh.fragmentShader = sh.fragmentShader.replace('void main() {', 'varying vec2 vU; uniform sampler2D map; void main() { ' + (leafy ? 'if (texture2D(map, vU).a < 0.5) discard;' : '')); }, customProgramCacheKey: () => 'n' + leafy }));
            looks.lit.push(new THREE.MeshLambertMaterial({ map: leafy ? map : null, alphaTest: test, side: 2, onBeforeCompile: undefined }));
            m.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafy ? map : null, alphaTest: test, side: 2 }); }
        for (const l of looks.lit) { l.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\\ndiffuseColor.rgb = vec3(1.0);').replace('#include <lights_lambert_fragment>', '').replace(/gl_FragColor = vec4\\( outgoingLight, diffuseColor.a \\);/, 'gl_FragColor = vec4(vec3(getShadowMask()), 1.0);'); }; }
        const sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -size, right: size, top: size, bottom: -size, near: 0.1, far: size * 6 }); sun.shadow.radius = 1; sun.shadow.bias = -0.004; scene.add(sun, sun.target); sun.target.position.copy(centre);
        const wear = kind => meshes.forEach((m, i) => { m.material = looks[kind][i]; }), px = new Uint8Array(SS * SS * 4);
        const shot = () => { renderer.setRenderTarget(flat); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(flat, 0, 0, SS, SS, px); };
        for (let k = 0; k < 8; k++) {
            const a = k / 8 * Math.PI * 2; cam.position.set(centre.x + Math.sin(a) * size * 2, centre.y, centre.z + Math.cos(a) * size * 2); cam.lookAt(centre); cam.updateMatrixWorld();
            const f = SS / cell, X = k % (W / cell) * cell, Y = top + Math.floor(k / (W / cell)) * cell, area = f * f, cover = new Float32Array(cell * cell);
            const gather = (put, weigh) => { for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) { let r = 0, g = 0, b = 0, n = 0; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const q = ((SS - 1 - y * f - j) * SS + x * f + i) * 4; if (px[q + 3] > 127) { r += px[q]; g += px[q + 1]; b += px[q + 2]; n++; } } put(((Y + y) * W + X + x) * 4, r / (n || 1), g / (n || 1), b / (n || 1), n, y * cell + x); } };
            wear('colour'); flat.texture.encoding = THREE.sRGBEncoding; meshes.forEach(m => m.material.needsUpdate = k === 0); shot(); gather((o, r, g, b, n, c) => { cover[c] = n / area; colour.data[o] = r; colour.data[o + 1] = g; colour.data[o + 2] = b; colour.data[o + 3] = 255 * n / area; });
            flat.texture.encoding = THREE.LinearEncoding; wear('normal'); shot(); gather((o, r, g, b, n) => { if (n) { shape.data[o] = r; shape.data[o + 1] = g; } });
            // 하늘이 얼마나 보이는지: 여러 방향의 빛으로 그림자를 겹쳐 잰다
            wear('lit'); const open = new Float32Array(cell * cell), N = 22; for (let q = 0; q < N; q++) { const up = 0.12 + 0.86 * (q + 0.5) / N, w = q * 2.39996, flatR = Math.sqrt(1 - up * up); sun.position.set(centre.x + Math.cos(w) * flatR * size * 2.4, centre.y + up * size * 2.4, centre.z + Math.sin(w) * flatR * size * 2.4); renderer.shadowMap.needsUpdate = true; shot(); gather((o, r, g, b, n, c) => { open[c] += r / 255 / N; }); }
            for (let y = 0; y < cell; y++) for (let x = 0; x < cell; x++) if (cover[y * cell + x]) shape.data[((Y + y) * W + X + x) * 4 + 2] = 255 * Math.min(1, open[y * cell + x] * 1.5);
        }
        scene.traverse(o => o.geometry?.dispose());
    }
    // 투명한 자리의 색이 가장자리에 번지지 않도록 가까운 잎 색으로 채운다
    for (const image of [colour, shape]) { const has = new Uint8Array(W * H); for (let i = 0; i < W * H; i++) has[i] = colour.data[i * 4 + 3] > 0 ? 1 : 0; for (let round = 0; round < 6; round++) { const add = []; for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const i = y * W + x; if (has[i]) continue; let n = 0, c = [0, 0, 0]; for (const d of [-1, 1, -W, W]) if (has[i + d]) { n++; for (let q = 0; q < 3; q++) c[q] += image.data[(i + d) * 4 + q]; } if (n) add.push([i, c.map(v => v / n)]); } for (const [i, c] of add) { has[i] = 1; for (let q = 0; q < 3; q++) image.data[i * 4 + q] = c[q]; } } }
    // 색과 투명도를 따로 저장한다(위: 색, 알파는 shape의 네 번째 대신 별도 회색 그림)
    const alpha = new ImageData(W, H); for (let i = 0; i < W * H; i++) { alpha.data[i * 4] = alpha.data[i * 4 + 1] = alpha.data[i * 4 + 2] = colour.data[i * 4 + 3]; alpha.data[i * 4 + 3] = 255; if (!alpha.data[i * 4] ) {} }
    const files = {}, save = async (name, image, w, q) => { const c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d'); const solid = new ImageData(new Uint8ClampedArray(image.data), W, H); for (let i = 3; i < solid.data.length; i += 4) solid.data[i] = 255; g.putImageData(solid, 0, 0); const d = document.createElement('canvas'); d.width = w; d.height = H * w / W; const e = d.getContext('2d'); e.imageSmoothingQuality = 'high'; e.drawImage(c, 0, 0, d.width, d.height); files[name] = d.toDataURL('image/webp', q).split(',')[1]; };
    for (const [tail, w] of [['', 2048], ['-s', 1024]]) { await save('trees' + tail + '.webp', colour, w, 0.82); await save('trees-a' + tail + '.webp', alpha, w, 0.8); await save('trees-n' + tail + '.webp', shape, w, 0.78); }
    return { report, files };
};
window.grounds = async list => { const files = {}, means = {}; for (const [id, name] of list) for (const [kind, tail] of [['Diffuse', ''], ['nor_gl', '-n']]) { const im = new Image(); im.src = '/' + id + '/' + kind + '.jpg'; await im.decode(); const lin = v => (v / 255) ** 2.2; for (const [s, w] of [['', 1024], ['-s', 512]]) { if (tail && s) continue; const c = document.createElement('canvas'); c.width = c.height = w; const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, w, w); files[name + tail + s + '.webp'] = c.toDataURL('image/webp', tail ? 0.7 : 0.72).split(',')[1]; if (!tail && !s) { const d = g.getImageData(0, 0, w, w).data, m = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let q = 0; q < 3; q++) m[q] += lin(d[i + q]); means[name] = m.map(v => +(v / w / w).toFixed(4)); } } } return { files, means }; };
window.ready = true;
</script>`;
const server = http.createServer((q, r) => { const url = decodeURIComponent(new URL(q.url, 'http://x').pathname); if (url === '/') { r.writeHead(200, { 'content-type': 'text/html' }); return r.end(PAGE); } fs.readFile(path.join(source, path.normalize(url)), (e, d) => { r.writeHead(e ? 404 : 200); r.end(d); }); });
await new Promise(ok => server.listen(5499, '127.0.0.1', ok));
const b = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] }), p = await b.newPage(); p.on('pageerror', e => console.log('PAGE', e.message)); p.on('console', m => m.type() === 'error' && console.log(m.text().slice(0, 400)));
await p.goto('http://127.0.0.1:5499/'); await p.waitForFunction(() => window.ready);
const write = files => { for (const [n, d] of Object.entries(files)) { fs.writeFileSync(path.join(out, n), Buffer.from(d, 'base64')); console.log(n, (fs.statSync(path.join(out, n)).size / 1024 | 0) + 'KB'); } };
try {
    if (only !== 'trees') { const g = await p.evaluate(() => grounds([['leafy_grass', 'grass'], ['gravelly_sand', 'sand'], ['asphalt_track', 'asphalt'], ['granular_concrete', 'concrete']])); write(g.files); console.log('평균색(선형)', JSON.stringify(g.means)); }
    if (only !== 'ground') { const t = await p.evaluate(() => trees()); write(t.files); console.log('[이름, 한 칸의 크기(m), 키, 반경]', JSON.stringify(t.report)); }
} finally { await b.close(); server.close(); }
