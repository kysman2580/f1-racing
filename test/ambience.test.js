// 배경 녹음은 경주가 시작되기 전에 준비해 두고, 시작할 때 다시 고르지 않는다
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { Ambience } from '../js/ambience.js';

function make() {
    const log = [], audio = name => ({ preload: 'none', loads: 0, set src(v) { log.push(`${name} ${v}`); }, load() { this.loads++; }, play() { log.push(name + ' play'); return Promise.reject(new Error('blocked')); }, pause() { log.push(name + ' pause'); } });
    const crowd = audio('crowd'), race = audio('race');
    return { log, crowd, race, ambience: new Ambience(crowd, race, ['a.mp3', 'b.mp3']) };
}

test('미리 준비한 녹음을 첫 경주에서 그대로 쓰고, 다음 경주부터는 새로 고른다', () => {
    const { log, crowd, ambience } = make();
    ambience.prepare(); ambience.prepare();
    assert.equal(log.length, 1);
    assert.equal(crowd.loads, 1);
    assert.equal(crowd.preload, 'metadata');
    ambience.begin();
    assert.equal(log.length, 1);
    ambience.begin();
    assert.equal(log.length, 2);
});
test('준비가 끝나기 전에 시작해도 녹음을 고른다. 준비만으로는 소리가 나지 않는다', async () => {
    const early = make(); early.ambience.begin();
    assert.match(early.log[0], /^race [ab]\.mp3$/);
    early.ambience.play(); early.ambience.pause(); // 브라우저가 막아도 오류가 새지 않는다
    assert.deepEqual(early.log.slice(1), ['crowd play', 'race play', 'crowd pause', 'race pause']);
    const { log, ambience } = make(); ambience.prepare();
    assert.ok(!log.some(l => /play/.test(l)));
});
test('그리드 소개의 제목도 로딩 화면 뒤에서 미리 그려 본다', () => {
    const css = fs.readFileSync(new URL('../css/ui.css', import.meta.url), 'utf8'), html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    assert.match(css, /body\.dress #introTitle \{ display: grid; \}/);
    assert.match(css, /body\.dress :is\([^)]*#introTitle\)/);
    assert.match(html, /'racing', 'dress'\);[^\n]*writeIntro\(/);
});
