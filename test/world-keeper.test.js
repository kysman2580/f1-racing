import test from 'node:test';
import assert from 'node:assert/strict';
import { WorldKeeper } from '../js/world-keeper.js';

const storage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: k => m.delete(k) }; };

test('두 서킷을 들고 있다가 갑자기 닫힌 휴대폰에서는 다시 하지 않는다', () => {
    const store = storage(), first = new WorldKeeper(store, true);
    assert.ok(first.allowed); first.hold();
    assert.ok(!new WorldKeeper(store, true).allowed);
    assert.ok(!new WorldKeeper(store, true).allowed, '그다음에도');
});
test('스스로 닫거나 화면을 떠난 것은 탓하지 않는다', () => {
    const store = storage(), k = new WorldKeeper(store, true); k.hold(); k.leave();
    assert.ok(new WorldKeeper(store, true).allowed);
    k.back(); assert.ok(!new WorldKeeper(store, true).allowed, '돌아와서 닫혔다');
});
test('PC와 하나만 들고 있는 휴대폰은 그대로다', () => {
    const store = storage(), pc = new WorldKeeper(store, false); pc.hold(); pc.refuse(); assert.ok(pc.allowed);
    const phone = new WorldKeeper(store, true); phone.leave(); phone.back(); phone.refuse(); assert.ok(phone.allowed);
});
