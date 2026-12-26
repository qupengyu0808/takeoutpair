import test from 'node:test';
import assert from 'node:assert/strict';
import { audit, maxEntries, parseList } from '../lib/pair.mjs';

function check(...paths) {
  return audit([{ name: 'sample', paths }]);
}

test('matches old, current and clipped supplemental suffixes', () => {
  const file = 'PXL_20240817_202602411.mp4';
  const suffix = '.supplemental-metadata';
  for (let n = 0; n <= suffix.length; n++) {
    const json = file + suffix.slice(0, n) + '.json';
    const { rows } = check(file, json);
    assert.equal(rows.length, 1);
    assert.equal(rows[0].status, 'paired');
    assert.equal(rows[0].reason, n === 0 ? 'legacy' : n === suffix.length ? 'supplemental' : 'clipped');
    assert.equal(rows[0].sidecars[0].path, json);
  }
});

test('relocates duplicate numbers on either side of the metadata suffix', () => {
  for (const json of [
    '2025-04-28.jpg.supplemental-metadata(3516).json',
    '2025-04-28.jpg.supple(3516).json',
    '2025-04-28.jpg(3516).json',
    '2025-04-28.jpg(3516).supplemental-metadata.json',
    '2025-04-28(3516).jpg.json',
  ]) {
    const { summary, rows } = check('2025-04-28.jpg', '2025-04-28(3516).jpg', json);
    assert.equal(summary.paired, 1);
    assert.equal(summary.missing, 1);
    assert.equal(rows.find(r => r.status === 'paired').media[0].path, '2025-04-28(3516).jpg');
  }
  assert.equal(check('A(1).jpg', 'A.jpg(01).json').summary.paired, 0);
  assert.equal(check('A(2).jpg', 'A.jpg(1).json').summary.paired, 0);
  assert.equal(check('A.jpg', 'A.jpg(1).json').summary.paired, 0);
});

test('does not invent matches from a short stem or an edited variant', () => {
  const { summary, unrecognizedJson } = check('x.jpg', 'x.mp4', 'x.json', 'x-edited.JPG', 'x.jpg.support.json', 'x.jpg.json');
  assert.equal(summary.paired, 1);
  assert.equal(summary.missing, 2);
  assert.deepEqual(unrecognizedJson.map(e => e.path), ['x.json', 'x.jpg.support.json']);
});

test('matches clips across ZIPs and keeps both original paths and input numbers', () => {
  const paths = ['Takeout/Google Photos/Spring/img(2).HEIC', 'Summer/img(2).HEIC'];
  const metadata = 'part-2/Takeout/Google Photos/Spring/img.HEIC.suppl(2).json';
  const result = audit([{ name:'part1.zip', paths }, { name:'part2.zip', paths:[metadata] }]);
  assert.deepEqual(result.rows[0], {
    status:'paired', reason:'shifted-clipped',
    media:[{ source:1, path:paths[0] }], sidecars:[{ source:2, path:metadata }],
  });
  assert.equal(result.summary.crossSource, 1);
  assert.equal(result.rows[1].status, 'missing');
});

test('keeps unrelated folders separate, including differently cased ones', () => {
  const result = check('Album/P.jpg', 'album/P.jpg.json', 'Elsewhere/P.jpg.json', 'Album/Sub/P.jpg');
  assert.equal(result.summary.paired, 0);
  assert.equal(result.summary.missing, 2);
  assert.equal(result.summary.orphan, 2);
});

test('handles NFC-equivalent names but sends case variants to review', () => {
  assert.equal(check('Vacancé/á.heic', 'Vacance\u0301/á.heic.json').summary.paired, 1);
  const { rows } = check('IMG.JPG', 'IMG.jpg.json');
  assert.equal(rows[0].status, 'review');
  assert.equal(rows[0].reason, 'case');
});

test('repeated filenames are evidence of ambiguity, even across sources', () => {
  const first = { name:'a.zip', paths:['a.jpg','a.jpg.json'] };
  const second = { name:'b.zip', paths:['a.jpg'] };
  for (const sources of [[first,second],[second,first]]) {
    const result = audit(sources);
    assert.equal(result.summary.paired, 0);
    assert.equal(result.rows[0].reason, 'multiple-media');
    assert.equal(result.rows[0].media.length, 2);
  }
  assert.equal(check('x.jpg','x.jpg.json','x.jpg.supplemental-metadata.json').rows[0].reason, 'multiple-json');
  assert.equal(check('x.jpg','x.jpg','x.jpg.json','x.jpg.json').rows[0].reason, 'multiple');
});

