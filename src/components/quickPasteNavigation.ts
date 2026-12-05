export function nextPasteIndex(index: number, delta: number, length: number) {
  return length ? Math.max(0, Math.min(index + delta, length - 1)) : -1;
}
