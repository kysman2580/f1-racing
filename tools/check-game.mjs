// 실제 게임을 크롬으로 열어 두 서킷을 검사한다: npm run check
//   1. 오류 없이 열리는지  2. 벽이 새지 않는지(갈 수 있는 칸을 모두 채워 본다)  3. 벽에 들이받아도 뚫리지 않는지
//   4. 얌전히 달린 랩이 삭제되지 않는지. 크롬이 설치되어 있어야 한다.
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';

const REACH = { spa: 215, coast: 80 };  // 레이싱 라인에서 가장 멀리 갈 수 있는 거리(넓은 탈출 구역까지)
const server = await serve(), url = `http://127.0.0.1:${server.address().port}/`;

/** 페이지 안에서 돈다. window.__game은 이 컴퓨터에서 열었을 때만 있다 */
function inspect({ reach, seconds }) {
    const g = window.__game, { THREE, trackLine: line, playerPhysics: car, keys } = g, at = g.player.position, SIZE = 4;
    const release = () => { keys.arrowup = keys.arrowdown = keys.arrowleft = keys.arrowright = false; };
    // 신호가 꺼질 때까지
    for (let i = 0; i < 60 * 20 && !g.state.lightsOutHappened; i++) g.simStep();

    // 레이싱 라인을 따라 두 번째 결승선까지
    const target = line.speedProfile({ top: 190, corner: 0.6, brake: 60 });
    for (let i = 0; i < 60 * 260 && g.state.lapCount < 2; i++) {
        const { playerLoc } = g.state, v = car.speed * 60, to = line.sample(playerLoc.s + 12 + v * 0.18), want = target[line.indexAt(line.wrap(playerLoc.s + v * 0.05))];
        const turn = Math.atan2(to.x - at.x, to.z - at.z) - car.rotation, e = Math.atan2(Math.sin(turn), Math.cos(turn));
        keys.arrowleft = e > 0.025; keys.arrowright = e < -0.025; keys.arrowup = v < want; keys.arrowdown = v > want + 3;
        g.simStep();
    }
    release();
    const lap = g.state.bestLapTime, laps = g.state.lapCount;

    // 코스에서 시작해 벽에 막히지 않는 칸을 모두 채운다
    const seen = new Set, queue = [], A = new THREE.Vector3, B = new THREE.Vector3, key = (i, j) => i * 1e5 + j;
    const put = (i, j, y, hint) => { seen.add(key(i, j)); queue.push({ i, j, y, hint }); };
    for (let s = 0; s < line.length; s += SIZE * 2) {
        const p = line.sample(s), i = Math.round(p.x / SIZE), j = Math.round(p.z / SIZE), ground = !seen.has(key(i, j)) && g.getTrackSurfaceHit(i * SIZE, j * SIZE, p.y + 1);
        if (ground) put(i, j, ground.point.y + 0.5, line.indexAt(s));
    }
    let farthest = { lateral: 0 };
    for (let k = 0; k < queue.length && queue.length < 2e5; k++) {
        const c = queue[k], x0 = c.i * SIZE, z0 = c.j * SIZE, place = line.locate(x0, z0, c.hint);
        if (Math.abs(place.lateral) > Math.abs(farthest.lateral)) farthest = place;
        for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            if (seen.has(key(c.i + di, c.j + dj))) continue;
            const x = x0 + di * SIZE, z = z0 + dj * SIZE, ground = g.getTrackSurfaceHit(x, z, c.y);
            if (!ground) continue;
            // 차 폭의 양 끝과 가운데 가운데 하나라도 벽에 걸리면 지날 수 없다
            const y = ground.point.y + 0.5;
            if ([0, -2, 2].some(o => g.crossedWall(A.set(x0 - dj * o, c.y, z0 + di * o), B.set(x - dj * o, y, z + di * o)))) continue;
            put(c.i + di, c.j + dj, y, place.index);
        }
    }

    // 아무 데서나 아무 각도로 들이받는다
    let seed = 4242, hits = 0;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, escapes = [], inside = p => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (seen.has(key(Math.round(p.x / SIZE) + a, Math.round(p.z / SIZE) + b))) return true; return false; };
    for (const end = performance.now() + seconds * 1000; performance.now() < end; hits++) {
        const s = random() * line.length, p = line.sample(s, (random() - 0.5) * 10), v = 0.8 + random() * 2.6;
        if (!inside(p)) continue;
        at.set(p.x, p.y + 0.5, p.z);
        car.rotation = p.heading + (random() < 0.5 ? -1 : 1) * (0.1 + random() * 1.5);
        car.speed = v; car.velocity.set(Math.sin(car.rotation) * v, 0, Math.cos(car.rotation) * v);
        for (let i = 0; i < 150; i++) {
            if (i % 20 === 0) { keys.arrowup = true; keys.arrowleft = random() < 0.25; keys.arrowright = random() < 0.25; }
            g.simStep();
            if (!inside(at)) { escapes.push(Math.round(s)); break; }
        }
    }
    release();
    return { lap, laps, cells: queue.length, farthest: Math.round(Math.abs(farthest.lateral)), where: Math.round(farthest.s), sealed: Math.abs(farthest.lateral) <= reach && queue.length < 2e5, hits, escapes };
}

