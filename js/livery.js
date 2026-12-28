import * as THREE from 'three';
import { boxAround, sheetSize } from './decal-sheet.js';

// 그림의 가로. 휴대폰 화면에서는 차가 이보다 크게 보이지 않는다
const W = matchMedia('(pointer: coarse)').matches ? 1536 : 2048;

/**
 * 차마다 붙이는 번호와 가상 스폰서. 모두 게임 안에서 지어낸 이름이다.
 * side: [글자, 앞뒤(-0.5=코끝, 0.5=뒤), 높이, 글자 높이, 색, 최대 폭], top: [글자, 앞뒤, 좌우, 크기, 색] (차 길이를 1로 둔 비율)
 */
const LIVERY = {
    kysman: { number: '7', ink: '#ffffff', edge: '#071d55', side: [['PITWALL', 0.095, 0.092, 0.03, '#ffffff', 0.2], ['LATE BRAKE CLUB', 0.09, 0.066, 0.0105, '#7fd6fb', 0.2]], numberSide: [0.235, 0.15, 0.046], numberTop: [-0.245, 0.042], topInk: '#0a3bb5', topEdge: '#ffffff' },
    redBlack: { number: '66', ink: '#ffffff', edge: '#c40c14', side: [['TURN TEN', 0.15, 0.081, 0.021, '#ffffff', 0.2], ['GRAVEL TRAP', 0.137, 0.062, 0.0095, '#ffffff', 0.2]], numberSide: [0.2, 0.145, 0.043], numberTop: [-0.188, 0.036], topInk: '#101114', topEdge: '#ffffff' },
    white: { number: '23', ink: '#ffffff', edge: '#0c1a3c', side: [['SECTOR PURPLE', 0.035, 0.09, 0.021, '#0c1a3c', 0.13], ['FULL SEND', 0.035, 0.066, 0.011, '#0b8f88', 0.13]], numberSide: [0.23, 0.14, 0.038], numberTop: [-0.205, 0.058], topInk: '#0c1a3c', topEdge: '#0b8f88' },
    green: { number: '41', ink: '#ffffff', edge: '#0a0c0a', side: [['BOX BOX', 0.003, 0.082, 0.024, '#0a0c0a', 0.17], ['LATE BRAKE CLUB', 0.003, 0.058, 0.0105, '#ffffff', 0.17]], numberSide: [0.17, 0.142, 0.044], numberTop: [-0.245, 0.036] },
    tcrWhite: { number: '92', ink: '#ffffff', edge: '#0d0e11', side: [['PITWALL RADIO', 0.125, 0.064, 0.019, '#ffffff', 0.18]], numberSide: [0.0, 0.083, 0.036], numberTop: [-0.262, 0.05], topInk: '#0d0e11', topEdge: '#ffffff' },
    electric: { number: '18', ink: '#ffffff', edge: '#2a0a78', side: [['SILENT LAP', 0.055, 0.079, 0.026, '#ffffff', 0.2], ['KILOWATT CLUB', 0.05, 0.054, 0.0105, '#8ff0fa', 0.2]], numberSide: [0.2, 0.15, 0.05], numberTop: [-0.262, 0.052], topEdge: '#2a0a78' },
    turbo: { number: '84', ink: '#7d1a0a', edge: '#f0e4cc', side: [['BOOST NIGHT', 0.048, 0.055, 0.0165, '#7d1a0a', 0.17]], numberSide: [0.17, 0.158, 0.046], numberTop: [-0.262, 0.033], topInk: '#7d1a0a', topEdge: '#f0e4cc' },
    classic: { number: '3', ink: '#101010', edge: '#ffffff', side: [], numberSide: [0.1, 0.088, 0.072], numberTop: [-0.335, 0.062], roundel: '#f7f2e4', sideRoundel: true, topInk: '#101010' },
};

const fontOf = size => `italic 900 ${size}px "Titillium Web", "Arial Black", sans-serif`;

function write(g, text, size, colour, most, edge) {
    g.save();
    g.font = fontOf(size);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const wide = g.measureText(text).width;
    if (most && wide > most) g.scale(most / wide, 1);
    if (edge) {
        g.lineJoin = 'round';
        g.lineWidth = size * 0.16;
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
    const livery = LIVERY[id];
    if (!livery) return null;
    const canvas = document.createElement('canvas'), g = canvas.getContext('2d', { willReadFrequently: true }); // 그래픽 카드에서 그렸다가 옮기면 화면이 0.1초쯤 멈춘다
    const [nx, ny, ns] = livery.numberSide, [tx, ts] = livery.numberTop;
    /** 글자의 반폭과 반높이. 기울임과 테두리까지 넉넉히 잡는다 */
    const reach = (text, size, most = Infinity) => { g.font = fontOf(size); return [Math.min(g.measureText(text).width, most) / 2 + size * 0.3, size * 0.75]; };
    const ring = ns * W * 0.68, [wide, tall] = reach(livery.number, ts * W);
    // 옆면은 차 한가운데의 바닥이, 윗면은 차 한가운데가 원점이다. 세로는 아래로 갈수록 커진다
    const side = boxAround([[nx * W, -ny * W, ...reach(livery.number, ns * W)], ...(livery.sideRoundel ? [[nx * W, -ny * W, ring, ring]] : []), ...livery.side.map(([text, x, y, size, , most]) => [x * W, -y * W, ...reach(text, size * W, most * W)])]);
    const top = boxAround([[tx * W, 0, tall * 1.5, wide], ...(livery.roundel ? [[tx * W, 0, ts * W * 0.95, ts * W * 0.95]] : [])]);
    [canvas.width, canvas.height] = sheetSize(side, top);
    const sideH = side[3] - side[1];
    for (const flip of [false, true]) {
        const put = (text, x, y, ...rest) => { g.save(); g.translate(x * W, -y * W); if (flip) g.scale(-1, 1); write(g, text, ...rest); g.restore(); };
        g.save();
        g.translate(-side[0], (flip ? sideH : 0) - side[1]);
        for (const [text, x, y, size, colour, most] of livery.side) put(text, x, y, size * W, colour, most * W);
        if (livery.sideRoundel) { g.fillStyle = livery.roundel; g.beginPath(); g.arc(nx * W, -ny * W, ring, 0, Math.PI * 2); g.fill(); }
        put(livery.number, nx, ny, ns * W, livery.ink, 0, livery.sideRoundel ? null : livery.edge);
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
    g.scale(1, 1.5); // 비스듬히 보이는 면이라 길게 늘인다
    write(g, livery.number, ts * W, livery.topInk || livery.ink, 0, livery.roundel ? null : livery.topEdge || livery.edge);
    const map = new THREE.Texture();
    map.encoding = THREE.LinearEncoding; // 셰이더에서 직접 편다
    // 뒤집고 투명도를 곱하는 일은 다른 스레드에서 해 둔다. 올리는 순간에 하면 0.05초쯤 멈춘다. 투명도를 미리 곱해야 글자 가장자리에 검은 테가 생기지 않는다
    const give = (image, plain) => { map.image = image; map.flipY = map.premultiplyAlpha = plain; map.needsUpdate = true; };
    (window.createImageBitmap ? createImageBitmap(canvas, { imageOrientation: 'flipY', premultiplyAlpha: 'premultiply' }) : Promise.reject()).then(image => give(image, false), () => give(canvas, true));
    map.anisotropy = 8;
    const inCar = box => new THREE.Vector4(...box.map(v => v / W)); // 차 길이를 1로 둔 자리
    return { map, side: inCar(side), top: inCar(top), scale: new THREE.Vector2(W / canvas.width, W / canvas.height) };
}
