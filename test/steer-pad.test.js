import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Slide, leanOf, press, straighten, tilt } from '../js/steer-pad.js';

test('어디를 누르든 누른 것만으로는 꺾이지 않는다', () => {
    for (const x of [2, 20, 60, 200, 390]) assert.equal(Math.abs(new Slide().start(x, 0)), 0);
});

test('끝을 넘겨 밀어도 되돌리는 순간 바로 풀리고, 왼쪽 끝에서도 다 꺾을 수 있다', () => {
    const pad = new Slide();
    pad.start(200, 0);
    assert.equal(pad.move(400), 1);
    assert.ok(pad.move(390) < 0.85);
    assert.ok(pad.move(310) < -0.1); // 90px만 되돌리면 이미 반대쪽이다
    pad.start(40, 0);
    assert.equal(pad.move(4), -1);
    assert.equal(pad.move(40 + 200), 1);
});

test('감도를 높이면 같은 거리에 더 꺾인다', () => {
    const at = level => { const pad = new Slide(); pad.start(200, 0, level); return pad.move(230); };
    assert.ok(at('low') < at('normal') && at('normal') < at('high'));
    assert.ok(tilt(10, 'low') < tilt(10) && tilt(10) < tilt(10, 'high'));
});

test('기울이기: 어느 쪽으로 눕혀 들어도 오른쪽으로 돌리면 오른쪽이다', () => {
    // 가로로 세워 든 채 오른쪽으로 20도 돌림. 90: 위쪽이 왼손에, 270: 위쪽이 오른손에
    assert.ok(Math.abs(leanOf(20, -70, 90) - 20) < 8);
    assert.ok(Math.abs(leanOf(-20, 70, 270) - 20) < 8);
    assert.ok(Math.abs(leanOf(0, -60, 90)) < 1e-9);
    assert.ok(Math.abs(leanOf(-20, -70, 90) + 20) < 8);
    assert.equal(Math.abs(tilt(1.5)), 0);
    assert.ok(tilt(2.5) > 0 && tilt(2.5) < 0.05);
    assert.equal(tilt(40), 1);
    assert.equal(tilt(-40), -1);
});

test('조향 도움은 손을 놓았을 때만 조금 돕고, 꺾고 있으면 끼어들지 않는다', () => {
    assert.ok(straighten(0, 0.05) < 0 && straighten(0, -0.05) > 0);
    assert.ok(Math.abs(straighten(0, 0.6)) <= 0.28);
    assert.equal(straighten(0.7, 0.5), 0.7);
    assert.equal(straighten(0, 3), 0);
    assert.equal(straighten(0, 0) + 0, 0);
});

test('방향키는 톡 누르면 살짝, 길게 누르면 끝까지 꺾고, 도움은 너무 돈 만큼만 덜어 준다', () => {
    assert.ok(press(1, 0, 0, false) < 0.4 && press(1, 1, 0, false) === 1 && press(-1, 1, 0, false) === -1);
    assert.equal(press(1, 1, -0.4, true), 1);
    assert.ok(press(1, 1, 0.25, true) < 0.5 && press(1, 1, 0.05, true) > 0);
    assert.ok(press(-1, 1, -0.25, true) > -0.5);
});
