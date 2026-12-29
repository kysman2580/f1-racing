// 실제 경기장 녹음 두 가지: 관중과, 멀리서 달리는 차들. 엔진음(engine-audio.js) 뒤에 깔리는 배경이다.
// 브라우저는 소리 파일을 처음 다룰 때 재생 장치를 2초쯤 준비한다. 출발 단추를 누른 뒤에 하면 그리드 소개의 첫머리가 끊겨, 차고나 첫 화면에 있을 때 prepare로 미리 시킨다.
export class Ambience {
    /** crowd, race: <audio>. tracks: race에 돌아가며 쓸 파일 */
    constructor(crowd, race, tracks) {
        Object.assign(this, { crowd, race, tracks, picked: false });
        crowd.volume = 0.3;
        race.volume = 0.12; // 멀리서 들리는 배경으로만
    }
    pick() { this.race.src = this.tracks[Math.floor(Math.random() * this.tracks.length)]; this.picked = true; }

    /** 경주를 시작하기 전에 한 번. 소리는 나지 않는다 */
    prepare() {
        if (this.picked) return;
        this.pick();
        this.crowd.preload = 'metadata'; this.crowd.load(); // 앞부분만 받는다. 나머지는 틀 때 받는다
    }
    /** 새 경주. 미리 골라 둔 것이 있으면 그것을, 없으면 새로 골라 쓴다 */
    begin() { if (!this.picked) this.pick(); this.picked = false; }
    play() { for (const a of [this.crowd, this.race]) a.play().catch(() => {}); }
    pause() { for (const a of [this.crowd, this.race]) a.pause(); }
    mute(value) { this.crowd.muted = this.race.muted = value; }
}
