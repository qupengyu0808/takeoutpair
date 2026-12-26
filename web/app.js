const $ = id => document.getElementById(id);
const labels = {
  en: {
    lang:'中文', title:'Library check', intro:'Check Google Photos Takeout filenames for photos and videos missing their JSON metadata.',
    zip:'Add ZIP files', folder:'Folder', paste:'Paste list', drop:'Or drop all ZIPs from one export here',
    inputs:'Sources', local:'Names stay on this device. No uploads, extraction or file changes.',
    guide:'How it works', download:'Export JSON', close:'Close', remove:'Remove', reset:'Clear all',
    clearDemo:'Clear demo', demo:'Load demo', demoHint:'Sample export. Add your files to replace it.',
    empty:'Add ZIPs, a folder or a path list to begin.', tip:'Add all parts of the same export before reviewing gaps.',
    instructions:'One relative path per line. Include folders to keep albums separate.', add:'Check paths', list:'Path list',
    all:'All', paired:'Paired', missing:'Missing JSON', orphan:'Orphan JSON', review:'Review', album:'Album',
    cross:'Across sources', files:'entries', hide:'Hide', more:'Show more', search:'Search files or folders',
    caption:'media files paired', both:'across sources',
    noResults:'No files match this filter.', none:'No supported photos, videos or metadata found.',
    error:'Could not add this batch. Current results are unchanged.', loading:'Reading filenames…',
    ignored:'Unrecognized files skipped', bad:'Select one or more .zip files.', blank:'Enter one or more relative paths.',
    next:'Next', prev:'Previous', media:'Media', sidecars:'JSON', show:'Show all paths', back:'Show all results',
    reasons:{
      legacy:'Direct .json', supplemental:'Full suffix', clipped:'Shortened suffix', shifted:'Number moved',
      'shifted-clipped':'Number moved + short suffix', 'no-media':'No matching media', 'no-json':'No matching JSON',
      'multiple-media':'Competing media', 'multiple-json':'Competing JSON files', multiple:'Several candidates',
      prefix:'46-character prefix only', stem:'No media extension', case:'Letter case differs', album:'Album metadata'
    },
    hints:{
      paired:'One media filename and one JSON name agree in the same folder. This checks names only.',
      missing:'Check the remaining ZIPs. An edited image or Live Photo video may have no separate sidecar.',
      orphan:'Look in other parts of this export for the missing media file.',
      review:'Compare the candidates manually, including the JSON title. No pair was assigned.',
      album:'This name suggests album metadata. It does not count against media coverage.'
    },
    help:[
      ['Add one complete export','Select all its ZIPs together or add them in batches. Each addition rechecks earlier sources. Include a folder or a path list only if it belongs to the same export. Repeated paths count as separate files.'],
      ['Read the evidence','Expand any row for original paths and source numbers. The meter counts paired media, missing JSON and media under review. Orphans and album records do not increase the media count. Export JSON saves the complete report, including paths hidden by filters.'],
      ['Recognize naming changes','The checker matches a media extension plus .json or a full or shortened .supplemental-metadata suffix. For example, beach.jpg.suppl(2).json can match beach(2).jpg. Different albums stay separate.'],
      ['Know the limits','Only names are compared. Dates, EXIF and JSON contents are never inspected. Use single-volume UTF-8 ZIP or standard ZIP64. Folders keep their selected root name. The queue accepts 300,000 entries and 32 Mi characters in total.']
    ]
  },
  zh: {
    lang:'English', title:'相册配对检查', intro:'根据 Google 相册导出的文件名，找出缺少 JSON 元数据的照片和视频。',
    zip:'添加 ZIP 压缩包', folder:'选文件夹', paste:'粘贴清单', drop:'也可将同一次导出的多个 ZIP 拖到这里',
    inputs:'数据来源', local:'仅在本机核对路径，无需上传、解压或修改照片。',
    guide:'使用说明', download:'导出 JSON', close:'关闭', remove:'移除', reset:'清空',
    clearDemo:'清空示例', demo:'载入示例', demoHint:'当前为示例，添加文件后自动替换。', empty:'添加 ZIP、文件夹或路径清单开始检查。', tip:'请添加同一次导出的全部分包，再检查缺失项。',
    instructions:'每行填写一条相对路径。请保留目录名，以区分不同相册。', add:'检查路径', list:'路径清单',
    all:'全部', paired:'已配对', missing:'缺少 JSON', orphan:'孤立 JSON', review:'待复核', album:'相册',
    cross:'跨来源', files:'项', hide:'收起', more:'显示更多', search:'搜索文件或目录',
    caption:'个媒体文件已配对', both:'对分布在不同来源',
    noResults:'没有符合筛选条件的文件。', none:'未找到支持的照片、视频或元数据。', error:'本次添加失败，原有结果不变。',
    ignored:'个未识别文件已跳过', loading:'正在读取文件名…', bad:'请选择一个或多个 .zip 文件。', blank:'请填写至少一条相对路径。',
    next:'下一页', prev:'上一页', media:'媒体', sidecars:'JSON', show:'显示全部路径', back:'查看全部结果',
    reasons:{
      legacy:'直接附加 .json', supplemental:'完整后缀', clipped:'后缀已截短', shifted:'序号位置变化',
      'shifted-clipped':'序号移位、后缀截短', 'no-media':'无对应媒体文件', 'no-json':'无对应 JSON 文件',
      'multiple-media':'多个候选媒体', 'multiple-json':'多个候选 JSON', multiple:'多组候选文件',
      prefix:'仅前 46 个字符相同', stem:'缺少媒体扩展名', case:'名称大小写不同', album:'相册元数据'
    },
    hints:{
      paired:'此目录中只有一对路径符合命名规则。文件内容未经核验。',
      missing:'请先补齐所有 ZIP。编辑后另存的图片或实况照片视频可能没有单独的 JSON。',
      orphan:'请在同一批导出的其他压缩包中查找对应的照片或视频。',
      review:'请手动核对候选文件和 JSON 的 title 字段。这里尚未建立配对。',
      album:'名称符合相册级元数据规则，不纳入媒体文件配对率。'
    },
    help:[
      ['先集齐一次导出的所有文件','可一次或分批添加多个 ZIP。每次添加都会重新核对所有来源。请勿混用不同批次的导出文件，重复添加同名文件会触发复核。'],
      ['核对原始路径','展开结果，查看每个文件的来源编号和原始路径。进度条按媒体文件统计已配对、缺少 JSON 和待复核的数量。孤立 JSON 和相册信息不占媒体总数。导出 JSON 会保留全部结果，包括筛选掉的路径。'],
      ['识别命名变化','支持直接追加 .json、完整或截短的 .supplemental-metadata 后缀和序号移位。例如，海边.jpg.suppl(2).json 可匹配海边(2).jpg。不同相册分开检查。'],
      ['了解边界','仅核对文件名，不读取日期、EXIF 或 JSON 内容。支持使用 UTF-8 文件名的单卷标准 ZIP、常规 ZIP64。选择文件夹会保留根目录名称。所有来源合计最多 30 万条、32 Mi 字符。']
    ]
  }
};
const icons = {
  zip:'M5 3h14v18H5z M11 3v2h2v3h-2v3h2v3h-2v3h2',folder:'M3 6V5h6l3 3h9v12H3z M3 11h18',
  list:'M7 6h14M7 12h14M7 18h14M3 6h.2M3 12h.2M3 18h.2',
  save:'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5',help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 5 2q-2 1-2 3M12 17h.1',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0m-2 5 6 6',close:'m6 6 12 12M6 18 18 6',
  shield:'M4 5l8-3 8 3v6q0 7-8 11-8-4-8-11ZM8.5 11l2.5 3 5-5',
  photo:'M3 4h18v16H3ZM3 16l5-5 5 5 3-3 5 5M17 9a1 1 0 1 1-2 0 1 1 0 1 1 2 0',
  film:'M3 4h18v16H3zM3 8h18M8 4v4m7-4v4m-5 4 4 2-4 2Z',
  json:'M9 3q-3 0-3 3v3q0 3-3 3 3 0 3 3v3q0 3 3 3M15 3q3 0 3 3v3q0 3 3 3-3 0-3 3v3q0 3-3 3',
  arrow:'m6 9 6 6 6-6', link:'M10 14l4-4m-6 1-3 3a4 4 0 1 0 5 6l4-4m-4-8 4-4a4 4 0 1 1 6 5l-4 4'
};
function el(tag, text, css) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (css) node.className = css;
  return node;
}
function icon(key, target = el('i')) {
  target.setAttribute('aria-hidden', 'true');
  target.innerHTML = '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="' + icons[key] + '"/></svg>';
  return target;
}
function button(label, callback, css) {
  const node = el('button', label, css);
  node.onclick = callback;
  return node;
}
const format = n => n.toLocaleString();
const show = value => value.replace(/[\p{Cc}\p{Bidi_Control}\u2028\u2029]/gu,
  c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));

