/** 손가락이 주 입력인 기기 (휴대폰, 태블릿). 터치 화면이 달린 노트북은 해당하지 않는다. */
export const IS_TOUCH = matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0;

/** 아이폰은 웹 페이지가 주소창을 숨길 수 없어, 홈 화면에 추가하는 방법을 안내한다. */
export const NEEDS_INSTALL = IS_TOUCH && /iPhone|iPod/.test(navigator.userAgent)
    && !navigator.standalone && !matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches;

const DEAD = 0.08;

/**
 * 왼손은 조향 패드, 오른손은 페달. 요소마다 손가락을 따로 붙잡으므로 동시에 눌러도 섞이지 않는다.
 * 조향은 처음 닿은 곳을 중심으로 좌우로 민 거리만큼 꺾인다.
 */
export class TouchControls {
    constructor({ onPause, onReset, onView }) {
        this.steer = 0;
        this.gas = this.brake = this.ers = this.shift = this.back = false;
        if (!IS_TOUCH) return;

        const root = this.root = document.createElement('div');
        root.id = 'touchControls';
        root.innerHTML = `
            <div id="tSteer" aria-label="Steering pad"><span id="tHint">Slide to steer</span><i id="tBase"><b id="tKnob"></b></i></div>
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

        const pad = root.querySelector('#tSteer'), base = root.querySelector('#tBase'), knob = root.querySelector('#tKnob');
        let origin = 0;
        pad.addEventListener('pointerdown', e => {
            pad.setPointerCapture(e.pointerId);
            const box = pad.getBoundingClientRect();
            this.reach = Math.min(80, box.width * 0.32);
            origin = Math.max(box.left + this.reach, Math.min(box.right - this.reach, e.clientX));
            base.style.left = origin - box.left + 'px';
            base.style.top = Math.max(24, Math.min(box.height - 24, e.clientY - box.top)) + 'px';
            pad.classList.add('on');
            this.setSteer((e.clientX - origin) / this.reach, knob);
        });
        pad.addEventListener('pointermove', e => { if (pad.hasPointerCapture(e.pointerId)) this.setSteer((e.clientX - origin) / this.reach, knob); });
        pad.addEventListener('lostpointercapture', () => { pad.classList.remove('on'); this.setSteer(0, knob); });

        for (const [id, key] of [['tGas', 'gas'], ['tBrake', 'brake'], ['tErs', 'ers'], ['tShift', 'shift'], ['tBack', 'back']]) {
            const button = root.querySelector('#' + id);
            button.addEventListener('pointerdown', e => { button.setPointerCapture(e.pointerId); this[key] = true; button.classList.add('on'); });
            button.addEventListener('lostpointercapture', () => { this[key] = false; button.classList.remove('on'); });
        }
        for (const [id, run] of [['tPause', onPause], ['tReset', onReset], ['tView', onView]]) {
            root.querySelector('#' + id).addEventListener('pointerup', run);
        }
    }

    setSteer(value, knob) {
        const v = Math.max(-1, Math.min(1, value));
        knob.style.transform = `translateX(${v * this.reach || 0}px)`;
        // 가운데 근처는 완만하게 해서 직선에서 미세하게 맞추기 쉽게 한다.
        const strength = Math.max(0, (Math.abs(v) - DEAD) / (1 - DEAD));
        this.steer = Math.sign(v) * strength ** 1.35;
    }

    release() {
        this.steer = 0;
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
