// 중계 헬리콥터가 나는 길. 화면과 상관없는 계산이라 테스트에서도 그대로 쓴다.

const FASTEST = 235, PUSH = 62;                   // 가장 빠른 속도와 가속 (초당 거리)
const HIGH = 74;

/** target: 코스 위에서 따라갈 곳 { x, y, z, heading }. 앞뒤와 옆으로 천천히 자리를 옮기며 난다 */
export function station(target, time) {
    const ahead = 165 + 95 * Math.sin(time * 0.11), beside = 74 * Math.sin(time * 0.073 + 1), s = Math.sin(target.heading), c = Math.cos(target.heading);
    return { x: target.x + s * ahead + c * beside, y: target.y + HIGH + 9 * Math.sin(time * 0.19), z: target.z + c * ahead - s * beside };
}

/** craft: { x, y, z, vx, vy, vz, heading, pitch, roll }를 dt초만큼 움직인다 */
export function fly(craft, goal, look, dt) {
    // 목표가 움직이는 빠르기에 맞추고, 벌어진 만큼 더 붙는다
    const want = ['x', 'y', 'z'].map(k => (dt > 0 ? (goal[k] - craft.goal[k]) / dt : 0) + (goal[k] - craft[k]) * 0.55), speed = Math.hypot(...want), most = Math.min(1, FASTEST / (speed || 1));
    const push = [craft.vx, craft.vy, craft.vz].map((v, i) => (want[i] * most - v) * 1.3), hard = Math.hypot(...push), soft = Math.min(1, PUSH / (hard || 1));
    craft.goal = { ...goal };
    const [ax, ay, az] = push.map(v => v * soft);
    craft.vx += ax * dt; craft.vy += ay * dt; craft.vz += az * dt;
    craft.x += craft.vx * dt; craft.y += craft.vy * dt; craft.z += craft.vz * dt;
    // 빠를 때는 가는 쪽으로, 느릴 때는 찍는 차 쪽으로 기수를 돌린다
    const going = Math.min(1, Math.hypot(craft.vx, craft.vz) / 40), lx = look.x - craft.x, lz = look.z - craft.z, l = Math.hypot(lx, lz) || 1;
    const aim = Math.atan2(craft.vx / 40 + lx / l * (1 - going), craft.vz / 40 + lz / l * (1 - going)), turn = Math.atan2(Math.sin(aim - craft.heading), Math.cos(aim - craft.heading)), ease = Math.min(1, dt * 1.6);
    craft.heading += Math.max(-0.9 * dt, Math.min(0.9 * dt, turn * ease));
    const s = Math.sin(craft.heading), c = Math.cos(craft.heading), forward = craft.vx * s + craft.vz * c, left = ax * c - az * s, limit = v => Math.max(-0.42, Math.min(0.42, v));
    craft.pitch += (limit(forward * 0.0014 + (ax * s + az * c) * 0.006) - craft.pitch) * ease;
    craft.roll += (limit(-left * 0.014) - craft.roll) * ease;
}
/** goal 옆에 멈춰 있는 새 기체 */
export const parked = goal => ({ ...goal, goal: { ...goal }, vx: 0, vy: 0, vz: 0, heading: 0, pitch: 0, roll: 0 });
