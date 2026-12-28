// 경주가 바뀔 때 앞 경주의 표시와 소리가 남지 않는지
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { EngineAudio } from '../js/engine-audio.js';
import { Notices } from '../js/notices.js';

test('떠 있던 안내는 한꺼번에 사라지고, 앞 경주의 예약이 새 안내를 지우지 않는다', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const notices = new Notices(), toast = { className: '' }, flag = { className: '' };
    notices.show(toast, 'show good', 4200); // 우승
    notices.show(flag, 'yellow');
    t.mock.timers.tick(3000);
    assert.equal(toast.className, 'show good');
    notices.clear();
    assert.deepEqual([toast.className, flag.className], ['', '']);
    notices.show(toast, 'show bad', 2000);
    t.mock.timers.tick(1500); // 우승 안내가 사라질 때가 지났다
    assert.equal(toast.className, 'show bad');
    t.mock.timers.tick(600);
    assert.equal(toast.className, '');
});
test('같은 자리의 안내를 바꾸면 사라질 때를 새로 센다', t => {
    t.mock.timers.enable({ apis: ['setTimeout'] });
    const notices = new Notices(), toast = { className: '' };
    notices.show(toast, 'show', 1000);
    t.mock.timers.tick(900);
    notices.show(toast, 'show good', 1000);
    t.mock.timers.tick(900);
    assert.equal(toast.className, 'show good');
});

/** 소리 장치 흉내: 게인이 마지막에 향하는 값과, 켜진 뒤 끝나지 않은 소리를 적는다 */
function fakeContext() {
    const ctx = { currentTime: 0, sampleRate: 100, sounds: [], audioWorklet: { addModule: () => new Promise(() => {}) } };
    const param = () => ({ value: 0, to: 0, setTargetAtTime(v) { this.to = v; }, setValueAtTime(v) { this.to = v; }, linearRampToValueAtTime(v) { this.to = v; }, exponentialRampToValueAtTime(v) { this.to = v; }, cancelScheduledValues() {} });
    const node = extra => ({ connect: to => to, ...extra }), source = () => {
        const s = node({ frequency: param(), start() { ctx.sounds.push(s); }, stop(at = 0) { s.end = at; } });
        return s;
    };
    return Object.assign(ctx, {
        createGain: () => node({ gain: param() }), createBuffer: (n, length) => ({ getChannelData: () => new Float32Array(length) }), createConvolver: () => node({}), createStereoPanner: () => node({ pan: param() }),
        createBiquadFilter: () => node({ frequency: param(), Q: param() }), createDynamicsCompressor: () => node({ threshold: {}, knee: {}, ratio: {}, attack: {}, release: {} }),
        createBufferSource: source, createOscillator: source, playing: at => ctx.sounds.filter(s => s.end > at).length,
    });
}
test('다시 시작하면 긁는 소리, 휠건, 상대 엔진이 끊기고 빗소리는 새 날씨를 따른다', () => {
    const audio = new EngineAudio(), ctx = fakeContext();
    audio.build(ctx);
    audio.setRain(1);
    audio.update({ rpm: 0.9, throttle: true, slip: 1, grass: false, speed: 3 });
    audio.others([{ car: {}, x: 3, z: 2, speed: 3 }], 1 / 60);
    audio.chopper(20, 0);
    audio.scrape('steel', 1);
    audio.wheelGun(0.5);
    audio.hit(1, 'steel');
    audio.radio();
    assert.ok(ctx.playing(0.1) > 5);
    const loops = [audio.engineGain, audio.tyreGain, audio.scrapeGain, audio.windGain, audio.copter.level, audio.rivals[0].gain];
    assert.ok(loops.every(n => n.gain.to > 0));
    audio.setRain(0);
    audio.clear();
    assert.equal(ctx.playing(0.1), 0);
    assert.deepEqual([...loops, audio.rainGain].map(n => n.gain.to), loops.map(() => 0).concat(0));
    audio.setRain(1);
    audio.clear();
    assert.ok(audio.rainGain.gain.to > 0, '비 오는 경주를 다시 시작하면 빗소리는 이어진다');
});
test('소리 장치가 없어도 거둘 수 있다', () => new EngineAudio().clear());
test('다시 시작할 때와 차고로 갈 때 같은 정리를 거친다', () => {
    const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    for (const name of ['resetRace', 'exitToGarage']) assert.match(html.match(new RegExp(`function ${name}\\(\\) \\{([\\s\\S]*?)\\n        \\}`))[1], /clearRace\(\);/, name);
});
