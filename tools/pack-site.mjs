// 배포할 폴더를 만든다: node tools/pack-site.mjs <출력 폴더>
// 코드는 내용마다 다른 주소(v/<해시>/js/)에 둔다. 배포가 퍼지는 동안이나 브라우저에 옛 파일이 남아 있어도 새 페이지와 옛 코드가 섞이지 않는다.
// 예전 버전의 폴더도 몇 개 남겨, 옛 페이지를 열어 둔 사람도 계속 달릴 수 있게 한다.
import fs from 'node:fs'; import path from 'node:path'; import { createHash } from 'node:crypto'; import { fileURLToPath } from 'node:url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), out = process.argv[2], KEEP = 4;
const SOURCES = /assets\/(CarThumbnail\/.+\.png|Cars\/kysman|map\/(scene\.bin|scene\.gltf|textures)|Sound\/(200809__|freesound_)|sky\/skybox\.glb|sector-map\.png)/; // 게임이 쓰지 않는 원본
if (!out) { console.error('출력 폴더를 적어 주세요'); process.exit(1); }
const files = fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js')).sort(), hash = createHash('sha256');
for (const f of files) hash.update(f).update(fs.readFileSync(path.join(root, 'js', f)));
for (const f of fs.readdirSync(path.join(root, 'css')).sort()) hash.update(f).update(fs.readFileSync(path.join(root, 'css', f))); // css 주소에도 이 버전이 붙는다
const version = hash.digest('hex').slice(0, 10), home = path.join(out, 'v', version);
fs.mkdirSync(path.join(home, 'js'), { recursive: true });
for (const f of files) fs.copyFileSync(path.join(root, 'js', f), path.join(home, 'js', f));
fs.utimesSync(home, new Date(), new Date());
for (const f of ['css', 'assets']) fs.cpSync(path.join(root, f), path.join(out, f), { recursive: true, filter: from => !SOURCES.test(from.replace(/\\/g, '/')) });
for (const f of ['404.html', '_headers', 'manifest.json', 'og-image.png', 'privacy.html', 'robots.txt', 'sitemap.xml', 'terms.html']) fs.copyFileSync(path.join(root, f), path.join(out, f));
// 차 모형과 그림도 바뀌면 주소가 달라지게 한다. 실서비스에서는 브라우저가 몇 시간씩 옛 파일을 쓴다
const mark = createHash('sha256'); for (const dir of ['assets/Cars/opt', 'assets/CarThumbnail']) for (const f of fs.readdirSync(path.join(root, dir), { recursive: true }).map(String).sort()) if (/\.(bin|webp)$/.test(f)) mark.update(f.replace(/\\/g, '/')).update(fs.readFileSync(path.join(root, dir, f)));
const cars = mark.digest('hex').slice(0, 8);
const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8'), ready = page.replaceAll("from './js/", `from './v/${version}/js/`).replace(/href="css\/(\w+\.css)"/g, `href="css/$1?v=${version}"`)
    .replace("|| CAR_MODELS.kysman) + '.bin'", `|| CAR_MODELS.kysman) + '.bin?v=${cars}'`).replace(/(assets\/CarThumbnail\/[\w-]+\.webp)/g, `$1?v=${cars}`);
if (!ready.includes(`.bin?v=${cars}'`) || !ready.includes(`kysman.webp?v=${cars}`)) throw new Error('차 파일 주소를 바꾸지 못했다');
if (ready === page || /from '\.\/js\//.test(ready)) throw new Error('코드 주소를 바꾸지 못했다');
fs.writeFileSync(path.join(out, 'index.html'), ready);
const old = fs.readdirSync(path.join(out, 'v')).map(d => [d, fs.statSync(path.join(out, 'v', d)).mtimeMs]).sort((a, b) => b[1] - a[1]).slice(KEEP);
for (const [d] of old) fs.rmSync(path.join(out, 'v', d), { recursive: true });
console.log('버전', version, '파일', files.length);
