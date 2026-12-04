// Build the portable pilot and invitation template. No browser or network step.
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = path => new URL('../../app/bell-run/' + path, import.meta.url);
const str = path => readFileSync(here(path), 'utf8');
const img = path => 'data:image/webp;base64,' + readFileSync(here(path)).toString('base64');
const script = ['model.js', 'words.js', 'game.js'].map(file => str(file)
  .replace(/^export /gm, '')
  .replace(/^import .* from .*;\n/gm, '')
).join('\n');
const embedded = script.replace(/'\.\/(\w+\.webp)'/g, (_, file) => JSON.stringify(img(file)));
const html = str('index.html').replace('<link rel="stylesheet" href="style.css">', () => '<style>' + str('style.css') + '</style>')
  .replace('<script type="module" src="game.js"></script>', () => '<script type="module" id="embedded-game">' + embedded.replace(/<\/script/gi, '<\\/script') + '</script>');
const target = process.argv[2] || fileURLToPath(here('bell-run.html'));
writeFileSync(target, html);
console.log(target, Buffer.byteLength(html), 'bytes');
