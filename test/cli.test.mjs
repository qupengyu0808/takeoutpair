import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const cli = fileURLToPath(new URL('../bin/takeoutpair.mjs', import.meta.url));
function run(args, input) {
  return spawnSync(process.execPath, [cli, ...args], { input, encoding:'utf8', windowsHide:true });
}

test('exits zero for a complete pairing and one for discrepancies', () => {
  const good = run(['--stdin','--json'], 'Album/x(3).jpg\nAlbum/x.jpg.sup(3).json\n');
  assert.equal(good.status, 0, good.stderr);
  assert.equal(JSON.parse(good.stdout).rows[0].reason, 'shifted-clipped');
  const missing = run(['--stdin'], 'Album/audio.mov\n');
  assert.equal(missing.status, 1);
  assert.match(missing.stdout, /missing JSON/);
});

test('malformed input, empty export and mixed arguments exit two', () => {
  for (const [args,input] of [
    [[], ''], [['--stdin','directory'], ''], [['--stdin'], Buffer.from([255])],
    [['--stdin'], 'metadata.json\n'], [['--stdin'], '../bad.jpg'], [['--unsupported'], ''],
  ]) {
    const result = run(args, input);
    assert.equal(result.status, 2);
    assert.match(result.stderr, /^takeoutpair: /);
  }
});

test('combines folders while preserving the album name', t => {
  const temp = mkdtempSync(join(tmpdir(), 'takeoutpair-test-'));
  t.after(() => rmSync(temp, { recursive:true, force:true }));
  const dirs = ['a','b'].map(part => join(temp, part, 'Takeout'));
  for (const dir of dirs) mkdirSync(join(dir, 'Google Photos', 'Summer'), { recursive:true });
  const files = ['DSC.jpg','DSC.jpg.supplemental-metadata.json'];
  dirs.forEach((dir, index) => writeFileSync(join(dir, 'Google Photos','Summer',files[index]), 'not valid JSON'));
  const result = run([...dirs, '--json']);
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  assert.equal(report.summary.crossSource, 1);
  assert.equal(report.rows[0].media[0].path, 'Takeout/Google Photos/Summer/DSC.jpg');
  const broken = join(temp,'bad.zip');
  writeFileSync(broken,'oops');
  const bad = run([dirs[0], broken, '--json']);
  assert.equal(bad.status, 2);
  assert.equal(bad.stdout, '');
  assert.match(bad.stderr, /bad\.zip/);
});

test('escapes control and bidirectional characters in text output', () => {
  const result = run(['--stdin','--all'], 'a\u001b\u202e.jpg\n');
  assert.equal(result.status, 1);
  assert.doesNotMatch(result.stdout, /[\u001b\u202e]/);
  assert.match(result.stdout, /\\u202e/);
});
