// Builds bang/index.html (one file, works offline) from bang/src. Run: node bang/build.mjs
import { readFileSync, writeFileSync } from 'node:fs';
const at = (f) => new URL(f, import.meta.url), rd = (f) => readFileSync(at('src/' + f), 'utf8');
const font = (fam, w, f) => `@font-face{font-family:"${fam}";font-weight:${w};font-display:block;src:url(data:font/woff2;base64,${readFileSync(at('src/fonts/' + f)).toString('base64')}) format("woff2")}`;
const css = font('Bevan', 400, 'bevan.woff2') + font('Zilla Slab', '400 599', 'zilla-500.woff2') + font('Zilla Slab', '600 700', 'zilla-700.woff2') + rd('style.css');
const files = ['cards.js', 'engine.js', 'bots.js', 'art.js', 'ui.js'];
const body = (f) => rd(f).replace(/^import .*;$/gm, '').replace(/^export (?=const|function)/gm, '');
// Each file gets its own scope; what it exports is handed on through one object.
const names = (f) => [...rd(f).matchAll(/^export (?:const|function) (\w+)/gm)].map((m) => m[1]);
let out = "'use strict';\nconst M = {};\n";
for (const f of files) {
  const uses = [...rd(f).matchAll(/^import \{([^}]+)\} from/gm)].flatMap((m) => m[1].split(',').map((x) => x.trim()).filter(Boolean));
  out += `{\n${uses.length ? `const { ${[...new Set(uses)].join(', ')} } = M;\n` : ''}${body(f)}\n${names(f).length ? `Object.assign(M, { ${names(f).join(', ')} });\n` : ''}}\n`;
}
const html = rd('template.html').replace('/*__CSS__*/', () => css).replace('/*__JS__*/', () => out.replace(/<\/script/g, '<\\/script'));
writeFileSync(at('index.html'), html);
console.log('wrote bang/index.html', html.length, 'bytes');
