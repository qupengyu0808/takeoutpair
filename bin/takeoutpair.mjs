#!/usr/bin/env node
import { openAsBlob } from 'node:fs';
import { lstat, readdir } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { audit, maxEntries, parseList } from '../lib/pair.mjs';
import { zipPaths } from '../lib/zip.mjs';

const help = `Usage:
  takeoutpair [--json] [--all] <folder-or-zip>...
  takeoutpair [--json] [--all] --stdin

Compare Google Photos media and JSON filenames across one export.
Pass all ZIP parts together. Folders are scanned recursively without
following symbolic links or opening media. No files are modified.

  --stdin        UTF-8 relative paths, one per line, instead of local sources
  --all          Include paired files and album metadata in the text report
  --json         Complete machine-readable report, including all matches
  -h, --help     Show this help
  -v, --version  Print version

Exit codes: 0 paired, 1 discrepancies, 2 input error or no recognized media/sidecars.`;

async function walk(root, room) {
  const paths = [];
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  const stack = [{ at: root, relative: basename(root) }];
  while (stack.length) {
    const { at, relative } = stack.pop();
    const entries = await readdir(at, { withFileTypes: true, encoding: 'buffer' });
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const name = decoder.decode(entry.name);
      const next = relative ? relative + '/' + name : name;
      if (entry.isDirectory()) stack.push({ at: join(at, name), relative: next });
      if (entry.isFile()) {
        if (paths.length >= room) throw new Error('Combined input exceeds 300,000 entries.');
        paths.push(next);
      }
    }
  }
  return paths.sort();
}

async function readList() {
  const chunks = [];
  let length = 0;
  for await (const chunk of process.stdin) {
    length += chunk.length;
    if (length > 32 * 1024 * 1024) throw new Error('stdin exceeds 32 MiB.');
    chunks.push(chunk);
  }
  return parseList(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
}

async function readSources(inputs) {
  const sources = [];
  let room = maxEntries;
  for (const input of inputs) {
    const at = resolve(input);
    try {
      const info = await lstat(at);
      let paths;
      if (info.isDirectory()) paths = await walk(at, room);
      else if (info.isFile() && /\.zip$/i.test(at)) paths = await zipPaths(await openAsBlob(at));
      else throw new Error('Expected a directory or .zip file. Symlinks are skipped.');
      room -= paths.length;
      if (room < 0) throw new Error('Combined input exceeds 300,000 entries.');
      sources.push({ name: basename(at), paths });
    } catch (error) {
      throw new Error(`${input}: ${error.message}`);
    }
  }
  return sources;
}

function safe(text) {
  return text.replace(/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/gu,
    c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
}

function textReport({ summary: s, sources, rows }, all) {
  const count = (n, noun) => n + ' ' + noun + (n === 1 ? '' : 's');
  console.log(`${count(s.media, 'media file')}, ${count(s.sidecars, 'sidecar')}, ${count(s.album, 'album record')}, ${s.ignored} ignored`);
  console.log(`${s.paired} paired (${s.crossSource} across sources), ${s.missing} missing JSON, ${s.orphan} orphan JSON, ${count(s.review, 'group')} to review`);
  for (const source of sources) console.log(`  #${source.id} ${safe(source.name)}`);
  for (const row of rows) {
    if (!all && ['paired', 'album'].includes(row.status)) continue;
    console.log(`[${row.status}] ${row.reason}`);
    for (const item of [...row.media, ...row.sidecars]) {
      console.log(`  #${item.source} ${safe(JSON.stringify(item.path))}`);
    }
  }
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    help: { type: 'boolean', short: 'h' }, version: { type: 'boolean', short: 'v' },
    stdin: { type: 'boolean' }, json: { type: 'boolean' }, all: { type: 'boolean' },
  }});
  if (values.help) return console.log(help);
  if (values.version) return console.log('0.1.0');
  if (values.stdin ? positionals.length : !positionals.length || positionals.includes('')) {
    throw new Error('Supply folders and ZIPs or use --stdin. See --help.');
  }
  const sources = values.stdin ? [{ name: 'stdin', paths: await readList() }] : await readSources(positionals);
  const result = audit(sources);
  const { media, sidecars, missing, orphan, review } = result.summary;
  if (values.json) console.log(JSON.stringify(result));
  else textReport(result, values.all);
  if (!media && !sidecars) throw new Error('No recognized media or sidecars in these sources.');
  process.exitCode = (missing || orphan || review) ? 1 : 0;
}

main().catch(error => {
  console.error('takeoutpair: ' + safe(error.message));
  process.exitCode = 2;
});
