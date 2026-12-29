import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { buildCircuit } from '../js/circuits.js';

// road-wear.js는 three.js로 메시를 만들지만 여기서는 자리 계산만 본다
registerHooks({ resolve: (name, context, next) => name === 'three' ? { url: 'data:text/javascript,export default 0', shortCircuit: true } : next(name, context) });
const { acrossRoad, repairs } = await import('../js/road-wear.js');
const seeded = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

for (const id of ['spa', 'coast']) test(`${id}: 고쳐 깐 노면은 길 안에 있고 서로 겹치지 않는다`, () => {
    const { line } = buildCircuit(id), jobs = repairs(line.length, seeded(41));
    assert.ok(jobs.length > 30);
    let last = 0;
    for (const { s, long, f0, f1, skew } of jobs) {
        assert.ok(f0 >= 0 && f1 <= 1.0001 && f1 > f0);
        assert.ok(s - Math.abs(skew) > last, `${s}에서 앞 구간과 겹친다`);
        last = s + long + Math.abs(skew);
        assert.ok(last < line.length);
    }
});

for (const id of ['spa', 'coast']) test(`${id}: 이음매가 노면 끝을 따라 매끄럽게 이어진다`, () => {
    const { line } = buildCircuit(id), across = acrossRoad(line);
    for (let s = 0; s < line.length; s += 10) {
        const left = across(s, 0), right = across(s, 1);
        assert.ok(left < 0 && right > 0);
        assert.ok(Math.abs(across(s + 10, 1 / 3) - across(s, 1 / 3)) < 6, `${s}에서 꺾인다`);
    }
});
