// 차에 붙인 번호와 글자가 차체의 한 판 위에 통째로 놓이는지, 세 가지 모형(PC, 휴대폰, 상대 차)에서 모두 잰다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { LIVERIES } from '../js/car-liveries.js';
import { inked, MARKS, widthOf } from '../js/livery-marks.js';
import { lookFrom, readCar } from '../tools/car-surface.mjs';

const root = path.join(import.meta.dirname, '..'), LENGTH = 1.9;
const models = Function('return ' + fs.readFileSync(path.join(root, 'index.html'), 'utf8').match(/const CAR_MODELS = (\{[^}]+\})/)[1])();
const mix = (a, b, t) => a + (b - a) * t, smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, step = (a, x) => x < a ? 0 : 1;
/** 셰이더에 적은 조건을 그대로 셈한다 */
const rule = code => Function('x', 'y', 'az', 'abs', 'mix', 'smoothstep', 'step', code), run = (f, x, y, az) => f(x, y, az, Math.abs, mix, smoothstep, step);

const cars = Object.entries(models).flatMap(([id, file]) => ['', 'm/', 'ai/'].map(folder => [id, `assets/Cars/opt/${folder}${file}.bin`])).filter(([, file]) => fs.existsSync(path.join(root, file)));

test('차마다 번호와 글자의 자리가 있다', () => assert.deepEqual(Object.keys(MARKS).sort(), Object.keys(models).sort()));

test('글자마다 차체 위에 통째로 놓이고, 판의 턱이나 끝에 걸리지 않는다', () => {
    const wrong = [];
    for (const [id, file] of cars) {
        const car = readCar(path.join(root, file)), { side, top } = inked(id), paint = LIVERIES[id], shown = rule('return ' + paint.side), above = rule('return ' + paint.top);
        const under = rule('let under = -1; ' + [...paint.detail.matchAll(/under = [^;]+;/g)].map(m => m[0]).join(' ') + ' return under;');
        /** 네모 안을 촘촘히 짚어 어긋난 곳의 비율을 센다. steep: 이웃한 자리와의 높이 차이 */
        const check = (view, [name, x, y, wide, tall], fits) => {
            const N = 40, M = 14, bad = {}; let last = [];
            for (let i = 0; i <= N; i++) { const row = []; for (let j = 0; j <= M; j++) {
                const at = [(x + wide * (i / N * 2 - 1)) * LENGTH, (y + tall * (j / M * 2 - 1)) * LENGTH + (view === front ? car.ground : 0)], hit = view.at(...at);
                const why = !hit ? '차체 밖' : !hit.paint ? '다른 부품에 가림' : fits(at, hit) || ([last[j], row[j - 1]].some(p => p && Math.abs(p.far - hit.far) > 0.02) ? '판의 턱' : '');
                if (why) bad[why] = (bad[why] || 0) + 1; row.push(hit);
            } last = row; }
            for (const [why, n] of Object.entries(bad)) if (n > 4) wrong.push(`${file} ${id} '${name}' ${why} ${(n / (N + 1) / (M + 1) * 100).toFixed(1)}%`);
        };
        const front = lookFrom('side', car, 0.0025), over = lookFrom('top', car, 0.0025);
        for (const mark of side) check(front, mark, ([px, py], { far, way }) => Math.abs(way[2]) <= 0.27 ? '너무 누운 면' : !run(shown, px, py, far) || way[1] > 0.55 && run(above, px, py, far) ? '글자를 붙이지 않는 곳' : py < run(under, px, py, far) ? '아래쪽 카본' : '');
        check(over, top, ([px, pz], { far, way }) => way[1] <= 0.57 ? '너무 선 면' : run(above, px, far, Math.abs(pz)) ? '' : '글자를 붙이지 않는 곳');
    }
    assert.deepEqual(wrong, []);
});

test('한 면의 글자끼리 겹치지 않는다', () => {
    for (const id in MARKS) { const { side } = inked(id); side.forEach((a, i) => side.slice(i + 1).forEach(b => assert.ok(Math.abs(a[1] - b[1]) > a[3] + b[3] || Math.abs(a[2] - b[2]) > a[4] + b[4], `${id} ${a[0]} ${b[0]}`))); }
});

test('글자의 폭은 넓은 글꼴로 센다', () => { assert.ok(Math.abs(widthOf('66') - 1.334) < 1e-9); assert.ok(widthOf('TURN TEN') > 5.7 && widthOf('TURN TEN') < 5.85); });
