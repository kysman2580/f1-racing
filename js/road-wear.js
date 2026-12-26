import * as THREE from 'three';

// 달린 흔적이 남은 노면: 레이싱 라인에 눌어붙은 고무, 제동 자국, 덧댄 아스팔트, 이음매, 고무 부스러기.
// 모두 검은 반투명 띠라서 밝기와 날씨에 상관없이 노면을 어둡게만 한다.

const TOP = 185, HALF = 7; // HALF: 고무 띠의 반폭

function randomFrom(seed) { return () => (seed = (seed * 16807) % 2147483647) / 2147483647; }

function textureOf(canvas, anisotropy) {
    const map = new THREE.CanvasTexture(canvas);
    map.wrapT = THREE.RepeatWrapping;
    map.anisotropy = anisotropy;
    return map;
}

/** 라인 전체에 깔리는 고무: 가운데가 넓고 옅게, 바퀴가 지나는 두 줄은 진하게 */
function rubberTexture(anisotropy) {
    const canvas = document.createElement('canvas'), W = 512, H = 256;
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d'), random = randomFrom(3), unit = W / (HALF * 2);
    const wide = g.createLinearGradient(0, 0, W, 0);
    for (const [at, a] of [[0, 0], [0.2, 0.05], [0.36, 0.2], [0.5, 0.24], [0.64, 0.2], [0.8, 0.05], [1, 0]]) wide.addColorStop(at, `rgba(0,0,0,${a})`);
    g.fillStyle = wide;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 210; i++) {
        const spread = i < 120 ? 0.75 : 2.6;
        const x = W / 2 + ((random() < 0.5 ? -1 : 1) * 1.35 + (random() + random() + random() - 1.5) * spread) * unit;
        g.fillStyle = `rgba(0,0,0,${0.02 + random() * 0.05})`;
        g.fillRect(x, 0, 1 + random() * 7, H);
    }
    return textureOf(canvas, anisotropy);
}

/** 자국 그림 모음 [u 시작, u 끝]. 세로로 이어진다. */
const ART = { skid: [0.02, 0.23], solid: [0.27, 0.3], patch: [0.34, 0.62], crumbs: [0.66, 0.98] };
function marksTexture(anisotropy) {
    const canvas = document.createElement('canvas'), W = 512, H = 512;
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext('2d'), random = randomFrom(9);
    const box = ([a, b]) => [a * W, (b - a) * W];
    let [x, w] = box(ART.skid);
    for (let i = 0; i < 46; i++) {
        const at = (random() + random()) / 2;
        g.fillStyle = `rgba(0,0,0,${0.06 + random() * 0.13})`;
        g.fillRect(x + at * (w - 6), 0, 2 + random() * 6, H);
    }
    for (let i = 0; i < 240; i++) { // 노면의 굵은 알갱이 사이는 비어 있다
        g.clearRect(x + random() * w, random() * H, 1 + random() * 2, 2 + random() * 9);
    }
    [x, w] = box([0.25, 0.32]);
    g.fillStyle = '#000';
    g.fillRect(x, 0, w, H);
    [x, w] = box(ART.patch);
    g.fillStyle = 'rgba(0,0,0,0.24)';
    g.fillRect(x, 0, w, H);
    g.strokeStyle = 'rgba(0,0,0,0.5)'; // 가장자리를 메운 타르
    g.lineWidth = 4;
    g.beginPath();
    for (const side of [x + 2, x + w - 2]) { g.moveTo(side, 0); for (let y = 0; y <= H; y += 16) g.lineTo(side + (random() - 0.5) * 3, y); }
    g.stroke();
    [x, w] = box(ART.crumbs);
    for (let i = 0; i < 1500; i++) {
        const at = (random() + random() + random()) / 3;
        g.fillStyle = `rgba(0,0,0,${0.25 + random() * 0.5})`;
        g.fillRect(x + at * w, random() * H, 1 + random() * 2.4, 1 + random() * 3);
    }
    return textureOf(canvas, anisotropy);
}

/** 노면에 붙는 띠들을 모아 메시 하나로 만든다. */
class Strips {
    constructor(line, heightAt, lift) { Object.assign(this, { line, heightAt, lift, position: [], uv: [], color: [], index: [], p: {} }); }

    point(s, lateral, u, v, alpha) {
        const p = this.line.sample(s, lateral, this.p), y = this.heightAt(p.x, p.z, p.y);
        this.position.push(p.x, (y !== null && Math.abs(y - p.y) < 1.5 ? y : p.y) + this.lift, p.z);
        this.uv.push(u, v);
        this.color.push(1, 1, 1, alpha);
        return this.position.length / 3 - 1;
    }

    /** rows: [[s, [[lateral, u], …], v, alpha], …] */
    add(rows) {
        let before = null;
        for (const [s, across, v, alpha] of rows) {
            const now = across.map(([lateral, u]) => this.point(s, lateral, u, v, alpha));
            if (before) for (let k = 0; k < now.length - 1; k++) this.index.push(before[k], before[k + 1], now[k], before[k + 1], now[k + 1], now[k]);
            before = now;
        }
    }

    /** lateral(t), alpha(t): 띠를 따라 0~1 */
    strip(from, length, width, art, { lateral, alpha, repeat = 0, step = 5 }) {
        const n = Math.max(1, Math.ceil(length / step)), cols = Math.max(1, Math.ceil(width / 4)), rows = [];
        for (let i = 0; i <= n; i++) {
            const t = i / n, mid = lateral(t), across = [];
            for (let k = 0; k <= cols; k++) across.push([mid + (k / cols - 0.5) * width, art[0] + (art[1] - art[0]) * k / cols]);
            rows.push([from + t * length, across, repeat ? t * length / repeat : t, alpha(t)]);
        }
        this.add(rows);
    }

