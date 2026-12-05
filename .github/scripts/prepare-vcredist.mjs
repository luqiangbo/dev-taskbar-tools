import { copyFile, mkdir, readdir, rm, stat } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const REQUIRED_CRT_DLLS = [
  "vcruntime140.dll",
  "vcruntime140_1.dll",
  "vcruntime140_threads.dll",
  "msvcp140.dll",
  "msvcp140_1.dll",
  "msvcp140_2.dll",
  "msvcp140_atomic_wait.dll",
  "msvcp140_codecvt_ids.dll",
  "concrt140.dll",
];

const scriptDirectory = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(scriptDirectory, "../..");
const runtimeDir = resolve(repositoryRoot, "src-tauri/resources/runtime");

function compareNumericVersion(a, b) {
  const pa = a.split(".").map((n) => Number.parseInt(n, 10) || 0);
  const pb = b.split(".").map((n) => Number.parseInt(n, 10) || 0);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const diff = (pa[i] ?? 0) - (pb[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

async function isDir(path) {
  try {
    return (await stat(path)).isDirectory();
  } catch {
    return false;
  }
}

async function findCrtDirUnderRedist(redistRoot) {
  if (!(await isDir(redistRoot))) return undefined;
  const entries = (await readdir(redistRoot, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && /^\d+(\.\d+)+$/.test(entry.name))
    .map((entry) => entry.name)
    .sort((a, b) => compareNumericVersion(b, a));

  for (const version of entries) {
    const x64Dir = join(redistRoot, version, "x64");
    if (!(await isDir(x64Dir))) continue;
    const crtDirs = (await readdir(x64Dir, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory() && /^Microsoft\.VC\d+\.CRT$/i.test(entry.name))
      .map((entry) => join(x64Dir, entry.name));
    if (crtDirs.length > 0) return crtDirs[0];
  }
  return undefined;
}

function queryVsInstallPaths() {
  const programFilesX86 = process.env["ProgramFiles(x86)"] ?? "C:\\Program Files (x86)";
  const vswhere = join(programFilesX86, "Microsoft Visual Studio", "Installer", "vswhere.exe");
  try {
    const out = execFileSync(
      vswhere,
      [
        "-products",
        "*",
        "-requires",
        "Microsoft.VisualStudio.Component.VC.Tools.x86.x64",
        "-sort",
        "-property",
        "installationPath",
      ],
      { encoding: "utf8", windowsHide: true },
    );
    return out
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

async function locateMsvcCrtDir() {
  if (process.env.VCToolsRedistDir) {
    const x64Dir = join(process.env.VCToolsRedistDir, "x64");
    if (await isDir(x64Dir)) {
      const crtDirs = (await readdir(x64Dir, { withFileTypes: true }))
        .filter((entry) => entry.isDirectory() && /^Microsoft\.VC\d+\.CRT$/i.test(entry.name))
        .map((entry) => join(x64Dir, entry.name));
      if (crtDirs.length > 0) return crtDirs[0];
    }
  }

  for (const installPath of queryVsInstallPaths()) {
    const found = await findCrtDirUnderRedist(join(installPath, "VC", "Redist", "MSVC"));
    if (found) return found;
  }

  const fallbackRoots = [
    "C:\\Program Files\\Microsoft Visual Studio\\2022\\Enterprise\\VC\\Redist\\MSVC",
    "C:\\Program Files\\Microsoft Visual Studio\\2022\\Professional\\VC\\Redist\\MSVC",
    "C:\\Program Files\\Microsoft Visual Studio\\2022\\Community\\VC\\Redist\\MSVC",
    "C:\\Program Files\\Microsoft Visual Studio\\2022\\BuildTools\\VC\\Redist\\MSVC",
    "C:\\Program Files (x86)\\Microsoft Visual Studio\\2022\\BuildTools\\VC\\Redist\\MSVC",
  ];
  for (const root of fallbackRoots) {
    const found = await findCrtDirUnderRedist(root);
    if (found) return found;
  }

  throw new Error(
    "无法定位 Visual Studio MSVC x64 CRT 运行库目录（请安装 MSVC Redistributable 组件或设置 VCToolsRedistDir）",
  );
}

const crtDir = await locateMsvcCrtDir();
await mkdir(runtimeDir, { recursive: true });

// 清理旧版 vc_redist.x64.exe，避免被打包进安装包
await rm(join(runtimeDir, "vc_redist.x64.exe"), { force: true });

let totalBytes = 0;
for (const dll of REQUIRED_CRT_DLLS) {
  const src = join(crtDir, dll);
  const dst = join(runtimeDir, dll);
  const info = await stat(src).catch(() => {
    throw new Error(`缺少必需的 MSVC 运行时 DLL：${src}`);
  });
  await copyFile(src, dst);
  totalBytes += info.size;
}

console.log(
  `已准备 ${REQUIRED_CRT_DLLS.length} 个 App-local MSVC x64 CRT DLL（来源：${crtDir}，合计 ${(totalBytes / 1024).toFixed(1)} KB）`,
);
