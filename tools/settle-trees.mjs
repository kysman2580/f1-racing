// 스파의 나무 가운데 차가 갈 수 있는 곳에 섰거나 방호벽·철망·계단·판을 뚫는 것을 찾아 뒤로 물리고 js/spa-trees.js를 고쳐 쓴다: node tools/settle-trees.mjs
// 서킷 모델, 방호벽 뒤의 물건, 나무 그림을 바꾸면 다시 돌린다. 크롬이 설치되어 있어야 한다. 이미 제자리에 있는 나무는 건드리지 않는다.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { serve } from './serve.mjs';
import { flood, rulers } from './standing.mjs';

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), '../js/spa-trees.js');

async function settle() {
    const g = window.__game, line = g.trackLine, reachable = flood(), { trees, drawn, pokes, meets } = rulers(), { SPA_TREES, MOVED_TREES } = await import('./js/spa-trees.js');
    const key = (x, z) => `${Math.round(x)},${Math.round(z)}`, planted = new Map(SPA_TREES.map((t, i) => [key(t[0], t[2]), i])), moved = new Map(MOVED_TREES.map(t => [key(t[2], t[4]), t]));
    const soil = (x, z) => { const hits = [[0, 0], [1.5, 0], [-1.5, 0], [0, 1.5], [0, -1.5]].map(([a, b]) => g.getTrackSurfaceHit(x + a, z + b)); return hits.every(h => h && /grass|hill/i.test(h.object.material.name) && !/road/i.test(h.object.material.name)) ? Math.min(...hits.map(h => h.point.y)) : null; };
    const open = (x, z) => [-3, 0, 3].some(a => [-3, 0, 3].some(b => reachable.has(x + a, z + b)));
    const MOST = 26; // 이보다 멀리 옮기면 엉뚱한 풍경(관중석 앞)에 선다. 자리가 없으면 뺀다
    const count = { 길에: 0, 벽: 0, 물건: 0, 뜸: 0, 옮김: 0, 못옮김: 0 }, list = SPA_TREES.map(t => [...t]), gone = [], left = [], shifts = [...MOVED_TREES], taken = new Map();
    const crowd = (x, z) => { for (let a = -1; a < 2; a++) for (let b = -1; b < 2; b++) for (const t of taken.get(`${Math.round(x / 4) + a},${Math.round(z / 4) + b}`) || []) if (Math.hypot(t.x - x, t.z - z) < 3) return true; return false; };
    const settleAt = t => { const k = `${Math.round(t.x / 4)},${Math.round(t.z / 4)}`; if (!taken.has(k)) taken.set(k, []); taken.get(k).push(t); };
    for (const t of trees) settleAt(t);
    for (const t of trees) {
        const at = line.locate(t.x, t.z); if (Math.abs(at.lateral) > 100) continue;      // 멀리 관중석과 건물 사이의 나무는 달리면서 보이지 않는다
        const i = planted.get(key(t.x, t.z)), base = t.of.y, stuck = reachable.has(t.x, t.z), poke = pokes(t), meet = meets(t), under = soil(t.x, t.z), floats = under !== null && base - under > 1.5;
        if (!stuck && !poke && !meet && !floats) continue;
        count[stuck ? '길에' : poke ? '벽' : meet ? '물건' : '뜸']++;
        const c = line.sample(at.s, 0, {}), far = Math.hypot(t.x - c.x, t.z - c.z), ox = (t.x - c.x) / far, oz = (t.z - c.z) / far, tries = [];
        for (let out = 0; out <= MOST; out++) for (const along of [0, 3, -3, 7, -7, 12, -12]) tries.push([out, along]);
        tries.sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
        let found = null;
        for (const [out, along] of tries) {
            const x = Math.round(t.x + ox * out - oz * along), z = Math.round(t.z + oz * out + ox * along), y = soil(x, z); if (y === null || y - base > 12 || open(x, z) || (out || along) && crowd(x, z)) continue;
            const spot = drawn(t.of, x, Math.floor(y), z);
            if (!pokes(spot, 0.3) && !meets(spot, 0.3)) { found = Object.assign(spot, { ground: Math.floor(y) }); break; }
        }
        if (found) { count.옮김++; settleAt(found); if (i !== undefined) list[i] = [found.x, found.ground, found.z, list[i][3]]; else { const was = moved.get(key(t.x, t.z)); if (was) { was[2] = found.x; was[3] = found.ground; was[4] = found.z; } else shifts.push([Math.round(t.x), Math.round(t.z), found.x, found.ground, found.z]); } }
        else { count.못옮김++; if (i !== undefined) gone.push(i); else if (Math.abs(at.lateral) < 63) shifts.push([Math.round(t.x), Math.round(t.z)]); else left.push(`${Math.round(at.s)}:${Math.round(at.lateral)}:${Math.round(t.height)}`); }
    }
    // 빼는 나무의 자리는 맨 끝의 나무로 채운다. 순서가 밀리면 나머지 나무의 종류가 모두 바뀐다
    for (const i of gone.sort((a, b) => b - a)) { const last = list.pop(); if (i < list.length) list[i] = last; }
    return { count, gone: gone.length, left, list, shifts };
}

const server = await serve(), browser = await chromium.launch({ channel: 'chrome', args: ['--mute-audio', '--enable-gpu'] });
try {
    const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
    await page.route('**/*', r => /127\.0\.0\.1|cdn\.jsdelivr\.net|gstatic\.com|fonts\.googleapis/.test(new URL(r.request().url()).host) || /^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort());
    await page.addInitScript(`window.flood = ${flood}; window.rulers = ${rulers}; localStorage.seoulDrift_nickname = 'TEST'; localStorage.f1_circuit = 'spa';`);
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: 'commit', timeout: 60000 });
    await page.waitForFunction(() => window.trackRoot && window.__game, null, { timeout: 90000 });
    await page.waitForTimeout(1500);
    const { count, gone, left, list, shifts } = await page.evaluate(settle);
    console.log(count, '뺀 나무', gone, '그대로 둔 모델의 나무 s:옆:키', left.join(' '));
    fs.writeFileSync(file, `// 스파의 나무. tools/settle-trees.mjs가 제자리에 섰는지 재어 고쳐 쓴다.
// 가드레일 너머에 더 심은 나무의 자리 [x, 땅 높이 y, z, 키]
export const SPA_TREES = ${JSON.stringify(list)};
// 서킷 모델의 나무 가운데 가지가 가드레일이나 계단을 뚫던 것: [원래 x, z, 옮긴 x, y, z]. 옮길 자리가 없던 것은 [x, z]만 적고 뺀다
export const MOVED_TREES = ${JSON.stringify(shifts)};
`);
} finally { await browser.close(); server.close(); }
