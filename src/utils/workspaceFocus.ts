export function focusScrollDelta(targetTop: number, viewportTop: number, inset: number) {
  return Math.min(0, targetTop - viewportTop - inset);
}
/** Popups can cover the title bar; their focus must not move the underlying page. */
export function revealWorkspaceFocus(content: HTMLElement, target: HTMLElement) {
  if (
    !content.contains(target) ||
    target.matches?.('[role="tabpanel"], .ant-tabs-tabpane') ||
    (typeof target.matches === "function" && !target.matches(":focus-visible")) ||
    target.closest(
      '[role="dialog"], [role="listbox"], .ant-select-dropdown, .ant-dropdown, .ant-picker-dropdown, .ant-cascader-dropdown, .ant-tree-select-dropdown, .ant-color-picker, .ant-popover, .ant-tooltip',
    )
  )
    return;
  const inset = Number.parseFloat(getComputedStyle(content).scrollPaddingTop) || 72;
  const targetRect = target.getBoundingClientRect();
  const contentRect = content.getBoundingClientRect();
  // Focusing a tall container whose body is already in view must not yank the page to its top.
  if (
    typeof targetRect.height === "number" &&
    typeof targetRect.bottom === "number" &&
    content.clientHeight > 0 &&
    targetRect.height > content.clientHeight * 0.5 &&
    targetRect.bottom > contentRect.top + inset
  )
    return;
  const delta = focusScrollDelta(targetRect.top, contentRect.top, inset);
  if (delta < 0) content.scrollBy({ top: delta, behavior: "instant" });
}
