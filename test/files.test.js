// 파일끼리의 연결: 없는 파일, 없는 이름, 빠진 번역, 없는 화면 요소를 찾는다.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const root = path.join(import.meta.dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const html = read('index.html'), names = fs.readdirSync(path.join(root, 'js')).filter(f => f.endsWith('.js'));
const js = Object.fromEntries(names.map(f => [f, read('js/' + f)])), main = html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
const sources = { ...js, 'index.html': main };

test('모든 코드의 문법이 맞다', () => {
    for (const [f, code] of Object.entries(sources)) {
        try { execFileSync(process.execPath, ['--check', '--input-type=module', '-'], { input: code, stdio: ['pipe', 'pipe', 'pipe'] }); } catch (e) { assert.fail(`${f}\n${e.stderr}`); }
    }
});
test('가져오는 파일과 이름이 실제로 있고, 가져온 것은 쓴다', () => {
    for (const [f, code] of Object.entries(sources)) for (const [, list, from] of code.matchAll(/import \{([^}]+)\} from '(\.[^']+)'/g)) {
        const target = path.basename(from);
        assert.ok(js[target], `${f}: ${from} 파일이 없다`);
        for (const item of list.split(',').map(x => x.trim()).filter(Boolean)) {
            const [name, alias = name] = item.split(' as ');
            assert.match(js[target], new RegExp(`export (async )?(const|let|function|class) [^\\n]*\\b${name}\\b`), `${f}: ${target}에 ${name}이 없다`);
            assert.ok((code.match(new RegExp(`(?<![\\w$])${alias}(?![\\w$])`, 'g')) || []).length > 1, `${f}: ${alias}를 쓰지 않는다`);
        }
    }
});
test('코드가 찾는 화면 요소가 있다', () => {
    for (const [f, code] of Object.entries(sources)) for (const [, id] of code.matchAll(/getElementById\('([\w-]+)'\)/g))
        assert.ok(html.includes(`id="${id}"`) || new RegExp(`id\\s*[:=]\\s*'${id}'`).test(Object.values(sources).join('\n')), `${f}: #${id}`);
});
test('화면 문구에 한국어가 있다', () => {
    const ko = js['i18n.js'], missing = new Set;
    for (const [f, code] of Object.entries(sources)) if (f !== 'i18n.js') for (const [, text] of code.matchAll(/(?<![\w$])t\('((?:[^'\\]|\\.)+)'/g)) if (!ko.includes(`'${text}':`)) missing.add(text);
    assert.deepEqual([...missing], []);
    const keys = ko.slice(ko.indexOf('KO_HTML'));
    for (const [, key] of html.matchAll(/data-t="(\w+)"/g)) assert.match(keys, new RegExp(`\\b${key}: `), `data-t ${key}`);
});
test('화면과 코드가 부르는 그림·모델 파일이 있다', () => {
    const all = html + Object.values(js).join('\n');
    for (const [, file] of all.matchAll(/['"(]((?:assets|css)\/[\w./-]+\.\w{2,5})['")]/g)) assert.ok(fs.existsSync(path.join(root, file)), file);
    for (const id of ['spa', 'coast']) for (const size of ['', '-m']) assert.ok(fs.existsSync(path.join(root, `assets/circuits/${id}${size}.webp`)));
});
test('modulepreload를 쓰지 않는다 (import map보다 먼저 읽히면 게임이 열리지 않는다)', () => assert.doesNotMatch(html, /rel="modulepreload"/));
