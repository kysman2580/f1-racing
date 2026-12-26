import test from 'node:test';
import assert from 'node:assert/strict';
import { fillRows, pickDecks } from '../js/seating.js';

const half = () => 0.5;
test('줄을 맞춰 앉고 통로는 비운다', () => {
    const seats = fillRows([[[0, 3, 0], [24, 3, 0], 1]], half);
    assert.ok(seats.length >= 15 && seats.length <= 18, String(seats.length));
    seats.forEach(([x, y, z], i) => { assert.ok(x > 1 && x < 23); assert.equal(y, 3); assert.equal(z, 0); if (i) assert.ok(x - seats[i - 1][0] > 0.9); });
});
test('채우는 비율이 낮으면 빈자리가 생긴다', () => assert.equal(fillRows([[[0, 0, 0], [24, 0, 0], 0.3]], half).length, 0));
test('데크는 놓을 수 있는 곳에만, 출발선을 넘어서도 서로 떨어져 선다', () => {
    const free = (s, side) => side > 0 && s % 1000 < 600, decks = pickDecks(8000, free, 400);
    assert.ok(decks.length > 8);
    decks.forEach(([s, side], i) => { assert.ok(free(s, side)); const next = i + 1 < decks.length ? decks[i + 1][0] : decks[0][0] + 8000; assert.ok(next - s >= 400, `${s} ${next}`); });
});
