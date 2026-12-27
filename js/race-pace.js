// 접전 조율. 사람마다 실력이 크게 달라 실력대로만 달리면 경주의 절반 넘게 혼자 달린다. 멀리 떨어진 상대만 조금 서두르거나 여유를 부려 싸울 거리로 모은다.
// 가까이 붙은 차는 건드리지 않는다. 앞지르고 앞질리는 것은 늘 제 실력으로 한다.

const NEAR = 45, STEP = 75, REACH = 200;    // 바로 앞뒤 차는 이 거리 안에서 그대로 달리고, 한 대 건널 때마다 그 거리가 늘어 줄지어 선다 (100이 약 0.8초)
const EASE = 0.2, PUSH = 0.12;             // 앞선 차가 늦추는 몫, 뒤처진 차가 서두르는 몫의 한계
const SHARE = { easy: 1, normal: 1, hard: 0.5 }; // 어려움에서는 절반만 봐준다
const SETTLE = 3;                          // 천천히 바꿔서 눈에 띄지 않게 한다 (초)

/** 차마다 목표 속도에 곱할 몫(car.effort)을 정한다. player.stops: 플레이어가 피트에 들른 횟수 */
export function balancePace(cars, player, level, dt) {
    const share = SHARE[level] ?? 1, away = c => c.progress - player.progress;
    const rank = (list, sign) => list.filter(c => away(c) * sign > 0 && c.finishTime === null).sort((a, b) => sign * (away(a) - away(b)));
    const ahead = rank(cars, 1), behind = rank(cars, -1);
    for (const c of cars) {
        const gap = away(c), place = (gap > 0 ? ahead : behind).indexOf(c);
        const far = Math.max(0, Math.min(1, (Math.abs(gap) - NEAR - STEP * place) / REACH));
        // 피트에 들른 횟수가 다르면 진짜 간격이 아니다
        const wanted = place < 0 || c.pit || player.pit || (c.stops || 0) !== (player.stops || 0) ? 0 : far * share * (gap > 0 ? -EASE : PUSH);
        c.effort += (1 + wanted - c.effort) * Math.min(1, dt / SETTLE);
    }
}
