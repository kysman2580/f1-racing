/** 서킷 전체와 차량 위치를 보여주는 미니맵 */
export class Minimap {
    /** pits: 피트 길 { path, boxes }. 없으면 그리지 않는다 */
    constructor(canvas, line, pits) {
        this.canvas = canvas;
        this.ctx = canvas.getContext('2d');
        const xs = line.points.map(p => p[0]), zs = line.points.map(p => p[2]);
        const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
        const pad = 14;
        const scale = Math.min((canvas.width - pad * 2) / (x1 - x0), (canvas.height - pad * 2) / (z1 - z0));
        this.px = x => canvas.width / 2 + (x - (x0 + x1) / 2) * scale;
        this.pz = z => canvas.height / 2 + (z - (z0 + z1) / 2) * scale;

        this.base = document.createElement('canvas');
        this.base.width = canvas.width;
        this.base.height = canvas.height;
        const g = this.base.getContext('2d');
        g.lineJoin = 'round';
        for (const [color, width] of [['rgba(0,0,0,0.6)', 9], ['rgba(255,255,255,0.85)', 4]]) {
            g.strokeStyle = color;
            g.lineWidth = width;
            g.beginPath();
            line.points.forEach(p => g.lineTo(this.px(p[0]), this.pz(p[2])));
            g.closePath();
            g.stroke();
        }
        if (pits) {
            // 피트 길과 P 표시. 표시는 코스 반대쪽으로 조금 떨어뜨린다
            g.strokeStyle = '#4aa8ff'; g.lineWidth = 4; g.beginPath(); pits.path.forEach(p => g.lineTo(this.px(p[0]), this.pz(p[2]))); g.stroke();
            const x = pits.boxes[pits.boxes.length >> 1], [bx, , bz] = pits.path.reduce((a, b) => Math.abs(b[0] - x) < Math.abs(a[0] - x) ? b : a), at = line.locate(bx, bz), road = line.sample(at.s, 0, {}), far = Math.hypot(bx - road.x, bz - road.z) || 1;
            const cx = Math.max(16, Math.min(canvas.width - 16, this.px(bx) + (bx - road.x) / far * 24)), cz = Math.max(16, Math.min(canvas.height - 16, this.pz(bz) + (bz - road.z) / far * 24));
            g.fillStyle = '#0b4fae'; g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.beginPath(); g.arc(cx, cz, 14, 0, Math.PI * 2); g.fill(); g.stroke();
            g.fillStyle = '#fff'; g.font = '900 20px "Titillium Web", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('P', cx, cz + 1);
        }
        g.fillStyle = '#ff5252';
        g.fillRect(this.px(line.points[0][0]) - 2, this.pz(line.points[0][2]) - 7, 4, 14);
    }

    draw(dots) {
        this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
        this.ctx.drawImage(this.base, 0, 0);
        for (const d of dots) {
            this.ctx.fillStyle = d.color;
            this.ctx.strokeStyle = '#000';
            this.ctx.lineWidth = 2;
            this.ctx.beginPath();
            this.ctx.arc(this.px(d.x), this.pz(d.z), d.size, 0, Math.PI * 2);
            this.ctx.fill();
            this.ctx.stroke();
        }
    }
}
