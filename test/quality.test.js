import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Quality } from '../js/quality.js';

const run = (q, fps, seconds) => { for (let t = 0; t < seconds; t += 1 / fps) q.frame(1 / fps); };

test('잠깐 버벅인 것으로는 화질을 낮추지 않는다', () => {
    const q = new Quality(() => {}, true);
    run(q, 60, 4); run(q, 25, 0.9); run(q, 60, 6);
    assert.equal(q.level, 0);
});
test('계속 느리면 낮추고, 빨라지면 다시 올린다', () => {
    const q = new Quality(() => {});
    run(q, 40, 20); const low = q.level; assert.ok(low >= 4);
    run(q, 60, 60); assert.ok(q.level < low);
});
test('휴대폰의 해상도는 아주 느릴 때가 아니면 크게 낮추지 않는다', () => {
    const q = new Quality(() => {}, true);
    for (q.level = 0; q.level < 5; q.level++) assert.ok(q.tier.ratio >= 0.75, String(q.level));
});
test('차고에서는 바닥 아래로 내려가지 않고, 나오면 잰 단계로 돌아간다', () => {
    const seen = [], q = new Quality(tier => seen.push(tier), true);
    run(q, 26, 40); const level = q.level; assert.ok(level > 1);
    q.hold(1); assert.equal(q.shown, 1); assert.equal(seen.at(-1), q.tier);
    run(q, 25, 20); assert.equal(q.shown, 1); assert.equal(q.level, level);
    q.hold(); assert.equal(q.shown, level); assert.equal(seen.at(-1), q.tier);
});
test('낮출수록 빨라지면 끝까지 낮추되, 눈에 띄게 흐려지는 단계는 건너뛰지 않는다', () => {
    const seen = [], q = new Quality(() => {}), fps = [24, 28, 33, 38, 44, 60], set = q.set; q.set = level => { seen.push(level); set.call(q, level); };
    for (let t = 0; t < 40; t += 1 / fps[q.shown]) q.frame(1 / fps[q.shown]);
    assert.deepEqual(seen.slice(0, 4), [2, 3, 4, 5]);
});
