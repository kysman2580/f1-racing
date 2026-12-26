// 셰이더를 한꺼번에 준비한다. three.js(r128)는 처음 그릴 때 하나씩 컴파일하고 끝나기를 기다려서, 수십 개면 화면이 몇 초씩 멈춘다.
// 여기서는 컴파일을 모두 걸어 두기만 하고, 그래픽 드라이버가 여러 스레드에서 나눠 끝낼 때까지 화면을 막지 않고 기다린다.
import * as THREE from 'three';

const wait = ms => new Promise(done => setTimeout(done, ms)); // 탭이 가려져 있어도 진행되도록 rAF는 쓰지 않는다
const flat = new THREE.WebGLRenderTarget(1, 1), depths = new Map(); // 그림자 판과 같은 형식의 버퍼, 종류 → 그림자용 재질
const { traverse, traverseVisible } = THREE.Object3D.prototype;
const pending = new Map(); // 준비 중인 프로그램 → 끝나면 풀리는 약속

/** 그림자를 그릴 때만 쓰는 셰이더도 종류마다 하나씩 필요하다. three.js가 그림자 단계에서 고르는 재질과 같은 조건의 대역을 만든다 */
function shadowTwins(casters) {
    const twins = new Map();
    for (const o of casters) for (const m of [o.material].flat()) {
        const side = [THREE.BackSide, THREE.FrontSide, THREE.DoubleSide][m.side], { customDepthMaterial: own, isInstancedMesh, isSkinnedMesh, instanceColor } = o, key = [own?.uuid, side, !!isInstancedMesh, !!isSkinnedMesh, !!instanceColor].join();
        if (twins.has(key)) continue;
        if (!own && !depths.has(key)) depths.set(key, new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, skinning: !!isSkinnedMesh, side }));
        if (own) own.side = side;
        twins.set(key, { material: own || depths.get(key), geometry: o.geometry, skeleton: o.skeleton, isInstancedMesh, isSkinnedMesh, instanceColor });
    }
    return [...twins.values()];
}

/**
 * objects에 쓰인 재질을 scene의 빛과 안개 조건으로 준비한다. 끝나기 전에 그려도 그림은 맞고, 그 자리에서 기다릴 뿐이다.
 * hidden이 거짓이면 꺼져 있는 물체는 건너뛴다. progress(0~1)
 */
export async function warmShaders(renderer, scene, camera, objects = [scene], { target = null, hidden = false, progress = () => {} } = {}) {
    const gl = renderer.getContext(), parallel = gl.getExtension('KHR_parallel_shader_compile'), known = new Set(renderer.info.programs), materials = new Set();
    // 유니폼 목록을 물어보면 컴파일이 끝날 때까지 멈춘다. 거는 동안에는 없다고 답해 두고, 끝난 뒤에 채운다
    const ask = gl.getProgramParameter, check = renderer.debug.checkShaderErrors, before = renderer.getRenderTarget();
    gl.getProgramParameter = function (program, name) { return name === gl.ACTIVE_UNIFORMS ? 0 : ask.call(gl, program, name); };
    renderer.debug.checkShaderErrors = false;
    const casters = [], { fog } = scene;
    // scene의 traverse를 바꿔 두므로 훑을 때는 원래 함수를 쓴다
    scene.traverse = visit => { for (const o of objects) (o !== scene ? o.traverse : hidden ? traverse : traverseVisible).call(o, c => { if (c === scene) return; if (c.material) for (const m of [c.material].flat()) materials.add(m); if (c.castShadow && c.isMesh) casters.push(c); visit(c); }); };
    try {
        renderer.setRenderTarget(target); renderer.compile(scene, camera);
        const twins = shadowTwins(casters); for (const { material } of twins) materials.add(material); // 그림자용 재질도 끝난 뒤 유니폼 목록을 채워야 잎 사진이 전해진다
        if (twins.length) { scene.traverse = visit => twins.forEach(visit); scene.fog = null; renderer.setRenderTarget(flat); renderer.compile(scene, camera); }
    } finally { scene.fog = fog; delete scene.traverse; delete gl.getProgramParameter; renderer.debug.checkShaderErrors = check; renderer.setRenderTarget(before); }
    const fresh = renderer.info.programs.filter(p => !known.has(p)), sent = new Set();
    let finish; const done = new Promise(ok => { finish = ok; }); for (const p of fresh) pending.set(p, done);
    gl.flush();
    // 기다리는 동안 그림도 그래픽 메모리에 올려 둔다. 늦게 받아지는 그림이 있으니 매번 다시 살핀다
    const upload = () => {
        const until = performance.now() + 30;
        for (const m of materials) for (const u of Object.values(renderer.properties.get(m).uniforms || {})) {
            const t = u?.value; if (!t?.isTexture || sent.has(t) || t.isCubeTexture || t.isRenderTargetTexture || !t.version || !(t.image?.complete ?? t.image?.width)) continue;
            if (performance.now() > until) return;
            sent.add(t); renderer.initTexture(t);
        }
    };
    if (parallel) {
        for (let left = fresh.length, most = left, since = performance.now(); left && performance.now() - since < 20000; await wait(12)) {
            left = fresh.reduce((n, p) => n + (p.program && !gl.getProgramParameter(p.program, parallel.COMPLETION_STATUS_KHR) ? 1 : 0), 0);
            progress(1 - left / most);
            upload();
        }
    }
    for (const p of fresh) {
        if (!p.program) continue; // 그사이 버려진 것
        if (!gl.getProgramParameter(p.program, gl.LINK_STATUS)) console.error('shader failed', p.name, gl.getProgramInfoLog(p.program));
        const empty = p.getUniforms(), full = new empty.constructor(gl, p.program);
        empty.seq = full.seq; empty.map = full.map;
    }
    for (const p of fresh) pending.delete(p);
    finish();
    // 같은 프로그램을 다른 쪽에서 먼저 준비하고 있었다면 그것도 기다린다
    await Promise.all([...materials].map(m => pending.get(renderer.properties.get(m).currentProgram)));
    for (const m of materials) {
        const state = renderer.properties.get(m);
        if (state.currentProgram?.program && state.uniforms) state.uniformsList = state.currentProgram.getUniforms().constructor.seqWithValue(state.currentProgram.getUniforms().seq, state.uniforms);
    }
    return fresh.length;
}
