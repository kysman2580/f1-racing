// 무대 뒤 리허설. 셰이더를 미리 만들어도, 모형을 그래픽 메모리에 올리는 일과 드라이버의 마지막 준비는 처음 그리는 순간에 일어나 화면이 멈칫한다.
// 나중에 나올 것들을 화면이 여유로울 때 한 점 크기로 조금씩 미리 그려 둔다. animate가 진짜 화면을 그리기 직전에 부르므로 눈에 보이지 않는다.

const LAYER = 1 << 30, FEW = 10, BYTES = 400e3; // 리허설에만 쓰는 층, 한 번에 그리는 수와 올리는 양

const inside = (object, top) => { for (let o = object; o; o = o.parent) if (o === top) return true; return false; };

export class Rehearsal {
    constructor(renderer) { this.renderer = renderer; this.jobs = []; this.seen = new WeakSet(); this.sent = new WeakSet(); this.shaded = new Set(); }

    /** objects(꺼져 있어도 된다)는 scene 안에 있어야 한다. target()은 그릴 버퍼. 모두 끝나면 풀리는 약속을 돌려준다 */
    add(scene, camera, objects, target = () => null) {
        const list = [];
        for (const top of objects) top.traverse(o => { if (o.geometry && o.material && !this.seen.has(o)) { this.seen.add(o); list.push(o); } });
        return list.length ? new Promise(done => this.jobs.push({ scene, camera, target, list, done })) : Promise.resolve();
    }

    /** 한 묶음은 꼭 하고, ms가 남아 있으면 더 한다. few: 한 묶음의 수. 그래픽 쪽이 처음 그리는 일은 여기서 잰 시간에 들지 않으니, 매끄러워야 하는 화면에서는 적게 한다 */
    step(ms, few = FEW) {
        const until = performance.now() + ms;
        while (this.jobs.length) {
            const [job] = this.jobs, batch = this.take(job.list, few).filter(o => inside(o, job.scene));
            try { if (batch.length) this.play(job, batch); } catch (error) { console.warn('rehearsal skipped', error); }
            if (!job.list.length) { this.jobs.shift(); job.done(); }
            if (performance.now() > until) return;
        }
    }
    /** 화면을 가려 둔 동안 끝까지 한다 */
    async finish() { while (this.jobs.length) { this.step(30); await new Promise(done => setTimeout(done)); } }

    take(list, few) {
        const batch = []; let bytes = 0;
        while (list.length && batch.length < few && bytes < BYTES) {
            const o = list.shift(), { attributes, index } = o.geometry; batch.push(o);
            for (const a of [...Object.values(attributes), index, o.instanceMatrix, o.instanceColor]) { const { array } = a?.data || a || {}; if (array && !this.sent.has(array)) { this.sent.add(array); bytes += array.byteLength; } }
        }
        return batch;
    }

    play({ scene, camera, target }, batch) {
        const { renderer } = this, undo = [], put = (o, key, value) => { if (o[key] !== value) { const old = o[key]; undo.push(() => { o[key] = old; }); o[key] = value; } };
        const before = renderer.getRenderTarget(), to = target(), tops = new Set(), shadows = [];
        for (const o of batch) {
            put(o.layers, 'mask', LAYER); put(o, 'frustumCulled', false);
            if (o.isInstancedMesh) put(o, 'count', Math.max(1, o.count));
            if (o.geometry.drawRange.count < 3) put(o.geometry.drawRange, 'count', 3);
            for (let p = o; p !== scene; p = p.parent) { put(p, 'visible', true); if (p.parent === scene) tops.add(p); }
            // 그림자용 셰이더는 종류마다 한 번이면 된다
            const kind = !o.castShadow ? '' : o.customDepthMaterial?.uuid || [o.isSkinnedMesh, o.isInstancedMesh, [o.material].flat()[0].alphaTest > 0].join();
            if (kind && !this.shaded.has(kind)) { this.shaded.add(kind); shadows.push(kind); }
        }
        // 빛의 수가 달라지면 다른 셰이더가 된다. 켜진 빛은 모두 그대로 둔다
        for (const top of scene.children) {
            let lit = false; if (top.visible) top.traverseVisible(o => { if (o.isLight) { lit = true; put(o.layers, 'mask', o.layers.mask | LAYER); if (shadows.length && o.shadow) o.shadow.needsUpdate = true; } });
            if (!lit && !tops.has(top)) put(top, 'visible', false);
        }
        put(camera.layers, 'mask', LAYER); put(scene, 'autoUpdate', false); put(renderer, 'autoClear', false); put(renderer.shadowMap, 'autoUpdate', shadows.length > 0);
        for (const o of batch) o.updateWorldMatrix(true, false);
        if (to) { to.scissor.set(0, 0, 1, 1); to.scissorTest = true; } else { renderer.setScissor(0, 0, 1, 1); renderer.setScissorTest(true); }
        try { renderer.setRenderTarget(to); renderer.render(scene, camera); }
        finally {
            if (to) { to.scissor.set(0, 0, to.width, to.height); to.scissorTest = false; } else renderer.setScissorTest(false);
            for (const back of undo.reverse()) back();
            renderer.setRenderTarget(before);
        }
        if (shadows.length) for (const top of scene.children) top.traverseVisible(o => { if (o.isLight && o.shadow) o.shadow.needsUpdate = true; }); // 그림자 판을 비웠으니 다시 그리게 한다
    }
}
