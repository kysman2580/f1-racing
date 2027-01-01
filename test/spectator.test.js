import test from 'node:test';
import assert from 'node:assert/strict';
import { drawPerson, looksOf, tone } from '../js/spectator.js';

/** 그리기 명령을 받아 적기만 하는 가짜 캔버스 */
function paper() {
    const calls = [];
    return { calls, g: new Proxy({}, { get: (o, k) => k in o ? o[k] : (...a) => { calls.push([k, ...a]); return { addColorStop: (at, c) => calls.push(['stop', at, c]) }; }, set: (o, k, v) => { o[k] = v; if (typeof v === 'string') calls.push([k, v]); return true; } }) };
}

test('같은 씨앗은 늘 같은 사람이라, 팔을 들어도 옷과 얼굴이 바뀌지 않는다', () => {
    const plain = ({ random, ...rest }) => rest;
    for (let i = 0; i < 16; i++) assert.deepEqual(plain(looksOf(101 + i * 733)), plain(looksOf(101 + i * 733)));
});

test('열여섯 명의 생김새가 고루 섞인다', () => {
    const all = Array.from({ length: 16 }, (_, i) => looksOf(101 + i * 733)), share = f => all.filter(f).length;
    assert.ok(new Set(all.map(p => p.shirt)).size >= 5);
    assert.ok(share(p => p.glasses) >= 2 && share(p => p.glasses) <= 7, '선글라스는 일부만');
    assert.ok(share(p => p.long) >= 3 && share(p => p.cap) >= 3 && share(p => !p.cap) >= 3);
    assert.ok(all.every(p => p.inner !== p.shirt), '안쪽 옷은 겉옷과 색이 다르다');
});

test('모든 자세가 잘못된 숫자 없이 그려지고, 저장한 상태를 되돌려 놓는다', () => {
    for (const [pose, umbrella] of [['rest', false], ['cheer', false], ['phone', false], ['rest', true]]) for (let i = 0; i < 40; i++) {
        const { calls, g } = paper();
        drawPerson(g, 64, 0, pose, 101 + i * 733, umbrella);
        assert.ok(calls.every(c => c.every(v => typeof v !== 'number' || Number.isFinite(v)) && !String(c).includes('NaN')));
        assert.equal(calls.filter(c => c[0] === 'save').length, calls.filter(c => c[0] === 'restore').length);
    }
});

test('색은 밝게 해도 255를 넘지 않는다', () => { assert.equal(tone('#ff8000', 1), 'rgb(255,255,0)'); assert.equal(tone('#804020', -0.5), 'rgb(64,32,16)'); });
