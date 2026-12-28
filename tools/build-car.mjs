// AI로 만든 차 모델을 다듬어 게임용 차로 만든다.
//   node --stack-size=4000 tools/build-car.mjs <차 이름> <원본.glb> <출력.bin> [차체 면 수]
// 차 이름은 tools/cars/<이름>.mjs. 그 파일에 shell이 있으면 원본 자리에 -를 적는다. 원본에서는 차체 곡면만 쓰고(한쪽을 매끈하게 다듬어 좌우 대칭으로) 바퀴, 날개, 서스펜션은 새로 만든다.
// 좌표: 앞이 -x, 위가 y, 왼쪽이 +z. 차 길이는 약 1.9
import fs from 'node:fs';
import zlib from 'node:zlib';
import { add, blocked, capHoles, clamp, clip, cross, ease, edgePoints, empty, finish, join, outward, readGlb, relax, sew, simplify, smoothRim, tidy, tree, unit, weld } from './car-kit.mjs';

const [, , name, source, target, faces] = process.argv, DRAFT = Boolean(process.env.DRAFT);
const { front: FRONT, rear: REAR, ground: GROUND, carve, shell, parts: list, wheels, glass = [], warp = [1, 1, 1], side = 1, rounds = 9, open = () => false } = (await import(`./cars/${name}.mjs`)).default;

/** 원본의 차체 곡면을 다듬는다 */
function trace() {
    const raw = readGlb(source);
    raw.p = raw.p.map(([x, y, z]) => [x * warp[0], y * warp[1], z * warp[2] * side]);
    if (side < 0) raw.f = raw.f.map(([a, b, c]) => [a, c, b]);
    let body = carve(clip(raw, p => p[2]));
    { smoothRim(body); const rim = edgePoints(body); relax(body, rounds, (p, i) => p[2] < 1e-5 ? 'flat' : rim.has(i)); }
    { // 반쪽을 뒤집어 붙이고 가운데 이음매의 점을 하나로 합친다
        const n = body.p.length, map = body.p.map((p, i) => p[2] < 1e-5 ? i : -1), other = empty();
        other.p = body.p.map(([x, y, z]) => [x, y, -z]);
        body = tidy({ p: [...body.p, ...other.p], f: [...body.f, ...body.f.map(([a, b, c]) => [a, c, b].map(k => map[k] >= 0 ? k : k + n))], tag: [...body.tag, ...body.tag] });
    }
    capHoles(body, open);
    return body;
}
let body = shell ? sew(join(shell())) : trace(); // shell이 있으면 원본을 쓰지 않고 곡선으로 새로 그린다
console.log('차체', body.f.length);
/** 옆에서 본 (x, y) 자리의 차체 옆면. 막대의 뿌리를 차체 안쪽에 묻는 데 쓴다 */
function depth(x, y, most) {
    let best = 0;
    for (const f of body.f) {
        const [a, b, c] = f.map(k => body.p[k]); if (Math.min(a[0], b[0], c[0]) > x || Math.max(a[0], b[0], c[0]) < x || Math.min(a[1], b[1], c[1]) > y || Math.max(a[1], b[1], c[1]) < y) continue;
        const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]); if (Math.abs(area) < 1e-12) continue;
        const s = ((c[1] - a[1]) * (x - a[0]) - (c[0] - a[0]) * (y - a[1])) / area, t = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / area;
        if (s < 0 || t < 0 || s + t > 1) continue; const z = a[2] + (b[2] - a[2]) * s + (c[2] - a[2]) * t; if (z > best && z < most) best = z;
    }
    return best;
}
function skin(x, y, most = 0.2) { // 위아래로 살이 충분한 높이까지 옮긴다
    for (let k = 0; k < 14; k++, y -= Math.sign(y + 0.05) * 0.005) { const z = depth(x, y, most); if (z > 0.014 && Math.min(depth(x, y + 0.014, most), depth(x, y - 0.01, most)) > z - 0.016) return [x, y, Math.max(0.004, z - 0.011)]; }
    return [x, y, 0.015];
}
const parts = typeof list === 'function' ? list(skin) : list;
body = simplify(body, Number(faces) || 70000);
// 상대 차처럼 멀리서 보는 차는 부품과 바퀴도 줄인다: LITE=부품 면 수,바퀴 면 수
const [fewParts, fewWheel] = (process.env.LITE || '').split(',').map(Number), thin = (m, most) => most ? simplify(weld(m), most) : m;

