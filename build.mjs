import { readFileSync, writeFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
const code = ['lib/pair.mjs', 'lib/zip.mjs', 'web/app.js']
  .map(path => read(path).replace(/^export /gm, '')).join('\n');
const page = read('web/template.html')
  .replace('/*STYLE*/', () => read('web/style.css'))
  .replace('/*CODE*/', () => code);
if (process.argv.includes('--check')) {
  if (read('index.html') !== page) throw new Error('Run npm run build to update index.html.');
} else {
  writeFileSync(new URL('index.html', import.meta.url), page);
}
