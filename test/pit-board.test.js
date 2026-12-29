import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lifeOf, pitState } from '../js/pit-board.js';
import { STOP_SECONDS } from '../js/pit-lane.js';
import { COMPOUNDS, Tyres } from '../js/tyres.js';

test('표시판의 바퀴 수만큼 달리면 타이어가 꼭 다 닳는다', () => {
    for (const kind of Object.keys(COMPOUNDS)) for (const road of [0, 0.5, 1]) {
        const tyres = new Tyres(kind); tyres.wet = road; tyres.roll(lifeOf(kind, road));
        assert.ok(Math.abs(tyres.wear - 1) < 1e-9, kind + road);
    }
});

test('피트 표시판은 레인, 페널티, 정비, 출발을 구분한다', () => {
    const run = { stage: 'in', d: 100, box: 300, speed: 48, timer: STOP_SECONDS };
    assert.equal(pitState(run, 0).mode, 'pick'); assert.equal(pitState(run, 0).metres % 10, 0);
    assert.equal(pitState({ ...run, speed: 0 }, 0).mode, 'wait');
    assert.equal(pitState({ ...run, d: 299, speed: 1 }, 0).mode, 'pick'); // 제 칸에 멈춰 가는 중
    assert.deepEqual(pitState({ ...run, stage: 'stop', timer: STOP_SECONDS + 5 }, 0), { mode: 'penalty', clock: 5, done: 0 });
    assert.equal(pitState({ ...run, stage: 'stop', timer: 1 }, 1.3).mode, 'work');
    assert.equal(pitState({ ...run, stage: 'stop', timer: -0.01 }, 2.6).mode, 'hold');
    assert.deepEqual(pitState({ ...run, stage: 'out' }, 2.3), { mode: 'gone', clock: 2.3, done: 1 });
});
