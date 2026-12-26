// 불투명한 것은 앞을 가리는 것부터 그린다. 뒤에 그리는 땅과 언덕은 가려진 자리를 칠하지 않아 그만큼 빨라진다. 그림은 똑같다.
export const FIRST = { car: -9, wall: -8, road: -7, turf: -6 };

/** 재질 이름으로 그리는 차례를 정한다 */
export function orderOf(name) {
    if (/grdrl|twall|segw|guard|bld|station|perch|prop|terrace|wall/i.test(name)) return FIRST.wall;
    if (/road|pit|rmbl/i.test(name)) return FIRST.road;
    return /grass|grvl|gbrm/i.test(name) && !/grassland/i.test(name) ? FIRST.turf : 0;
}
export function drawNearFirst(root) {
    root.traverse(m => { if (m.isMesh && m.renderOrder === 0 && !m.material.transparent) m.renderOrder = m.name === 'crowd' ? FIRST.wall : orderOf(m.material.name || ''); });
}
