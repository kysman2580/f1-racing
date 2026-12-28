// 차에 붙이는 번호와 글자의 자리. 모두 게임 안에서 지어낸 이름이다. 그림은 js/livery.js가 그린다.
// 자리와 크기는 차 길이를 1로 둔 비율이고, 원점은 옆면이 차 한가운데의 바닥, 윗면이 차 한가운데다. 앞뒤는 -0.5가 코끝, 0.5가 뒤.
// 글자는 한 판 위에 통째로 놓는다. 판의 턱이나 끝에 걸리면 잘려 보이므로 test/livery.test.js가 모형마다 잰다

/**
 * side: [글자, 앞뒤, 높이, 글자 크기, 색], numberSide: [앞뒤, 높이, 크기], numberTop: [앞뒤, 크기]
 */
export const MARKS = {
    kysman: { number: '7', ink: '#ffffff', edge: '#071d55', side: [['PITWALL', 0.095, 0.092, 0.03, '#ffffff'], ['LATE BRAKE CLUB', 0.09, 0.066, 0.0105, '#7fd6fb']], numberSide: [0.235, 0.15, 0.046], numberTop: [-0.245, 0.036], topInk: '#0a3bb5', topEdge: '#ffffff' },
    redBlack: { number: '66', ink: '#ffffff', edge: '#c40c14', side: [['TURN TEN', 0.146, 0.07, 0.0195, '#ffffff'], ['GRAVEL TRAP', 0.154, 0.053, 0.0095, '#ffffff']], numberSide: [0.19, 0.133, 0.042], numberTop: [-0.188, 0.036], topInk: '#101114', topEdge: '#ffffff' },
    white: { number: '23', ink: '#ffffff', edge: '#0c1a3c', side: [['SECTOR', 0.0095, 0.104, 0.014, '#0c1a3c'], ['PURPLE', 0.0095, 0.086, 0.014, '#0c1a3c'], ['FULL SEND', 0.0095, 0.069, 0.0101, '#0b8f88']], numberSide: [0.225, 0.137, 0.038], numberTop: [-0.205, 0.047], topInk: '#0c1a3c', topEdge: '#0b8f88' },
    green: { number: '41', ink: '#ffffff', edge: '#0a0c0a', side: [['BOX BOX', -0.003, 0.088, 0.0225, '#0a0c0a'], ['LATE BRAKE CLUB', 0.01, 0.068, 0.009, '#0a0c0a']], numberSide: [0.22, 0.119, 0.042], numberTop: [-0.222, 0.033] },
    tcrWhite: { number: '92', ink: '#ffffff', edge: '#0d0e11', side: [['PITWALL RADIO', 0.138, 0.061, 0.0185, '#ffffff']], numberSide: [-0.017, 0.087, 0.034], numberTop: [-0.205, 0.037], topInk: '#0d0e11', topEdge: '#ffffff' },
    electric: { number: '18', ink: '#ffffff', edge: '#2a0a78', side: [['SILENT LAP', 0.055, 0.079, 0.026, '#ffffff'], ['KILOWATT CLUB', 0.05, 0.054, 0.0105, '#8ff0fa']], numberSide: [0.215, 0.176, 0.042], numberTop: [-0.235, 0.042], topEdge: '#2a0a78' },
    turbo: { number: '84', ink: '#7d1a0a', edge: '#f0e4cc', side: [['BOOST NIGHT', 0.048, 0.055, 0.0165, '#7d1a0a']], numberSide: [0.17, 0.154, 0.042], numberTop: [-0.262, 0.033], topInk: '#7d1a0a', topEdge: '#f0e4cc' },
    classic: { number: '3', ink: '#101010', edge: '#ffffff', side: [], numberSide: [0.1, 0.088, 0.072], numberTop: [-0.335, 0.062], roundel: '#f7f2e4', sideRoundel: true, topInk: '#101010' },
};

const WIDE = { ' ': 0.334, I: 0.389, F: 0.667, J: 0.667, L: 0.667, E: 0.723, P: 0.723, S: 0.723, T: 0.723, Z: 0.723, D: 0.834, G: 0.834, H: 0.834, K: 0.834, N: 0.834, O: 0.834, Q: 0.834, U: 0.834, M: 0.945, W: 1.001 };
/** 글자 크기를 1로 둔 폭. 쓸 수 있는 글꼴 가운데 가장 넓은 것(Arial Black)으로 센다. 글꼴이 달라도 이보다 넓게 그리지 않는다 */
export const widthOf = text => [...text].reduce((sum, c) => sum + (WIDE[c] ?? (c >= '0' && c <= '9' ? 0.667 : 0.778)), 0);
/** 윗면 번호는 비스듬히 보이는 면이라 앞뒤로 길게 늘인다 */
export const STRETCH = 1.5;
/** 번호 둘레의 테. 글자 크기에 견준 두께 */
export const EDGE = 0.16;

/** 눈에 보이는 글자가 차지하는 네모 [이름, 앞뒤, 높이(윗면은 좌우), 앞뒤 반폭, 반높이]. 대문자의 키는 글자 크기의 0.72 */
export function inked(id) {
    const m = MARKS[id], [nx, ny, ns] = m.numberSide, [tx, ts] = m.numberTop, half = size => size * 0.36, rim = m.roundel ? 0 : EDGE / 2, wide = widthOf(m.number) / 2 + rim;
    return {
        side: [...m.side.map(([text, x, y, size]) => [text, x, y, widthOf(text) * size / 2, half(size)]), m.sideRoundel ? [m.number, nx, ny, ns * 0.68, ns * 0.68] : [m.number, nx, ny, wide * ns, half(ns) + rim * ns]],
        top: m.roundel ? [m.number, tx, 0, ts * 0.62, ts * 0.95] : [m.number, tx, 0, (half(ts) + rim * ts) * STRETCH, wide * ts],
    };
}