async function check(id) {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), problems = [];
    try {
        const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
        // 기록이나 통계를 밖으로 보내지 않는다
        await page.route('**/*', r => /127\.0\.0\.1|cdn\.jsdelivr\.net|gstatic\.com|fonts\.googleapis/.test(new URL(r.request().url()).host) || /^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort());
        page.on('pageerror', e => problems.push('오류: ' + e.message));
        page.on('console', m => m.type() === 'error' && !/ERR_FAILED/.test(m.text()) && problems.push('콘솔: ' + m.text().slice(0, 200)));
        await page.addInitScript(id => { localStorage.setItem('seoulDrift_nickname', 'CHECK'); localStorage.setItem('f1_circuit', id); localStorage.setItem('f1_race_options', JSON.stringify({ mode: 'time', quali: 'off' })); }, id);
        const started = Date.now();
        await page.goto(url);
        await page.click('#nicknamePlayBtn', { timeout: 60000 });
        await page.waitForFunction(() => !document.getElementById('vehicleStartBtn').disabled, null, { timeout: 60000 });
        const load = Date.now() - started;
        // 달리는 중에 셰이더를 새로 만들면 그때마다 화면이 멈춘다. 차고에서 준비가 끝나면 어느 시점으로 보아도 더 만들지 않아야 한다
        await page.waitForFunction(() => __game.prepared, null, { timeout: 90000 });
        const shaders = () => page.evaluate(() => __game.renderer.info.programs.map(p => p.id + ' ' + p.name)), before = new Set(await shaders());
        await page.click('#vehicleStartBtn');
        const r = await page.evaluate(inspect, { reach: REACH[id], seconds: 12 });
        for (let i = 0; i < 4; i++) { await page.evaluate(() => { for (const type of ['keydown', 'keyup']) document.dispatchEvent(new KeyboardEvent(type, { key: 'c', code: 'KeyC', bubbles: true })); }); await page.waitForTimeout(400); }
        const late = (await shaders()).filter(p => !before.has(p));
        if (late.length) problems.push('달리는 중에 셰이더를 새로 만들었다: ' + late.join(', '));
        if (r.laps < 2) problems.push('한 바퀴를 끝내지 못했다');
        else if (r.lap === null) problems.push('얌전히 달린 랩이 삭제됐다');
        if (!r.sealed) problems.push(`벽이 샌다: s=${r.where}에서 ${r.farthest}까지 나감`);
        if (r.escapes.length) problems.push(`벽을 뚫음 ${r.escapes.length}번: s=${r.escapes.slice(0, 8)}`);
        console.log(`${problems.length ? '✖' : '✔'} ${id}  열기 ${(load / 1000).toFixed(1)}초 · 랩 ${r.lap?.toFixed(2)} · 최대 이탈 ${r.farthest} · 충돌 ${r.hits}번 중 뚫림 ${r.escapes.length}`);
    } catch (e) { problems.push(e.message.split('\n')[0]); console.log('✖', id); }
    await browser.close();
    for (const p of [...new Set(problems)]) console.log('   ', p);
    return problems.length === 0;
}
const results = await Promise.all(['spa', 'coast'].map(check));
server.close();
process.exit(results.every(Boolean) ? 0 : 1);