test('46-character media-name fragments are candidates, never automatic matches', () => {
  const prefix = '📷'.repeat(45) + '.';
  const json = prefix + '.json';
  const media = prefix + 'jpg';
  assert.equal(check(media, json).rows[0].reason, 'prefix');
  const two = check(media, prefix + 'mp4', json);
  assert.equal(two.rows.length, 1);
  assert.equal(two.rows[0].status, 'review');
  assert.equal(two.rows[0].media.length, 2);
  assert.equal(check(media, 'album/' + json).summary.paired, 0);
  const exact = 'a'.repeat(42) + '.jpg';
  assert.equal(check(exact, exact + '.json').summary.paired, 1);
  assert.equal(check(exact, exact + '.json', exact + '-extra.jpg').summary.review, 1);
});

test('an exact pair competing with a clipped name is not assigned by input order', () => {
  const prefix = 'q'.repeat(46);
  const full = prefix + '_new.jpg';
  const data = [full, full + '.json', prefix + '.json'];
  for (const paths of [data, [...data].reverse()]) {
    const { summary, rows } = check(...paths);
    assert.equal(summary.paired, 0);
    assert.equal(rows[0].reason, 'multiple-json');
    assert.equal(rows[0].sidecars.length, 2);
  }
});

test('keeps missing extensions in review, including Live Photo and moved-index candidates', () => {
  const one = check('trip(1).jpg', 'trip.supplemental-metadata(1).json');
  assert.equal(one.rows[0].reason, 'stem');
  assert.equal(one.summary.paired, 0);
  const many = check('trip.jpg', 'trip.mov', 'trip.supplemental-metadata.json', 'trip.jpg.json');
  assert.equal(many.rows.length, 1);
  assert.equal(many.rows[0].reason, 'multiple');
  const stem = 'x'.repeat(48);
  const paths = [stem + '.jpg', stem + '.supplemental-metadata.json', stem.slice(0, 46) + '.json'];
  for (const testPaths of [paths, [...paths].reverse()]) {
    const result = check(...testPaths);
    assert.equal(result.rows.length, 1);
    assert.equal(result.rows[0].reason, 'multiple-json');
  }
});

test('separates album names and ignores non-media and AppleDouble files', () => {
  const { summary } = check('metadata.json','MÉTADONNÉES.JSON','元数据.json','__MACOSX/P.jpg',
    'Photos/._photo.jpg','Photos/','notes.txt','x.jpg.json');
  assert.deepEqual(summary, { media:0, sidecars:1, paired:0, crossSource:0, missing:0,
    orphan:1, review:0, album:3, ignored:3 });
});

test('parses Windows lists, UTF-8 BOM, CRLF and blank lines without trimming names', () => {
  const list = parseList('\ufeff.\\Trips\\ a.mp4\r\n\r\nTrips\\ a.mp4.json\r\n');
  assert.deepEqual(list, ['./Trips/ a.mp4','Trips/ a.mp4.json']);
  assert.equal(check(...list).summary.paired, 1);
});

test('rejects malformed inputs and bounds large reports', () => {
  for (const path of ['/x.jpg','../x.jpg','a//b.jpg','D:/x.jpg','a/\0.jpg']) {
    assert.throws(() => check(path), /relative path/);
  }
  assert.throws(() => audit([{ name:'broken' }]), TypeError);
  assert.throws(() => check(3), /string/);
  assert.throws(() => check('x'.repeat(65536)), /65,535/);
  assert.throws(() => audit([{ name:'many', paths:new Array(maxEntries + 1) }]), /300,000/);
  assert.throws(() => parseList('\n'.repeat(maxEntries + 1)), /300,000/);
});

test('groups a heavily duplicated export without building pairwise candidates', () => {
  const copies = new Array(10000).fill('img.jpg');
  const { summary, rows } = check(...copies, ...copies.map(p => p + '.json'));
  assert.equal(summary.review, 1);
  assert.equal(rows[0].media.length, copies.length);
  assert.equal(rows[0].sidecars.length, copies.length);
});
