import * as THREE from 'three';
import { boxAround, sheetSize } from './decal-sheet.js';
import { EDGE, MARKS, STRETCH, widthOf } from './livery-marks.js';

// 그림의 가로. 휴대폰 화면에서는 차가 이보다 크게 보이지 않는다
const W = matchMedia('(pointer: coarse)').matches ? 1536 : 2048;

const fontOf = size => `italic 900 ${size}px "Titillium Web", "Arial Black", sans-serif`;

function write(g, text, size, colour, edge) {
    g.save();
    g.font = fontOf(size);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.scale(Math.min(1, widthOf(text) * size / g.measureText(text).width), 1);
    if (edge) {
        g.lineJoin = 'round';
        g.lineWidth = size * EDGE;
        g.strokeStyle = edge;
        g.strokeText(text, 0, 0);
    }
    g.fillStyle = colour;
    g.fillText(text, 0, 0);
    g.restore();
}

const made = new Map(); // 내 차와 상대 차가 같은 그림을 함께 쓴다
export function createDecals(id) { if (!made.has(id)) made.set(id, drawDecals(id)); return made.get(id); }

/**
 * 위에서부터 왼쪽 옆면(코가 왼쪽), 오른쪽 옆면(글자만 뒤집음), 윗면. 투명한 곳은 원래 도색이 보인다.
 * 차 전체를 담으면 거의 다 빈칸인 그림이 한 대에 30MB를 넘게 쓴다. 글자가 있는 네모만 담고, 그 자리(side, top)를 셰이더에 알려 준다.
 */
function drawDecals(id) {
    const livery = MARKS[id];
    if (!livery) return null;
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true }); // 그래픽 카드에서 그렸다가 옮기면 화면이 0.1초쯤 멈춘다
    const [nx, ny, ns] = livery.numberSide, [tx, ts] = livery.numberTop;
    /** 글자의 반폭과 반높이. 기울임과 테두리까지 넉넉히 잡는다 */
    const reach = (text, size) => { g.font = fontOf(size); return [Math.min(g.measureText(text).width, widthOf(text) * size) / 2 + size * 0.3, size * 0.75]; };
    const ring = ns * W * 0.68, [wide, tall] = reach(livery.number, ts * W);
    // 옆면은 차 한가운데의 바닥이, 윗면은 차 한가운데가 원점이다. 세로는 아래로 갈수록 커진다
    const side = boxAround([[nx * W, -ny * W, ...reach(livery.number, ns * W)], ...(livery.sideRoundel ? [[nx * W, -ny * W, ring, ring]] : []), ...livery.side.map(([text, x, y, size]) => [x * W, -y * W, ...reach(text, size * W)])]);
    const top = boxAround([[tx * W, 0, tall * STRETCH, wide], ...(livery.roundel ? [[tx * W, 0, ts * W * 0.95, ts * W * 0.95]] : [])]);
    [canvas.width, canvas.height] = sheetSize(side, top);
    const sideH = side[3] - side[1];
    for (const flip of [false, true]) {
        const put = (text, x, y, ...rest) => { g.save(); g.translate(x * W, -y * W); if (flip) g.scale(-1, 1); write(g, text, ...rest); g.restore(); };
        g.save();
        g.translate(-side[0], (flip ? sideH : 0) - side[1]);
        for (const [text, x, y, size, colour] of livery.side) put(text, x, y, size * W, colour);
        if (livery.sideRoundel) { g.fillStyle = livery.roundel; g.beginPath(); g.arc(nx * W, -ny * W, ring, 0, Math.PI * 2); g.fill(); }
        put(livery.number, nx, ny, ns * W, livery.ink, livery.sideRoundel ? null : livery.edge);
        g.restore();
    }
    // 윗면 번호는 앞에서 봤을 때 바로 읽히게 눕힌다
    g.translate(tx * W - top[0], sideH * 2 - top[1]);
    g.rotate(Math.PI / 2);
    if (livery.roundel) {
        g.fillStyle = livery.roundel;
        g.beginPath();
        g.ellipse(0, 0, ts * W * 0.62, ts * W * 0.95, 0, 0, Math.PI * 2);
        g.fill();
    }
    g.scale(1, STRETCH); // 비스듬히 보이는 면이라 길게 늘인다
    write(g, livery.number, ts * W, livery.topInk || livery.ink, livery.roundel ? null : livery.topEdge || livery.edge);
    const map = new THREE.Texture();
    map.encoding = THREE.LinearEncoding; // 셰이더에서 직접 편다
    // 뒤집고 투명도를 곱하는 일은 다른 스레드에서 해 둔다. 올리는 순간에 하면 0.05초쯤 멈춘다. 투명도를 미리 곱해야 글자 가장자리에 검은 테가 생기지 않는다
    const give = (image, plain) => { map.image = image; map.flipY = map.premultiplyAlpha = plain; map.needsUpdate = true; };
    (window.createImageBitmap ? createImageBitmap(canvas, { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' }) : Promise.reject()).then(image => give(image, false), () => give(canvas, true));
    map.anisotropy = 8;
    const inCar = box => new THREE.Vector4(...box.map(v => v / W)); // 차 길이를 1로 둔 자리
    return { map, side: inCar(side), top: inCar(top), scale: new THREE.Vector2(W / canvas.width, W / canvas.height) };
}
