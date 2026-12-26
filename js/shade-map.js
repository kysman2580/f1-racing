// 위에서 내려다본 그늘 지도를 그린다. 화면과 상관없는 계산만 있어 따로 시험할 수 있다.

/**
 * trees: [{ x, z, height, wide }], area: 지도가 덮을 범위 { x0, x1, z0, z1 }, sun: 해의 방향
 * slabs: 공중에 걸린 다리 [{ a, b: 양 끝 { x, z }, low, high: 아랫면과 윗면의 높이, deep: 폭 }]
 * 돌려주는 data는 255가 양지, 0이 그늘이다
 */
export function drawShade(trees, area, sun, size, slabs = []) {
    const w = area.x1 - area.x0, d = area.z1 - area.z0, unit = Math.max(w, d) / size, W = Math.ceil(w / unit / 4) * 4, H = Math.ceil(d / unit / 4) * 4;
    const data = new Uint8Array(W * H).fill(255), flat = Math.hypot(sun.x, sun.z), dx = -sun.x / flat, dz = -sun.z / flat, stretch = flat / sun.y;
    const blot = (x, z, r) => {
        const cx = (x - area.x0) / unit, cz = (z - area.z0) / unit;
        for (let j = Math.max(0, Math.ceil(cz - r)); j < Math.min(H, cz + r); j++) for (let i = Math.max(0, Math.ceil(cx - r)); i < Math.min(W, cx + r); i++) {
            const q = ((i - cx) ** 2 + (j - cz) ** 2) / (r * r), light = q >= 1 ? 255 : 255 * q * q, at = j * W + i;
            if (light < data[at]) data[at] = light;
        }
    };
    for (const t of trees) {
        const long = t.height * stretch, steps = Math.max(3, Math.ceil(long / (unit * 1.5)));
        for (let k = 0; k <= steps; k++) {
            // 밑동에서 꼭대기로 갈수록 좁아진다
            const f = k / steps;
            blot(t.x + dx * long * f, t.z + dz * long * f, Math.max(unit, t.wide * 0.46 * (1 - f * 0.72)) / unit);
        }
    }
    for (const { a, b, low, high, deep } of slabs) {
        const wide = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / unit), tall = Math.ceil((high - low) * stretch / unit) + 1;
        for (let i = 0; i <= wide; i++) for (let j = 0; j <= tall; j++) {
            const f = i / wide, long = (low + (high - low) * j / tall) * stretch;
            blot(a.x + (b.x - a.x) * f + dx * long, a.z + (b.z - a.z) * f + dz * long, Math.max(1.6, deep * 0.6 / unit));
        }
    }
    return { data, W, H, unit };
}
