import * as THREE from 'three';

// 스파 옛 피트 건물의 앞면. 원본은 건물 전체를 512×256 한 장으로 때워 창틀과 벽이 뭉개진다. 같은 배치(좌표는 원본의 픽셀)로 다시 그린다.
// 유리는 원본처럼 비치는 정도 0.33. 그 값으로 유리를 알아보고 하늘을 비춘다(js/track-look.js의 glass).
const FRAME = '#3b4047', FRAME_LIGHT = '#5b626b', FRAME_DARK = '#2b2f35', RED = '#701a1c', RED_LIGHT = '#963234', RED_DARK = '#450d10', PLASTER = '#a9a8a2', SHADED = '#85857f', PANEL = '#4a4f56';

/** w×h: 원본의 크기, k: 몇 배로 또렷하게 그리는가 */
export function picture(w, h, k, anisotropy, draw) {
    const canvas = document.createElement('canvas'); canvas.width = w * k; canvas.height = h * k;
    const g = canvas.getContext('2d'); let seed = 97;
    g.scale(k, k); draw(g, () => (seed = (seed * 16807) % 2147483647) / 2147483647);
    const map = new THREE.CanvasTexture(canvas); map.flipY = false; map.encoding = THREE.sRGBEncoding; map.wrapS = map.wrapT = THREE.RepeatWrapping; map.anisotropy = anisotropy;
    return map;
}
const box = (g, x, y, w, h, colour) => { g.fillStyle = colour; g.fillRect(x, y, w, h); };
/** 모서리에 빛과 그늘이 앉은 판 */
const raised = (g, x, y, w, h, [base, light, dark], edge = 0.6) => { box(g, x, y, w, h, base); box(g, x, y, w, edge, light); box(g, x, y, edge, h, light); box(g, x, y + h - edge, w, edge, dark); box(g, x + w - edge, y, edge, h, dark); };
const METAL = [FRAME, FRAME_LIGHT, FRAME_DARK], CRIMSON = [RED, RED_LIGHT, RED_DARK];
/** 미장한 벽: 옅은 얼룩과 아래로 흐른 물 자국 */
function plaster(g, random, x, y, w, h, colour = PLASTER) {
    box(g, x, y, w, h, colour); g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
    for (let i = 0; i < w * h / 90; i++) { g.fillStyle = random() < 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(30,28,24,0.035)'; g.beginPath(); g.ellipse(x + random() * w, y + random() * h, 3 + random() * 12, 2 + random() * 8, 0, 0, 7); g.fill(); }
    for (let i = 0; i < w / 7; i++) { const s = g.createLinearGradient(0, y, 0, y + h * (0.3 + random() * 0.6)); s.addColorStop(0, `rgba(48,44,38,${0.05 + random() * 0.12})`); s.addColorStop(1, 'rgba(48,44,38,0)'); g.fillStyle = s; g.fillRect(x + random() * w, y, 0.4 + random() * 1.6, h); }
    g.restore();
}
/** 창 한 장. blind: 위에서 내려온 블라인드가 가린 정도 */
function pane(g, x, y, w, h, blind = 0) {
    g.clearRect(x, y, w, h); box(g, x, y, w, h, 'rgba(18,22,26,0.33)');
    if (!blind) return;
    const drop = h * blind; box(g, x, y, w, drop, '#8b8d8c');
    for (let q = 0; q < drop; q += 1.6) { box(g, x, y + q, w, 0.45, '#6d706f'); box(g, x, y + q + 0.45, w, 0.35, '#a2a4a2'); }
    box(g, x, y + drop - 0.7, w, 0.7, '#55585a');
}
/** 창 밑의 금속 판: 가로 골 */
function louvre(g, x, y, w, h) { box(g, x, y, w, h, PANEL); for (let q = 0; q < h; q += 2.4) { box(g, x, y + q, w, 0.5, '#5f656d'); box(g, x, y + q + 1.7, w, 0.7, '#363a40'); } }

/** 창과 문 (512×256) */
const glazing = (k, anisotropy) => picture(512, 256, k, anisotropy, (g, random) => {
    // 왼쪽 위의 색 견본(뼈대와 판이 한 칸의 색만 골라 쓴다)과 천장 등, 골판
    ['#b2adad', '#8f8a89', '#5a5958', '#393634', '#31312e'].forEach((colour, i) => box(g, i * 15.6, 0, 15.7, 13.6, colour));
    box(g, 0, 13.6, 78, 13, '#454749'); raised(g, 4, 15.5, 66, 8.5, ['#c6c7c6', '#dcdddc', '#8a8580']);
    box(g, 0, 26.5, 78, 20, '#393c3c'); for (let x = 1; x < 75; x += 3) { box(g, x, 28, 1.7, 17, '#7f8180'); box(g, x, 28, 0.5, 17, '#a2a4a3'); }
    // 창 밑 판
    raised(g, 0, 46, 98, 46, METAL); for (const x of [7, 37, 69]) louvre(g, x, 51, x === 69 ? 22 : 26, 35);
    // 비스듬한 창 세 칸
    box(g, 77, 0, 169, 92, FRAME); raised(g, 92, 0, 146, 92, METAL);
    [[101, 38], [147, 33], [188, 39]].forEach(([x, w], i) => { pane(g, x, 6, w, 62, [0, 0.3, 0][i]); louvre(g, x, 74, w, 12); box(g, x - 0.7, 68, w + 1.4, 0.8, FRAME_LIGHT); });
    // 민벽과 붉은 기둥
    plaster(g, random, 0, 92, 93, 164, SHADED); for (const y of [146, 200]) { box(g, 0, y, 93, 0.6, 'rgba(40,38,34,0.5)'); box(g, 0, y + 0.6, 93, 0.4, 'rgba(255,255,255,0.25)'); }
    // 붉은 틀의 큰 창
    plaster(g, random, 104, 92, 138, 18, SHADED); plaster(g, random, 104, 240, 138, 16, SHADED); raised(g, 104, 110, 138, 130, CRIMSON); pane(g, 109, 119, 66, 111, 0.22); pane(g, 179, 119, 63, 111); box(g, 104, 240, 138, 1.2, 'rgba(20,16,14,0.5)');
    raised(g, 93, 92, 11.5, 164, CRIMSON); for (let y = 98; y < 256; y += 13) for (const x of [95, 101.5]) box(g, x, y, 0.9, 0.9, RED_DARK);
    // 박공 창
    box(g, 242, 0, 136, 256, FRAME);
    const wedge = (points, blind) => { g.save(); g.beginPath(); points.forEach(p => g.lineTo(...p)); g.closePath(); g.clip(); pane(g, 242, 0, 136, 96, blind); g.restore(); };
    wedge([[246, 4], [302, 4], [247, 80]]); wedge([[309, 8], [331, 39], [288, 39]]); wedge([[286, 43], [331, 43], [331, 87], [286, 87]]); wedge([[283, 50], [283, 88], [253, 88]]); wedge([[335, 50], [335, 88], [365, 88]]);
    g.strokeStyle = FRAME_LIGHT; g.lineWidth = 0.6; g.beginPath(); g.moveTo(244, 90); g.lineTo(307, 2); g.lineTo(374, 90); g.stroke();
    [[249, 35], [293, 35], [336, 35]].forEach(([x, w], i) => { raised(g, x - 3, 93, w + 6, 90, METAL); pane(g, x, 98, w, 83, [0.34, 0, 0.2][i]); });
    for (const [x, w] of [[246, 41], [290, 40], [333, 42]]) { pane(g, x, 186, w, 38); louvre(g, x, 229, w, 22); }
    for (const y of [184, 226]) box(g, 242, y, 136, 0.6, FRAME_LIGHT);
    // 붉은 박공과 문
    raised(g, 378, 0, 134, 29, CRIMSON); pane(g, 381, 4, 57, 21); pane(g, 451, 4, 57, 21);
    g.clearRect(378, 29, 134, 81); box(g, 378, 29, 134, 81, 'rgba(18,22,26,0.33)');
    const gable = (inset, colour) => { g.fillStyle = colour; g.beginPath(); g.moveTo(445, 27 + inset); g.lineTo(512, 110 - (inset ? 2 : 0)); g.lineTo(512, 116); g.lineTo(378, 116); g.lineTo(378, 110 - (inset ? 2 : 0)); g.fill(); };
    gable(0, RED); g.save(); g.beginPath(); g.moveTo(445, 40); g.lineTo(500, 109); g.lineTo(389, 109); g.clip(); plaster(g, random, 378, 30, 134, 82, '#9b9a95'); g.restore(); box(g, 378, 110, 134, 6, RED); box(g, 378, 110, 134, 0.6, RED_LIGHT);
    plaster(g, random, 378, 116, 134, 140, SHADED); box(g, 378, 116, 134, 2, 'rgba(20,18,16,0.4)');
    raised(g, 405, 120, 80, 136, METAL); for (let x = 409; x < 481; x += 4) { box(g, x, 125, 2.6, 131, '#6a7078'); box(g, x + 2.6, 125, 1.4, 131, '#33373d'); }
});

/** 처마, 기둥 사이의 벽, 판, 바닥 띠 (256×256) */
const cladding = (k, anisotropy) => picture(256, 256, k, anisotropy, (g, random) => {
    raised(g, -2, 0, 260, 16, CRIMSON); box(g, 0, 8, 256, 4, RED_LIGHT); box(g, 0, 16, 256, 14, RED_DARK);
    box(g, 0, 30, 256, 28, '#7d8184'); box(g, 0, 30, 256, 1.4, '#b9bcbd'); box(g, 0, 42.5, 256, 1.4, '#a5a9aa'); box(g, 0, 45, 256, 13, FRAME_DARK); for (let x = 0; x < 256; x += 4) box(g, x, 46, 1.6, 11, '#454a50'); box(g, 0, 58, 256, 3, '#5a5e62');
    raised(g, -2, 61, 260, 15, CRIMSON); for (let x = 5; x < 256; x += 32) { box(g, x, 66, 24, 5, RED_DARK); }
    plaster(g, random, 0, 76, 256, 49); const eave = g.createLinearGradient(0, 76, 0, 98); eave.addColorStop(0, 'rgba(20,18,16,0.55)'); eave.addColorStop(1, 'rgba(20,18,16,0)'); g.fillStyle = eave; g.fillRect(0, 76, 256, 22);
    for (const x of [-1.5, 62.5, 126.5, 190.5, 254.5]) raised(g, x, 76, 4.5, 49, CRIMSON, 0.5);
    // 콘크리트 판: 얕은 테와 볼트 자리
    plaster(g, random, 0, 125, 140, 42, '#b3b2ac'); for (const x of [3, 71]) { g.strokeStyle = 'rgba(50,48,44,0.55)'; g.lineWidth = 0.7; g.strokeRect(x, 129, 63, 33); g.strokeStyle = 'rgba(255,255,255,0.4)'; g.strokeRect(x + 0.8, 129.8, 63, 33); for (const [a, b] of [[5, 5], [58, 5], [5, 28], [58, 28]]) { g.fillStyle = '#6f6e69'; g.beginPath(); g.arc(x + a, 129 + b, 1, 0, 7); g.fill(); } }
    // 환기 창
    raised(g, 140, 125, 116, 42, ['#9a9d9f', '#c5c8c9', '#66696b']); for (const x of [144, 172, 200, 228]) { box(g, x, 128, 25, 37, FRAME_DARK); for (let y = 129.5; y < 164; y += 3) { box(g, x + 1, y, 23, 1.6, '#6b7178'); box(g, x + 1, y, 23, 0.4, '#8f959b'); } }
    // 세로 골을 낸 콘크리트
    plaster(g, random, 0, 167, 256, 89, '#96958f'); for (let x = 0; x < 256; x += 4) { box(g, x, 169, 1.3, 87, 'rgba(38,36,32,0.42)'); box(g, x + 1.3, 169, 0.6, 87, 'rgba(255,255,255,0.2)'); } box(g, 0, 167, 256, 2, '#c0bfb9');
});

/** 옆벽과 칸막이: 거푸집 판으로 떠낸 콘크리트 (256×128) */
const cast = (k, anisotropy) => picture(256, 128, k, anisotropy, (g, random) => {
    plaster(g, random, 0, 0, 256, 128, '#a3a29c');
    for (let y = 0; y < 128; y += 64) for (let x = 0; x < 256; x += 64) { g.fillStyle = random() < 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(20,18,14,0.05)'; g.fillRect(x, y, 64, 64); box(g, x, y, 64, 0.7, 'rgba(40,38,34,0.55)'); box(g, x, y, 0.7, 64, 'rgba(40,38,34,0.55)'); box(g, x, y + 0.7, 64, 0.5, 'rgba(255,255,255,0.22)'); for (const [a, b] of [[14, 16], [50, 16], [14, 48], [50, 48]]) { g.fillStyle = 'rgba(44,42,38,0.7)'; g.beginPath(); g.arc(x + a, y + b, 1.1, 0, 7); g.fill(); } }
});

/** 재질 이름에 맞는 새 그림. 해당하지 않으면 null */
export function facadeOf(name, lite, anisotropy) {
    if (/objgar2apx/.test(name)) return glazing(lite ? 2 : 4, anisotropy);
    if (/objgar1/.test(name)) return cladding(lite ? 2 : 4, anisotropy);
    if (/objwall3/.test(name)) return cast(lite ? 2 : 4, anisotropy);
    return null;
}
