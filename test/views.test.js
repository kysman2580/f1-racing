import test from 'node:test';
import assert from 'node:assert/strict';
import { VIEWS, glide, nextView } from '../js/views.js';

test('시점은 네 번 넘기면 제자리로 돌아온다', () => {
    for (const view of VIEWS) assert.equal([1, 2, 3, 4].reduce(nextView, view), view);
});
test('카메라는 끊기지 않고 끝까지 옮겨 간다', () => {
    for (const from of VIEWS) for (const to of VIEWS) {
        let last = glide(0, from, to); assert.equal(last.k, 0); assert.equal(last.lift, 0);
        for (let time = 1 / 60; !last.done; time += 1 / 60) { const now = glide(time, from, to); assert.ok(now.k >= last.k && now.k - last.k < 0.07); if (now.inside !== last.inside) assert.ok(Math.max(now.dark, last.dark) > 0.8, '조종석이 눈을 감지 않고 바뀐다'); last = now; }
        assert.equal(last.k, 1); assert.ok(last.lift < 1e-9); assert.equal(last.inside, to === 'Cockpit');
    }
});
