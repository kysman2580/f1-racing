import assert from 'node:assert/strict';
import { test } from 'node:test';
import { AIRacers, openGrid, simulateQualifying } from '../js/ai-racers.js';
import { buildCircuit } from '../js/circuits.js';
import { Forecast } from '../js/forecast.js';
import { PitLane } from '../js/pit-lane.js';
import { bareGrip, Tyres } from '../js/tyres.js';
import { seeded } from './seeded.js';

test('마른 노면의 타이어는 비를 넣기 전과 똑같다', () => {
    assert.equal(bareGrip(0), 1);
    for (const [name, grip] of [['soft', 1.045], ['medium', 1], ['hard', 0.965]]) assert.equal(new Tyres(name).grip, grip);
    assert.equal(Tyres.suggest(2), 'soft');
});
test('젖으면 빗길 타이어가, 마르면 마른 타이어가 빠르다', () => {
    const at = (name, wet) => Object.assign(new Tyres(name), { wet }).grip;
    assert.ok(at('wet', 1) > at('soft', 1) + 0.06);
    assert.ok(at('wet', 0) < at('hard', 0) - 0.04);
    assert.equal(Tyres.suggest(2, 1), 'wet');
    assert.ok(Object.assign(new Tyres('medium'), { wet: 1 }).misfit > 0.05 && Object.assign(new Tyres('wet'), { wet: 0 }).misfit > 0.05);
    assert.equal(new Tyres('hard').misfit, 0);
});
test('변덕스러운 날씨는 예고하고, 비가 오고, 노면은 비보다 늦게 젖고 늦게 마른다', () => {
    const f = new Forecast('mixed', 5, () => 0), told = [];
    let soaked = 0, wetAfter = 0;
    for (let t = 0; t < 600; t += 1 / 60) {
        told.push(...f.step(1 / 60, t / 600));
        assert.ok(f.rain >= 0 && f.rain <= 1 && f.road >= 0 && f.road <= 1);
        soaked = Math.max(soaked, f.road);
        if (told.includes('dry') && f.rain === 0 && f.road > 0.3) wetAfter += 1 / 60;
    }
    assert.deepEqual(told, ['rain-soon', 'rain', 'dry-soon', 'dry']);
    assert.equal(soaked, 1);
    assert.ok(wetAfter > 10);
    assert.deepEqual([f.rain, f.road], [0, 0]);
    const clear = new Forecast('clear', 5); clear.step(100, 0.9); assert.equal(clear.road, 0);
});
for (const id of ['spa', 'coast']) test(`${id}: 비가 오면 AI가 빗길 타이어로 갈고, 느려지고, 모두 완주한다`, t => {
    const random = Math.random; t.after(() => { Math.random = random; });
    Math.random = seeded(20); // 운에 따라 실패하지 않게
    const { line, pits } = buildCircuit(id), run = kind => {
        const racers = new AIRacers(line, 'normal', openGrid(5), new PitLane(line, pits)), f = new Forecast(kind, 5, () => 0.6), distance = 5 * line.length, fitted = new Set();
        let t = 0;
        for (; t < 1200 && racers.cars.some(c => c.finishTime === null); t += 1 / 60) {
            f.step(1 / 60, Math.max(...racers.cars.map(c => c.progress)) / distance);
            racers.wet = f.road;
            racers.step(1 / 60, t, { progress: -1e6, lateral: 0, speed: 0, halfWidth: 2, me: true }, distance);
            for (const c of racers.cars) if (c.tyres.compound === 'wet') fitted.add(c.name);
        }
        assert.ok(racers.cars.every(c => c.finishTime !== null));
        return fitted.size;
    };
    assert.equal(run('clear'), 0);
    const fitted = run('mixed');
    assert.ok(fitted >= 4, `빗길 타이어로 간 차 ${fitted}`);
    // 마른 길과 젖은 길을 같은 난수로 여덟 번씩 달린다. 실력과 실수가 같아 노면의 차이만 남는다
    const lap = wet => { Math.random = seeded(20); return Array.from({ length: 8 }, () => simulateQualifying(line, 'normal', [line.length / 3, line.length / 1.5], 5, wet)).flat().reduce((sum, r) => sum + r.time / 40, 0); };
    const ratio = lap(1) / lap(0);
    assert.ok(ratio > 1.02 && ratio < 1.1, `젖은 노면의 랩 ${ratio.toFixed(3)}배`);
});
test('예보는 이미 알린 변화까지만 내다본다', () => {
    const f = new Forecast('mixed', 5, () => 0);
    f.step(1 / 60, 0.05);
    assert.equal(f.changing, false); assert.equal(f.ahead(3), 0);
    f.step(1 / 60, 0.15);
    assert.ok(f.changing); assert.equal(f.ahead(0.1), 0); assert.ok(f.ahead(1) > 0.9);
    const rain = new Forecast('rain', 5); rain.step(1, 0.9);
    assert.equal(rain.changing, false); assert.equal(rain.ahead(2), 1);
});
test('날씨가 바뀔 때는 지금 노면이 아니라 남은 랩에 맞는 타이어를 고른다', () => {
    assert.equal(Tyres.forChange(3, n => Math.min(1, n * 4)), 'wet');       // 마른 길이지만 비가 막 오려 한다
    assert.notEqual(Tyres.forChange(2, n => Math.max(0, 0.8 - n * 2)), 'wet'); // 아직 젖었지만 곧 마른다
    const worn = new Tyres('soft'); worn.wear = 0.7;
    worn.loss(2, () => 0);
    assert.equal(worn.wear, 0.7);
});
for (const id of ['spa', 'coast']) test(`${id}: 비가 온다고 알린 뒤에는 마른 타이어로 갈지 않는다`, () => {
    const { line, pits } = buildCircuit(id), distance = 5 * line.length;
    for (const at of [0.405, 0.43]) { // 두 바퀴를 마치고 피트에 갈 무렵 비가 시작된다
        const racers = new AIRacers(line, 'normal', openGrid(5), new PitLane(line, pits)), f = new Forecast('mixed', 5, () => 0);
        f.changes = [{ at, rain: 1, notice: 0.08 }]; racers.sky = f;
        for (const c of racers.cars) c.tyres.fit('soft');
        for (let t = 0; t < 1200 && racers.cars.some(c => c.finishTime === null); t += 1 / 60) {
            f.step(1 / 60, Math.max(...racers.cars.map(c => c.progress)) / distance);
            racers.wet = f.road;
            racers.step(1 / 60, t, { progress: -1e6, lateral: 1e3, speed: 0, halfWidth: 0 }, distance);
            for (const { racer } of racers.events.filter(e => e.type === 'pit')) assert.equal(racer.next, 'wet');
        }
        assert.ok(racers.cars.every(c => c.stops === 1 && c.finishTime !== null));
    }
});
