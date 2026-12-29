import test from 'node:test';
import assert from 'node:assert/strict';
import { Pace } from '../js/pace.js';

const worst = (list, from = 200) => { let most = 0; for (let i = from; i < list.length; i++) most = Math.max(most, Math.abs(list[i] - list[i - 1])); return most; };
for (const hz of [60, 120, 144]) test(`${hz}Hz: 간격의 떨림은 줄고, 더한 시간은 그대로다`, () => {
    let q = 5; const random = () => (q = q * 16807 % 2147483647) / 2147483647, pace = new Pace(), raw = Array.from({ length: 3000 }, () => 1 / hz + (random() - 0.5) * 0.0018), out = raw.map(v => pace.step(v)), sum = l => l.reduce((a, b) => a + b, 0);
    assert.ok(worst(out) < worst(raw) * 0.35, `${worst(out)} ${worst(raw)}`);
    assert.ok(Math.abs(sum(out) - sum(raw)) < 0.02);
});
test('건너뛴 화면과 긴 멈춤은 그대로 지나간다', () => {
    const pace = new Pace(); for (let i = 0; i < 100; i++) pace.step(1 / 60);
    assert.ok(Math.abs(pace.step(2 / 60) - 2 / 60) < 0.001);
    assert.ok(Math.abs(pace.step(0.1) - 0.1) < 0.002);
    assert.equal(pace.step(0) >= 0, true);
});