function example() {
  const paths = [
    ['Coastline/IMG_2083(1).HEIC','Coastline/IMG_2095.HEIC','Coastline/IMG_2095.HEIC.json',
      'Coastline/IMG_2108.JPG','Coastline/IMG_2108.JPG.json','Photos from 2025/PXL_20250608_174526001.mp4',
      'Photos from 2025/PXL_20250608_174526001.mp4.supplemental-metada.json',
      'Photos from 2025/DSC_8642.jpg.json','Summer camp/DSC_1063.JPG','Summer camp/DSC_1063.JPG.json',
      'Coastline/metadata.json','Photos from 2025/IMG_8247.JPG','Coastline/IMG_2119.HEIC'],
    ['Coastline/IMG_2083.HEIC.supplemental-metadata(1).json','Coastline/IMG_2108.JPG.supplemental-metadata.json',
      'Coastline/IMG_2119.HEIC.supplemental-metadata.json','Summer camp/DSC_1064.JPG','Summer camp/DSC_1064.JPG.json',
      'Photos from 2025/IMG_8248.JPG','Photos from 2025/IMG_8248.JPG.supplemental-metadata.json',
      'Photos from 2025/IMG_8249.JPG','Photos from 2025/IMG_8249.JPG.supplemental-metadata.json',
      'Summer camp/DSC_1072.JPG','Summer camp/DSC_1072.JPG.json','Summer camp/metadata.json']
  ];
  return paths.map((files,i) => ({ kind:'zip', name:`takeout-00${i+1}.zip`, paths:files.map(n => 'Takeout/Google Photos/' + n) }));
}

