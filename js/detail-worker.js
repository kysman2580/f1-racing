// 줄인 모형의 면 목록을 화면과 다른 스레드에서 만든다
import { simplify } from './detail.js';

onmessage = ({ data: { id, shape, cells } }) => cells.forEach((cell, step) => { const index = simplify(shape, cell); postMessage({ id, step, index }, [index.buffer]); });
