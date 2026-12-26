// PKWARE APPNOTE §§4.3.12, 4.3.16 and 4.6.9. Read directory metadata only.
const zipDirectoryLimit = 48 * 1024 * 1024;
const zipUtf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

function zip64Number(view, offset) {
  const value = Number(view.getBigUint64(offset, true));
  if (!Number.isSafeInteger(value)) throw new Error('ZIP64 field exceeds safe numeric range.');
  return value;
}

async function extendedDirectory(blob, tail, locator, base) {
  if (tail.getUint32(locator + 4, true) !== 0 || tail.getUint32(locator + 16, true) !== 1) {
    throw new Error('Multi-volume ZIP64 archives are unsupported.');
  }
  const position = zip64Number(tail, locator + 8);
  if (position + 56 !== base + locator) throw new Error('Invalid or extended ZIP64 end record.');
  const end = new DataView(await blob.slice(position, position + 56).arrayBuffer());
  if (end.getUint32(0, true) !== 0x06064b50 || zip64Number(end, 4) !== 44) {
    throw new Error('Invalid ZIP64 end record.');
  }
  const count = zip64Number(end, 32);
  const size = zip64Number(end, 40);
  const start = zip64Number(end, 48);
  if (end.getUint32(16, true) || end.getUint32(20, true) || zip64Number(end, 24) !== count) {
    throw new Error('Multi-volume ZIP64 archives are unsupported.');
  }
  if (start + size !== position || size < count * 46 || (!count && (start || size))) {
    throw new Error('Invalid ZIP64 central directory offset or size.');
  }
  return { start, size, count };
}

function zipFooter(tail, base) {
  let found;
  let reason = 'Missing ZIP end record or truncated archive.';
  for (let p = tail.byteLength - 22; p >= 0; p--) {
    if (tail.getUint32(p, true) !== 0x06054b50) continue;
    // Signature bytes can also appear in comments. Check both boundaries.
    if (p + 22 + tail.getUint16(p + 20, true) !== tail.byteLength) continue;
    const disk = tail.getUint16(p + 4, true);
    const startDisk = tail.getUint16(p + 6, true);
    const localCount = tail.getUint16(p + 8, true);
    const count = tail.getUint16(p + 10, true);
    const size = tail.getUint32(p + 12, true);
    const start = tail.getUint32(p + 16, true);
    const adjacent = start + size === base + p;
    if (!adjacent && p >= 20 && tail.getUint32(p - 20, true) === 0x07064b50) {
      if (found) throw new Error('Ambiguous ZIP end records.');
      found = { locator: p - 20 };
    } else if ([disk, startDisk].includes(0xffff) || size === 0xffffffff ||
        start === 0xffffffff || (count === 0xffff && localCount !== count)) {
      reason = 'Missing ZIP64 locator.';
    } else if (disk || startDisk || localCount !== count) {
      reason = 'Multi-volume ZIP archives are unsupported.';
    } else if (!adjacent || size < count * 46 || (!count && (size || start))) {
      reason = 'Invalid ZIP central directory offset, size or entry count.';
    } else {
      if (found) throw new Error('Ambiguous ZIP end records.');
      found = { start, size, count };
    }
  }
  if (!found) throw new Error(reason);
  return found;
}

function zipNameCrc(bytes) {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
    }
  }
  return ~crc >>> 0;
}

