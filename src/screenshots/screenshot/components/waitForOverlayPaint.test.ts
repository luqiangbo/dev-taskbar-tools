import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { waitForOverlayPaint } from "./waitForOverlayPaint";

describe("截图浮层首帧绘制等待", () => {
  const originalRaf = globalThis.requestAnimationFrame;
  const originalCancelRaf = globalThis.cancelAnimationFrame;

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    globalThis.requestAnimationFrame = originalRaf;
    globalThis.cancelAnimationFrame = originalCancelRaf;
  });

  it("等待两帧渲染回调完成后再允许显示，不被 16ms 定时器提前结束", async () => {
    const callbacks: FrameRequestCallback[] = [];
    globalThis.requestAnimationFrame = vi.fn((cb: FrameRequestCallback) => {
      callbacks.push(cb);
      return callbacks.length;
    });
    globalThis.cancelAnimationFrame = vi.fn();

    let resolved = false;
    const pending = waitForOverlayPaint().then(() => {
      resolved = true;
    });

    vi.advanceTimersByTime(100);
    await Promise.resolve();
    expect(resolved).toBe(false);
    expect(callbacks).toHaveLength(1);

    callbacks[0](16);
    await Promise.resolve();
    expect(resolved).toBe(false);
    expect(callbacks).toHaveLength(2);

    callbacks[1](32);
    await pending;
    expect(resolved).toBe(true);
  });

  it("隐藏窗口渲染回调被节流时超时退出并提示重试", async () => {
    const cancelSpy = vi.fn();
    globalThis.requestAnimationFrame = vi.fn(() => 42);
    globalThis.cancelAnimationFrame = cancelSpy;

    const pending = waitForOverlayPaint();
    const caught = pending.catch((error: unknown) => error);

    vi.advanceTimersByTime(2000);
    const error = await caught;
    expect(error).toBeInstanceOf(Error);
    expect((error as Error).message).toBe("截图画面未能及时绘制，请重试");
    expect(cancelSpy).toHaveBeenCalledWith(42);
  });
});
