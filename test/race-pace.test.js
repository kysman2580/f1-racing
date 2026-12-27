import assert from 'node:assert/strict';
import test from 'node:test';
import { AIRacers, openGrid } from '../js/ai-racers.js';
import { buildCircuit } from '../js/circuits.js';
import { balancePace } from '../js/race-pace.js';

const car = (progress, more) => ({ progress, effort: 1, stops: 0, pit: null, finishTime: null, ...more });
const settle = (cars, player, level = 'normal') => { for (let i = 0; i < 60 * 30; i++) balancePace(cars, player, level, 1 / 60); return cars.map(c => +c.effort.toFixed(3)); };

test('가까이서 싸우는 차는 건드리지 않고, 먼 차만 맞춘다', () => {
    const [near, far, back, close] = settle([car(1030), car(1700), car(300), car(970)], { progress: 1000 });
    assert.equal(near, 1); assert.equal(close, 1);
    assert.ok(far < 0.9 && far >= 0.8); assert.ok(back > 1.05 && back <= 1.12);
});
test('어려움에서는 절반만 맞춘다', () => {
    const [normal] = settle([car(2000)], { progress: 1000 }), [hard] = settle([car(2000)], { progress: 1000 }, 'hard');
    assert.ok(Math.abs((1 - hard) * 2 - (1 - normal)) < 0.01);
});
test('피트에 들른 횟수가 다르면 맞추지 않는다', () => {
    assert.deepEqual(settle([car(2000, { stops: 1 }), car(2000, { pit: {} })], { progress: 1000, stops: 0 }), [1, 1]);
});
test('예선과 관전처럼 플레이어가 없으면 제 속도로 달린다', () => {
    const line = buildCircuit('spa').line, race = new AIRacers(line, 'normal', openGrid(5));
    for (let i = 1; i < 600; i++) race.step(1 / 60, i / 60, { progress: -1e6, lateral: 1e3, speed: 0, halfWidth: 0 }, 1e9);
    assert.ok(race.cars.every(c => c.effort === 1));
});
test('코너에서 플레이어에게 앞질리면 되받아친다', () => {
    const line = buildCircuit('spa').line, race = new AIRacers(line, 'normal', openGrid(5)), [me] = race.cars, corner = race.corners.find(c => c.length > 80);
    race.cars = [me];
    Object.assign(me, { progress: corner.start + 30, lateral: 0, speed: 60, corner, plan: null });
    // 플레이어 정보는 게임에서처럼 스텝마다 새 물건이다
    const player = gap => ({ progress: me.progress + gap, lateral: 6, speed: 70, halfWidth: 1.9, me: true, stops: 0 });
    me.chased = player(-10);
    race.step(1 / 60, 30, player(-4), 1e9);
    assert.equal(me.counter, 0);
    race.step(1 / 60, 30.1, player(5), 1e9);
    assert.ok(me.counter > 0); assert.deepEqual(race.events.map(e => [e.type, e.against.me]), [['counter', true]]);
});
