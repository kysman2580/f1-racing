import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boxAround, PAD, sheetSize } from '../js/decal-sheet.js';

test('네모는 모든 글자를 담고 둘레에 빈 칸을 남긴다', () => {
    const marks = [[300, -150, 80.4, 20.2], [410, -300, 40, 60]], [left, up, right, down] = boxAround(marks);
    for (const [x, y, wide, tall] of marks) { assert.ok(x - wide - left >= PAD && right - x - wide >= PAD); assert.ok(y - tall - up >= PAD && down - y - tall >= PAD); }
    assert.ok(right - left < 80.4 + 110 + 40 + 2 * PAD + 2); // 남는 자리는 없다
});
test('글자가 흐려지지 않게 점의 자리는 정수다', () => {
    for (const v of boxAround([[-501.76, 0, 88.3, 51.9]])) assert.ok(Number.isInteger(v));
});
test('옆면 둘과 윗면을 쌓은 크기', () => {
    assert.deepEqual(sheetSize([100, -300, 600, -50], [-500, -60, -300, 60]), [500, 620]);
    assert.deepEqual(sheetSize([0, 0, 50, 10], [0, 0, 80, 40]), [80, 60]);
});
