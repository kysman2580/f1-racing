// 게임을 이 PC에서 연다: node tools/serve.mjs [포트]
import fs from 'node:fs'; import http from 'node:http'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.glb': 'model/gltf-binary', '.txt': 'text/plain', '.xml': 'application/xml' };

/** 이 컴퓨터에서만 열리는 서버. 포트를 주지 않으면 빈 포트를 고른다 */
export function serve(port = 0) {
    const server = http.createServer((request, response) => {
        let file;
        try { file = path.join(root, decodeURIComponent(new URL(request.url, 'http://x').pathname)); } catch (e) { response.writeHead(400).end(); return; }
        if (file.endsWith(path.sep)) file += 'index.html';
        if (!file.startsWith(root)) { response.writeHead(403).end(); return; }
        fs.readFile(file, (error, data) => error ? response.writeHead(404).end() : response.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(data));
    });
    return new Promise((resolve, reject) => server.on('error', reject).listen(port, '127.0.0.1', () => resolve(server)));
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const server = await serve(Number(process.argv[2]) || 5401);
    console.log(`http://localhost:${server.address().port}`);
}
