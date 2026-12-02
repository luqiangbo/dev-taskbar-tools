export interface ArrowGesture {
  pointerId: number;
  captureKey: string;
  baseline: ReadonlySet<string>;
  x: number;
  y: number;
}

export type ArrowPoint = readonly [number, number];

export interface ArrowSceneElement {
  id: string;
  type: string;
  isDeleted?: boolean;
  elbowed?: boolean;
  roundness?: { type: number } | null;
  points?: readonly ArrowPoint[];
  width?: number;
  height?: number;
}

export function arrowPointsBounds(points: readonly ArrowPoint[]): { width: number; height: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  if (!Number.isFinite(minX)) return { width: 0, height: 0 };
  return { width: maxX - minX, height: maxY - minY };
}

export function curvedArrowPoints(
  points: readonly ArrowPoint[],
  random: () => number = Math.random,
): ArrowPoint[] {
  if (points.length !== 2) return [...points];
  const [start, end] = points;
  const dx = end[0] - start[0];
  const dy = end[1] - start[1];
  const length = Math.hypot(dx, dy);
  if (length < 8) return [...points];
  const direction = random() < 0.5 ? -1 : 1;
  const t = 1 / 6 + random() * (2 / 3);
  const offset = Math.min(
    64,
    Math.max(Math.min(10, length * 0.35), length * (0.1 + random() * 0.16)),
  );
  const nx = dy / length;
  const ny = -dx / length;
  const mid: ArrowPoint = [
    start[0] + dx * t + nx * offset * direction,
    start[1] + dy * t + ny * offset * direction,
  ];
  return [start, mid, end];
}

export function straightArrowPoints(points: readonly ArrowPoint[]): ArrowPoint[] {
  if (points.length <= 2) return [...points];
  return [points[0], points[points.length - 1]];
}

export function arrowStyleElementPatch(
  arrowStyle: "sharp" | "round" | "elbow",
  points?: readonly ArrowPoint[],
): {
  elbowed: boolean;
  roundness: { type: 2 } | null;
  points?: ArrowPoint[];
  width?: number;
  height?: number;
} {
  if (arrowStyle === "elbow") {
    const nextPoints = points ? straightArrowPoints(points) : undefined;
    return {
      elbowed: true,
      roundness: null,
      ...(nextPoints ? { points: nextPoints, ...arrowPointsBounds(nextPoints) } : {}),
    };
  }
  if (arrowStyle === "round") {
    const nextPoints = points ? curvedArrowPoints(points) : undefined;
    return {
      elbowed: false,
      roundness: { type: 2 },
      ...(nextPoints ? { points: nextPoints, ...arrowPointsBounds(nextPoints) } : {}),
    };
  }
  const nextPoints = points ? straightArrowPoints(points) : undefined;
  return {
    elbowed: false,
    roundness: null,
    ...(nextPoints ? { points: nextPoints, ...arrowPointsBounds(nextPoints) } : {}),
  };
}

export interface ArrowEditorLike<TElement extends ArrowSceneElement = ArrowSceneElement> {
  getAppState: () => {
    multiElement?: unknown;
    selectedElementIds: Record<string, true>;
  };
  getSceneElementsIncludingDeleted: () => readonly TElement[];
  updateScene: (scene: {
    elements?: TElement[];
    appState: {
      newElement: null;
      multiElement: null;
      editingLinearElement: null;
      selectedElementIds: Record<string, true>;
    };
    captureUpdate: unknown;
  }) => void;
  setActiveTool: (tool: { type: "arrow"; locked: true }) => void;
}

export const MIN_ARROW_DRAG_PX = 4;

export function isShortArrowDrag(
  gesture: Pick<ArrowGesture, "x" | "y">,
  clientX: number,
  clientY: number,
): boolean {
  return Math.hypot(clientX - gesture.x, clientY - gesture.y) < MIN_ARROW_DRAG_PX;
}

export function finishArrowGesture<TElement extends ArrowSceneElement>(options: {
  gesture: ArrowGesture | null;
  currentCaptureKey: string;
  editor: ArrowEditorLike<TElement> | null;
  cancel: boolean;
  captureUpdateNever: unknown;
  cloneWith?: (element: TElement, patch: Partial<ArrowSceneElement>) => TElement;
}): boolean {
  const { gesture, currentCaptureKey, editor, cancel, captureUpdateNever, cloneWith } = options;
  if (!gesture || !editor || gesture.captureKey !== currentCaptureKey) return false;
  // Preserve earlier annotations and undo history. A click can leave Excalidraw
  // in multi-point mode even after its pointer-up handler has returned.
  const state = editor.getAppState();
  const discard = cancel || Boolean(state.multiElement);
  const allElements = editor.getSceneElementsIncludingDeleted();
  let nextElements: TElement[] | undefined;
  if (discard) {
    nextElements = allElements.filter(
      (element) =>
        element.isDeleted ||
        element.type !== "arrow" ||
        gesture.baseline.has(element.id),
    );
  } else {
    let curved = false;
    const mapped = allElements.map((element) => {
      if (
        element.isDeleted ||
        element.type !== "arrow" ||
        gesture.baseline.has(element.id) ||
        element.elbowed ||
        !element.roundness ||
        !element.points ||
        element.points.length !== 2
      ) {
        return element;
      }
      const points = curvedArrowPoints(element.points);
      if (points.length !== 3) return element;
      curved = true;
      const patch = { points, ...arrowPointsBounds(points) };
      return cloneWith ? cloneWith(element, patch) : ({ ...element, ...patch } as TElement);
    });
    if (curved) nextElements = mapped;
  }
  editor.updateScene({
    ...(nextElements ? { elements: nextElements } : {}),
    appState: {
      newElement: null,
      multiElement: null,
      editingLinearElement: null,
      selectedElementIds: {},
    },
    captureUpdate: captureUpdateNever,
  });
  editor.setActiveTool({ type: "arrow", locked: true });
  return true;
}