    mesh(map, order) {
        const geometry = new THREE.BufferGeometry();
        for (const [name, size] of [['position', 3], ['uv', 2], ['color', 4]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size));
        geometry.setIndex(this.index);
        const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
            map, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
            polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order,
        }));
        mesh.renderOrder = order;
        return mesh;
    }
}

/** heightAt(x, z, y): 그 자리의 노면 높이 또는 null */
export function wearRoad(line, heightAt, { anisotropy, lite }) {
    const random = randomFrom(41), around = () => random() + random() - 1;
    const profile = line.speedProfile({ top: TOP, corner: 0.7, brake: 62 }), n = line.count;
    const slowing = i => Math.max(0, profile[(i + n) % n] - profile[(i + 4) % n]) / 14;

    const rubber = new Strips(line, heightAt, 0.04), rows = [];
    for (let i = 0; i <= n; i++) {
        const k = i % n, { 3: left, 4: right } = line.points[k];
        const across = [-HALF, -3.4, 0, 3.4, HALF].map(l => { const at = Math.max(-left - 2, Math.min(right + 2, l)); return [at, 0.5 + at / (HALF * 2)]; });
        const row = [line.dist[k] + (i === n ? 0.01 : 0), across, line.dist[i] / 40, Math.min(1, 0.42 + slowing(k) * 0.6 + (1 - profile[k] / TOP) * 0.5)];
        // 굽은 곳은 사이를 더 채워 자국이 꺾여 보이지 않게 한다
        if (i) {
            const last = rows[rows.length - 1], long = line.dist[i] - line.dist[i - 1], turn = line.sample(line.dist[i - 1], 0, {}).heading - line.sample(line.dist[k], 0, {}).heading;
            const cuts = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > 0.03 ? Math.ceil(long / 4) : 1, blend = (a, b, t) => a + (b - a) * t;
            for (let c = 1; c < cuts; c++) { const t = c / cuts; rows.push([line.dist[i - 1] + long * t, across.map(([l, u], q) => [blend(last[1][q][0], l, t), blend(last[1][q][1], u, t)]), blend(last[2], row[2], t), blend(last[3], row[3], t)]); }
        }
        rows.push(row);
    }
    rubber.add(rows);

    const marks = new Strips(line, heightAt, 0.05);
    const fade = t => Math.min(1, t * 5, (1 - t) * 3);
    // 제동 구간마다 바퀴가 잠긴 자국
    for (let i = 0; i < n; i++) {
        if (!slowing(i) || slowing(i - 1)) continue;
        let end = i;
        while (end - i < n && slowing(end)) end++;
        const drop = profile[i] - profile[end % n], from = line.dist[i], length = (end - i) * 12;
        if (drop < 22) continue;
        for (let k = Math.round((lite ? 3 : 5) + drop / (lite ? 16 : 9)); k > 0; k--) {
            const long = 14 + random() * 46, start = from + random() * Math.max(10, length * 0.8), lat = around() * 4.5, drift = around() * 1.6;
            const dark = 0.35 + random() * 0.6, wheels = random() < 0.35 ? [random() < 0.5 ? -1 : 1] : [-1, 1];
            for (const wheel of wheels) marks.strip(start, long, 0.62, ART.skid, { lateral: t => lat + wheel * 1.25 + drift * t * t, alpha: t => dark * fade(t), repeat: 14 });
        }
    }
    // 코너에서 라인 바깥으로 튕겨 나가 쌓인 고무 부스러기
    let run = null;
    for (let i = 0; i <= n; i++) {
        const tight = i < n && profile[i] < TOP * 0.82;
        if (tight && run === null) run = i;
        else if (!tight && run !== null) {
            const from = line.dist[run], length = line.dist[i] - from, { 3: left, 4: right } = line.points[Math.floor((run + i) / 2) % n];
            if (length > 40) for (const [side, room] of [[-1, left], [1, right]]) if (room > 6) marks.strip(from, length + 30, 3.4, ART.crumbs, { lateral: () => side * Math.min(room - 0.6, 7.2), alpha: t => 0.75 * fade(t), repeat: 11, step: 9 });
            run = null;
        }
    }
    // 덧댄 아스팔트와 포장 이음매
    for (let s = 60; s < line.length - 60; s += 110 + random() * 260) {
        const { 3: left, 4: right } = line.points[line.indexAt(s)];
        const width = 3 + random() * 5, long = 9 + random() * 34, lat = -left + width / 2 + random() * Math.max(0, left + right - width), dark = 0.55 + random() * 0.45;
        marks.strip(s, long, width, ART.patch, { lateral: () => lat, alpha: () => dark });
        for (const at of [s, s + long]) marks.strip(at - 0.09, 0.18, width, ART.solid, { lateral: () => lat, alpha: () => dark * 0.5 });
        if (random() < 0.45) marks.strip(s + long + 25, 0.13, left + right, ART.solid, { lateral: () => (right - left) / 2, alpha: () => 0.3 });
    }
    const group = new THREE.Group();
    group.add(rubber.mesh(rubberTexture(anisotropy), 1), marks.mesh(marksTexture(anisotropy), 2));
    return group;
}
