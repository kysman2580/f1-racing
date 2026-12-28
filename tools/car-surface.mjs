// 완성된 차 모형(assets/Cars/opt)을 옆이나 위에서 똑바로 내려다본 자리마다, 맨 앞에 보이는 것이 무엇인지 잰다.
// 글자와 번호가 차체 밖으로 나가거나 판의 턱에 걸리지 않는지 볼 때 쓴다 (test/livery.test.js)
import fs from 'node:fs';
import zlib from 'node:zlib';

const SCALE = 0.00004;
/** 모형의 덩어리들. 순서: 차체, 부품, 앞바퀴, 뒷바퀴, (유리) */
export function readCar(file) {
    const raw = zlib.gunzipSync(fs.readFileSync(file)), buffer = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length), count = new Uint32Array(buffer, 0, 1)[0], sizes = new Uint32Array(buffer, 4, count * 2);
    let at = 4 + count * 8;
    const take = (Type, n) => { const a = new Type(buffer, at, n); at += a.byteLength; return a; };
    const meshes = Array.from({ length: count }, (_, i) => {
        const n = sizes[i * 2], position = Float32Array.from(take(Int16Array, n * 3 + n % 2), v => v * SCALE), normal = take(Int8Array, n * 4), info = take(Uint8Array, n * 4), index = take(Int32Array, sizes[i * 2 + 1]);
        for (let k = 1; k < index.length; k++) index[k] += index[k - 1];
        return { position, normal, info, index };
    });
    const { ground, wheels } = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, at)));
    return { meshes, ground, wheels };
}

/**
 * 차를 옆(+z)이나 위(+y)에서 본 그림. at(x, 가로지르는 자리)는 맨 앞 면의 { far 보는 쪽으로 얼마나 가까운지, paint 도장한 차체인지, way 법선 }, 아무것도 없으면 null.
 * 가로는 x, 세로는 옆에서 보면 y, 위에서 보면 z. cell: 한 칸의 크기
 */
export function lookFrom(view, { meshes }, cell = 0.002) {
    const [down, near] = view === 'side' ? [1, 2] : [2, 1], W = Math.ceil(2.2 / cell), H = Math.ceil(0.9 / cell), left = -1.1, low = -0.45;
    const depth = new Float32Array(W * H).fill(-Infinity), paint = new Uint8Array(W * H), ways = new Float32Array(W * H * 3);
    meshes.slice(0, 2).forEach(({ position, normal, info, index }, part) => {
        for (let i = 0; i < index.length; i += 3) {
            const v = [index[i], index[i + 1], index[i + 2]], [ax, bx, cx] = v.map(k => (position[k * 3] - left) / cell), [ay, by, cy] = v.map(k => (position[k * 3 + down] - low) / cell), [az, bz, cz] = v.map(k => position[k * 3 + near]);
            const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(area) < 1e-9) continue;
            for (let y = Math.max(0, Math.ceil(Math.min(ay, by, cy))); y <= Math.min(H - 1, Math.max(ay, by, cy)); y++) for (let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx))); x <= Math.min(W - 1, Math.max(ax, bx, cx)); x++) {
                const s = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / area, t = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / area; if (s < -1e-6 || t < -1e-6 || s + t > 1 + 1e-6) continue;
                const far = az + (bz - az) * s + (cz - az) * t, o = y * W + x; if (far <= depth[o]) continue;
                depth[o] = far; paint[o] = part === 0 && info[v[0] * 4 + 1] === 0 ? 1 : 0;
                for (let k = 0; k < 3; k++) ways[o * 3 + k] = (normal[v[0] * 4 + k] * (1 - s - t) + normal[v[1] * 4 + k] * s + normal[v[2] * 4 + k] * t) / 127;
            }
        }
    });
    return { cell, at(x, across) {
        const o = Math.round((across - low) / cell) * W + Math.round((x - left) / cell);
        return depth[o] > -Infinity ? { far: depth[o], paint: paint[o] === 1, way: [...ways.subarray(o * 3, o * 3 + 3)] } : null;
    } };
}
