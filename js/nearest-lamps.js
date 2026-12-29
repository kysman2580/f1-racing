export const FEW = 3; // 차 한 대를 비추는 조명탑의 수

/**
 * (x, z)에서 가까운 조명탑 셋과 저마다의 밝기(0~1). 넷째로 가까운 등까지의 거리에서 0이 되므로, 차가 달리며 등이 바뀌어도 빛이 튀지 않는다.
 * out: [{ lamp, power }] 셋. 새로 만들지 않고 채워 돌려준다
 */
export function nearestLamps(lamps, x, z, out) {
    const far = _far.fill(Infinity), who = _who.fill(-1);
    for (let i = 0; i < lamps.length; i++) {
        const d = Math.hypot(lamps[i].x - x, lamps[i].z - z); if (d >= far[FEW]) continue;
        let k = FEW; while (k > 0 && far[k - 1] > d) { far[k] = far[k - 1]; who[k] = who[k - 1]; k--; }
        far[k] = d; who[k] = i;
    }
    for (let k = 0; k < FEW; k++) {
        const edge = Math.min(1, Math.max(0, (far[FEW] - far[k]) / (far[FEW] * 0.3)));
        out[k].lamp = lamps[who[k]] || null; out[k].power = who[k] < 0 ? 0 : (far[FEW] === Infinity ? 1 : edge) / (1 + (far[k] / 46) ** 2);
    }
    return out;
}
const _far = new Float64Array(FEW + 1), _who = new Int32Array(FEW + 1);
