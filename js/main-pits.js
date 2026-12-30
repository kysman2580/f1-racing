import * as THREE from 'three';
import { BAY, FROM, FRONT, ROOFS, TEAM_OF, floorAt } from './main-pits-plan.js';
import { CREWS, DARK, GarageKit, PALE, STEEL, WHITE, patch, rgb } from './garages.js';
import { randomFrom } from './pile.js';
import { loungeMap } from './pit-wall.js';
import { NIGHT, WET } from './track-look.js';

// 스파 본 피트. 모델에는 기둥과 지붕뿐이라 매 바퀴 텅 빈 채로 지나쳤다.
// 아래층은 세 칸을 한 팀이 쓰는 차고 열두 곳, 위층은 유리 라운지와 레인을 내려다보는 테라스. 자리는 js/main-pits-plan.js.
const WIDE = BAY * 3, LEAN = Math.PI, whites = [WHITE, WHITE, WHITE, WHITE], TALL = 6.6, GLASS = FRONT + 8.4, BACK = FRONT + 38;
const RENDER = [0.42, 0.42, 0.41], TRIM = [0.09, 0.095, 0.105], RED = [0.42, 0.02, 0.025];

export function buildMainPits(options) {
    const random = randomFrom(509), kit = new GarageKit(options, random), { room, yard, sheetOn, crate, plain, lite } = kit;
    const lounge = { p: [], uv: [], i: [] };
    ROOFS.forEach((roof, m) => {
        const x0 = FROM + m * WIDE, middle = x0 + WIDE / 2, team = TEAM_OF[m], tint = rgb(CREWS[team][1]), top = roof - 0.12;
        // 세 칸에 걸친 간판
        crate(middle, roof - 2.3, FRONT - 0.2, WIDE - 0.5, 2.25, 0.28, 0, [0.012, 0.014, 0.017]); crate(middle, roof - 2.42, FRONT - 0.24, WIDE - 0.5, 0.2, 0.4, 0, tint);
        for (const t of [0.5, ...(lite ? [] : [0.14, 0.86])]) { const c = x0 + WIDE * t, w = 4.1, y0 = roof - 2.2, y1 = roof - 0.12; sheetOn(yard, [[c + w, y0, FRONT - 0.36], [c - w, y0, FRONT - 0.36], [c + w, y1, FRONT - 0.36], [c - w, y1, FRONT - 0.36]], patch('sign', team), whites); }
        for (let j = 0; j < 3; j++) {
            const at = (a, e, up = 0) => { const x = x0 + (j + a) * BAY; return [x, floorAt(x) + up, FRONT + 0.6 + e]; }, under = (a, e, y = top) => [x0 + (j + a) * BAY, y, FRONT + 0.6 + e];
            const { stripe, block, chest, stack, screen, racer } = kit.bay({ at, under, top, lean: LEAN, team, left: j === 0, right: j === 2 });
            if (j !== 1) {
                stripe(); if (j === 0 || random() < 0.75) racer(2.2 + random() * 0.8);
                chest(j ? 0.88 : 0.12, 13); chest(j ? 0.88 : 0.12, 8.6); stack(j ? 0.14 : 0.86, 16.5, 4); stack(j ? 0.14 : 0.86, 14.3, 3 + (random() * 2 | 0)); screen();
            } else {
                // 엔지니어들의 책상과 화면 줄
                block(0.5, 11, 0.12, 11, 1.15, 1.7, DARK); block(0.5, 11, 1.27, 11.4, 0.12, 2, STEEL);
                for (let q = 0; q < 6; q++) {
                    const a = 0.16 + q * 0.136, [x, y, z] = at(a, 10.6, 1.5); block(a, 10.7, 1.45, 1.6, 1.05, 0.12, DARK);
                    const glow = [[0.08, 0.35, 0.6], [0.5, 0.55, 0.62], [0.1, 0.45, 0.25], [0.6, 0.35, 0.08]][random() * 4 | 0]; sheetOn(room, [[x + 0.72, y + 0.04, z], [x - 0.72, y + 0.04, z], [x + 0.72, y + 0.92, z], [x - 0.72, y + 0.92, z]], plain, [glow, glow.map(c => c * 0.4), glow.map(c => c * 0.5), glow]);
                }
                for (let q = 0; q < 4; q++) stack(0.14 + q * 0.24, 17, 2 + (random() * 3 | 0));
            }
            // 정비 칸 앞의 차고에는 세우지 않는다. 피트스톱 카메라가 바로 앞까지 다가가면 납작한 그림인 것이 보인다
            for (let n = m > 2 && m < 10 ? 0 : 1 + random() * 2 | 0; n > 0; n--) kit.stand(...at(0.2 + random() * 0.6, 0.8 + random() * 1.2));
            const [x, y, z] = at(0.5, -2.5); kit.lights.push([x, y, z, 9, [0.6, 0.68, 0.78]]);
            // 칸 사이 기둥 밑의 팀 색 표시
            { const [px, py, pz] = at(0, -1.6, 0.02); crate(px, py, pz, 0.7, 0.1, 2.2, 0, tint); }
        }
        if (!m) return; // 첫 단의 위에는 모델의 높은 건물이 있다
        // ───── 위층 ─────
        const y = roof, ends = [x0, x0 + WIDE], uv = m * 0.37 % 1;
        crate(middle, y, (GLASS + 0.3 + BACK) / 2, WIDE, TALL, BACK - GLASS - 0.3, 0, RENDER);
        crate(middle, y + TALL, (FRONT + 1.6 + BACK) / 2, WIDE, 0.62, BACK - FRONT - 1.4, 0, TRIM); crate(middle, y + TALL + 0.12, FRONT + 1.5, WIDE, 0.34, 0.2, 0, RED);
        { const from = lounge.p.length / 3, u = [uv, uv + WIDE / 118]; for (const [x, h, s, t] of [[ends[1], 0.15, u[0], 0], [ends[0], 0.15, u[1], 0], [ends[1], TALL, u[0], 1], [ends[0], TALL, u[1], 1]]) { lounge.p.push(x, y + h, GLASS); lounge.uv.push(s, t); } lounge.i.push(from, from + 1, from + 2, from + 1, from + 3, from + 2); }
        for (let q = 0; q <= 12; q++) crate(x0 + q / 12 * WIDE, y, GLASS - 0.08, q % 4 ? 0.14 : 0.42, TALL, 0.2, 0, TRIM); crate(middle, y, GLASS - 0.1, WIDE, 0.4, 0.26, 0, TRIM);
        for (const t of [1 / 6, 1 / 2, 5 / 6]) crate(x0 + WIDE * t, y, FRONT + 2.2, 0.26, TALL, 0.26, 0, PALE); // 처마를 받치는 기둥
        // 난간
        crate(middle, y, FRONT + 0.35, WIDE, 0.22, 0.5, 0, RENDER); crate(middle, y + 1.5, FRONT + 0.3, WIDE, 0.1, 0.16, 0, PALE); for (const h of [0.6, 0.9, 1.2]) crate(middle, y + h, FRONT + 0.3, WIDE, 0.035, 0.035, 0, STEEL);
        for (let q = 0; q < 9; q++) crate(x0 + (q + 0.5) / 9 * WIDE, y, FRONT + 0.3, 0.09, 1.5, 0.09, 0, STEEL);
        for (let q = 0, n = lite ? 9 : 16; q < n; q++) if (random() < 0.75) kit.stand(x0 + (q + 0.3 + random() * 0.4) / n * WIDE, y + 0.05, FRONT + 1 + random() * random() * 5);
    });
    const { people, lights, meshes } = kit.finish('mainpits');
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(lounge.p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(lounge.uv, 2)); g.setIndex(lounge.i); g.computeBoundingSphere();
    const inside = new THREE.MeshBasicMaterial({ name: 'mainpitslounge', map: loungeMap(options.anisotropy, true), side: THREE.DoubleSide }), panes = new THREE.Mesh(g, inside);
    panes.userData.decor = true; panes.onBeforeRender = () => inside.color.setScalar(0.42 + 0.5 * NIGHT.value + 0.12 * WET.value * (1 - NIGHT.value)); // 낮에는 유리 안이 바깥보다 어둡다
    return { people, lights, meshes: [...meshes, panes] };
}
