# TakeoutPair

[简体中文](README.zh-CN.md)

Check **one Google Photos Takeout export** before moving it to Immich or another library. Select all the ZIPs together to find photos with a missing JSON sidecar, metadata separated from its media, and competing filenames that need a closer look.

TakeoutPair compares paths locally. It reads ZIP directory records, leaves the archives packed, and never opens the photos or parses their JSON. The browser and command line share the same matching code and need no third-party packages.

**[Download ZIP](https://github.com/qupengyu0808/takeoutpair/archive/refs/heads/main.zip)** and open `index.html` after extracting it.

![Reviewing media and metadata pairs across two ZIP files](docs/preview.png)

## Try it offline

1. Save [index.html](index.html) using GitHub’s **Download raw file** button. Open the file in a browser. The demo has 11 media files, 9 pairs and 2 pairs spanning ZIPs.
2. Drop in the ZIPs from a single export. Adding your first source replaces the demo. Add more parts, an extracted folder or a pasted list as needed. Each change rechecks the full set.
3. Filter the results or search for an album, file or source. Expand a row for the original names and source numbers. **Export JSON** downloads the complete report, including filtered-out rows. Keep reports private if the paths contain personal information.

A pair is a **filename match**. It does not establish a correct capture date, a valid JSON file or support in the destination importer.

## What gets paired?

| Media | JSON in the same folder | Result |
| --- | --- | --- |
| `pier.jpg` | `pier.jpg.json` | Paired by direct suffix |
| `pier(2).jpg` | `pier.jpg.supplemental-metadata(2).json` | Paired by moving the number |
| `sunset.MOV` | `sunset.MOV.suppl.json` | Paired by shortened suffix |
| `lake.HEIC` | `lake.supplemental-metadata.json` | Review the missing media extension |
| `lake.JPG` | Both `lake.JPG.json` and `lake.JPG.supplemental-metadata.json` | Review both candidates |
| `lake.HEIC` | `lake.MOV.json` | Missing photo JSON and an orphan video JSON |
| — | `metadata.json` | Album record, excluded from coverage |

Examples from the community include [repositioned counters](https://github.com/immich-app/immich/issues/30319), [clipped suffixes](https://github.com/TheLastGimbus/GooglePhotosTakeoutHelper/issues/353) and [missing media extensions](https://github.com/simulot/immich-go/issues/674). A sidecar identified by this checker may still need separate handling during import.

**Review** keeps ambiguous groups intact. Duplicate entries, competing sidecars, differences in letter case and a clipped media name with only a 46-character prefix never trigger a guess. Compare the candidates with the JSON `title` before deciding. An edited photo or Live Photo video can legitimately lack its own JSON.

## Command line

Use Node.js 22 or later from the project directory.

```sh
node bin/takeoutpair.mjs takeout-001.zip takeout-002.zip
node bin/takeoutpair.mjs --all ./Takeout
node bin/takeoutpair.mjs --json ./Takeout > report.json
node bin/takeoutpair.mjs --stdin < examples/paths.txt
```

In PowerShell use `Get-Content examples/paths.txt | node bin/takeoutpair.mjs --stdin`. The [sample](examples/paths.txt) yields **2 paired, 1 missing, 1 orphan, 1 review group and 1 album record**. Its exit status is 1.

- The text report lists discrepancies by default. `--all` adds matches and album records. `--json` always emits the entire report.
- Exit status **0** means no discrepancies, **1** means missing, orphaned or ambiguous names, and **2** means an input error or no recognizable media or sidecars.
- JSON `sources` identifies each input by number. `summary` includes `crossSource`, a subset of `paired`. Each of the `rows` records its `status`, `reason` and the original `media` and `sidecars` paths. `review` counts groups. `unrecognizedJson` lists other JSON names counted as ignored. Save reports outside the export directory.

## Scope and limits

- Folders keep the selected root name. The CLI skips symlinks. Within a standard `Takeout/Google Photos/` tree, comparisons start below the library root. Directory names are case-sensitive. Names are compared in Unicode NFC. Matching stays inside a folder, even across ZIPs.
- Lists take one UTF-8 relative path per line. Forward slashes and Windows separators work. Empty lines are skipped and repeated paths count as separate entries.
- Common photos, RAW files and videos are recognized by [extension](lib/pair.mjs). Unfamiliar JSON and unrelated files are skipped. AppleDouble files are excluded.
- Use single-volume ZIPs with UTF-8 filenames or a valid Info-ZIP Unicode Path field. Ordinary ZIP64 is supported. Split volumes, encrypted directories and extended ZIP64 end records are unsupported. Central directory limit per ZIP is 48 MiB.
- A batch can hold 300,000 entries and 32 Mi UTF-16 code units across paths, with 65,535 units per path. Standard input is limited to 32 MiB. Larger exports can be split by album while keeping each album’s parts together.

## Development

Run `npm run build` after editing `web/` or `lib/`. Run `npm run check` to verify the offline bundle and tests. For a matching bug, share a short fictional list that preserves the affected filename lengths and numbering. No photos are needed.

[MIT license](LICENSE)
