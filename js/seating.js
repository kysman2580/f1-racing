// 관중이 앉을 자리와 관람 데크를 고르는 계산. 그림과 상관없는 부분이라 테스트에서도 그대로 쓴다.

const SEAT = 1.3, AISLE = 1.1; // 옆 사람과의 간격, 구역 양 끝에 비워 두는 통로

/** rows: [[시작 [x, y, z], 끝 [x, y, z], 채우는 비율]]. 줄을 맞춰 앉히되, 통로는 비우고 빈자리도 조금 남긴다 */
export function fillRows(rows, random) {
    const seats = [];
    for (const [a, b, share] of rows) {
        const long = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.floor((long - AISLE * 2) / SEAT);
        for (let i = 0; i < n; i++) {
            if (random() > share) continue;
            const t = (AISLE + (i + 0.5 + (random() - 0.5) * 0.3) * SEAT) / long;
            seats.push([0, 1, 2].map(k => a[k] + (b[k] - a[k]) * t));
        }
    }
    return seats;
}

/** 서로 apart 이상 떨어진 데크 자리 [s, 쪽]. free(s, 쪽): 데크를 놓을 수 있는 곳인가 */
export function pickDecks(length, free, apart) {
    const decks = [];
    for (let s = 0, last = -apart; s < length; s += 8) {
        if (s - last < apart || length - s + (decks[0]?.[0] ?? length) < apart) continue;
        const first = decks.length % 2 ? -1 : 1, side = [first, -first].find(k => free(s, k));
        if (side) { decks.push([s, side]); last = s; }
    }
    return decks;
}
