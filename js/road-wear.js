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
const ART = { skid: [0.02, 0.23], tar: [0.3, 0.42], joint: [0.48, 0.6], crumbs: [0.66, 0.98] };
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
    // 틈을 메운 타르: 굵기가 들쭉날쭉하고 군데군데 닳아 끊긴다. joint는 기계로 반듯하게 이은 가는 이음매
    for (const [art, thick, worn, sway] of [[ART.tar, 0.5, 70, 0.07], [ART.joint, 0.11, 420, 0]]) {
        [x, w] = box(art);
        const phase = random() * 6;
        for (let y = 0; y < H; y++) {
            const turn = y / H * Math.PI * 2, half = w * thick / 2 * (1 + 0.22 * Math.sin(turn * 5 + phase) + 0.16 * Math.sin(turn * 13) + (random() - 0.5) * 0.3);
            const mid = x + w / 2 + w * sway * Math.sin(turn * 3 + phase);
            g.fillStyle = `rgba(0,0,0,${0.72 + random() * 0.2})`;
            g.fillRect(mid - half, y, half * 2, 1);
        }
        for (let i = 0; i < worn; i++) g.clearRect(x + random() * w, random() * H, 1 + random() * 3, 1 + random() * 5);
    }
    [x, w] = box(ART.crumbs);
    for (let i = 0; i < 1500; i++) {
        const at = (random() + random() + random()) / 3;
        g.fillStyle = `rgba(0,0,0,${0.25 + random() * 0.5})`;
        g.fillRect(x + at * w, random() * H, 1 + random() * 2.4, 1 + random() * 3);
    }
    return textureOf(canvas, anisotropy);
}

/** 새로 깐 아스팔트의 알갱이. 사방으로 이어지는 TILE 크기의 그림이라 가까이에서도 뭉개지지 않는다 */
const TILE = 7;
function pavingTexture(anisotropy, size) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const g = canvas.getContext('2d'), random = randomFrom(17), image = g.createImageData(size, size), { data } = image, unit = size / 512;
    for (let k = 3; k < data.length; k += 4) data[k] = 255 * (0.2 + random() * 0.16);
    const dot = (x, y, r, alpha) => {
        for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) if (dx * dx + dy * dy <= r * r + 0.5) data[(((y + dy + size) % size) * size + (x + dx + size) % size) * 4 + 3] = 255 * alpha;
    };
    for (let i = 0; i < 9000 * unit * unit; i++) dot(Math.floor(random() * size), Math.floor(random() * size), random() < 0.3 * unit ? 2 : 1, random() < 0.42 ? random() * 0.12 : 0.36 + random() * 0.3);
    g.putImageData(image, 0, 0);
    const map = textureOf(canvas, anisotropy);
    map.wrapS = THREE.RepeatWrapping;
    return map;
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

    /** 길 위의 점 [s, lateral, alpha]을 차례로 잇는 가는 띠. 가로지르거나 비스듬해도 된다 */
    ribbon(path, width, art, repeat, v = 0) {
        const rows = path.map(([s, lateral, alpha], i) => {
            const a = path[Math.max(0, i - 1)], b = path[Math.min(path.length - 1, i + 1)], long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
            const ds = -(b[1] - a[1]) / long * width / 2, dl = (b[0] - a[0]) / long * width / 2;
            if (i) v += Math.hypot(s - path[i - 1][0], lateral - path[i - 1][1]) / repeat;
            return [this.point(s - ds, lateral - dl, art[0], v, alpha), this.point(s + ds, lateral + dl, art[1], v, alpha)];
        });
        for (let i = 1; i < rows.length; i++) { const [a, b] = rows[i - 1], [c, d] = rows[i]; this.index.push(a, b, c, b, d, c); }
    }

    /** near: 노면과 겹쳐 깜빡이지 않게 앞으로 당겨 그리는 정도 */
    mesh(map, order, near = order) {
        const geometry = new THREE.BufferGeometry();
        for (const [name, size] of [['position', 3], ['uv', 2], ['color', 4]]) geometry.setAttribute(name, new THREE.Float32BufferAttribute(this[name], size));
        geometry.setIndex(this.index);
        const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({
            map, vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide,
            polygonOffset: true, polygonOffsetFactor: -near, polygonOffsetUnits: -near,
        }));
        mesh.renderOrder = order;
        return mesh;
    }
}

/** 노면의 왼쪽 끝(0)에서 오른쪽 끝(1)까지의 옆 위치. 끝이 뚝뚝 바뀌는 곳은 고르게 펴서 이음매가 꺾이지 않게 한다 */
export function acrossRoad(line) {
    const n = line.count, SPAN = 9, smooth = side => line.points.map((_, i) => { let sum = 0; for (let k = -SPAN; k <= SPAN; k++) sum += line.points[(i + k + n) % n][side]; return sum / (SPAN * 2 + 1); });
    const lefts = smooth(3), rights = smooth(4);
    return (s, f) => {
        s = line.wrap(s);
        const i = line.indexAt(s), j = (i + 1) % n, t = (s - line.dist[i]) / (line.dist[i + 1] - line.dist[i]);
        const left = lefts[i] + (lefts[j] - lefts[i]) * t, right = rights[i] + (rights[j] - rights[i]) * t;
        return f * (left + right) - left;
    };
}

