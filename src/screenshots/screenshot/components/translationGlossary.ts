import type { TranslationBlock } from "../../../api/translation";

/**
 * Curated English -> Simplified Chinese software UI / IDE / browser / DevTools glossary.
 * Prevents literal machine-translation mistakes on isolated UI labels (e.g. "View" -> "风景",
 * "Run" -> "跑步", "Window" -> "窗户", "Commit" -> "承诺") and resolves common menu terms
 * instantaneously without consuming remote translation quota.
 */
const UI_GLOSSARY_EN_ZH: Readonly<Record<string, string>> = {
  // Top-level application & IDE menus
  file: "文件",
  edit: "编辑",
  view: "视图",
  selection: "选择",
  go: "转到",
  run: "运行",
  terminal: "终端",
  window: "窗口",
  help: "帮助",
  tools: "工具",
  insert: "插入",
  format: "格式",
  navigate: "导航",
  code: "代码",
  refactor: "重构",
  build: "构建",
  debug: "调试",
  analyze: "分析",
  vcs: "版本控制",

  // Common file & document actions
  new: "新建",
  "new file": "新建文件",
  "new folder": "新建文件夹",
  "new window": "新建窗口",
  "new tab": "新建标签页",
  open: "打开",
  "open file": "打开文件",
  "open folder": "打开文件夹",
  "open recent": "打开最近",
  "open workspace": "打开工作区",
  save: "保存",
  "save as": "另存为",
  "save all": "全部保存",
  "auto save": "自动保存",
  revert: "还原",
  close: "关闭",
  "close tab": "关闭标签页",
  "close editor": "关闭编辑器",
  "close folder": "关闭文件夹",
  "close window": "关闭窗口",
  "close all": "全部关闭",
  "close others": "关闭其他",
  exit: "退出",
  quit: "退出",
  import: "导入",
  export: "导出",
  print: "打印",
  preview: "预览",
  share: "分享",
  download: "下载",
  downloads: "下载",
  upload: "上传",

  // Common edit & clipboard actions
  undo: "撤销",
  redo: "重做",
  cut: "剪切",
  copy: "复制",
  "copy path": "复制路径",
  "copy relative path": "复制相对路径",
  "copy link": "复制链接",
  paste: "粘贴",
  delete: "删除",
  remove: "移除",
  clear: "清除",
  "clear all": "全部清除",
  rename: "重命名",
  duplicate: "创建副本",
  "select all": "全选",
  find: "查找",
  replace: "替换",
  "find in files": "在文件中查找",
  "replace in files": "在文件中替换",
  search: "搜索",
  filter: "筛选",
  sort: "排序",

  // Dialog & form actions
  ok: "确定",
  confirm: "确认",
  cancel: "取消",
  apply: "应用",
  done: "完成",
  finish: "完成",
  continue: "继续",
  next: "下一步",
  previous: "上一步",
  back: "后退",
  forward: "前进",
  retry: "重试",
  reset: "重置",
  restore: "恢复",
  refresh: "刷新",
  reload: "重新加载",
  "reload window": "重新加载窗口",
  create: "创建",
  add: "添加",
  enable: "启用",
  disable: "禁用",
  install: "安装",
  uninstall: "卸载",
  update: "更新",
  upgrade: "升级",
  "check for updates": "检查更新",
  submit: "提交",
  skip: "跳过",
  dismiss: "忽略",
  learn: "了解",
  "learn more": "了解更多",

  // View, layout & workspace UI
  appearance: "外观",
  layout: "布局",
  theme: "主题",
  "color theme": "颜色主题",
  light: "浅色",
  dark: "深色",
  auto: "自动",
  system: "系统",
  "zoom in": "放大",
  "zoom out": "缩小",
  "reset zoom": "重置缩放",
  "full screen": "全屏",
  fullscreen: "全屏",
  toggle: "切换",
  show: "显示",
  hide: "隐藏",
  sidebar: "侧边栏",
  "side bar": "侧边栏",
  "status bar": "状态栏",
  "menu bar": "菜单栏",
  toolbar: "工具栏",
  "activity bar": "活动栏",
  "command palette": "命令面板",
  "split right": "向右拆分",
  "split down": "向下拆分",
  "split up": "向上拆分",
  "split left": "向左拆分",
  pin: "固定",
  unpin: "取消固定",
  "collapse all": "全部折叠",
  "expand all": "全部展开",
  "word wrap": "自动换行",
  minimap: "缩略图",
  breadcrumbs: "导航路径",
  explorer: "资源管理器",
  workspace: "工作区",
  outline: "大纲",
  timeline: "时间线",
  problems: "问题",
  output: "输出",
  ports: "端口",
  overview: "概览",
  dashboard: "仪表盘",

  // Settings & account
  settings: "设置",
  preferences: "首选项",
  options: "选项",
  configuration: "配置",
  config: "配置",
  general: "常规",
  advanced: "高级",
  language: "语言",
  privacy: "隐私",
  security: "安全",
  notifications: "通知",
  account: "账号",
  accounts: "账号",
  profile: "个人资料",
  "sign in": "登录",
  "sign out": "退出登录",
  "log in": "登录",
  "log out": "退出登录",
  login: "登录",
  logout: "退出登录",
  "keyboard shortcuts": "键盘快捷方式",
  shortcuts: "快捷键",
  keybindings: "按键绑定",
  extensions: "扩展",
  plugins: "插件",
  default: "默认",
  defaults: "默认值",
  properties: "属性",
  details: "详细信息",
  info: "信息",
  status: "状态",
  logs: "日志",
  history: "历史记录",
  bookmarks: "书签",
  about: "关于",
  docs: "文档",
  documentation: "文档",
  "release notes": "发行说明",

  // Git & version control
  commit: "提交",
  branch: "分支",
  branches: "分支",
  merge: "合并",
  rebase: "变基",
  push: "推送",
  pull: "拉取",
  fetch: "获取",
  stash: "贮藏",
  diff: "差异",
  clone: "克隆",
  checkout: "检出",
  "pull request": "拉取请求",
  "pull requests": "拉取请求",
  issues: "议题",
  commits: "提交记录",
  changes: "更改",
  "staged changes": "暂存的更改",
  "source control": "源代码管理",

  // Developer tools, coding & debugging
  inspect: "检查",
  "inspect element": "检查元素",
  elements: "元素",
  console: "控制台",
  sources: "源代码",
  network: "网络",
  performance: "性能",
  memory: "内存",
  application: "应用",
  storage: "存储",
  compile: "编译",
  test: "测试",
  tests: "测试",
  testing: "测试",
  deploy: "部署",
  start: "启动",
  stop: "停止",
  restart: "重启",
  pause: "暂停",
  resume: "继续",
  "step over": "单步跳过",
  "step into": "单步进入",
  "step out": "单步跳出",
  breakpoints: "断点",
  watch: "监视",
  "call stack": "调用堆栈",
  variables: "变量",
  "format document": "格式化文档",
  "go to definition": "转到定义",
  "find all references": "查找所有引用",
  "quick fix": "快速修复",
  "reveal in file explorer": "在文件资源管理器中显示",
  "open in integrated terminal": "在集成终端中打开",
};

