// 해안 서킷 안쪽의 빈 땅에 놓을 것의 자리. 그리는 일은 js/park.js가 하고, 여기에는 자리와 크기만 둔다(테스트가 그대로 쓴다).
// 좌표는 월드의 [x, z]. 방향 turn은 앞(+)이 (sin, cos)을 보는 각도다.

const E = Math.PI / 2, N = Math.PI; // 동쪽(+x), 북쪽(-z)

/**
 * 곳마다 성격이 다르다: 공원 산책로, 구난 차고지, 중계차 마당, 관람객 주차장, 의료 대기소.
 * walks: 산책로(자갈), roads: 정비 도로(아스팔트). lawn은 길 양옆으로 깎은 잔디의 폭
 * pads: [x, z, 폭, 깊이, turn], things: [종류, x, z, turn]
 * edges: 방호벽 바로 뒤를 따라가는 것 [종류, 시작 s, 끝 s, 쪽, 방호벽에서의 거리]. s는 중심선 기준이라 레이싱 라인의 값과 조금 다르다
 */
export const SITES = [
    { // 1번과 2번 코너 안쪽, 언덕길 옆으로 이어지는 공원
        walks: [
            { wide: 5, lawn: 13, hedge: 1, at: [[-1790, -60], [-1860, -57], [-1920, -55], [-1950, -66], [-1961, -100], [-1963, -150], [-1962, -205], [-1950, -260], [-1944, -320], [-1960, -380], [-1992, -432], [-2056, -476], [-2130, -503], [-2190, -533], [-2252, -590], [-2325, -644], [-2370, -705], [-2371, -760], [-2366, -820], [-2371, -880], [-2380, -930]] },
            { wide: 4, lawn: 8, hedge: 0, at: [[-1950, -212], [-1900, -222], [-1840, -200], [-1770, -212]] },
        ],
        round: [-1962, -205, 14], // 분수가 있는 둥근 마당
        edges: [['hedge', 2196, 2336, 1, 5], ['lights', 2410, 2500, 1, 3], ['lights', 2990, 3150, 1, 3], ['hedge', 3010, 3130, 1, 6]],
    },
    { // 2번 코너 안쪽: 멈춘 차를 치우는 구난 차고지
        roads: [{ wide: 8, at: [[-2112, -240], [-2119, -185], [-2142, -120], [-2150, -60], [-2152, 0]] }, { wide: 8, at: [[-2116, -312], [-2148, -366], [-2196, -388], [-2250, -392], [-2305, -428], [-2350, -472], [-2398, -505]] }],
        edges: [['lights', 2480, 2600, -1, 3], ['flags', 2625, 2770, -1, 6], ['lights', 2800, 2990, -1, 3]],
        pads: [[-2110, -275, 50, 92, 0]],
        things: [['post', -2093, -243, E], ['tow', -2103, -262, E + 0.12], ['loader', -2101, -296, E - 0.5], ['van', -2122, -246, N + 0.1], ['van', -2127.5, -246, N + 0.03], ['crate', -2129, -272, 0, [0.05, 0.13, 0.24]], ['crate', -2129, -287, 0, [0.3, 0.1, 0.04]], ['tower', -2090, -231, 0], ['tower', -2094, -318, 0], ['tyres', -2091, -308, 0.4], ['tyres', -2097, -311, 1.1], ['cones', -2090, -277, 0], ['power', -2118, -316, E]],
    },
    { // 언덕 위 오른쪽 코너 안쪽: 중계차 마당과, 차고 뒤를 돌아가는 길
        roads: [{ wide: 8, at: [[2232, -2152], [2180, -2165], [2120, -2184], [2050, -2191], [1990, -2186], [1920, -2212]] }],
        walks: [{ wide: 5, lawn: 9, hedge: -1, at: [[2262, -2122], [2251, -2070], [2250, -2030], [2256, -1985], [2250, -1945], [2222, -1905], [2196, -1850]] }],
        edges: [['lights', 10360, 10740, 1, 3]],
        pads: [[2270, -2153, 68, 62, 0]],
        things: [['uplink', 2292, -2168, E * 1.5], ['uplink', 2296, -2150, E * 1.9], ['trailer', 2286, -2131, E], ['trailer', 2254, -2168, 0.1], ['cabin', 2248, -2146, E], ['cabin', 2248, -2136, E], ['van', 2262, -2128, E], ['power', 2264, -2146, 0], ['tower', 2280, -2181, 0], ['tower', 2240, -2178, 0], ['tower', 2300, -2136, 0], ['mast', 2240, -2126, 0]],
    },
    { // 바다로 내려가는 구간 안쪽: 관람객 주차장과 관람 데크로 가는 길
        walks: [{ wide: 5, lawn: 10, hedge: -1, at: [[3431, -818], [3439, -868], [3444, -925], [3424, -962], [3362, -979], [3290, -1000], [3215, -1016], [3140, -1040]] }],
        edges: [['lights', 12440, 12540, 1, 3], ['hedge', 12545, 12645, 1, 5], ['flags', 12975, 13055, 1, 6]],
        pads: [[3438, -752, 84, 122, 0.135]],
        parking: true,
        things: [['cabin', 3468, -806, 0.135]],
    },
    { // 그 아래 왼쪽으로 감기 전 안쪽: 의료 대기소
        edges: [['lights', 13070, 13230, 1, 3]],
        roads: [{ wide: 7, at: [[3470, -630], [3458, -668], [3440, -696]] }],
        pads: [[3480, -612, 40, 46, 0]],
        things: [['post', 3492, -628, E], ['medic', 3488, -611, E + 0.1], ['medic', 3488, -603, E], ['cabin', 3469, -600, E], ['tower', 3496, -593, 0], ['tower', 3464, -631, 0], ['cones', 3496, -618, 0]],
    },
];

