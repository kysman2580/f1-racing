import { Drag, Slide, leanOf, tilt } from './steer-pad.js';

/** 손가락이 주 입력인 기기 (휴대폰, 태블릿). 터치 화면이 달린 노트북은 해당하지 않는다. */
export const IS_TOUCH = matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;

/** 아이폰은 웹 페이지가 주소창을 숨길 수 없어, 홈 화면에 추가하는 방법을 안내한다. */
export const NEEDS_INSTALL = IS_TOUCH && /iPhone|iPod/.test(navigator.userAgent)
    && !navigator.standalone && !matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;

/**
 * 왼손은 조향, 오른손은 페달. 요소마다 손가락을 따로 붙잡으므로 동시에 눌러도 섞이지 않는다.
 * 조향 방법(hands)은 넷이다. drag: 차가 스스로 돌고 화면을 끈 만큼 옆으로 옮기기, keys: 방향키, wheel: 그림 핸들을 좌우로 밀기, tilt: 휴대폰 기울이기
 */
export class TouchControls {
    constructor({ onPause, onReset, onView }) {
        this.steer = 0;
        this.gas = this.brake = this.ers = this.shift = this.back = false;
        if (!IS_TOUCH) return;

        const root = this.root = document.createElement('div');
        root.id = 'touchControls';
        root.innerHTML = `
            <div id="tSteer" aria-label="Steering pad"><span class="hint drag">Drag sideways to move the car</span><span class="hint wheel">Slide to steer</span><i id="tDot"></i><svg id="tWheel" viewBox="0 0 160 104" aria-hidden="true"><path class="rim" d="M44 6h72c10 0 15 4 20 11 9 11 15 24 15 38 0 17-6 33-16 41-7 5-16 2-18-6l-4-15c-1-5-4-7-9-7H56c-5 0-8 2-9 7l-4 15c-2 8-11 11-18 6C15 88 9 72 9 55c0-14 6-27 15-38C29 10 34 6 44 6z"/><path class="grip" d="M27 25c-7 9-11 19-11 30 0 14 5 27 12 34 3 3 7 1 8-3l5-20M133 25c7 9 11 19 11 30 0 14-5 27-12 34-3 3-7 1-8-3l-5-20"/><rect class="glass" x="55" y="19" width="50" height="27" rx="4"/><path class="lamps" d="M59 12.5h6M69 12.5h6M79 12.5h6M89 12.5h6"/><circle cx="46" cy="27" r="4"/><circle cx="114" cy="27" r="4"/><circle cx="46" cy="42" r="4"/><circle cx="114" cy="42" r="4"/><circle cx="68" cy="57" r="4.5"/><circle cx="92" cy="57" r="4.5"/></svg><i class="arrow"><svg viewBox="0 0 24 24" width="34" height="34" fill="currentColor" aria-hidden="true"><path d="M16.5 4v16L5.5 12z"/></svg></i><i class="arrow"><svg viewBox="0 0 24 24" width="34" height="34" fill="currentColor" aria-hidden="true"><path d="M16.5 4v16L5.5 12z"/></svg></i></div>
            <div id="tPedals">
                <button type="button" id="tShift"><span>GEAR+</span></button>
                <button type="button" id="tErs"><span><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M13.6 2 5 13.4h5.3L8.9 22 19 9.6h-6.1z"/></svg>ERS</span></button>
                <button type="button" id="tBrake" class="pedal"><span>BRAKE</span></button>
                <button type="button" id="tGas" class="pedal"><span>GAS</span></button>
            </div>
            <div id="tTools">
                <button type="button" id="tReset">Back to track</button>
                <button type="button" id="tView" aria-label="Change view"><svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M3 7h4l2-2.5h6L17 7h4v12H3z"/><circle cx="12" cy="12.8" r="3.6"/></svg></button>
                <button type="button" id="tBack">REAR</button>
                <button type="button" id="tPause" aria-label="Pause"><i></i><i></i></button>
            </div>`;
        document.body.appendChild(root);
        root.addEventListener('contextmenu', e => e.preventDefault());
        // iOS에서 길게 누르거나 두 번 누를 때 확대·선택되는 것을 막는다.
        root.addEventListener('touchstart', e => { if (e.cancelable) e.preventDefault(); }, { passive: false });

        const pad = this.pad = root.querySelector('#tSteer');
        this.wheel = root.querySelector('#tWheel');
        this.arrows = [...pad.querySelectorAll('.arrow')];
        this.slide = new Slide();
        this.drag = new Drag();
        const dot = root.querySelector('#tDot');
        pad.addEventListener('pointerdown', e => {
            pad.setPointerCapture(e.pointerId);
            pad.classList.add('on');
            if (this.hands === 'keys') return this.press(e.clientX);
            if (this.hands === 'drag') { dot.style.top = e.clientY - pad.getBoundingClientRect().top + 'px'; dot.style.transform = `translateX(${e.clientX}px)`; return this.drag.start(e.clientX); }
            this.steer = this.slide.start(e.clientX, pad.getBoundingClientRect().left, this.sensitivity);
            this.show(this.slide.knob);
        });
        pad.addEventListener('pointermove', e => {
            if (!pad.hasPointerCapture(e.pointerId)) return;
            if (this.hands === 'keys') return this.press(e.clientX);
            if (this.hands === 'drag') { dot.style.transform = `translateX(${e.clientX}px)`; document.body.classList.add('steered'); return this.drag.move(e.clientX, this.sensitivity); }
            this.steer = this.slide.move(e.clientX);
            this.show(this.slide.knob);
        });
        pad.addEventListener('lostpointercapture', () => this.letGo());

        for (const [id, key] of [['tGas', 'gas'], ['tBrake', 'brake'], ['tErs', 'ers'], ['tShift', 'shift'], ['tBack', 'back']]) {
            const button = root.querySelector('#' + id);
            button.addEventListener('pointerdown', e => { button.setPointerCapture(e.pointerId); this[key] = true; button.classList.add('on'); });
            button.addEventListener('lostpointercapture', () => { this[key] = false; button.classList.remove('on'); });
        }
        for (const [id, run] of [['tPause', onPause], ['tReset', onReset], ['tView', onView]]) {
            root.querySelector('#' + id).addEventListener('pointerup', run);
        }
    }

