// 불투명한 것은 앞을 가리는 것부터 그린다. 뒤에 그리는 땅과 언덕은 가려진 자리를 칠하지 않아 그만큼 빨라진다. 그림은 똑같다.
export const FIRST = { car: -9, wall: -8, road: -7, turf: -6 };

/** 재질 이름으로 그리는 차례를 정한다 */
export function orderOf(name) {
    if (/grdrl|twall|segw|guard|bld|station|perch|prop|terrace|wall/i.test(name)) return FIRST.wall;
    if (/road|pit|rmbl/i.test(name)) return FIRST.road;
    return /grass|grvl|gbrm/i.test(name) && !/grassland/i.test(name) ? FIRST.turf : 0;
}
/** 서킷 모델의 바닥 가운데 반투명한 것(가장자리가 옅어지는 노면과 풀밭). 유리는 깊이를 남기지 않으므로, 바닥이 나중에 그려지면 건물 뒤의 땅이 창문을 덮는다 */
export const underGlass = name => /^Meshes(road|grass|rdgrass|gbrm)/i.test(name);
export function drawNearFirst(root) {
    root.traverse(m => {
        if (!m.isMesh || m.renderOrder !== 0) return;
        const name = m.material.name || '';
        if (!m.material.transparent) m.renderOrder = m.name === 'crowd' ? FIRST.wall : orderOf(name);
        else if (underGlass(name)) m.renderOrder = -1;
    });
}