let lang = navigator.language.startsWith('zh') ? 'zh' : 'en';
let t, demo = true, busy = false, issue = '', filter = 'all', page = 0, seq = 0;
let sources = example(), report = audit(sources), filtered = report.rows;
const perPage = 40;
const crossed = row => row.status === 'paired' && row.media[0].source !== row.sidecars[0].source;

function translate() {
  t = labels[lang];
  document.documentElement.lang = lang === 'zh' ? 'zh-CN' : 'en';
  document.title = 'TakeoutPair · ' + t.title;
  document.querySelectorAll('[data-i]').forEach(node => node.textContent = t[node.dataset.i]);
  $('lang').textContent = t.lang;
  $('close').setAttribute('aria-label', t.close);
  $('find').placeholder = t.search;
  $('find').setAttribute('aria-label', t.search);
  $('paths').setAttribute('aria-label', t.paste);
  $('filters').setAttribute('aria-label', t.title);
  render();
}

function rowView(row) {
  const first = row.media[0] || row.sidecars[0];
  const parts = first.path.split('/');
  const name = parts.pop();
  const item = el('details');
  const head = el('summary');
  const type = !row.media.length ? 'json' : /\.(mp4|mov|mkv|webm|m4v|avi|wmv)$/i.test(name) ? 'film' : 'photo';
  const token = el('span', null, 'token ' + type);
  token.append(icon(type));
  const file = el('div', null, 'file');
  file.append(el('b', show(name)), el('span', show(parts.at(-1) || sources[first.source-1].name)));
  const reason = el('span', t.reasons[row.reason], 'reason');
  if (crossed(row)) {
    const marker = el('span', null, 'marker');
    marker.title = t.cross;
    marker.append(icon('link'));
    reason.append(marker);
  }
  head.append(token, file, reason, el('span', t[row.status], 'pill ' + row.status), icon('arrow'));
  const detail = el('div', null, 'detail');
  function expand() {
    detail.append(el('p', t.reasons[row.reason] + ' · ' + t.hints[row.status]));
    for (const key of ['media','sidecars']) {
      const values = row[key];
      if (!values.length) continue;
      detail.append(el('strong', t[key] + ' · ' + format(values.length)));
      let count = 0;
      function nextBatch() {
        const end = Math.min(values.length, count + 20);
        while (count < end) {
          const { source, path } = values[count++];
          const line = el('div', null, 'proof');
          line.append(el('small', `#${source}  ${show(sources[source-1].name)}`), el('code', show(path)));
          section.append(line);
        }
        if (count < values.length) {
          const more = button(t.more, () => { more.remove(); nextBatch(); }, 'subtle');
          section.append(more);
        }
      }
      const section = el('div');
      detail.append(section);
      nextBatch();
    }
  }
  item.ontoggle = () => { if (item.open && !detail.childElementCount) expand(); };
  item.append(head, detail);
  return item;
}

