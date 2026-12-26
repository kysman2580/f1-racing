// 피트 입구를 알리는 표지판, 바닥 화살표, 화면 안내의 자리 계산. 화면과 상관없어 테스트에서도 그대로 쓴다.

export const METRES = 0.371; // 게임 거리 1 = 0.371 m
const AHEAD = 300, ASIDE = 12, WALL = 25; // 화면 안내를 켜는 거리(m), 피트 레인이 주행 라인에서 이만큼 벗어나면 갈라진 것, 가드레일은 들어간 것으로 치는 곳보다 이만큼 앞에서 시작한다

/** fork: 피트 레인이 도로 밖으로 갈라지는 곳(s), gate: 가드레일이 시작돼 더는 들어갈 수 없는 곳(s), marks: 바닥 화살표 [{ x, z, heading }] */
export function pitEntry(line, lane) {
    const { gate, dir } = lane.plan, end = lane.atX(gate.x[dir > 0 ? 0 : 1]), at = d => { const p = lane.sample(d); return { ...p, ...line.locate(p.x, p.z) }; };
    let first = end; while (first > 0) { const p = at(first - 4); if (p.lateral < ASIDE) break; first -= 4; }
    const marks = [], gap = 34; for (let d = end - 6; d > first && marks.length < 6; d -= gap) { const { x, z, heading } = at(d); marks.unshift({ x, z, heading }); }
    return { fork: at(first).s, gate: line.wrap(at(end).s - WALL), marks };
}
/** 표지판 자리 [[s, 그림 이름]] */
export const pitBoards = (line, { fork }) => [[200, 'pit200'], [100, 'pit100'], [0, 'pit']].map(([metres, name]) => [line.wrap(fork - metres / METRES), name]);

/** 지금 위치에서 띄울 안내. 멀면 null, 갈라지기 전이면 남은 거리(m, 10 단위), 갈라진 뒤에는 0 */
export function pitDistance(line, { fork, gate }, s) {
    const left = line.wrap(fork - s) * METRES; if (left <= AHEAD) return Math.ceil(left / 10) * 10;
    return line.wrap(gate - s) <= line.wrap(gate - fork) ? 0 : null;
}