export function isChineseTranslationTarget(target: string): boolean {
  return /^zh(?:[-_]|$)/i.test(target.trim());
}

export function parseCustomGlossary(raw?: string): Map<string, string> {
  const map = new Map<string, string>();
  if (!raw?.trim()) return map;
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(/^(.+?)(?:=|＝|->|→)(.+)$/u);
    if (!match) continue;
    const source = match[1].trim().replace(/\s+/g, " ").toLowerCase();
    const target = match[2].trim();
    if (source && target) {
      map.set(source, target);
      if (map.size >= 100) break;
    }
  }
  return map;
}

/**
 * Resolves an isolated software UI label or user custom glossary term,
 * preserving trailing ellipsis or colon.
 */
export function lookupUiGlossaryTerm(
  text: string,
  target: string,
  customMap?: ReadonlyMap<string, string>,
): string | null {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 48) return null;

  let core = trimmed;
  let suffix = "";
  if (core.endsWith("...") || core.endsWith("…")) {
    core = core.replace(/(?:\.\.\.|…)+$/u, "").trimEnd();
    suffix = "…";
  } else if (core.endsWith(":") || core.endsWith("：")) {
    core = core.slice(0, -1).trimEnd();
    suffix = "：";
  }

  const normalized = core.replace(/\s+/g, " ").toLowerCase();
  const customHit = customMap?.get(normalized);
  if (customHit) return `${customHit}${suffix}`;
  if (!isChineseTranslationTarget(target)) return null;
  const translated = UI_GLOSSARY_EN_ZH[normalized];
  if (!translated) return null;
  return `${translated}${suffix}`;
}

export function partitionGlossaryBlocks(
  blocks: readonly TranslationBlock[],
  target: string,
  customGlossary?: string,
): {
  resolved: TranslationBlock[];
  pending: TranslationBlock[];
} {
  const customMap = parseCustomGlossary(customGlossary);
  const resolved: TranslationBlock[] = [];
  const pending: TranslationBlock[] = [];
  for (const block of blocks) {
    const matched = lookupUiGlossaryTerm(block.text, target, customMap);
    if (matched) resolved.push({ id: block.id, text: matched });
    else pending.push(block);
  }
  return { resolved, pending };
}
