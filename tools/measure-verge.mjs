// 두 서킷에서 노면 옆 풀밭의 자리를 재어 js/verge-map.js를 만든다: node tools/measure-verge.mjs
// 서킷 모델이나 레이싱 라인을 바꾸면 다시 돌린다. 크롬이 설치되어 있어야 한다.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';

const STEP = 8, root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
/** 8단위마다 양쪽 풀밭의 [시작, 끝, 시작 높이, 가운데 높이, 끝 높이] (×10). 풀밭이 없으면 0 */
function measure(STEP) {
    const g = window.__game, line = g.trackLine, p = {}, out = [];
    const grassAt = (s, lateral) => { line.sample(s, lateral, p); const hit = g.getTrackSurfaceHit(p.x, p.z, p.y); return hit && /grass/i.test(hit.object.material.name) && !/grassxroad|sand/i.test(hit.object.material.name) ? hit.point.y : null; };
    for (let s = 0; s < line.length; s += STEP) for (const side of [-1, 1]) {
        let from = null, to = null, last = 0;
        for (let d = 5; d < 46; d += 0.4) {
            const y = grassAt(s, side * d);
            if (y === null || from !== null && Math.abs(y - last) > 0.7) { if (from !== null && to - from > 1.2) break; from = null; continue; }
            if (from === null) from = d;
            to = last === null ? from : d; last = y;
        }
        const ends = from !== null && to - from > 1.2 ? [from, (from + to) / 2, to].map(d => grassAt(s, side * d)) : [null];
        out.push(ends.includes(null) ? 0 : [from, to, ...ends].map(v => Math.round(v * 10)));
    }
    return out;
}
const server = await serve(), browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--enable-gpu'] }), found = {};
try {
    for (const id of ['spa', 'coast']) {
        const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
        await page.addInitScript(circuit => { localStorage.seoulDrift_nickname = 'TEST'; localStorage.f1_circuit = circuit; }, id);
        await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'commit', timeout: 60000 });
        await page.waitForFunction(() => window.trackRoot && window.__game, null, { timeout: 90000 });
        await page.waitForTimeout(1500);
        found[id] = await page.evaluate(measure, STEP);
        console.log(id, found[id].length / 2, '곳, 풀밭', found[id].filter(Boolean).length);
        await page.close();
    }
} finally { await browser.close(); server.close(); }
fs.writeFileSync(path.join(root, 'js/verge-map.js'), `// tools/measure-verge.mjs가 만든 파일. ${STEP}단위마다 왼쪽, 오른쪽 풀밭의 [시작, 끝, 시작 높이, 가운데 높이, 끝 높이]를 10배 한 값\nexport const VERGE_STEP = ${STEP};\nexport const VERGES = ${JSON.stringify(found)};\n`);
