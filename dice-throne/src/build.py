# Builds dice-throne/index.html from the sources in this folder.
# Run from anywhere: python3 dice-throne/src/build.py
import json, os
here = os.path.dirname(os.path.abspath(__file__))
rd = lambda f: open(os.path.join(here, f), encoding='utf-8').read()
heroes = {h: json.loads(rd(h + '.json')) for h in ('gunslinger', 'pyromancer')}
for h in heroes.values():
    h.pop('faq', None); h.pop('clarifications', None)
data = 'const HEROES = ' + json.dumps(heroes, separators=(',', ':')) + ';'
code = '\n'.join(rd(f).replace("'use strict';", '') for f in ('describe.js', 'engine.js', 'ui.js'))
code = code.replace("if (typeof module !== 'undefined') module.exports = { newGame, HOOKS, get G() { return G; } };", '')
out = rd('shell.html').replace('/*__DATA__*/', data).replace('/*__CODE__*/', code)
open(os.path.join(here, '..', 'index.html'), 'w', encoding='utf-8').write(out)
print('wrote dice-throne/index.html', len(out), 'bytes')