const moved = (m, w, side) => ({ p: m.p.map(([x, y, z]) => [x + w.x, y + w.y, (z + w.inner) * side]), f: m.f });
const done = { body: finish(body, 0.9), parts: finish(thin(outward(join(parts)), fewParts), 0.75), front: finish(thin(wheels[0], fewWheel), 0.6), rear: finish(thin(wheels[1], fewWheel), 0.6) };
if (glass.length) done.glass = finish(join(glass), 0.6);
const floor = { p: [[-3, GROUND, -3], [3, GROUND, -3], [0, GROUND, 5]], f: [[0, 1, 2]] };
const scene = tree([done.body, done.parts, ...[1, -1].flatMap(s => [moved(done.front, FRONT, s), moved(done.rear, REAR, s)]), floor]);
const COUNT = DRAFT ? 8 : 28, RAYS = Array.from({ length: COUNT }, (_, i) => { const u = (i + 0.5) / COUNT, a = i * 2.399963, r = Math.sqrt(u); return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)]; });
function shade(m) {
    const raw = m.p.map((q, i) => { const n = m.n[i], p = add(q, n, 0.0012), s = unit(cross(Math.abs(n[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], n)), t = cross(n, s); let open = 0; for (const [a, b, c] of RAYS) { const at = blocked(scene, p, unit([0, 1, 2].map(k => s[k] * a + t[k] * b + n[k] * c)), 0.34); open += at ? Math.min(1, at / 0.34) ** 0.8 * 0.75 : 1; } return open / RAYS.length; });
    const sum = [...raw], count = raw.map(() => 1); for (const f of m.f) for (let k = 0; k < 3; k++) { const a = f[k], b = f[(k + 1) % 3]; sum[a] += raw[b]; count[a]++; sum[b] += raw[a]; count[b]++; }
    m.open = sum.map((v, i) => v / count[i]);
}
shade(done.body); shade(done.parts);
if (done.glass) done.glass.open = done.glass.p.map(() => 1);
for (const [m, w] of [[done.front, FRONT], [done.rear, REAR]]) m.open = m.p.map(([x, y, z]) => { const r = Math.hypot(x, y) / w.r; return r > (w.bead || 0.655) + 0.005 ? 1 : 0.45 + 0.55 * ease(...(w.deep || [0.62, 0.86]), z / (w.outer - w.inner)); });

const SCALE = 0.00004, chunks = [], names = Object.keys(done), head = [names.length];
for (const name of names) {
    const m = done[name], n = m.p.length, position = new Int16Array(n * 3 + n % 2), normal = new Int8Array(n * 4), info = new Uint8Array(n * 4), index = new Uint32Array(m.f.flat());
    m.p.forEach((p, i) => { for (let k = 0; k < 3; k++) { position[i * 3 + k] = Math.round(p[k] / SCALE); normal[i * 4 + k] = Math.round(m.n[i][k] * 127); } info[i * 4] = Math.round(clamp(m.open[i]) * 255); info[i * 4 + 1] = m.tag[i]; });
    head.push(n, index.length);
    // 색인은 앞 값과의 차이로 적으면 훨씬 잘 눌린다
    const delta = new Int32Array(index.length); for (let i = 0, last = 0; i < index.length; i++) { delta[i] = index[i] - last; last = index[i]; }
    chunks.push(...[position, normal, info, delta].map(a => Buffer.from(a.buffer)));
    console.log(name, n, m.f.length);
}
// 맨 뒤에 바퀴 자리와 바닥 높이를 적는다
const layout = Buffer.from(JSON.stringify({ ground: GROUND, wheels: { front: FRONT, rear: REAR } }));
const file = zlib.gzipSync(Buffer.concat([Buffer.from(new Uint32Array(head).buffer), ...chunks, layout]), { level: 9 });
fs.writeFileSync(target, file);
console.log('크기', file.length);
