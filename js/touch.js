import { Slide, leanOf, tilt } from './steer-pad.js';

/** 손가락이 주 입력인 기기 (휴대폰, 태블릿). 터치 화면이 달린 노트북은 해당하지 않는다. */
export const IS_TOUCH = matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;

/** 아이폰은 웹 페이지가 주소창을 숨길 수 없어, 홈 화면에 추가하는 방법을 안내한다. */
export const NEEDS_INSTALL = IS_TOUCH && /iPhone|iPod/.test(navigator.userAgent)
    && !navigator.standalone && !matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;

/**
 * 왼손은 조향, 오른손은 페달. 요소마다 손가락을 따로 붙잡으므로 동시에 눌러도 섞이지 않는다.
 * 조향 방법(hands)은 셋이다. slide: 좌우로 밀기, arrows: 방향키, tilt: 휴대폰 기울이기
 */
export class TouchControls {
    constructor({ onPause, onReset, onView }) {
        this.steer = 0;
        this.gas = this.brake = this.ers = this.shift = this.back = false;
        if (!IS_TOUCH) return;

        const root = this.root = document.createElement('div');
        root.id = 'touchControls';
        root.innerHTML = `
            <div id="tSteer" aria-label="Steering pad"><span id="tHint">Slide to steer</span><i id="tBase"><b id="tKnob"></b></i><i class="arrow"><svg viewBox="0 0 24 24" width="34" height="34" fill="currentColor" aria-hidden="true"><path d="M16.5 4v16L5.5 12z"/></svg></i><i class="arrow"><svg viewBox="0 0 24 24" width="34" height="34" fill="currentColor" aria-hidden="true"><path d="M16.5 4v16L5.5 12z"/></svg></i></div>
            <div id="tPedals">
                <button type="button" id="tShift"><span>GEAR+</span></button>
                <button type="button" id="tErs"><span>ERS</span></button>
                <button type="button" id="tBrake"><span>BRAKE</span></button>
                <button type="button" id="tGas"><span>GAS</span></button>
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

        const pad = this.pad = root.querySelector('#tSteer'), base = root.querySelector('#tBase');
        this.knob = root.querySelector('#tKnob');
        this.arrows = [...pad.querySelectorAll('.arrow')];
        this.slide = new Slide();
        pad.addEventListener('pointerdown', e => {
            pad.setPointerCapture(e.pointerId);
            pad.classList.add('on');
            if (this.hands === 'arrows') return this.press(e.clientX);
            const box = pad.getBoundingClientRect();
            base.style.left = e.clientX - box.left + 'px';
            base.style.top = Math.max(24, Math.min(box.height - 24, e.clientY - box.top)) + 'px';
            this.steer = this.slide.start(e.clientX, box.left, this.sensitivity);
            this.show(this.slide.knob);
        });
        pad.addEventListener('pointermove', e => {
            if (!pad.hasPointerCapture(e.pointerId)) return;
            if (this.hands === 'arrows') return this.press(e.clientX);
            this.steer = this.slide.move(e.clientX);
            base.style.left = this.slide.origin - pad.getBoundingClientRect().left + 'px';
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

    show(knob) { this.knob.style.transform = `translateX(${knob * 67}px)`; }

    letGo() {
        this.steer = 0;
        this.pad.classList.remove('on');
        this.arrows.forEach(arrow => arrow.classList.remove('on'));
        this.pad.querySelector('#tBase').removeAttribute('style');
        this.show(0);
    }

    /** 방향키는 누름과 뗌뿐이라 키보드처럼 부드럽게 붙여야 한다 */
    get stepped() { return this.hands === 'arrows' && this.steer !== 0; }

    /** 조향 방법과 감도를 바꾼다 */
    set(hands, sensitivity) {
        this.sensitivity = sensitivity;
        if (!IS_TOUCH || this.hands === hands) return;
        this.hands = hands;
        this.letGo();
        this.pad.dataset.hands = hands;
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
