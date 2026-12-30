// 곧게 달릴 때 화면이 코너 쪽으로 먼저 돌아가지 않는다. 돌아가면 길이 비스듬해 보여 비스듬히 몰게 된다(사용자 신고, 2026-12-30).
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { intoTurn } from '../js/views.js';

test('핸들을 놓았거나 반대로 돌리면 코너 쪽을 보지 않는다', () => {
    for (const look of [-0.5, -0.1, 0.1, 0.5]) { assert.equal(intoTurn(0, look), 0); assert.equal(intoTurn(-Math.sign(look) * 0.8, look), 0); }
});
test('코너 쪽으로 꺾는 만큼 들여다본다', () => {
    assert.ok(intoTurn(0.3, 0.4) > 0.3 && intoTurn(0.3, 0.4) < 1); assert.equal(intoTurn(-1, -0.4), 1);
});
