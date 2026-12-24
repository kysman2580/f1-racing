// 차마다 다른 레이스 전용 능력. 타임어택(리더보드)에는 쓰지 않는다.

const NONE = {
    shove: 1,      // 옆에서 밀 때 상대가 밀려나는 정도
    hold: 1,       // 부딪혔을 때 잃는 속도 비율 (작을수록 버틴다)
    bump: false,   // 뒤에서 받으면 멈칫하지 않고 앞차를 밀어낸다
    drain: 1,      // ERS 소모 속도
    refill: 1,     // ERS 충전 속도
    tow: 1,        // 슬립스트림 효과
};

export const TRAITS = {
    kysman: { ...NONE, name: 'Bruiser', text: 'Pushes rivals aside and barely slows down in contact', shove: 3.5, hold: 0.25, bump: true, tow: 1.3 },
    tcrWhite: { ...NONE, name: 'Big battery', text: 'ERS lasts twice as long and recharges twice as fast', drain: 0.5, refill: 2 },
    redBlack: { ...NONE, name: 'Top speed', text: 'The fastest car on the straights' },
    white: { ...NONE, name: 'Downforce', text: 'Carries the most speed through corners' },
    green: { ...NONE, name: 'Launch', text: 'The quickest off the line and out of corners' },
    electric: { ...NONE, name: 'Regeneration', text: 'ERS recharges three times as fast', refill: 3 },
    turbo: { ...NONE, name: 'Slingshot', text: 'Slipstream pulls twice as hard', tow: 2 },
    classic: { ...NONE, name: 'Old school', text: 'Gains more from slipstream and keeps its speed in contact', tow: 1.6, hold: 0.4 },
};
export const traitOf = id => TRAITS[id] || NONE;

/** 느린 차는 레이스에서 이 성능으로 달린다 (실제 레이싱의 BoP). 빠른 차는 그대로다. */
const RACE_STATS = {
    kysman: { cornering: 54, topSpeedKmh: 316, accelMultiplier: 1.06 },
    tcrWhite: { cornering: 60, topSpeedKmh: 312, accelMultiplier: 1.0 },
    classic: { cornering: 58, topSpeedKmh: 314, accelMultiplier: 1.03 },
};
export const raceStats = (id, stats) => RACE_STATS[id] || stats;
