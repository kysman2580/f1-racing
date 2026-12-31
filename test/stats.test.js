import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describe, report } from '../js/stats.js';

const options = { mode: 'race', level: 'hard', laps: '3', weather: 'rain', tyre: 'soft', hands: 'drag' };
const run = { circuit: 'coast', car: 'turbo', touch: true, qualifying: false, options };

test('통계에는 고른 것만 담고, 타임어택에는 레이스의 선택을 넣지 않는다', () => {
    assert.deepEqual(describe(run), { circuit: 'coast', car: 'turbo', kind: 'race', device: 'touch', hands: 'drag', weather: 'rain', level: 'hard', race_laps: 3 });
    assert.equal(describe({ ...run, qualifying: true }).kind, 'qualifying');
    assert.deepEqual(describe({ ...run, touch: false, options: { ...options, mode: 'time' } }), { circuit: 'coast', car: 'turbo', kind: 'time_attack', device: 'keyboard' });
});

test('통계가 막혀 있거나 고장 나도 게임은 멈추지 않는다', () => {
    const sent = [];
    report('drive_start', { car: 'turbo' }, (...args) => sent.push(args));
    assert.deepEqual(sent, [['event', 'drive_start', { car: 'turbo' }]]);
    report('drive_start', {}, null);
    report('drive_start', {}, () => { throw new Error('막힘'); });
});