/** 고쳐 깐 자리 하나: s부터 long만큼, 노면 너비의 f0~f1. skew: 끝이 비스듬한 정도 */
export function repairs(length, random) {
    const jobs = [];
    for (let s = 70; s < length - 330; s += 60 + random() * 190) {
        const kind = random(), skew = (random() - 0.5) * 2.4;
        if (kind < 0.24) { jobs.push({ s, long: 90 + random() * 170, f0: 0, f1: 1, tone: 0.6 + random() * 0.4, skew }); s += 200; } // 길 전체를 새로 깐 구간
        else if (kind < 0.7) { const f = random() < 0.5 ? 0 : 1 / 3, two = random() < 0.4; jobs.push({ s, long: 50 + random() * 120, f0: f, f1: f + (two ? 2 : 1) / 3, tone: 0.55 + random() * 0.45, skew: skew * 0.5 }); s += 80; } // 포장 폭 하나나 둘
        else { const f = 0.08 + random() * 0.66; jobs.push({ s, long: 7 + random() * 15, f0: f, f1: f + 0.1 + random() * 0.12, tone: 0.3 + random() * 0.25, skew: 0 }); } // 작은 보수
    }
    return jobs;
}

/** 새로 깐 아스팔트, 포장 폭 사이의 이음매, 타르로 메운 금 */
function pave(line, paving, marks, { random, lite }) {
    const across = acrossRoad(line), wear = (a, b) => a + random() * (b - a);
    for (const { s, long, f0, f1, tone, skew } of repairs(line.length, random)) {
        const rows = [], n = Math.ceil(long / (lite ? 14 : 8)), wide = f1 - f0, cols = Math.max(2, Math.round(wide * (lite ? 4 : 8)));
        const end = (f, t) => s + long * t + skew * (f - f0) / wide;
        for (let i = 0; i <= n; i++) for (let c = 0; c <= cols; c++) {
            const f = f0 + wide * c / cols, at = end(f, i / n), lat = across(at, f);
            rows.push(paving.point(at, lat, lat / TILE, at / TILE, tone * wear(0.68, 1)));
            if (i && c) { const here = rows.length - 1, back = here - cols - 1, [p, q, u, v] = [rows[back - 1], rows[back], rows[here - 1], rows[here]]; paving.index.push(p, q, u, q, v, u); }
        }
        const seam = Math.min(0.5, tone * 0.6);
        for (const t of [0, 1]) marks.ribbon(Array.from({ length: cols + 1 }, (_, c) => { const f = f0 + wide * c / cols, at = end(f, t); return [at, across(at, f), seam * wear(0.6, 1)]; }), 0.36, ART.tar, 9, random());
        for (const f of [f0, f1]) if (f > 0.02 && f < 0.98) marks.ribbon(Array.from({ length: n + 1 }, (_, i) => { const at = end(f, i / n); return [at, across(at, f), seam * wear(0.45, 0.95)]; }), 0.7, ART.joint, 9, random());
    }
    // 포장 폭 사이의 이음매는 한 바퀴 내내 이어지고, 군데군데 옅어진다
    for (const f of [1 / 3, 2 / 3]) { // 진하거나 구불거리면 길 전체가 금 간 것처럼 보인다
        const path = [], step = lite ? 18 : 10, n = Math.ceil(line.length / step);
        let tone = 0.2;
        for (let i = 0; i <= n; i++) { tone = Math.max(0.04, Math.min(0.4, tone + (random() - 0.5) * 0.14)); const s = Math.min(line.length - 0.01, i * step); path.push([s, across(s, f), tone]); }
        marks.ribbon(path, 0.5, ART.joint, 12);
    }
    // 금을 따라 구불구불 메운 타르. 몇 줄씩 모여 있다
    for (let s = 150; s < line.length - 150; s += 130 + random() * (lite ? 520 : 330)) {
        for (let k = 1 + Math.floor(random() * 2.6); k > 0; k--) {
            const path = [], cross = random() < 0.3, dark = wear(0.25, 0.5), step = 1.5, n = Math.round(cross ? wear(5, 12) : wear(8, 24));
            let at = s + random() * 60, f = wear(0.08, 0.92), lat = across(at, f), turn = cross ? (random() < 0.5 ? -1.4 : 1.4) : (random() - 0.5) * 0.5;
            const home = turn;
            for (let i = 0; i <= n; i++) {
                if (lat < across(at, 0.03) || lat > across(at, 0.97)) break;
                path.push([at, lat, dark * Math.min(1, i / 3, (n - i) / 3)]);
                turn += (random() - 0.5) * 0.42 + (home - turn) * 0.2;
                at += Math.cos(turn) * step; lat += Math.sin(turn) * step;
            }
            if (path.length > 2) marks.ribbon(path, 0.2, ART.tar, 6, random());
        }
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
    const paving = new Strips(line, heightAt, 0.05);
    pave(line, paving, marks, { random, lite });
    const group = new THREE.Group();
    group.add(paving.mesh(pavingTexture(anisotropy, lite ? 256 : 512), 1, 2), rubber.mesh(rubberTexture(anisotropy), 1), marks.mesh(marksTexture(anisotropy), 2));
    return group;
}
