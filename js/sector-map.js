/** 서킷을 세 구간의 색으로 나눠 그린다. 구간의 경계는 기록을 재는 선과 같은 자리다 */
export const SECTOR_COLORS = ['#4ade80', '#4aa8ff', '#facc15'];

/** line: 레이싱 라인, splits: 구간을 가르는 선 두 개 → { box, parts: 구간마다 { path, color, label: [x, z] }, start: [x, z] } */
export function sectorShape(line, splits) {
    const { points } = line, ends = [0, ...splits.map(({ point }) => line.locate(point.x, point.z).index), points.length];
    const xs = points.map(p => p[0]), zs = points.map(p => p[2]), x0 = Math.min(...xs), z0 = Math.min(...zs), w = Math.max(...xs) - x0, h = Math.max(...zs) - z0, size = Math.max(w, h), pad = size * 0.09;
    const middle = [x0 + w / 2, z0 + h / 2];
    const parts = SECTOR_COLORS.map((color, i) => {
        const list = []; for (let k = ends[i]; k < ends[i + 1]; k += 4) list.push(points[k]);
        list.push(points[ends[i + 1] % points.length]);
        // 이름은 구간 한가운데에서 코스 바깥쪽으로 조금 띄운다
        const at = points[(ends[i] + ends[i + 1]) >> 1], far = Math.hypot(at[0] - middle[0], at[2] - middle[1]) || 1;
        return { color, path: 'M' + list.map(p => Math.round(p[0]) + ' ' + Math.round(p[2])).join('L'), label: [at[0] + (at[0] - middle[0]) / far * pad * 0.85, at[2] + (at[2] - middle[1]) / far * pad * 0.85] };
    });
    return { box: [x0 - pad, z0 - pad, w + pad * 2, h + pad * 2], size, parts, start: [points[0][0], points[0][2]] };
}

export function drawSectors(svg, line, splits) {
    const { box, size, parts, start } = sectorShape(line, splits), wide = size / 46;
    svg.setAttribute('viewBox', box.map(Math.round).join(' '));
    svg.innerHTML = parts.map(p => `<path d="${p.path}" stroke="${p.color}" stroke-width="${wide}" fill="none" stroke-linejoin="round" stroke-linecap="round"/>`).join('')
        + `<circle cx="${start[0]}" cy="${start[1]}" r="${wide * 0.95}" fill="#fff" stroke="#0b0d11" stroke-width="${wide * 0.4}"/>`
        + parts.map((p, i) => `<text x="${p.label[0]}" y="${p.label[1]}" fill="${p.color}" font-size="${size / 15}" font-weight="700" text-anchor="middle" dominant-baseline="central">S${i + 1}</text>`).join('');
}