function updateRows() {
  const target = $('results');
  target.replaceChildren();
  $('pager').replaceChildren();
  const first = page * perPage;
  const end = Math.min(first + perPage, filtered.length);
  for (const row of filtered.slice(first, end)) target.append(rowView(row));
  if (!filtered.length) {
    const empty = el('div', null, 'empty');
    empty.append(el('p', !sources.length ? t.empty : !report.rows.length ? t.none : t.noResults));
    if (report.rows.length) empty.append(button(t.back, () => { $('find').value = ''; choose('all'); }, 'subtle'));
    target.append(empty);
  }
  const range = filtered.length ? `${format(first + 1)}–${format(end)} / ${format(filtered.length)}` : '0';
  $('status').textContent = range;
  if (filtered.length <= perPage) return;
  function go(step) {
    page += step;
    updateRows();
    document.querySelector('.toolbar').scrollIntoView({ block:'start' });
  }
  const before = button(t.prev, () => go(-1));
  const after = button(t.next, () => go(1));
  before.disabled = !first;
  after.disabled = end === filtered.length;
  $('pager').append(before, el('span', range), after);
}

function applySearch() {
  page = 0;
  const query = $('find').value.normalize().toLowerCase();
  const hit = item => item.path.normalize().toLowerCase().includes(query) ||
    sources[item.source - 1].name.normalize().toLowerCase().includes(query);
  filtered = (!query && filter === 'all') ? report.rows : report.rows.filter(row => {
    if (filter === 'cross' ? !crossed(row) : filter !== 'all' && filter !== row.status) return false;
    return !query || row.media.some(hit) || row.sidecars.some(hit);
  });
  updateRows();
}
function choose(next) {
  filter = next;
  for (const node of document.querySelectorAll('[data-filter]')) {
    node.setAttribute('aria-pressed', String(node.dataset.filter === next));
  }
  applySearch();
}

function render() {
  const s = report.summary;
  $('reset').textContent = demo ? t.clearDemo : sources.length ? t.reset : t.demo;
  $('tip').textContent = demo ? t.demoHint : t.tip;
  $('sources').replaceChildren();
  sources.forEach((source, i) => {
    const li = el('li');
    const text = el('div');
    const name = el('b', show(source.name));
    name.title = name.textContent;
    text.append(name, el('small', `#${i+1} · ${format(source.paths.length)} ${t.files}`));
    const remove = button(null, () => setSources(sources.filter((_,j) => j !== i), demo && sources.length > 1), 'subtle');
    remove.append(icon('close'));
    remove.setAttribute('aria-label', t.remove + ' ' + name.textContent);
    li.append(icon(source.kind), text, remove);
    $('sources').append(li);
  });
  $('message').hidden = !issue && !busy;
  $('message').textContent = busy ? t.loading : issue ? t.error + ' ' + show(issue) : '';
  $('overview').hidden = !sources.length;
  $('ratio').textContent = format(s.paired) + ' / ' + format(s.media);
  $('caption').textContent = t.caption;
  $('across').hidden = !s.crossSource;
  $('across').replaceChildren(icon('link'), el('span', format(s.crossSource) + ' ' + t.both));
  $('across').dataset.filter = 'cross';
  $('across').onclick = () => choose(filter === 'cross' ? 'all' : 'cross');
  const meter = $('meter');
  meter.replaceChildren();
  for (const [key, count] of [['paired',s.paired],['missing',s.missing],['review',s.media-s.paired-s.missing]]) {
    if (!count) continue;
    const part = el('div', null, key);
    part.style.flex = count;
    part.title = t[key] + ' · ' + format(count);
    meter.append(part);
  }
  $('filters').replaceChildren();
  for (const key of ['all','paired','missing','orphan','review','album']) {
    const btn = button(t[key], () => choose(key), key);
    btn.dataset.filter = key;
    btn.append(el('span', format(key === 'all' ? report.rows.length : s[key])));
    $('filters').append(btn);
  }
  $('ignored').textContent = s.ignored ? (lang === 'zh' ? format(s.ignored) + ' ' + t.ignored : t.ignored + ' · ' + format(s.ignored)) : '';
  for (const control of document.querySelectorAll('aside button')) control.disabled = busy;
  $('download').disabled = busy || !sources.length;
  choose(filter);
}
function setSources(next, isDemo = false) {
  const result = audit(next);
  sources = next;
  report = result;
  demo = isDemo;
  $('find').value = '';
  filter = 'all';
  issue = '';
  if (!busy) render();
}

