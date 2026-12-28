// 차에 붙이는 글자 그림의 크기. 글자가 있는 네모만 담아 그래픽 메모리를 아낀다 (js/livery.js)

/** 글자 둘레의 빈 칸(점). 멀리서 작게 줄인 그림에서 옆 칸의 글자가 번져 들지 않게 한다 */
export const PAD = 16;

/** 글자가 차지하는 네모들을 모두 담는 가장 작은 네모 [왼쪽, 위, 오른쪽, 아래]. marks: [가운데 x, 가운데 y, 반폭, 반높이] (점) */
export function boxAround(marks, pad = PAD) {
    const low = i => Math.floor(Math.min(...marks.map(m => m[i] - m[i + 2]))) - pad, high = i => Math.ceil(Math.max(...marks.map(m => m[i] + m[i + 2]))) + pad;
    return [low(0), low(1), high(0), high(1)];
}

/** 옆면 두 장과 윗면 한 장을 위아래로 쌓은 그림의 크기(점) */
export const sheetSize = (side, top) => [Math.max(side[2] - side[0], top[2] - top[0]), 2 * (side[3] - side[1]) + top[3] - top[1]];
