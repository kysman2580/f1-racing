// 코스 옆 광고판을 세울 자리를 찾는 계산. 화면과 상관없어 테스트에서도 그대로 쓴다.
// wallAt(x, z) → 그 자리에 있는 벽의 { y: 윗면 높이, kind: 'rail' | 'tyres' } 또는 null

const GAP = 7.4;                                    // 판과 판의 간격

/** 가드레일 바로 뒤의 판. stretches: [[시작, 끝, 왼쪽 -1 / 오른쪽 1]] */
export function railSpots(line, stretches, wallAt) {
    const places = [], p = {};
    for (const [from, to, side] of stretches) for (let s = from; s < to; s += GAP) {
        for (let d = 10; d < 34; d += 0.5) {
            line.sample(s, side * d, p);
            const wall = wallAt(p.x, p.z); if (wall?.kind !== 'rail') continue;
            line.sample(s, side * (d + 0.9), p);
            places.push({ x: p.x, y: wall.y + 0.12, z: p.z, heading: p.heading + side * Math.PI / 2 });
            break;
        }
    }
    return places;
}

/** 모래밭 너머 타이어 벽의 앞면에 두르는 큰 판. 네 장마다 두 장 자리를 비워 타이어가 보이게 한다. 벽이 코스와 나란하지 않으므로 벽이 뻗은 방향을 따라간다 */
export function runoffSpots(line, stretches, wallAt, size) {
    const places = [], p = {};
    for (const [from, to, side] of stretches) {
        let last = null, found = null, count = 0;
        for (let s = from; s < to; s += 2.5) {
            // 앞에서 찾은 거리 근처부터 본다. 못 찾으면 처음부터 다시 훑는다
            const search = (a, b) => { for (let d = a; d < b; d += 0.6) { line.sample(s, side * d, p); const wall = wallAt(p.x, p.z); if (wall) return wall.kind === 'tyres' ? { d, y: wall.y, x: p.x, z: p.z } : null; } return null; };
            found = (found && search(found.d - 7, found.d + 7)) || search(18, 150);
            if (!found) { last = null; continue; }
            if (!last) { last = found; continue; }
            const dx = found.x - last.x, dz = found.z - last.z, far = Math.hypot(dx, dz);
            if (far < GAP * size) continue;
            if (far < GAP * size * 2 && count++ % 6 < 4) {
                const mid = line.sample(s, 0, {}), x = (found.x + last.x) / 2, z = (found.z + last.z) / 2;
                let nx = -dz / far, nz = dx / far; if (nx * (mid.x - x) + nz * (mid.z - z) < 0) { nx = -nx; nz = -nz; }   // 코스 쪽을 본다
                places.push({ x: x + nx * 0.7, y: Math.min(found.y, last.y) - 1.65 * size - 0.1, z: z + nz * 0.7, heading: Math.atan2(nx, nz), size });
            }
            last = found;
        }
    }
    return places;
}

const BEHIND = 1.5, CLEAR = 1;                      // spot이 돌려주는 자리와 판의 안쪽 끝이 방호벽 앞면에서 떨어진 거리
const NUDGES = [0, -8, 8, -16, 16];

/**
 * 달려오는 차를 보고 서는 표지판(제동 거리, 피트 안내)의 자리. 폭이 있으니 판과 기둥이 통째로 방호벽 뒤에 오게 물리고,
 * 조명탑(posts)이 판을 뚫거나 바로 앞을 가리면 코스를 따라 조금 옮긴다. spot(s, 쪽) → 방호벽 바로 뒤의 자리나 null
 */
export function signSpot(spot, s, side, width, posts = []) {
    const out = width / 2 + CLEAR - BEHIND; let first = null;
    for (const nudge of NUDGES) {
        const p = spot(s + nudge, side); if (!p) continue;
        const at = { ...p, s: s + nudge, x: p.x - Math.cos(p.heading) * side * out, z: p.z + Math.sin(p.heading) * side * out };
        first ||= at;
        if (!posts.some(l => Math.hypot(l.x - at.x, l.z - at.z) < width / 2 + 3)) return at;
    }
    return first;
}
