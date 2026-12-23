/** 약관을 바꾸면 이 값, terms.html의 날짜, racing-api의 TERMS_VERSION을 함께 바꾼다. */
export const TERMS_VERSION = '2026-12-23';

const LICENSES = 'f1_licenses';
const CHECKED = 'f1_licenses_checked';
const MODE = 'f1_vehicle_mode';
const OFFLINE_DAYS = 7;

const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch (e) { return null; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* 저장 불가 */ } };

/**
 * 유료 차량 이용권과 판매 상태. 구매 여부는 서버가 판단한다.
 * 서버에 연결되지 않으면 마지막 확인 결과를 며칠 동안만 믿는다.
 */
export class Store {
    constructor(apiBase) {
        this.apiBase = apiBase;
        // free: 모든 차 무료, sale: 유료 판매, paused: 판매 중지. 서버가 정하고, 연결이 안 되면 마지막 값을 쓴다.
        this.mode = read(MODE) || 'free';
        const last = read(CHECKED);
        this.owned = new Set(last && Array.isArray(last.vehicles) && Date.now() - last.at < OFFLINE_DAYS * 86400000 ? last.vehicles : []);
    }

    get sales() { return this.mode === 'sale'; }

    canDrive(vehicleId) { return this.mode === 'free' || this.owned.has(vehicleId); }

    get licenses() {
        const saved = read(LICENSES);
        return Array.isArray(saved) ? saved.filter(t => typeof t === 'string') : [];
    }

    async post(path, body) {
        const res = await fetch(this.apiBase + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Request failed.');
        return data;
    }

    async refresh() {
        const config = fetch(this.apiBase + '/api/config').then(r => r.json()).then(c => {
            if (!['free', 'sale', 'paused'].includes(c.mode)) return;
            this.mode = c.mode;
            write(MODE, c.mode);
        }).catch(() => {});
        const licenses = this.licenses;
        const check = licenses.length === 0
            ? Promise.resolve(this.setOwned([]))
            : this.post('/api/licenses', { licenses }).then(d => this.setOwned(d.vehicles)).catch(() => {});
        await Promise.all([config, check]);
    }

    setOwned(vehicles) {
        this.owned = new Set(vehicles);
        write(CHECKED, { at: Date.now(), vehicles });
    }

    /** 일회용 링크의 토큰을 이 브라우저의 이용권으로 바꾼다. */
    async redeem(token) {
        const res = await fetch(this.apiBase + '/api/redeem?token=' + encodeURIComponent(token));
        const data = await res.json();
        if (!res.ok || !data.ok) throw new Error(data.error || 'Activation failed.');
        write(LICENSES, [...this.licenses, data.license].slice(-10));
        this.setOwned([...this.owned, data.vehicleId]);
        return data.vehicleId;
    }

    checkout(vehicleId) {
        return this.post('/api/create-checkout', { product_id: vehicleId, agreed: true, terms_version: TERMS_VERSION });
    }
}
