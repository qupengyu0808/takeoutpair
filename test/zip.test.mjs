import test from 'node:test';
import assert from 'node:assert/strict';
import { zipPaths } from '../lib/zip.mjs';

function zip(entries, comment = Buffer.alloc(0)) {
  const payload = [];
  const directory = [];
  let offset = 0;
  for (const entry of entries) {
    const { name, flags = 0x800, attrs = 0, extra = Buffer.alloc(0), note = '', size = 0 } = entry;
    const raw = Buffer.from(name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(flags, 6);
    local.writeUInt32LE(size, 18);
    local.writeUInt32LE(size, 22);
    local.writeUInt16LE(raw.length, 26);
    local.writeUInt16LE(extra.length, 28);
    payload.push(local, raw, extra, Buffer.alloc(size));
    const header = Buffer.alloc(46);
    header.writeUInt32LE(0x02014b50);
    header.writeUInt16LE(0x0314, 4);
    local.copy(header, 6, 4);
    header.writeUInt16LE(Buffer.byteLength(note), 32);
    header.writeUInt32LE(attrs, 38);
    header.writeUInt32LE(offset, 42);
    directory.push(header, raw, extra, Buffer.from(note));
    offset += 30 + raw.length + extra.length + size;
  }
  const central = Buffer.concat(directory);
  const footer = Buffer.alloc(22);
  footer.writeUInt32LE(0x06054b50);
  footer.writeUInt16LE(entries.length, 8);
  footer.writeUInt16LE(entries.length, 10);
  footer.writeUInt32LE(central.length, 12);
  footer.writeUInt32LE(offset, 16);
  footer.writeUInt16LE(comment.length, 20);
  return { central, footer, blob: () => new Blob([...payload, central, footer, comment]) };
}

test('preserves raw path spelling, order, duplicates and explicit directories', async () => {
  const names = ['src/', 'src/读我.md', ' x. ', 'x\\y', '\ufeffstart', '../z', 'a\0b', 'x', 'x'];
  const { blob } = zip(names.map(name => ({ name, note: '📂' })));
  assert.deepEqual(await zipPaths(blob()), names);
});

test('handles empty archives and directory attributes without double suffixes', async () => {
  assert.deepEqual(await zipPaths(zip([]).blob()), []);
  const { blob } = zip([{ name: 'dir', attrs: 16 }, { name: 'unix', attrs: 0x41ed0000 },
    { name: 'ok/', attrs: 16 }, { name: 'link', attrs: 0xa1ff0000 }]);
  assert.deepEqual(await zipPaths(blob()), ['dir/', 'unix/', 'ok/', 'link']);
});

test('skips false end markers inside a maximum-length archive comment', async () => {
  const comment = Buffer.alloc(65535);
  comment.writeUInt32LE(0x06054b50, 12);
  comment.writeUInt32LE(0x06054b50, comment.length - 22);
  const { blob } = zip([{ name: 'CON' }], comment);
  assert.deepEqual(await zipPaths(blob()), ['CON']);
});

test('rejects nested end records that both point to plausible directories', async () => {
  const outer = zip([{ name: 'a' }]);
  const inner = zip([{ name: 'b' }]);
  inner.footer.writeUInt32LE(outer.blob().size, 16);
  const comment = Buffer.concat([inner.central, inner.footer]);
  await assert.rejects(zipPaths(zip([{ name: 'a' }], comment).blob()), /Ambiguous ZIP/);
});

test('validates Unicode Path checksums and handles unflagged UTF-8', async () => {
  const extra = Buffer.alloc(12);
  extra.writeUInt16LE(0x7075);
  extra.writeUInt16LE(8, 2);
  extra[4] = 1;
  extra.writeUInt32LE(0xcbf43926, 5); // ZIP CRC-32 of "123456789"
  extra.write('图', 9);
  const { blob } = zip([{ name: '123456789', flags: 0, extra }, { name: 'new', flags: 0, extra },
    { name: '123456789', extra }, { name: '🗂', flags: 0 }]);
  assert.deepEqual(await zipPaths(blob()), ['图', 'new', '123456789', '🗂']);
});

test('rejects missing or undecodable names instead of guessing', async () => {
  await assert.rejects(zipPaths(zip([{ name: '' }]).blob()), /Missing ZIP filename/);
  for (const flags of [0, 0x800]) {
    const { blob } = zip([{ name: 'ok' }, { flags, name: [0xff, 0x81] }]);
    await assert.rejects(zipPaths(blob()), /UTF-8.*entry 2/);
  }
});

test('reports invalid directory structures without returning partial results', async () => {
  for (const input of [new Blob(), new Blob(['invalid'.repeat(30)]), zip([]).blob().slice(0, -1)]) {
    await assert.rejects(zipPaths(input), /end record/);
  }
  for (const [change, error] of [
    [({ central }) => central[0] = 0, /header at entry 1/],
    [({ central }) => central.writeUInt16LE(65535, 28), /Truncated ZIP directory/],
    [({ central }) => central.writeUInt32LE(900, 42), /data range/],
    [({ footer }) => footer.writeUInt32LE(7, 16), /directory offset/],
    [({ footer }) => footer.writeUInt32LE(0x10001, 8), /Unexpected data/],
  ]) {
    const archive = zip([{ name: 'a' }, { name: 'b' }]);
    change(archive);
    await assert.rejects(zipPaths(archive.blob()), error);
  }
  const broken = zip([{ name: 'foo', extra: Buffer.from([2, 0, 10, 0]) }]);
  await assert.rejects(zipPaths(broken.blob()), /extra field/);
});

test('rejects missing ZIP64 data and split archives', async () => {
  for (const [change, error] of [
    [({ footer }) => footer.writeUInt16LE(65535, 10), /ZIP64/],
    [({ central }) => central.writeUInt32LE(0xffffffff, 24), /ZIP64/],
    [({ footer }) => footer.writeUInt16LE(1, 4), /Multi-volume/],
    [({ central }) => central.writeUInt16LE(2, 34), /Multi-volume/],
  ]) {
    const archive = zip([{ name: 'README' }]);
    change(archive);
    await assert.rejects(zipPaths(archive.blob()), error);
  }
  const extended = zip([{ name: 'x', extra: Buffer.from([1, 0, 0, 0]) }]);
  extended.central.writeUInt32LE(0xffffffff, 42);
  await assert.rejects(zipPaths(extended.blob()), /ZIP64/);
});

test('supports ZIP64 end records and offsets without extracting files', async () => {
  const extra = Buffer.alloc(12);
  extra.writeUInt16LE(1);
  extra.writeUInt16LE(8, 2);
  const archive = zip([{ name: 'a.jpg', extra }]);
  archive.central.writeUInt32LE(0xffffffff, 42);
  const end = Buffer.alloc(56);
  end.writeUInt32LE(0x06064b50);
  end.writeBigUInt64LE(44n, 4);
  end.writeBigUInt64LE(1n, 24);
  end.writeBigUInt64LE(1n, 32);
  end.writeBigUInt64LE(BigInt(archive.central.length), 40);
  end.writeBigUInt64LE(BigInt(archive.footer.readUInt32LE(16)), 48);
  const body = archive.blob().slice(0, -22);
  const locator = Buffer.alloc(20);
  locator.writeUInt32LE(0x07064b50);
  locator.writeBigUInt64LE(BigInt(body.size), 8);
  locator.writeUInt32LE(1, 16);
  archive.footer.fill(255, 8, 20);
  const blob = () => new Blob([body, end, locator, archive.footer]);
  assert.deepEqual(await zipPaths(blob()), ['a.jpg']);
  end.writeBigUInt64LE(2n ** 55n, 48);
  await assert.rejects(zipPaths(blob()), /numeric range/);
  locator.writeUInt32LE(2, 16);
  await assert.rejects(zipPaths(blob()), /Multi-volume/);
});

test('reads only a bounded tail and the directory, never opens file data', async () => {
  const archive = zip([{ name: 'large', size: 1000000 }]).blob();
  const reads = [];
  const file = { size: archive.size, slice(start, end) {
    reads.push([start, end ?? archive.size]);
    return archive.slice(start, end);
  }};
  assert.deepEqual(await zipPaths(file), ['large']);
  assert.deepEqual(reads, [[file.size - 65577, file.size], [1000035, file.size - 22]]);
});

test('rejects an oversized directory before allocating it', async () => {
  const { footer } = zip([{ name: 'x' }]);
  footer.writeUInt32LE(48 * 1024 * 1024 + 1, 12);
  const size = footer.readUInt32LE(12) + footer.readUInt32LE(16) + 22;
  const file = { size, slice(start) {
    assert.equal(start, size - 65577);
    return new Blob([Buffer.alloc(65577 - 22), footer]);
  }};
  await assert.rejects(zipPaths(file), /exceeds 48 MiB/);
});
