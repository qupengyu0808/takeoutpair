const mediaType = /\.(?:avif|bmp|dng|gif|heic|heif|jpe?g|jxl|png|tiff?|webp|arw|cr[23]|nef|orf|raf|rw2|pef|srw|3gp[p2]?|avi|m2t[s]?|m4v|mkv|mov|mp[4g]|mpeg|mts|webm|wmv|mod|tod|asf|divx)$/i;
const albumNames = /^(?:metadata|album|metadaten|métadonnées|metadatos|metadados|metadati|元数据|中繼資料|メタデータ|메타데이터)\.json$/iu;
const supplemental = '.supplemental-metadata';
const number = /\(\d+\)$/;
export const maxEntries = 300_000;

export function parseList(text) {
  if (text.length > 32 * 1024 * 1024) throw new Error('Path list exceeds 32 Mi characters.');
  const lines = text.replace(/^\ufeff/, '').split(/\r?\n/, maxEntries + 2);
  if (lines.at(-1) === '') lines.pop();
  if (lines.length > maxEntries) throw new Error('Path list exceeds 300,000 lines.');
  return lines.filter(Boolean).map(path => path.replaceAll('\\', '/'));
}

function parts(path) {
  const clean = path.replace(/^(?:\.\/)+/, '');
  if (!clean || clean.startsWith('/') || /^[a-z]:[/\\]/i.test(clean) ||
      clean.includes('\0') || clean.includes('//') || /(?:^|\/)\.{1,2}(?=\/|$)/.test(clean)) {
    throw new Error('Expected a relative path without . or .. components.');
  }
  const cut = clean.lastIndexOf('/') + 1;
  // Join shards at the Photos library, never by filename across unrelated albums.
  const dir = clean.slice(0, cut).normalize('NFC')
    .replace(/^(?:(?:[^/]+\/)?Takeout\/)?(?:Google Photos|Google 相册|Google 相簿|Google フォト|Google Fotos)\//, '');
  return { dir, name: clean.slice(cut).normalize('NFC') };
}

// Return the expected media name. Preserve the exact duplicate index, including
// leading zeros. Stripping it outright could pair a copy with the original.
function decodeSidecar(name) {
  let base = name.slice(0, -5);
  let index = base.match(number)?.[0];
  if (index) base = base.slice(0, -index.length);
  const dot = base.lastIndexOf('.');
  let rule = 'legacy';
  if (dot > 0 && supplemental.startsWith(base.slice(dot).toLowerCase())) {
    rule = base.length - dot === supplemental.length ? 'supplemental' : 'clipped';
    base = base.slice(0, dot);
    if (!index) {
      index = base.match(number)?.[0];
      if (index) base = base.slice(0, -index.length);
    }
  }
  const ext = mediaType.exec(base);
  if (ext) {
    if (index) {
      base = base.slice(0, ext.index) + index + ext[0];
      rule = rule === 'clipped' ? 'shifted-clipped' : 'shifted';
    }
    return { name: base, rule };
  }
  // Some exports omit the media extension. A stem alone is insufficient
  // evidence, especially for a Live Photo with both HEIC and MOV files.
  if (rule !== 'legacy' && name.toLowerCase().includes('.supp')) {
    return { name: base + (index || ''), rule: 'stem' };
  }
  // A 46-character name may have lost part of the extension. Keep the
  // resulting candidates in review even when just one file fits.
  if (!index && name.length <= 97 && Array.from(name.slice(0, -5)).length === 46) {
    return { name: name.slice(0, -5), rule: 'prefix' };
  }
}

function summarize(group) {
  const { media, sidecars, rule } = group;
  if (rule === 'album') return { status: 'album', reason: 'album', media, sidecars };
  if (media.length > 1 || sidecars.length > 1) {
    const reason = media.length > 1 && sidecars.length > 1 ? 'multiple'
      : media.length > 1 ? 'multiple-media' : 'multiple-json';
    return { status: 'review', reason, media, sidecars };
  }
  if (!media.length) return { status: 'orphan', reason: 'no-media', media, sidecars };
  if (!sidecars.length) return { status: 'missing', reason: 'no-json', media, sidecars };
  if (rule === 'prefix' || rule === 'stem') return { status: 'review', reason: rule, media, sidecars };
  if (group.mediaName !== group.expected) return { status: 'review', reason: 'case', media, sidecars };
  return { status: 'paired', reason: rule, media, sidecars };
}

/** Audit one export. Each source has a display name and an array of relative paths. */
export function audit(sources) {
  if (!Array.isArray(sources)) throw new TypeError('Expected an array of sources.');
  const summary = { media: 0, sidecars: 0, paired: 0, crossSource: 0, missing: 0,
    orphan: 0, review: 0, album: 0, ignored: 0 };
  const groups = new Map();
  const prefixes = new Set();
  const stems = new Map();
  const albums = [];
  const unrecognizedJson = [];
  let count = 0;
  let length = 0;
  for (const [i, source] of sources.entries()) {
    if (typeof source?.name !== 'string' || !Array.isArray(source.paths)) {
      throw new TypeError('Each source needs a name and an array of paths.');
    }
    count += source.paths.length;
    if (count > maxEntries) throw new Error('Combined input exceeds 300,000 entries.');
    for (const path of source.paths) {
      if (typeof path !== 'string') throw new Error('Expected a path string.');
      length += path.length;
      if (length > 32 * 1024 * 1024) throw new Error('Combined paths exceed 32 Mi characters.');
      if (!path || path.endsWith('/')) continue;
      if (path.length > 65_535) throw new Error('A single path exceeds 65,535 characters.');
      let parsed;
      try { parsed = parts(path); }
      catch (error) { throw new Error(`Source ${i + 1}, ${JSON.stringify(path.slice(0, 120))}. ${error.message}`); }
      const { dir, name } = parsed;
      const item = { source: i + 1, path };
      if (name.startsWith('._') || /(?:^|\/)__MACOSX\//.test(dir)) { summary.ignored++; continue; }
      if (albumNames.test(name)) {
        albums.push({ media: [], sidecars: [item], rule: 'album' });
        continue;
      }
      const isMedia = mediaType.test(name);
      const json = /\.json$/i.test(name) && decodeSidecar(name);
      if (!isMedia && !json) {
        if (/\.json$/i.test(name)) unrecognizedJson.push(item);
        summary.ignored++;
        continue;
      }
      const expected = isMedia ? name : json.name;
      const lookup = dir + expected.toLowerCase();
      const key = !isMedia && json.rule === 'stem' ? '\0' + lookup : lookup;
      if (!groups.has(key)) groups.set(key, { dir, expected, media: [], sidecars: [] });
      const g = groups.get(key);
      if (isMedia) {
        g.media.push(item);
        g.mediaName = name;
        summary.media++;
      } else {
        g.sidecars.push(item);
        g.expected = expected;
        g.rule = json.rule;
        if (json.rule === 'stem') stems.set(lookup, g);
        if (json.rule === 'prefix' ||
            (json.rule === 'legacy' && expected.length <= 92 && Array.from(expected).length === 46)) {
          prefixes.add(key);
        }
        summary.sidecars++;
      }
    }
  }

  // Group all competing candidates before assigning a match. A single file
  // can bridge a shortened prefix, an extensionless stem and an exact pair.
  if (prefixes.size || stems.size) {
    function root(group) {
      while (group.parent) {
        group.parent = group.parent.parent || group.parent;
        group = group.parent;
      }
      return group;
    }
    function link(group, candidate, rule) {
      const from = root(group);
      const to = root(candidate);
      if (from !== to) from.parent = to;
      to.rule = rule;
    }
    for (const [key, group] of groups) {
      if (!group.media.length) continue;
      if (stems.size) {
        const stem = group.dir + group.mediaName.replace(mediaType, '').toLowerCase();
        if (stems.has(stem)) link(group, stems.get(stem), 'stem');
      }
      if (!prefixes.size || group.mediaName.length <= 46) continue;
      const prefix = group.dir + Array.from(group.mediaName.slice(0, 92)).slice(0, 46).join('').toLowerCase();
      if (prefix !== key && prefixes.has(prefix)) link(group, groups.get(prefix), 'prefix');
    }
    for (const [key, group] of groups) {
      if (!group.parent) continue;
      const target = root(group);
      for (const item of group.media) target.media.push(item);
      for (const item of group.sidecars) target.sidecars.push(item);
      groups.delete(key);
    }
  }

  const rows = [];
  for (const group of [...groups.values(), ...albums]) {
    const row = summarize(group);
    summary[row.status]++;
    if (row.status === 'paired' && row.media[0].source !== row.sidecars[0].source) summary.crossSource++;
    rows.push(row);
  }
  return {
    sources: sources.map(({ name, paths }, i) => ({ id: i + 1, name, entries: paths.length })),
    summary, rows, unrecognizedJson
  };
}
