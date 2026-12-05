# DockMapper 后续功能候选

2026-12-05，根据当前工作区代码和上游项目官方资料整理。顺序综合操作收益、现有模块复用程度和 Windows 实现成本，尚未经过用户需求调研。

截图历史已能对单张图执行 OCR，剪贴板历史已有全文搜索。区域捕获窗口已有长截图和 GIF 预览。以下候选从这些入口继续延伸。[截图历史](../src/components/ScreenshotHistory.tsx) · [剪贴板历史](../src/components/ClipboardHistory.tsx) · [区域捕获窗口](../src/region-capture-entry.tsx)

| 顺序 | 候选和首版范围 | 集成理由与成本 |
| --- | --- | --- |
| 1 | 截图历史按图中文字搜索。先索引主动识别过的截图，结果显示缩略图、命中片段，点击打开原图。[screenpipe 的屏幕文字检索](https://github.com/screenpipe/screenpipe) | 利用离线 OCR 和已有 SQLite FTS5 经验，解决记得报错内容却忘了截图日期的问题。成本中。索引关联截图 ID，删除时同步清理，验证中文短词命中。 |
| 2 | 剪贴板快速粘贴浮窗。沿用已有快捷键，输入筛选，回车将选中项粘回刚才的应用。[CopyQ](https://hluk.github.io/CopyQ/) | 现有历史页能检索和复制回剪贴板。浮窗省去切回原应用再粘贴的步骤。成本中。目标窗口关闭或权限不匹配时，保留已复制内容并提示手动粘贴。 |
| 3 | 截图后动作预设。先提供“保存 PNG 并复制文件路径”“识别并复制 Markdown”两种可绑定快捷键的预设。[ShareX 捕获后动作](https://getsharex.com/#capture) | 复用保存、OCR、Markdown 和剪贴板输出。成本中。结果要能分别说明哪一步成功，重试复制时复用已保存文件。 |
| 4 | 可继续编辑的截图草稿。历史页重开截图后可以移动箭头、改字、重新导出。[Excalidraw 场景格式](https://github.com/excalidraw/excalidraw#features) | 已有编辑器支持对象操作。成本中高。草稿需要底图、场景及 DockMapper 自定义标注数据。对外复制或导出脱敏截图时仅输出合成像素，避免附带原始底图。[编辑器导出入口](../src/screenshots/screenshot/components/ExcalidrawScreenshotEditor.tsx) |
| 5 | 按应用生效的按键映射。首版允许一条单键映射指定目标进程，在前台应用切换时选用相应规则。[PowerToys Keyboard Manager](https://learn.microsoft.com/en-us/windows/powertoys/keyboard-manager#app-specific-shortcuts) | 可解决编辑器、演示软件和日常输入的按键冲突。成本中高。需要让按住键时切换窗口后的释放事件仍与按下事件配对。[运行时映射引擎](../src-tauri/src/key_mapping_runtime/engine.rs) |
| 6 | 仪表盘查看当前 CPU 和内存占用前五的进程，仅在展开详情时采样。[Process Explorer 排查示例](https://learn.microsoft.com/en-us/troubleshoot/windows-server/support-tools/troubleshoot-issues-process-explorer) | 用户从任务栏发现负载异常后可以直接找来源。成本中。当前榜单可按需采集，若要解释历史尖峰则需要同步记录当时的进程样本。 |
| 7 | 截图内测量控件间距。鼠标移到两个边缘之间，显示水平或垂直距离，点击复制读数。[PowerToys 屏幕标尺](https://learn.microsoft.com/zh-cn/windows/powertoys/screen-ruler) | 项目已有选区宽高和 px/dip 显示，新增价值是测量内部留白和间距。成本中。首版使用冻结截图，重点验证低对比度边缘和混合 DPI。[现有选区标尺](../src/screenshots/screenshot/components/SelectionRuler.tsx) |
