/**
 * 멈춰 있다가 튀어 나갈 때 뒷바퀴가 헛도는 정도(0~1). 보이고 들리는 것만 바꾸고 물리는 건드리지 않는다.
 * since: 움직이기 시작한 지 몇 초, speed: 단위/초, wet: 노면의 물기 0~1. 젖으면 더 빨라질 때까지 헛돈다
 */
export function wheelspin(since, speed, wet = 0) {
    if (since < 0 || since > 4) return 0;
    return Math.min(1, since / 0.07) * Math.max(0, 1 - Math.abs(speed) / (46 + 26 * wet)) ** 0.7;
}
