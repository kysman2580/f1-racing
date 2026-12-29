import { findCorners, nextCorner } from './corners.js';

const COLORS = ['#3ee08f', '#ffc21a', '#ff4a3d'], BEHIND = 160; // 가속, 곧 감속, 지금 브레이크. 노면의 주행 라인과 같은 뜻이다
const ARROWS = {
    bend: 'M8 21V14C8 10 11 8 17 5M11.5 4L17.5 4.8L15 10.4',
    turn: 'M7 21V12Q7 8 11 8H19M14.5 3.5L19 8L14.5 12.5',
    hairpin: 'M5 21V9.5A6 6 0 0 1 17 9.5V18M12.5 13.5L17 18L21.5 13.5',
};
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** 달리는 쪽이 늘 위를 향하는 앞길 지도와, 다음 코너의 방향과 거리 */
export class RoadMap {
    /** sign: 다음 코너를 적는 곳 { path가 든 svg와 b }. metres: 거리 단위 하나의 길이(m) */
    constructor(canvas, sign, line, pits, metres) {
        Object.assign(this, { canvas, sign, line, pits, metres });
        this.ctx = canvas.getContext('2d'); this.corners = findCorners(line); this.range = 460; this.pose = {}; this.said = '';
    }

    /** me: { x, z, heading, s, speed(거리/초) }, profile: 자리마다 알맞은 속도, dots: 다른 차 [{ x, z, color }] */
    draw({ me, profile, dots }) {
        const { ctx, canvas: { width: w, height: h }, line, pose } = this, unit = w / 300;
        this.range += (clamp(me.speed * 2.7, 400, 640) - this.range) * 0.05; // 빠를수록 멀리 본다
        const { heading } = line.sample(me.s + 14, 0, pose), sin = Math.sin(heading), cos = Math.cos(heading), scale = h * 0.76 / this.range, cx = w / 2, cy = h * 0.8;
        const px = (x, z) => cx + ((z - me.z) * sin - (x - me.x) * cos) * scale, py = (x, z) => cy - ((x - me.x) * sin + (z - me.z) * cos) * scale;
        ctx.clearRect(0, 0, w, h); ctx.lineJoin = ctx.lineCap = 'round';
        const from = line.indexAt(line.wrap(me.s - BEHIND)), road = [];
        for (let k = 0, far = -BEHIND; far < this.range * 1.5 && k < line.count; k++) {
            const i = (from + k) % line.count, p = line.points[i];
            road.push([px(p[0], p[2]), py(p[0], p[2]), far < 0 ? -1 : this.demand(me.speed, profile[i])]); far += line.dist[i + 1] - line.dist[i];
        }
        const trace = (list, color, wide) => { ctx.strokeStyle = color; ctx.lineWidth = wide * unit; ctx.beginPath(); for (const p of list) ctx.lineTo(p[0], p[1]); ctx.stroke(); };
        if (this.pits) { const path = this.pits.path.map(p => [px(p[0], p[2]), py(p[0], p[2])]); trace(path, 'rgba(6, 8, 11, 0.85)', 13); trace(path, '#4aa8ff', 7); }
        trace(road, 'rgba(6, 8, 11, 0.9)', 25); trace(road, '#8d95a1', 17);
        for (let a = 0; a < road.length;) { // 같은 색끼리 이어 그린다
            let b = a; while (b + 1 < road.length && road[b + 1][2] === road[a][2]) b++;
            if (road[a][2] >= 0) trace(road.slice(a, b + 2), COLORS[road[a][2]], 11);
            a = b + 1;
        }
        const [first, second] = line.points, x = px(first[0], first[2]), y = py(first[0], first[2]), dx = px(second[0], second[2]) - x, dy = py(second[0], second[2]) - y, len = Math.hypot(dx, dy) || 1, out = 13 * unit; // 결승선
        trace([[x - dy / len * out, y + dx / len * out], [x + dy / len * out, y - dx / len * out]], '#fff', 5);
        for (const d of dots) { ctx.fillStyle = d.color; ctx.strokeStyle = '#06080b'; ctx.lineWidth = 3 * unit; ctx.beginPath(); ctx.arc(px(d.x, d.z), py(d.x, d.z), 9 * unit, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(heading - me.heading); ctx.scale(unit, unit);
        ctx.fillStyle = '#fff'; ctx.strokeStyle = '#06080b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(14, 15); ctx.lineTo(0, 8); ctx.lineTo(-14, 15); ctx.closePath(); ctx.stroke(); ctx.fill(); ctx.restore();
    }

    /** 지금 속도로 그 자리에 가면: 0 그대로, 1 조금 줄여야, 2 브레이크 */
    demand(speed, target) { return speed - target > 11 ? 2 : speed - target > 0 ? 1 : 0; }

    /** 다음 코너를 적는다. 노랑은 줄여야 하는 코너, 빨강은 지금 브레이크를 밟을 때다. 글자가 바뀔 때만 화면을 건드린다 */
    tell({ s, speed }, profile) {
        const next = nextCorner(this.line, this.corners, s); if (!next) return;
        const { corner, far } = next, angle = Math.abs(corner.turn), kind = angle > 2.3 ? 'hairpin' : angle > 0.95 ? 'turn' : 'bend', left = corner.turn < 0;
        let slowest = Infinity; for (let at = corner.start; at <= corner.end; at += 20) slowest = Math.min(slowest, profile[this.line.indexAt(this.line.wrap(at))]);
        const m = far * this.metres, text = m < 5 ? '' : (m < 100 ? Math.round(m / 10) * 10 : Math.round(m / 50) * 50) + 'm', soon = profile[this.line.indexAt(this.line.wrap(s + speed * 0.3))], need = this.demand(speed, soon) === 2 ? 2 : Math.min(1, this.demand(speed, slowest)), said = kind + left + text + need;
        if (said === this.said) return;
        this.said = said;
        const { sign } = this; sign.querySelector('path').setAttribute('d', ARROWS[kind]); sign.classList.toggle('left', left); sign.dataset.need = need; sign.querySelector('b').textContent = text;
    }
}
