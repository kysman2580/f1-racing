// 서킷은 움직이지 않는다. three.js는 매 프레임 모든 물체의 자리를 다시 계산하므로, 다 세운 뒤에는 움직이는 것(userData.moving)만 돌게 한다.

export function standStill(stage) {
    const movers = [];
    stage.updateMatrixWorld(true);
    (function rest(o) { if (o.userData.moving) { movers.push(o); return; } o.matrixAutoUpdate = false; o.children.forEach(rest); })(stage);
    const all = stage.updateMatrixWorld;
    /** force: 무대를 통째로 다시 계산해 달라는 부탁 */
    stage.updateMatrixWorld = function (force) { if (force) all.call(this, true); else for (const o of movers) o.updateMatrixWorld(); };
}