// Apply a batch atomically. A corrupt archive must not produce an apparently
// complete report for only the remaining parts.
async function add(load) {
  if (busy) return;
  busy = true;
  render();
  try {
    const next = demo ? [] : [...sources];
    let room = maxEntries - next.reduce((sum, s) => sum + s.paths.length, 0);
    let chars = 0;
    for (const s of next) for (const path of s.paths) chars += path.length;
    for await (const source of load()) {
      room -= source.paths.length;
      if (room < 0) throw new Error('Combined input exceeds 300,000 entries.');
      for (const path of source.paths) chars += path.length;
      if (chars > 32 * 1024 * 1024) throw new Error('Combined paths exceed 32 Mi characters.');
      next.push(source);
    }
    setSources(next);
    return true;
  } catch (error) {
    issue = error.message;
    return false;
  } finally {
    busy = false;
    render();
  }
}
function addZips(files) {
  if (!files.length) return;
  add(async function*() {
    for (const file of files) {
      if (!/\.zip$/i.test(file.name)) throw new Error(t.bad);
      try { yield { name:file.name, kind:'zip', paths:await zipPaths(file) }; }
      catch (error) { throw new Error(file.name + ' · ' + error.message); }
    }
  });
}

document.querySelectorAll('[data-icon]').forEach(n => icon(n.dataset.icon, n));
$('lang').onclick = () => { lang = lang === 'zh' ? 'en' : 'zh'; translate(); };
$('reset').onclick = () => sources.length ? setSources([]) : setSources(example(), true);
$('pickZip').onclick = () => $('zips').click();
$('zips').onchange = e => { addZips([...e.target.files]); e.target.value = ''; };
$('pickFolder').onclick = () => $('dir').click();
$('dir').onchange = e => {
  const paths = Array.from(e.target.files, file => file.webkitRelativePath);
  e.target.value = '';
  if (!paths.length) return;
  add(function*() {
    if (!paths[0]) throw new Error('This browser does not support folder selection.');
    yield { name:paths[0].split('/')[0], kind:'folder', paths };
  });
};
window.ondragover = e => {
  if (!e.dataTransfer.types.includes('Files')) return;
  e.preventDefault();
  $('importer').classList.add('dropping');
};
window.ondragleave = () => $('importer').classList.remove('dropping');
window.ondrop = e => {
  if (!e.dataTransfer.types.includes('Files')) return;
  e.preventDefault();
  $('importer').classList.remove('dropping');
  if (!busy && !$('modal').open) addZips([...e.dataTransfer.files]);
};
function openModal(list) {
  $('heading').textContent = list ? t.paste : t.guide;
  $('list').hidden = !list;
  $('help').hidden = list;
  $('help').replaceChildren();
  if (!list) for (const [title, body] of t.help) $('help').append(el('b', title), el('p', body));
  $('modal').showModal();
  $('modal').scrollTop = 0;
  if (list) $('paths').focus();
}
$('guide').onclick = () => openModal(false);
$('paste').onclick = () => openModal(true);
$('close').onclick = () => $('modal').close();
$('list').onsubmit = async e => {
  e.preventDefault();
  $('modal').close();
  const ok = await add(function*() {
    const paths = parseList($('paths').value);
    if (!paths.length) throw new Error(t.blank);
    yield { kind:'list', name:t.list + ' ' + (++seq), paths };
  });
  if (ok) $('paths').value = '';
};
$('find').oninput = applySearch;
$('download').onclick = () => {
  const link = el('a');
  link.href = URL.createObjectURL(new Blob([JSON.stringify(report) + '\n'], {type:'application/json'}));
  link.download = demo ? 'takeoutpair-demo.json' : 'takeoutpair.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
};
translate();
