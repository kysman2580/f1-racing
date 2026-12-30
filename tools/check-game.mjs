// 실제 게임을 크롬으로 열어 두 서킷을 검사한다: npm run check
//   1. 오류 없이 열리는지  2. 벽이 새지 않는지(갈 수 있는 칸을 모두 채워 본다)  3. 벽에 들이받아도 뚫리지 않는지
//   4. 얌전히 달린 랩이 삭제되지 않는지  5. 나무와 표지판이 방호벽을 뚫거나 코스 쪽에 서지 않는지. 크롬이 설치되어 있어야 한다.
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import { flood, rulers } from './standing.mjs';

const REACH = { spa: 215, coast: 80 };  // 레이싱 라인에서 가장 멀리 갈 수 있는 거리(넓은 탈출 구역까지)
const server = await serve(), url = `http://127.0.0.1:${server.address().port}/`;

/** 페이지 안에서 돈다. window.__game은 이 컴퓨터에서 열었을 때만 있다 */
function inspect({ reach, seconds }) {
    const g = window.__game, { trackLine: line, playerPhysics: car, keys } = g, at = g.player.position, SIZE = 4;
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

    // 차가 갈 수 있는 칸을 모두 채운다
    const { cells, full, farthest, has } = window.flood(SIZE);

    // 코스 안쪽의 공원과 마당(js/park.js)이 차가 갈 수 있는 곳까지 나오지 않았는지
    const astray = new Set();
    window.trackRoot.traverse(m => { if (m.name !== 'park') return; const { position } = m.geometry.attributes; for (let i = 0; i < position.count; i++) if (has(position.getX(i), position.getZ(i))) astray.add(Math.round(line.locate(position.getX(i), position.getZ(i)).s / 20) * 20); });

    // 나무와 판이 방호벽을 뚫거나 차가 갈 수 있는 곳에 서지 않았는지. 멀리 관중석 사이의 나무는 보지 않는다
    const { trees, signs, pokes, meets, blocked } = window.rulers(), stray = [...astray].map(s => `공원의 물건이 코스 쪽으로 나왔다: s=${s}`), where = (x, z) => line.locate(x, z);
    for (const t of trees) { const at = where(t.x, t.z), out = Math.abs(at.lateral); if (out > 50) continue; const why = [-1, 1].every(a => has(t.x + a, t.z) && has(t.x, t.z + a)) ? '갈 수 있는 곳의 나무' : pokes(t) ? '방호벽을 뚫은 나무' : !t.out && meets(t) ? '물건과 겹친 나무' : ''; if (why) stray.push(`${why} s=${Math.round(at.s)}`); }
    for (const q of signs) { const why = blocked(q); if (why) stray.push(`${why} s=${Math.round(where(q[0][0], q[0][2]).s)}`); }

    // 아무 데서나 아무 각도로 들이받는다
    let seed = 4242, hits = 0;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647, escapes = [], inside = p => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) if (has(p.x + a * SIZE, p.z + b * SIZE)) return true; return false; };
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
    return { lap, laps, cells, farthest: Math.round(Math.abs(farthest.lateral)), where: Math.round(farthest.s), sealed: Math.abs(farthest.lateral) <= reach && !full, hits, escapes, stray };
}

async function check(id) {
    const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist', '--mute-audio'] }), problems = [];
    try {
        const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
        // 기록이나 통계를 밖으로 보내지 않는다
        await page.route('**/*', r => /127\.0\.0\.1|cdn\.jsdelivr\.net|gstatic\.com|fonts\.googleapis/.test(new URL(r.request().url()).host) || /^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort());
        page.on('pageerror', e => problems.push('오류: ' + e.message));
        page.on('console', m => m.type() === 'error' && !/ERR_FAILED/.test(m.text()) && problems.push('콘솔: ' + m.text().slice(0, 200)));
        await page.addInitScript(`window.flood = ${flood}; window.rulers = ${rulers};`);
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
        await page.waitForFunction(() => document.getElementById('vehicleSelectScreen').classList.contains('hidden'), null, { timeout: 60000 }); // 신호가 꺼지는 연출 뒤에 출발한다
        const r = await page.evaluate(inspect, { reach: REACH[id], seconds: 12 });
        for (let i = 0; i < 4; i++) { await page.evaluate(() => { for (const type of ['keydown', 'keyup']) document.dispatchEvent(new KeyboardEvent(type, { key: 'c', code: 'KeyC', bubbles: true })); }); await page.waitForTimeout(400); }
        const late = (await shaders()).filter(p => !before.has(p));
        if (late.length) problems.push('달리는 중에 셰이더를 새로 만들었다: ' + late.join(', '));
        // 느린 기기에서 화질이 바뀌어도 화면 전체가 보여야 한다. 그린 부분과 읽는 부분이 다르면 한쪽 구석만 확대된다
        const cropped = await page.evaluate(async () => {
            const { resolution, cinema, fitScreen } = __game, bad = [], frame = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
            resolution.frame = () => {};
            for (const [from, to] of [[0, 5], [4, 5], [5, 0], [2, 4], [4, 0]]) for (const fit of [false, true]) {
                resolution.set(from); fitScreen(); await frame();
                resolution.set(to); if (fit) fitScreen(); await frame();
                const { size, view, target, part: { uPart: { value } } } = cinema;
                if (Math.abs(value.x * size.x - target.width) > 0.5 || Math.abs(value.y * size.y - target.height) > 0.5 || view.x !== target.width) bad.push(`${from}→${to}`);
            }
            return bad;
        });
        if (cropped.length) problems.push('화질이 바뀌면 화면의 일부만 보인다: ' + cropped.join(', '));
        if (r.laps < 2) problems.push('한 바퀴를 끝내지 못했다');
        else if (r.lap === null) problems.push('얌전히 달린 랩이 삭제됐다');
        if (!r.sealed) problems.push(`벽이 샌다: s=${r.where}에서 ${r.farthest}까지 나감`);
        for (const s of r.stray) problems.push(s);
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
