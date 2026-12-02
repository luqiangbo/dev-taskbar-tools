import { describe, expect, it, vi } from "vitest";
import {
  arrowStyleElementPatch,
  curvedArrowPoints,
  finishArrowGesture,
  isShortArrowDrag,
  type ArrowEditorLike,
  type ArrowGesture,
  type ArrowSceneElement,
} from "./arrowGesture";

function createEditor(
  elements: ArrowSceneElement[],
  options: { multiElement?: unknown; selectedElementIds?: Record<string, true> } = {},
) {
  const sceneUpdates: Parameters<ArrowEditorLike["updateScene"]>[0][] = [];
  const toolChanges: Parameters<ArrowEditorLike["setActiveTool"]>[0][] = [];
  const editor: ArrowEditorLike = {
    getAppState: () => ({
      multiElement: options.multiElement ?? null,
      selectedElementIds: options.selectedElementIds ?? {},
    }),
    getSceneElementsIncludingDeleted: () => elements,
    updateScene: vi.fn((scene) => {
      sceneUpdates.push(scene);
    }),
    setActiveTool: vi.fn((tool) => {
      toolChanges.push(tool);
    }),
  };
  return { editor, sceneUpdates, toolChanges };
}

const gesture: ArrowGesture = {
  pointerId: 1,
  captureKey: "capture-1",
  baseline: new Set(["existing-arrow", "existing-rect"]),
  x: 100,
  y: 100,
};

describe("截图箭头单次绘制与取消", () => {
  it("正常拖动松开后提交一根箭头，并保持箭头工具可继续绘制下一根", () => {
    expect(isShortArrowDrag(gesture, 140, 130)).toBe(false);
    const { editor, sceneUpdates, toolChanges } = createEditor(
      [
        { id: "existing-arrow", type: "arrow" },
        { id: "existing-rect", type: "rectangle" },
        { id: "new-arrow", type: "arrow" },
      ],
      { selectedElementIds: { "new-arrow": true } },
    );
    const handled = finishArrowGesture({
      gesture,
      currentCaptureKey: "capture-1",
      editor,
      cancel: false,
      captureUpdateNever: "NEVER",
    });
    expect(handled).toBe(true);
    expect(sceneUpdates).toHaveLength(1);
    expect(sceneUpdates[0].elements).toBeUndefined();
    expect(sceneUpdates[0].appState).toEqual({
      newElement: null,
      multiElement: null,
      editingLinearElement: null,
      selectedElementIds: {},
    });
    expect(toolChanges).toEqual([{ type: "arrow", locked: true }]);
  });

  it("单击或极短拖动丢弃未完成箭头，不留下跟随续线并保持可重新绘制", () => {
    expect(isShortArrowDrag(gesture, 102, 101)).toBe(true);
    const { editor, sceneUpdates, toolChanges } = createEditor(
      [
        { id: "existing-arrow", type: "arrow" },
        { id: "existing-rect", type: "rectangle" },
        { id: "click-arrow", type: "arrow" },
      ],
      { multiElement: { id: "click-arrow" }, selectedElementIds: { "click-arrow": true } },
    );
    const handled = finishArrowGesture({
      gesture,
      currentCaptureKey: "capture-1",
      editor,
      cancel: true,
      captureUpdateNever: "NEVER",
    });
    expect(handled).toBe(true);
    expect(sceneUpdates[0].elements).toEqual([
      { id: "existing-arrow", type: "arrow" },
      { id: "existing-rect", type: "rectangle" },
    ]);
    expect(sceneUpdates[0].appState.multiElement).toBeNull();
    expect(sceneUpdates[0].appState.selectedElementIds).toEqual({});
    expect(toolChanges).toEqual([{ type: "arrow", locked: true }]);
  });

  it("右键或 Esc 取消只丢弃未完成箭头并保留已有标注和已删除历史，重复取消安全无副作用", () => {
    const { editor, sceneUpdates } = createEditor([
      { id: "existing-arrow", type: "arrow" },
      { id: "deleted-arrow", type: "arrow", isDeleted: true },
      { id: "existing-rect", type: "rectangle" },
      { id: "draft-arrow", type: "arrow" },
    ]);
    const first = finishArrowGesture({
      gesture,
      currentCaptureKey: "capture-1",
      editor,
      cancel: true,
      captureUpdateNever: "NEVER",
    });
    const second = finishArrowGesture({
      gesture: null,
      currentCaptureKey: "capture-1",
      editor,
      cancel: true,
      captureUpdateNever: "NEVER",
    });
    expect(first).toBe(true);
    expect(second).toBe(false);
    expect(sceneUpdates).toHaveLength(1);
    expect(sceneUpdates[0].elements).toEqual([
      { id: "existing-arrow", type: "arrow" },
      { id: "deleted-arrow", type: "arrow", isDeleted: true },
      { id: "existing-rect", type: "rectangle" },
    ]);
  });

  it("旧截图代次的迟到回调不会影响新会话", () => {
    const { editor, sceneUpdates, toolChanges } = createEditor([
      { id: "new-session-arrow", type: "arrow" },
    ]);
    const handled = finishArrowGesture({
      gesture,
      currentCaptureKey: "capture-2",
      editor,
      cancel: true,
      captureUpdateNever: "NEVER",
    });
    expect(handled).toBe(false);
    expect(sceneUpdates).toHaveLength(0);
    expect(toolChanges).toHaveLength(0);
  });

  it("曲线箭头在方向、中间 2/3 弯曲位置与偏移距离三个维度带随机性，切回尖锐时恢复直线", () => {
    const twoPoint = [
      [0, 0],
      [120, 0],
    ] as const;
    const seq = (values: number[]) => {
      let i = 0;
      return () => values[i++] ?? 0.5;
    };
    // 方向 < 0.5 -> +y 侧（direction = -1, ny = -1），位置 t = 1/6，较小偏移
    const curveA = curvedArrowPoints(twoPoint, seq([0.1, 0, 0]));
    expect(curveA).toHaveLength(3);
    expect(curveA[0]).toEqual([0, 0]);
    expect(curveA[2]).toEqual([120, 0]);
    expect(curveA[1][0]).toBeCloseTo(20);
    expect(curveA[1][1]).toBeCloseTo(12);

    // 方向 >= 0.5 -> -y 侧（direction = +1, ny = -1），位置 t = 5/6，较大偏移
    const curveB = curvedArrowPoints(twoPoint, seq([0.9, 1, 1]));
    expect(curveB[1][0]).toBeCloseTo(100);
    expect(curveB[1][1]).toBeCloseTo(-31.2);
    expect(Math.sign(curveA[1][1])).toBe(-Math.sign(curveB[1][1]));
    expect(Math.abs(curveB[1][1])).toBeGreaterThan(Math.abs(curveA[1][1]));

    const { editor, sceneUpdates } = createEditor([
      {
        id: "new-curved",
        type: "arrow",
        roundness: { type: 2 },
        elbowed: false,
        points: twoPoint,
      },
    ]);
    finishArrowGesture({
      gesture,
      currentCaptureKey: "capture-1",
      editor,
      cancel: false,
      captureUpdateNever: "NEVER",
    });
    expect(sceneUpdates[0].elements?.[0].points).toHaveLength(3);

    const backToSharp = arrowStyleElementPatch("sharp", curveA);
    expect(backToSharp.roundness).toBeNull();
    expect(backToSharp.points).toEqual([
      [0, 0],
      [120, 0],
    ]);
  });
});
