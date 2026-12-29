// 차고의 글자: 뒤에 무엇이 와도 읽히는지, 휴대폰에서 너무 작지 않은지 CSS의 값으로 잰다.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';

const read = f => fs.readFileSync(new URL('../css/' + f, import.meta.url), 'utf8'), ui = read('ui.css'), touch = read('touch.css');
const light = ([r, g, b]) => [r, g, b].map(v => (v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);

test('차고의 글자는 뒤가 새하얘도 그늘 덕분에 4.5:1을 넘는다', () => {
    const [r, g, b, a] = ui.match(/--shade: rgba\(([^)]+)\)/)[1].split(',').map(Number), ink = ui.match(/--text: #(\w{6})/)[1].match(/../g).map(h => parseInt(h, 16));
    const behind = [r, g, b].map(v => v * a + 255 * (1 - a)), ratio = (light(ink) + 0.05) / (light(behind) + 0.05);
    assert.ok(ratio >= 4.5, `대비 ${ratio.toFixed(2)}`);
    assert.match(ui, /\.garage-info \{[^}]*background: var\(--shade\)/);
});
test('휴대폰 차고의 글자는 13px, 누르는 단추는 44px 이상이다', () => {
    const rule = name => touch.split('\n').filter(l => l.trim().startsWith('body.touch ' + name + ' {'))[0];
    for (const name of ['.stat', '#garageTrait', '.vehicle-card .name', '.garage-side .race-options button']) assert.ok(+rule(name).match(/font-size: (\d+)px/)[1] >= 13, name);
    for (const name of ['#garageBackBtn', '.garage-side .race-options button']) assert.ok(+rule(name).match(/min-height: (\d+)px/)[1] >= 44, name);
});