    /** 방향키: 두 화살표의 가운데를 넘으면 손을 떼지 않아도 반대쪽으로 바뀐다 */
    press(x) {
        const box = this.arrows[1].getBoundingClientRect();
        this.steer = x < box.left ? -1 : 1;
        this.arrows.forEach((arrow, i) => arrow.classList.toggle('on', i === (this.steer > 0 ? 1 : 0)));
    }

    /** 그림 핸들을 꺾은 만큼 돌린다 */
    show(turn) { this.wheel.style.transform = `rotate(${turn * 62}deg)`; }

    letGo() {
        this.steer = 0;
        this.drag.end();
        this.pad.classList.remove('on');
        this.arrows.forEach(arrow => arrow.classList.remove('on'));
        this.show(0);
    }

    /** 단추에 상태를 비춘다. charge: 남은 ERS(0~1), ready: 지금 쓸 수 있는지, active: 쓰는 중인지, slowing: 차가 스스로 줄이는 중인지 */
    light({ charge, ready, active, slowing }) {
        if (slowing) this.glow = performance.now() + 280; // 밟았다 놓기를 잘게 되풀이해도 깜빡이지 않게
        slowing = performance.now() < (this.glow || 0);
        const now = `${Math.round(charge * 100)} ${ready} ${active} ${slowing}`;
        if (!this.root || this.lit === now) return;
        this.lit = now;
        const ers = this.root.querySelector('#tErs');
        ers.style.setProperty('--charge', Math.round(charge * 100) + '%');
        ers.classList.toggle('spent', !ready);
        ers.classList.toggle('live', active);
        this.root.querySelector('#tBrake').classList.toggle('self', slowing);
    }

    /** 방향키는 누름과 뗌뿐이라 키보드처럼 부드럽게 붙여야 한다 */
    get stepped() { return this.hands === 'keys' && this.steer !== 0; }

    /** 조향 방법과 감도를 바꾼다 */
    set(hands, sensitivity) {
        this.sensitivity = sensitivity;
        if (!IS_TOUCH || this.hands === hands) return;
        this.hands = hands;
        this.letGo();
        this.pad.dataset.hands = hands;
        this.drag.reset();
        if (hands === 'tilt') window.addEventListener('deviceorientation', this.lean); else window.removeEventListener('deviceorientation', this.lean);
    }

    lean = e => {
        if (e.beta === null || e.gamma === null) return;
        this.leaning = true;
        this.steer = tilt(leanOf(e.beta, e.gamma, screen.orientation?.angle ?? window.orientation ?? 0), this.sensitivity);
        this.show(this.steer);
    };

    /** 기울기를 읽을 수 있는지. 아이폰은 물어봐야 하고, 버튼을 누른 순간에만 물을 수 있다 */
    async canTilt() {
        try {
            const ask = window.DeviceOrientationEvent?.requestPermission;
            if (ask && await ask.call(window.DeviceOrientationEvent) !== 'granted') return false;
        } catch { return false; }
        for (let wait = 0; wait < 12 && !this.leaning; wait++) await new Promise(done => setTimeout(done, 100));
        return !!this.leaning;
    }

    release() {
        if (this.pad && this.hands !== 'tilt') this.letGo();
        this.gas = this.brake = this.ers = this.shift = this.back = false;
        this.root?.querySelectorAll('.on').forEach(e => e.classList.remove('on'));
    }
}

/** 버튼을 누른 순간에만 호출할 수 있다. 지원하지 않는 기기(아이폰 등)에서는 조용히 넘어간다. */
export function enterFullscreen() {
    if (!IS_TOUCH) return;
    const el = document.documentElement;
    if (!document.fullscreenElement && el.requestFullscreen) {
        el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
    }
}

let wakeLock = null, awake = false;
/** 주행 중에 화면이 꺼지지 않게 한다. */
export async function keepAwake(on) {
    awake = on;
    if (!IS_TOUCH || !navigator.wakeLock) return;
    try {
        if (on && (!wakeLock || wakeLock.released)) wakeLock = await navigator.wakeLock.request('screen');
        else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
    } catch (e) { /* 배터리 절약 모드 등 */ }
}

// 다른 앱에 다녀오면 풀려 있다
if (IS_TOUCH) document.addEventListener('visibilitychange', () => { if (awake && !document.hidden) keepAwake(true); });

export const buzz = ms => { if (IS_TOUCH && navigator.vibrate) navigator.vibrate(ms); };
