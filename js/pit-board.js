// 피트 표시판: 레인에서는 타이어 네 장과 정비 칸까지의 거리를, 정비 중에는 갈아 끼우는 타이어와 멈춰 선 시간을 보여 준다.
import { COMPOUNDS, DRY_WEAR } from './tyres.js';
import { STOP_SECONDS } from './pit-lane.js';
import { METRES } from './pit-signs.js';

const CRAWL = 3;          // 이보다 느리면 앞차 뒤에 서 있는 것으로 본다 (단위/초)

/** 지금 노면에서 새 타이어로 달릴 수 있는 바퀴 수 */
export const lifeOf = (compound, road = 0) => COMPOUNDS[compound].life / (compound === 'wet' ? 1 + DRY_WEAR * (1 - road) : 1);

/**
 * 표시판에 적을 것. run: PitLane의 주행, stood: 멈춰 선 시간(초)
 * mode: pick(고르는 중) | wait(앞차를 기다림) | penalty | work | hold(지나갈 차를 보내는 중) | gone
 */
export function pitState(run, stood) {
    if (run.stage === 'out') return { mode: 'gone', clock: stood, done: 1 };
    if (run.stage === 'in') return { mode: run.speed < CRAWL && run.box - run.d > 6 ? 'wait' : 'pick', metres: Math.max(0, Math.ceil((run.box - run.d) * METRES / 10) * 10) };
    if (run.timer > STOP_SECONDS) return { mode: 'penalty', clock: run.timer - STOP_SECONDS, done: 0 };
    return { mode: run.timer > 0 ? 'work' : 'hold', clock: stood, done: Math.min(1, 1 - run.timer / STOP_SECONDS) };
}

export class PitBoard {
    #seen = '';
    #stood = 0;

    /** t: 번역, name(종류): 타이어 이름, onPick(종류): 골랐을 때 */
    constructor(el, { t, name, onPick }) {
        Object.assign(this, { el, t, name });
        this.status = el.querySelector('.pitStatus'); this.side = el.querySelector('.pitSide');
        this.old = el.querySelector('.pitOld'); this.fresh = el.querySelector('.pitNew');
        this.clock = el.querySelector('.pitClock');
        this.buttons = [...el.querySelectorAll('button')];
        for (const b of this.buttons) b.addEventListener('pointerdown', () => onPick(b.dataset.tyre));
    }

    /** 레인에 들어섰을 때. worn: 빼낼 타이어, best: 추천, road: 노면의 물기, keys: 숫자 키를 적을지 */
    open({ worn, best, road, keys }) {
        this.#seen = ''; this.#stood = 0;
        this.buttons.forEach((b, i) => {
            const [badge, label, life, hint] = b.children, kind = b.dataset.tyre;
            badge.textContent = kind[0].toUpperCase(); label.textContent = this.name(kind);
            life.textContent = this.t('{n} laps', { n: lifeOf(kind, road).toFixed(1) });
            hint.textContent = keys ? i + 1 : ''; b.classList.toggle('best', kind === best);
        });
        this.advice = keys ? '' : ' · ' + this.t('Best') + ' ' + this.name(best);
        this.el.style.setProperty('--best', JSON.stringify(this.t('Best')));
        this.#badge(this.old, worn);
        this.el.dataset.mode = 'pick'; this.el.style.setProperty('--done', 0);
        this.el.hidden = false;
    }

    close() { this.el.hidden = true; }

    pick(kind) {
        for (const b of this.buttons) b.setAttribute('aria-pressed', String(b.dataset.tyre === kind));
        this.#badge(this.fresh, kind); this.chosen = kind; this.#seen = '';
    }

    #badge(el, kind) { el.textContent = kind[0].toUpperCase(); el.style.color = COMPOUNDS[kind].color; }

    step(dt, run) {
        if (run.stage === 'stop' && run.timer <= STOP_SECONDS) this.#stood += dt;
        const s = pitState(run, this.#stood), clock = s.clock?.toFixed(1), key = s.mode + clock + s.metres;
        if (key === this.#seen) return;
        this.#seen = key;
        const { t } = this;
        this.el.dataset.mode = s.mode;
        this.status.textContent = { pick: t('Choose your tyres') + this.advice, wait: t('Waiting for the car ahead'), penalty: t('Serving the penalty'), work: this.name(this.chosen), hold: t('Letting a car pass'), gone: this.name(this.chosen) }[s.mode];
        this.side.textContent = s.metres === undefined ? '' : t('Box in {n} m', { n: s.metres });
        this.clock.textContent = clock ?? '';
        this.el.style.setProperty('--done', s.done ?? 0);
    }
}