/** 꺾인 점들을 step 간격의 부드러운 곡선으로 잇는다: [{ x, z, fx, fz(나아가는 방향), s }] */
export function follow(points, step = 5) {
    const raw = [], P = i => points[Math.max(0, Math.min(points.length - 1, i))];
    for (let i = 0; i < points.length - 1; i++) for (let k = 0; k < 16; k++) {
        const t = k / 16, [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
        raw.push([0, 1].map(q => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3)));
    }
    raw.push(P(points.length - 1));
    const dist = [0]; for (let i = 1; i < raw.length; i++) dist.push(dist[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    const many = Math.max(1, Math.round(dist[raw.length - 1] / step)), out = [];
    for (let k = 0, i = 0; k <= many; k++) { const s = k / many * dist[raw.length - 1]; while (i < raw.length - 2 && dist[i + 1] < s) i++; const f = (s - dist[i]) / (dist[i + 1] - dist[i]); out.push({ x: raw[i][0] + (raw[i + 1][0] - raw[i][0]) * f, z: raw[i][1] + (raw[i + 1][1] - raw[i][1]) * f, s }); }
    out.forEach((p, i) => { const a = out[Math.max(0, i - 1)], b = out[Math.min(many, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); p.fx = (b.x - a.x) / l; p.fz = (b.z - a.z) / l; });
    return out;
}

const runs = SITES.flatMap(site => [...(site.walks || []).map(w => [w, w.wide / 2 + 3]), ...(site.roads || []).map(r => [r, r.wide / 2])]).map(([w, half]) => [follow(w.at, 4), half]);
/** 길이나 마당 위인가. spare: 가장자리에서 더 비워 둘 폭 */
export function onPark(x, z, spare = 0) {
    for (const site of SITES) {
        for (const [px, pz, w, d, turn] of site.pads || []) { const c = Math.cos(turn), s = Math.sin(turn), a = (x - px) * c - (z - pz) * s, e = (x - px) * s + (z - pz) * c; if (Math.abs(a) < w / 2 + spare && Math.abs(e) < d / 2 + spare) return true; }
        if (site.round && Math.hypot(x - site.round[0], z - site.round[1]) < site.round[2] + spare) return true;
    }
    return runs.some(([points, half]) => points.some(p => Math.abs(p.x - x) < 14 && Math.hypot(p.x - x, p.z - z) < half + spare));
}
