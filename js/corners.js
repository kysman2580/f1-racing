// 서킷의 코너를 찾는다. 그림과 상관없는 계산이라 테스트에서도 그대로 쓴다
const STEP = 10, SPAN = 30, BEND = 0.0016, JOIN = 45, LEAST = 0.42; // 재는 간격, 휜 정도를 재는 길이, 휘었다고 보는 정도(라디안/거리), 이어진 코너로 보는 사이, 코너로 치는 각도
const swing = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** line 위의 코너들 [{ start, end, turn }]. turn: 꺾이는 각도(라디안). 오른쪽이 양수. end는 한 바퀴 길이를 넘을 수 있다 */
export function findCorners(line) {
    const count = Math.floor(line.length / STEP), bends = [];
    for (let i = 0; i < count; i++) bends.push(-swing(line.sample(i * STEP - SPAN / 2).heading, line.sample(i * STEP + SPAN / 2).heading) / SPAN);
    let first = bends.findIndex((b, i) => Math.abs(b) < BEND && Math.abs(bends[(i + 1) % count]) < BEND); if (first < 0) first = 0; // 곧은 곳에서 시작해야 코너가 둘로 나뉘지 않는다
    const found = [];
    for (let k = 0; k < count; k++) {
        const bend = bends[(first + k) % count], s = (first + k) * STEP; if (Math.abs(bend) < BEND) continue;
        const last = found.at(-1);
        if (last && Math.sign(last.turn) === Math.sign(bend) && s - last.end <= JOIN) { last.end = s; last.turn += bend * STEP; } else found.push({ start: s, end: s, turn: bend * STEP });
    }
    return found.filter(c => Math.abs(c.turn) >= LEAST).map(c => { const start = line.wrap(c.start); return { ...c, start, end: start + c.end - c.start }; }).sort((a, b) => a.start - b.start);
}

/** s에서 다음에 만날 코너와 남은 거리 { corner, far }. 도는 중에는 절반을 지날 때까지 그 코너다 */
export function nextCorner(line, corners, s) {
    let best = null, least = Infinity;
    for (const corner of corners) { const half = (corner.end - corner.start) / 2, d = line.wrap(corner.start + half - s); if (d < least) { least = d; best = { corner, far: Math.max(0, d - half) }; } }
    return best;
}
