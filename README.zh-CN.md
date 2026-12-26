# TakeoutPair

[English](README.md)

将 Google 相册迁移到 Immich 或其他图库前，先核对**同一次导出的所有分包**。TakeoutPair 能找出缺少 JSON 的照片与视频、没有对应媒体的 JSON，以及存在多个候选文件的情况。照片在第一个 ZIP、JSON 在第三个 ZIP 时，也能在同一份报告中看到两者的来源。

工具仅在本机比较路径。检查 ZIP 时读取压缩包目录，无需解压，不打开照片或解析 JSON，也不会改写文件。浏览器和命令行共用同一套配对规则，无需安装第三方依赖。

**[下载源码压缩包](https://github.com/qupengyu0808/takeoutpair/archive/refs/heads/main.zip)**，解压后双击 `index.html`。

![跨两个分包核对媒体和元数据文件的示例](docs/preview.png)

## 离线使用

1. 打开 [index.html](index.html)，通过 GitHub 的 **Download raw file** 按钮保存到本机，再用浏览器打开。内置示例有 11 个媒体文件，其中 9 个已配对，2 对分布在不同的 ZIP 中。
2. 拖入同一次导出的多个 ZIP。首次添加文件会替换示例。还可以分批添加剩余压缩包、已解压的文件夹或路径清单。每次变动都会重新核对全部来源。
3. 按状态筛选，或搜索文件名、相册名、来源名。展开任意结果，查看原始路径和来源编号。**导出 JSON** 会保存全部结果，包括当前被筛选掉的记录。报告可能含有私人路径，请妥善保管。

**已配对只表示文件名符合规则**。拍摄时间、JSON 内容和目标图库能否识别这些文件仍需另行核验。

## 如何判断配对

| 媒体文件 | 同一目录中的 JSON | 结果 |
| --- | --- | --- |
| `pier.jpg` | `pier.jpg.json` | 直接追加后缀，已配对 |
| `pier(2).jpg` | `pier.jpg.supplemental-metadata(2).json` | 序号位置变化，已配对 |
| `sunset.MOV` | `sunset.MOV.suppl.json` | 后缀截短，已配对 |
| `lake.HEIC` | `lake.supplemental-metadata.json` | 缺少媒体扩展名，待复核 |
| `lake.JPG` | 同时有 `lake.JPG.json` 和 `lake.JPG.supplemental-metadata.json` | 两个候选文件，待复核 |
| `lake.HEIC` | `lake.MOV.json` | 照片缺少 JSON，视频 JSON 孤立 |
| — | `metadata.json` | 相册级记录，不纳入媒体配对率 |

社区中已有[序号移位](https://github.com/immich-app/immich/issues/30319)、[后缀截短](https://github.com/TheLastGimbus/GooglePhotosTakeoutHelper/issues/353)和[缺少媒体扩展名](https://github.com/simulot/immich-go/issues/674)的实际案例。即使本工具能找到配对，迁移时也可能需要另行处理元数据。

**待复核**会保留整组候选。重复添加文件、多个 JSON 对应同一媒体、名称大小写不同，或只剩前 46 个字符能核对时，工具不会自动选定某个文件。可手动对照 JSON 内的 `title` 字段。编辑后的副本或实况照片的视频部分，有时没有独立的 JSON。

## 命令行

使用 Node.js 22 或更高版本，在源码目录运行。

```sh
node bin/takeoutpair.mjs takeout-001.zip takeout-002.zip
node bin/takeoutpair.mjs --all ./Takeout
node bin/takeoutpair.mjs --json ./Takeout > report.json
node bin/takeoutpair.mjs --stdin < examples/paths.txt
```

在 PowerShell 下使用 `Get-Content examples/paths.txt | node bin/takeoutpair.mjs --stdin`。这份[示例清单](examples/paths.txt)会得到 **2 对匹配、1 个缺少 JSON、1 个孤立 JSON、1 组待复核、1 条相册记录**，退出码为 1。

- 文本报告默认展示异常。`--all` 会加上匹配结果与相册记录。`--json` 始终输出完整报告。
- 退出码 **0** 表示未发现配对异常，**1** 表示有缺失、孤立或待复核项，**2** 表示输入错误，或没有可识别的媒体与附属 JSON。
- 报告的 `sources` 列出来源编号。`summary` 中的 `crossSource` 是 `paired` 的子集。`rows` 包含每组的 `status`、依据 `reason`，以及 `media` 和 `sidecars` 的原始路径。`review` 按组计数。`unrecognizedJson` 单列已跳过的其他 JSON。建议把报告保存到导出目录以外。

## 支持范围

- 选择文件夹时保留其根目录名，命令行跳过符号链接。标准 `Takeout/Google Photos/` 目录会从图库根目录以下开始比较。目录名区分大小写。名称先进行 Unicode NFC 规范化，跨包配对仍限同一目录。
- 路径清单使用 UTF-8，每行一条相对路径。可使用正斜杠或 Windows 分隔符。跳过空行，重复路径按多条记录处理。
- 按[扩展名](lib/pair.mjs)识别常见图片、RAW 和视频文件。跳过未知命名的 JSON、无关文件和 AppleDouble 辅助文件。
- 支持单卷 ZIP 和常规 ZIP64，文件名需使用 UTF-8 或有效的 Info-ZIP Unicode 路径字段。暂不支持分卷压缩、加密目录和扩展型 ZIP64 结束记录。每个 ZIP 的中央目录上限为 48 MiB。
- 全部来源合计最多 30 万条路径，总长度限制为 32 Mi 个 UTF-16 代码单元，单条最多 65,535 个。标准输入最多 32 MiB。超大图库可按相册分批检查，请把同一相册所在的各个分包放在一批。

## 开发

修改 `web/` 或 `lib/` 后运行 `npm run build`，再运行 `npm run check` 检查离线页面和测试。反馈配对问题时，请提供保留原文件名长度与序号位置的虚构路径清单，无需上传照片。

[MIT 许可证](LICENSE)
