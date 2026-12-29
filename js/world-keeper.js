const KEY = 'f1_two_worlds';

/**
 * 두 서킷을 함께 들고 있어도 되는 기기인지 기억한다. 들고 있으면 서킷이 바로 바뀌지만 메모리를 더 쓴다.
 * 휴대폰은 메모리가 모자라면 알리지 않고 페이지를 닫는다. 들고 있다고 적어 둔 채로 다시 열렸다면 그렇게 닫힌 것이므로, 그 기기에서는 다시 하지 않는다.
 */
export class WorldKeeper {
    constructor(store, touch) {
        this.store = store; this.touch = touch; this.holding = false;
        if (touch && this.read() === 'held') this.write('no');
    }
    read() { try { return this.store.getItem(KEY); } catch (e) { return 'no'; } }
    write(value) { try { value ? this.store.setItem(KEY, value) : this.store.removeItem(KEY); } catch (e) {} }
    get allowed() { return !this.touch || this.read() !== 'no'; }
    /** 두 번째 서킷을 만들기 직전부터 */
    hold() { this.holding = true; if (this.touch) this.write('held'); }
    /** 스스로 닫거나 화면을 떠날 때. 뒤에 있는 동안 닫히는 것은 흔한 일이라 탓하지 않는다 */
    leave() { if (this.touch && this.holding && this.read() === 'held') this.write(null); }
    back() { if (this.touch && this.holding && this.allowed) this.write('held'); }
    /** 만들다 실패했거나 그래픽이 꺼졌다 */
    refuse() { if (this.touch && this.holding) this.write('no'); }
}
