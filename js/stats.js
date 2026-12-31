// 이용 통계: 경주를 시작하고 끝낸 것을 구글 애널리틱스에 남긴다. 닉네임이나 랩 타임처럼 사람을 가리킬 수 있는 것은 보내지 않는다.

/** 어떤 경주인지. 타임어택에서는 레이스에서만 쓰는 선택을 뺀다 */
export function describe({ circuit, car, touch, qualifying, options }) {
    const kind = options.mode !== 'race' ? 'time_attack' : qualifying ? 'qualifying' : 'race';
    const run = { circuit, car, kind, device: touch ? 'touch' : 'keyboard', ...touch && { hands: options.hands } };
    return kind === 'time_attack' ? run : { ...run, weather: options.weather, level: options.level, race_laps: Number(options.laps) };
}

/** 통계가 막혀 있거나 고장 나도 게임은 그대로 돌아가야 한다 */
export function report(name, details, send = globalThis.gtag) {
    if (typeof send !== 'function') return;
    try { send('event', name, details); } catch { /* 통계는 없어도 된다 */ }
}
