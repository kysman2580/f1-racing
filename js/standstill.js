// 서킷은 움직이지 않는다. three.js는 매 프레임 모든 물체의 자리를 다시 계산하므로, 다 세운 뒤에는 움직이는 것(userData.moving)만 돌게 한다.

export function standStill(stage) {
    const movers = [];
    stage.updateMatrixWorld(true);
    (function rest(o) { if (o.userData.moving) { movers.push(o); return; } o.matrixAutoUpdate = false; o.children.forEach(rest); })(stage);
    // 장면은 매 프레임 자식에게 '모두 다시 계산하라'(force)고 시킨다. 무대는 늘 원점에 있으니 따르지 않아도 된다
    stage.updateMatrixWorld = () => { for (const o of movers) o.updateMatrixWorld(); };
}
