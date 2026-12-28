import assert from 'node:assert/strict';
import { test } from 'node:test';
import { wallKind, WallFeel, WALLS } from '../js/wall-contact.js';

test('두 서킷의 벽 재질을 종류대로 알아본다', () => {
    const kinds = { Meshesgrdrlfbxgrdrla20011Mtl: 'steel', Meshestwallfbxtwalla1Mtl: 'tyres', repairsegwall: 'concrete', coastgrdrl: 'steel', coastsegwall: 'concrete', coastsegwallnose: 'concrete', coastsegwalltyre: 'tyres', coastguard: 'steel', Meshesbldgbldgpc0031Mtl: 'concrete' };
    for (const [name, kind] of Object.entries(kinds)) assert.equal(wallKind(name), kind, name);
});
test('벽을 긁는 동안 쿵 소리는 띄엄띄엄 나고, 더 세게 박으면 바로 난다', () => {
    const feel = new WallFeel();
    let thuds = 0;
    for (let i = 0; i < 60; i++) if (feel.step(1 / 60, 0.1, true, 2)) thuds++;
    assert.ok(thuds >= 1 && thuds <= 4, `1초에 ${thuds}번`);
    assert.equal(feel.step(1 / 60, 0.8, true, 2), 0.8);
    assert.ok(feel.rub > 0.8);
    for (let i = 0; i < 60; i++) feel.step(1 / 60, 0, false, 2);
    assert.equal(feel.rub, 0);
});
test('어떤 벽도 달리는 것보다 빠르게 해 주지 않는다', () => {
    for (const w of Object.values(WALLS)) assert.ok(w.scrub < 1 && w.absorb >= 0.7 && w.absorb <= 1);
});
