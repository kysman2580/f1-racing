import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Stewards } from '../js/stewards.js';

const DT = 1 / 60, SAFE = { left: 8, right: 8, halfWidth: 1.6, hit: false, excused: false };
/** path: [[옆 위치, 초, 속도, 덧붙일 상태]] 을 차례로 달리고 판정을 모은다 */
function drive(stewards, path, { s = 100, rivals = () => [], incidents = [] } = {}) {
    const events = [];
    for (const [lateral, seconds, speed, extra = {}] of path) {
        for (let t = 0; t < seconds; t += DT) {
            s += speed * DT + (extra.jump || 0);
            events.push(...stewards.step(DT, { ...SAFE, s, lateral, speed, moved: speed * DT, ...extra }, rivals(s, t), incidents));
        }
    }
    return events.map(e => e.type + (e.why ? ':' + e.why : ''));
}
const off = [[13, 1, 100], [0, 9, 100]]; // 1초 나갔다가 9초 정상 주행

test('경고를 다 쓰면 이탈할 때마다 5초를 더한다', () => {
    const s = new Stewards(10000, 3);
    assert.deepEqual(drive(s, [...off, ...off, ...off, ...off]), ['warning', 'warning', 'penalty:limits', 'penalty:limits']);
    assert.equal(s.total, 10);
});
test('쉬움과 휴대폰은 경고가 두 번 더 많다', () => {
    assert.deepEqual(drive(new Stewards(10000, 1, true), [...off, ...off, ...off, ...off]), ['warning', 'warning', 'warning', 'penalty:limits']);
});
test('쉬움과 휴대폰은 트랙 이탈 페널티가 15초를 넘지 않는다', () => {
    const s = new Stewards(10000, 1, true);
    drive(s, Array(12).fill(off).flat());
    assert.equal(s.total, 15);
});
test('한 번 지적한 뒤 8초 안의 이탈은 다시 세지 않는다', () => {
    assert.deepEqual(drive(new Stewards(10000, 1), [[13, 1, 100], [0, 1, 100], [13, 1, 100], [0, 1, 100]]), ['warning']);
});
test('연석, 짧은 스침, 감속, 접촉, 피트는 봐준다', () => {
    for (const path of [
        [[9.5, 3, 100], [0, 1, 100]],
        [[13, 0.2, 100], [0, 1, 100]],
        [[13, 0.5, 100], [13, 0.5, 50], [0, 1, 60]],
        [[0, 0.2, 100, { hit: true }], [13, 1, 100], [0, 1, 100]],
        [[13, 1, 100, { excused: true }], [0, 1, 100]],
    ]) assert.deepEqual(drive(new Stewards(10000, 3), path), []);
});
test('코스를 질러가면 경고 없이 페널티', () => {
    assert.deepEqual(drive(new Stewards(10000, 3), [[13, 1, 100, { jump: 2 }], [0, 1, 100]]), ['penalty:cut']);
});
test('기록 주행에서는 그 랩만 삭제한다', () => {
    const s = new Stewards(10000);
    assert.deepEqual(drive(s, off), ['void']);
    assert.equal(s.lap(), true);
    assert.equal(s.lap(), false);
    assert.equal(s.total, 0);
});

const A = { name: 'A' }, wreck = { name: 'B' }, incidents = [{ racer: wreck, at: 500 }];
test('황색기에서 추월하고 돌려주지 않으면 페널티', () => {
    const s = new Stewards(10000, 3);
    const got = drive(s, [[0, 12, 50]], { s: 150, incidents, rivals: (_, t) => [{ racer: A, gap: 20 - t * 12 }] });
    assert.deepEqual(got, ['yellow', 'giveback', 'green', 'penalty:yellow']);
});
test('자리를 돌려주면 페널티가 없다', () => {
    const s = new Stewards(10000, 3);
    drive(s, [[0, 8, 40]], { s: 150, incidents, rivals: (_, t) => [{ racer: A, gap: t < 4 ? 20 - t * 8 : -12 + (t - 4) * 8 }] });
    assert.equal(s.total, 0);
});
test('멈춘 차를 지나거나 황색기 밖에서 추월하는 것은 괜찮다', () => {
    const past = new Stewards(10000, 3), open = new Stewards(10000, 3);
    drive(past, [[0, 6, 80]], { s: 150, incidents, rivals: s => [{ racer: wreck, gap: 500 - s }] });
    drive(open, [[0, 5, 80]], { s: 5000, incidents, rivals: (_, t) => [{ racer: A, gap: 20 - t * 12 }] });
    assert.equal(past.total + open.total, 0);
});
test('돌려주지 않은 채 결승선을 넘으면 페널티, 피트에서는 한 번만 치른다', () => {
    const s = new Stewards(10000, 3);
    s.owed = { racer: A, left: 5 };
    assert.equal(s.close().length, 1);
    assert.equal(s.serve(), 5);
    assert.equal(s.serve(), 0);
    assert.equal(s.pending, 0);
});
