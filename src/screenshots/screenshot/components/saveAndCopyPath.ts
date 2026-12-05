export async function saveAndCopyPath(
  saved: { path: string | null },
  save: () => Promise<string>,
  copy: (path: string) => Promise<boolean>,
  current: () => boolean,
) {
  if (!current()) return null;
  saved.path ??= await save();
  if (!current()) return null;
  try {
    if (!(await copy(saved.path))) throw new Error("剪贴板未接受路径");
  } catch (error) {
    throw new Error(`PNG 已保存到 ${saved.path}，复制路径失败：${String(error)}`);
  }
  return saved.path;
}
