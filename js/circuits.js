import { TRACK_PATH } from './track-path.js';
import { coastPath, pitRoad } from './coast-path.js';
import { PIT_ENTRY_S, PIT_EXIT_S, PIT_PATH } from './pit-path.js';
import { SPA_EDGES } from './spa-edges.js';
import { TrackLine, unround } from './track-line.js';

// 서킷 목록. 차고에서 바꾸면 PC는 그 자리에서 갈아 끼우고, 휴대폰은 메모리를 아끼려고 페이지를 새로 연다.

function spa() {
    const line = new TrackLine(unround(TRACK_PATH)), start = { x: 1909.4692459009184, z: 1835.2055302532408 };
    return {
        id: 'spa', name: 'Spa-Francorchamps', line,
        start: { x: 1908.6024632831025, z: 1844.1873402258923, rotation: -1.57 + Math.PI },
        finish: { start, end: { x: 1909.621491001581, z: 1868.2498139538054 } },
        pitFinish: { start, end: { x: 1909.8, z: 1916 } }, // 피트 레인에서는 벽 너머까지 이어진 결승선을 쓴다. 자동 주행 중에만 인정해 지름길로 쓸 수 없다
        splits: [{ point: { x: -2449.531559541525, z: 1734.8179596580999 }, normal: { x: -1, z: 0 } }, { point: { x: -1348.5439309560843, z: -1411.0272020081534 }, normal: { x: 0, z: -1 } }],
        // 광고판을 세울 곳 [시작, 끝, 왼쪽 -1 / 오른쪽 1]
        boards: [[80, 480, -1], [1500, 1780, -1], [2700, 3000, 1], [6000, 6260, -1], [7600, 7850, -1], [8900, 9200, 1], [11700, 11950, -1], [13000, 13250, 1], [15300, 15600, -1], [17700, 18000, -1]],
        screens: [[1380, -1], [7700, -1], [15450, -1]], bridges: [4150, 9380, 14850], lampHeight: 17, lights: 128,
        // 첫 화면의 중계가 차례로 옮겨 다닐 곳
        openings: [3500, 8950, 13350, 17300, 11600, 100],
        // 모래밭 너머 타이어 벽에 큰 광고판을 세울 곳
        runoffs: [[6400, 6480, 1], [6650, 7090, -1], [7750, 8140, -1], [8500, 8740, 1], [9950, 11050, 1], [11780, 12060, -1], [12230, 12500, 1], [13000, 13250, -1], [13600, 14300, -1], [15400, 15940, 1], [16450, 16830, 1]],
        // 방호벽 뒤 둔덕에서 구경하는 사람들 [시작, 끝, 쪽]
        fans: [[120, 460, -1], [3400, 3900, -1], [4300, 5300, 1], [5000, 5700, -1], [6900, 7600, 1], [8800, 9500, -1], [10100, 10700, -1], [11900, 12700, 1], [13900, 14600, -1], [16500, 17200, 1], [17300, 17900, -1]],
        // 피트 레인. x로 적은 자리는 달리는 방향(dir) 순서. limit: 제한 속도 구간, gate: 플레이어가 들어서면 자동으로 달리는 곳, release: 제한이 풀린 뒤 조작을 돌려주기까지의 거리
        pits: { path: PIT_PATH, entry: PIT_ENTRY_S, exit: PIT_EXIT_S, dir: 1, limit: [1700, 2400], gate: { x: [1700, 1780], z: [1872, 1914] }, boxes: [2060, 2110, 2160, 2210, 2260, 2310], entryPace: Infinity, exitPace: 54, release: 190 },
        /** s에서 노면이 끝나는 곳까지의 [왼쪽, 오른쪽] 거리 */
        edges: s => SPA_EDGES[line.indexAt(line.wrap(s))], clearNight: 0, grass: [0.115, 0.165, 0.035],
    };
}

function coast() {
    const path = coastPath(), line = new TrackLine(path.points), pits = path.pits = pitRoad(line), at = (s, lat = 0) => line.sample(s, lat, {}), across = s => { const p = at(s); return { point: { x: p.x, z: p.z }, normal: { x: Math.sin(p.heading), z: Math.cos(p.heading) } }; };
    const grid = at(-0.9, line.gridLateral(0)), p = at(0), a = at(0, -p.left - 5), b = at(0, p.right + 5);
    const finish = { start: { x: a.x, z: a.z }, end: { x: b.x, z: b.z } };
    return {
        id: 'coast', name: 'Kysman Coast', line, path,
        start: { x: grid.x, z: grid.z, rotation: grid.heading }, finish, pitFinish: { start: finish.start, end: { x: p.x, z: -77 } },
        splits: [across(line.length * 0.34), across(line.length * 0.67)],
        boards: [[2450, 2700, 1], [3300, 3560, -1], [4300, 4600, 1], [6000, 6250, -1], [7300, 7560, 1], [8600, 9000, -1], [9700, 10050, 1], [11700, 11900, -1], [12900, 13150, 1], [13800, 14050, -1]],
        screens: [[1560, 1], [3700, 1], [10250, 1], [14900, -1]], bridges: [5000, 9000, 13300], lampHeight: 24, lights: 128,
        openings: [60, 4650, 8700, 12950, 2900], pits, /* 연석을 넉넉히 밟는 것까지는 봐준다 */ edges: s => { const p = line.sample(s); return [p.left + 1.5, p.right + 1.5]; }, clearNight: 1, grass: [0.09, 0.15, 0.04], // 맑은 날에는 밤 레이스
    };
}

const CIRCUITS = { spa, coast }, KEY = 'f1_circuit';
export function chooseCircuit(id) { try { localStorage.setItem(KEY, id); } catch (e) {} }
export const buildCircuit = id => CIRCUITS[id]();
export function currentCircuit() {
    let id = new URLSearchParams(location.search).get('circuit');
    try { if (CIRCUITS[id]) chooseCircuit(id); else id = localStorage.getItem(KEY); } catch (e) {}
    return (CIRCUITS[id] || spa)();
}
