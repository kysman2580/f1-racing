import { BAYS, FACING, LEAN, ceilingOf, floorOf, inBay, shut, teamOf, world } from './old-pits-plan.js';
import { BANNER, CREWS, DARK, GarageKit, PALE, TOWER, WHITE, patch, rgb } from './garages.js';
import { randomFrom } from './pile.js';

// 스파의 옛 피트 건물을 쓰는 서포트 경기 팀들의 차고. 모델에는 회색 칸막이만 있어 비어 있었다.
const SUPPORT = [0, 1, 2, 3, 5, 6, 7, 8], whites = [WHITE, WHITE, WHITE, WHITE];

/** lights: 밤에 앞마당으로 새어 나오는 불빛, people: 앞에 서 있는 사람들 */
export function buildOldPits(options) {
    const random = randomFrom(733), kit = new GarageKit(options, random), { yard, sheetOn, crate, tyre, plain, lite } = kit;
    for (const k of BAYS) {
        const team = SUPPORT[teamOf(k, SUPPORT.length)], top = ceilingOf(k) - 0.12, at = (a, e, up = 0) => { const [x, z] = inBay(k, a, e); return [x, floorOf(k, a, e) + up, z]; }, under = (a, e, y = top) => { const [x, z] = inBay(k, a, e); return [x, y, z]; };
        // 간판과 칸막이 앞면의 띠
        sheetOn(yard, [[0.985, -0.25], [0.015, -0.25], [0.985, -0.25], [0.015, -0.25]].map(([a, e], i) => under(a, e, i > 1 ? top : top - 2.05)), patch('sign', team), whites);
        { const [x, y, z] = at(1.036, -0.12, -0.2); crate(x, y, z, 1, top - y, 0.36, FACING, [0.05, 0.053, 0.06]); }
        if (shut(k)) {
            const [u0, u1, v0, v1] = patch('door', team);
            sheetOn(yard, [at(1, 0.12), at(0, 0.12), under(1, 0.12), under(0, 0.12)], [u0, u1, v0, v1], whites);
            continue;
        }
        const { stripe, chest, stack, screen, car } = kit.bay({ at, under, top, lean: LEAN, team });
        stripe(); chest(0.1, 13.5); if (random() < 0.7) chest(0.1, 9);
        for (let q = 0, n = 1 + (random() * 3 | 0); q < n; q++) stack(0.9, 11 + q * 2.4, 2 + (random() * 3 | 0));
        screen(); if (random() < 0.8) car(1.4 + random() * 1.2, random() < 0.6);
        // 앞에 서 있는 사람들과 앞마당의 물건
        for (let n = 1 + (random() * (lite ? 2 : 3) | 0); n > 0; n--) { const [x, y, z] = at(0.1 + random() * 0.8, -1.2 - random() * 5); kit.stand(x, y, z); }
        if (random() < 0.45) for (const a of [0.12, 0.88]) { const [x, y, z] = at(a, -6.5); crate(x, y, z, 0.8, 0.1, 0.8, FACING, DARK); crate(x, y + 0.1, z, 0.42, 1.1, 0.42, FACING, [0.8, 0.16, 0.02]); crate(x, y + 0.55, z, 0.46, 0.25, 0.46, FACING, PALE); }
        if (random() < 0.35) { const [x, y, z] = at(0.82, -3.2); for (let q = 0; q < 3; q++) tyre(yard, x, y + 0.08 + q * 0.83, z, 1); }
        const [x, y, z] = at(0.5, -3); kit.lights.push([x, y, z, 9, [0.55, 0.62, 0.72]]);
    }
    // 앞마당에 그은 칸 줄
    for (const k of BAYS) { const y = 0.13, line = (a, b, e0, e1, c) => sheetOn(yard, [[a, e0], [b, e0], [a, e1], [b, e1]].map(([q, e]) => { const [x, z] = inBay(k, q, e); return [x, floorOf(k, q, e) + y, z]; }), plain, [c, c, c, c]); line(1.02, 1.05, -9, -0.4, PALE); line(-0.01, 1.05, -9.35, -8.95, rgb(CREWS[SUPPORT[teamOf(k, SUPPORT.length)]][1])); }

    // 가운데 높은 건물의 회색 옆벽에 건 현수막. 달려오는 차를 마주 본다
    { const wall = (t, y) => [...inBay(0, 0.93, 1.5 + t * 21)].flatMap((v, i) => i ? [y, v] : [v]), [u0, u1, v0, v1] = patch('sign', BANNER); sheetOn(yard, [wall(0, -264.1), wall(1, -264.1), wall(0, -258.8), wall(1, -258.8)], [u0, u1, v0, v1], whites); }

    // 관제탑: 발코니 앞면의 이름판과, 난간에서 내려다보는 사람들
    { const at = (u, y) => { const [x, z] = world(u, 45.98); return [x, y, z]; }; sheetOn(yard, [at(207.5, -288.7), at(200.5, -288.7), at(207.5, -287), at(200.5, -287)], patch('sign', TOWER), whites); }
    for (const [u, lat] of [[181, 47.6], [184.5, 47.4], [186, 48.2], [198.5, 47.5], [204, 47.9], [205.6, 47.4]]) { const [x, z] = world(u, lat); kit.stand(x, -286.85, z); }

    return kit.finish('oldpits');
}
