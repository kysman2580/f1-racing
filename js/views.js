// 시점과, 시점 사이를 옮겨 가는 카메라의 움직임. 화면과 상관없는 계산이라 테스트에서도 그대로 쓴다.

/** 차에서 먼 것부터. 번호 키 1~4와 넘기는 순서가 이 순서다 */
export const VIEWS = ['Far', 'Chase', 'T-cam', 'Cockpit'];
export const nextView = view => VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length];

const SECONDS = 0.45, EDGE = 0.1, BLINK = 0.1; // 옮겨 가는 시간, 조종석 안팎이 바뀌는 때(양 끝에서), 그때 눈을 감는 시간
const clamp = v => Math.max(0, Math.min(1, v));

/**
 * 옮겨 가기 시작해 time초가 지난 순간. from, to: 시점 이름
 * k: 간 만큼(0~1), lift: 차체를 스치지 않게 위로 띄우는 높이, inside: 조종석 안을 보여 줄지, dark: 눈을 감은 정도, done
 */
export function glide(time, from, to) {
    const t = clamp(time / SECONDS), into = to === 'Cockpit', out = from === 'Cockpit', turn = into ? SECONDS - EDGE : EDGE;
    return {
        k: t * t * (3 - 2 * t), lift: Math.sin(Math.PI * t) * (into || out ? 1.3 : 0.5),
        inside: into ? time >= turn : out && time < turn,
        dark: into || out ? clamp(1 - Math.abs(time - turn) / BLINK) : 0, done: time >= SECONDS,
    };
}

/** 앞으로 꺾일 길을 얼마나 미리 볼지(라디안, 오른쪽이 +). ahead·here: 앞과 지금의 길 방향, car: 차의 방향. 거꾸로 가거나 길에서 벗어나면 0 */
export function glance(ahead, here, car) {
    const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
    if (Math.abs(turn(here, car)) > 0.9) return 0;
    return Math.max(-0.5, Math.min(0.5, turn(ahead, car)));
}
/** 뒤따르는 카메라가 벽 앞에서 멈출 만큼(0~1). 막히면 바로 당기고, 트이면 천천히 돌아간다 */
export const reach = (now, clear) => clear < now ? now + (clear - now) * 0.35 : now + (clear - now) * 0.04;

/** 꺾일 쪽으로 핸들을 돌린 만큼(0~1). 곧게 달리는데 화면만 먼저 돌아가면 길이 비스듬해 보여, 똑바로 가려고 비스듬히 몰게 된다 */
export const intoTurn = (steer, look) => steer * look > 0 ? Math.min(1, Math.abs(steer) * 1.6) : 0;
