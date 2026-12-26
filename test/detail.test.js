import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pickStep, pixelsPerUnit, simplify } from '../js/detail.js';
import { FIRST, orderOf } from '../js/draw-order.js';

/** n×n칸으로 나눈 평평한 판 */
function sheet(n, tag = () => 0) {
    const position = [], normal = [], info = [], index = [];
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { position.push(i / n, 0, j / n); normal.push(0, 127, 0, 0); info.push(255, tag(i / n), 0, 0); }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; index.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); }
    return { position, normal, info, index };
}
const area = ({ position: p }, index) => { let sum = 0; for (let k = 0; k < index.length; k += 3) { const [a, b, c] = [0, 1, 2].map(q => index[k + q] * 3); sum += Math.abs((p[b] - p[a]) * (p[c + 2] - p[a + 2]) - (p[c] - p[a]) * (p[b + 2] - p[a + 2])) / 2; } return sum; };

test('면은 크게 줄고 모양의 넓이는 거의 그대로다', () => {
    const mesh = sheet(60), few = simplify(mesh, 0.1);
    assert.ok(few.length < mesh.index.length / 20); assert.ok(area(mesh, few) > 0.8);
});
test('재질이 다른 꼭짓점은 묶지 않는다', () => {
    const mesh = sheet(40, x => x < 0.5 ? 0 : 3), tags = new Set([...simplify(mesh, 0.4)].map(i => mesh.info[i * 4 + 1]));
    assert.deepEqual([...tags].sort(), [0, 3]);
});
test('멀수록 거친 모형, 아주 가까우면 원본을 고른다', () => {
    const steps = [0.025, 0.05, 0.1, 0.2], at = d => pickStep(steps, pixelsPerUnit(d, 800, 60));
    assert.equal(at(3), -1); assert.equal(at(400), 3); let last = -1; for (let d = 1; d < 500; d += 5) { assert.ok(at(d) >= last); last = at(d); }
});
test('차, 벽, 도로, 잔디, 넓은 땅 차례로 그린다', () => {
    const order = ['Meshesgrdrlfbxgrdrla20011Mtl', 'coastroadroad', 'coastgrass', 'coastgrassland'].map(orderOf);
    assert.ok(FIRST.car < order[0]); order.reduce((a, b) => { assert.ok(a < b); return b; });
});
