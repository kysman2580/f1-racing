import { Pile, paint, randomFrom } from './pile.js';
import { lampLit } from './track-look.js';

const STEP = 16, STANDING = 1.72;                             // 한 칸의 길이, 앉은 사람 대비 선 사람의 키
const TIERS = [[2, 2.0], [4.4, 3.3], [6.8, 4.6]], TREAD = 2.4; // 단마다 [방호벽에서 떨어진 거리, 높이], 디딤판의 깊이
const WOOD = [0.27, 0.21, 0.15], PALE = [0.36, 0.3, 0.23];

/**
 * 방호벽 뒤에 세운 나무 계단과, 그 위에 무리 지어 서서 구경하는 사람들.
 * stretches: [[시작, 끝, 쪽]], spot(s, 쪽): 방호벽 바로 뒤의 자리나 null, ground(x, z): 땅 높이나 null, signs: 표지판이 서는 칸은 비운다
 */
export function buildTerraces(line, stretches, spot, ground, { share = 1, signs = [] } = {}) {
    const random = randomFrom(331), people = [], wood = new Pile();
    for (const [from, to, side] of stretches) {
        for (let s = from, k = 0; s < to; s += STEP, k++) {
            if (k % 5 === 4) continue;                          // 네 칸마다 드나드는 틈
            if (signs.some(b => b.side === side && Math.abs(b.s - s) < STEP / 2 + 2)) continue;
            const q = spot(s, side); if (!q) continue;
            const p = line.sample(s, 0, {}), far = Math.hypot(q.x - p.x, q.z - p.z) || 1, ox = (q.x - p.x) / far, oz = (q.z - p.z) / far, fx = Math.sin(p.heading), fz = Math.cos(p.heading);
            const floor = [0, 1].flatMap(e => [1, 8].map(back => ground(q.x + ox * back + fx * (e - 0.5) * STEP, q.z + oz * back + fz * (e - 0.5) * STEP)));
            if (floor.some(y => y === null || Math.abs(y - p.y) > 2.5)) continue;
            const y = Math.max(...floor), busy = random() < 0.12 ? 0.15 : 0.5 + random() * 0.5;
            TIERS.forEach(([back, up], row) => {
                const x = q.x + ox * back, z = q.z + oz * back;
                wood.box(x, y - 2, z, TREAD, up + 1.8, STEP - 0.3, p.heading, WOOD); wood.box(x, y + up - 0.2, z, TREAD + 0.15, 0.2, STEP - 0.2, p.heading, PALE);
                for (let n = Math.round(busy * 10 * share); n > 0; n--) { const a = (random() - 0.5) * (STEP - 1.4), b = (random() - 0.5) * 1.3; people.push([x + fx * a + ox * b, y + up + 0.35, z + fz * a + oz * b, STANDING]); }
                if (row === TIERS.length - 1) for (const e of [-0.48, 0, 0.48]) wood.box(x + fx * STEP * e + ox * 1.1, y + up, z + fz * STEP * e + oz * 1.1, 0.16, 2.2, 0.16, p.heading, WOOD);
            });
            const [back, up] = TIERS[2]; wood.box(q.x + ox * (back + 1.1), y + up + 2, q.z + oz * (back + 1.1), 0.12, 0.2, STEP - 0.2, p.heading, PALE);
        }
    }
    return { people, mesh: wood.mesh(lampLit(paint('terrace', { vertexColors: true }))) };
}
