/** Wait for a paint opportunity after React commits the capture surface. */
export function waitForOverlayPaint(): Promise<void> {
  return new Promise((resolve, reject) => {
    let frame = 0;
    const timeout = globalThis.setTimeout(() => {
      cancelAnimationFrame(frame);
      reject(new Error("截图画面未能及时绘制，请重试"));
    }, 2000);
    frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        globalThis.clearTimeout(timeout);
        resolve();
      });
    });
  });
}