function zipName(view, p, nameSize, extraSize, index, directoryStart) {
  if (!nameSize) throw new Error(`Missing ZIP filename at entry ${index}.`);
  const raw = new Uint8Array(view.buffer, p + 46, nameSize);
  const flagged = view.getUint16(p + 8, true) & 0x800;
  let bytes = raw;
  let crc;
  let disk = view.getUint16(p + 34, true);
  let compressed = view.getUint32(p + 20, true);
  let local = view.getUint32(p + 42, true);
  const largeFile = view.getUint32(p + 24, true) === 0xffffffff;
  let extended = false;
  let pos = p + 46 + nameSize;
  const end = pos + extraSize;
  while (pos < end) {
    if (pos + 4 > end) throw new Error(`Truncated ZIP extra field at entry ${index}.`);
    const kind = view.getUint16(pos, true);
    const size = view.getUint16(pos + 2, true);
    pos += 4;
    if (pos + size > end) throw new Error(`Invalid ZIP extra field size at entry ${index}.`);
    if (kind === 0x0001) {
      if (extended) throw new Error('Duplicate ZIP64 extra field.');
      extended = true;
      // ZIP64 replaces only fields whose 32/16-bit version is at its limit.
      let at = pos;
      const next = width => {
        if (at + width > pos + size) throw new Error('Truncated ZIP64 entry field.');
        const value = width === 8 ? zip64Number(view, at) : view.getUint32(at, true);
        at += width;
        return value;
      };
      if (largeFile) next(8);
      if (compressed === 0xffffffff) compressed = next(8);
      if (local === 0xffffffff) local = next(8);
      if (disk === 0xffff) disk = next(4);
    }
    // A renamed entry may retain a stale Info-ZIP Unicode Path field.
    if (!flagged && kind === 0x7075 && size >= 5 && view.getUint8(pos) === 1) {
      crc ??= zipNameCrc(raw);
      if (view.getUint32(pos + 1, true) === crc) {
        if (bytes !== raw) throw new Error(`Ambiguous Unicode paths at ZIP entry ${index}.`);
        bytes = new Uint8Array(view.buffer, pos + 5, size - 5);
      }
    }
    pos += size;
  }
  if (!extended && (largeFile || compressed === 0xffffffff || local === 0xffffffff || disk === 0xffff)) {
    throw new Error('Missing ZIP64 entry field.');
  }
  if (disk) throw new Error(`Multi-volume ZIP entry ${index} is unsupported.`);
  if (local + 30 + compressed > directoryStart) throw new Error(`Invalid ZIP data range at entry ${index}.`);
  if (!bytes.length) throw new Error(`Missing ZIP filename at entry ${index}.`);
  try {
    // Some writers omit bit 11. Accept valid UTF-8, never guess a legacy code page.
    return zipUtf8.decode(bytes);
  } catch {
    throw new Error(`Invalid UTF-8 filename at ZIP entry ${index}. Repack with UTF-8 names.`);
  }
}

/** List paths from a single-volume ZIP Blob or File without extracting data. */
export async function zipPaths(blob) {
  // A 22-byte end record can have a 65,535-byte comment and a ZIP64 locator.
  const base = Math.max(0, blob.size - (20 + 22 + 0xffff));
  const tail = new DataView(await blob.slice(base).arrayBuffer());
  const footer = zipFooter(tail, base);
  const { start, size, count } = footer.locator === undefined ? footer :
    await extendedDirectory(blob, tail, footer.locator, base);
  if (size > zipDirectoryLimit) throw new Error('ZIP central directory exceeds 48 MiB.');
  if (count > 300_000) throw new Error('ZIP exceeds 300,000 entries.');
  const view = new DataView(await blob.slice(start, start + size).arrayBuffer());
  const paths = [];
  let p = 0;
  for (let index = 1; index <= count; index++) {
    if (p + 46 > size || view.getUint32(p, true) !== 0x02014b50) {
      throw new Error(`Invalid ZIP central directory header at entry ${index}.`);
    }
    const nameSize = view.getUint16(p + 28, true);
    const extraSize = view.getUint16(p + 30, true);
    const next = p + 46 + nameSize + extraSize + view.getUint16(p + 32, true);
    if (next > size) throw new Error(`Truncated ZIP directory entry ${index}.`);
    const name = zipName(view, p, nameSize, extraSize, index, start);
    const attributes = view.getUint32(p + 38, true);
    const unix = [3, 19].includes(view.getUint8(p + 5));
    const directory = (attributes & 0x10) || (unix && (attributes >>> 28) === 4);
    paths.push(directory && !name.endsWith('/') ? name + '/' : name);
    p = next;
  }
  if (p !== size) throw new Error('Unexpected data after ZIP directory entries.');
  return paths;
}
