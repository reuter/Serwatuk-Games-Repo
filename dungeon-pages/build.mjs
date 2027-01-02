// Builds dungeon-pages/index.html (single offline file) from dungeon-pages/src/.
// Run: node dungeon-pages/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const at = (f) => new URL(f, import.meta.url);
const rd = (f) => readFileSync(at('src/' + f), 'utf8');

const css = rd('style.css');
const files = ['content-yla-1.js', 'content-yla-2.js', 'content-yla-3.js', 'content.js', 'engine.js', 'art.js', 'ui.js'];

const body = (f) =>
  rd(f)
    .replace(/^import[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '')
    .replace(/^export (?=const|function)/gm, '');

const names = (f) =>
  [...rd(f).matchAll(/^export (?:const|function) (\w+)/gm)].map((m) => m[1]);

let out = "'use strict';\nconst M = {};\n";
for (const f of files) {
  const uses = [...rd(f).matchAll(/^import \{([\s\S]*?)\} from/gm)].flatMap((m) =>
    m[1]
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
  );
  const exports = names(f);
  out += `{\n${uses.length ? `const { ${[...new Set(uses)].join(', ')} } = M;\n` : ''}${body(f)}\n${exports.length ? `Object.assign(M, { ${exports.join(', ')} });\n` : ''}}\n`;
}

const html = rd('template.html')
  .replace('/*__CSS__*/', () => css)
  .replace('/*__JS__*/', () => out.replace(/<\/script/g, '<\\/script'));

writeFileSync(at('index.html'), html);
console.log('wrote dungeon-pages/index.html', html.length, 'bytes');
