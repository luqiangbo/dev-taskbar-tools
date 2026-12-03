export interface ToolbarRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface ToolbarSize {
  width: number;
  height: number;
}

export interface ToolbarPosition {
  left: number;
  top: number;
}

export interface ToolbarLayout {
  placement: "above" | "below";
  primary: ToolbarPosition;
  secondary?: ToolbarPosition;
}

const VIEWPORT_MARGIN = 8;
const SELECTION_GAP = 12;
const TOOLBAR_GAP = 6;

function centeredLeft(center: number, width: number, viewportWidth: number): number {
  return Math.min(
    Math.max(VIEWPORT_MARGIN, center - width / 2),
    Math.max(VIEWPORT_MARGIN, viewportWidth - width - VIEWPORT_MARGIN),
  );
}

export function calculateToolbarLayout(
  selection: ToolbarRect,
  viewport: ToolbarSize,
  primary: ToolbarSize,
  secondary?: ToolbarSize,
): ToolbarLayout {
  const belowTop = selection.y + selection.height + SELECTION_GAP;
  const maxPrimaryTop = Math.max(
    VIEWPORT_MARGIN,
    viewport.height - primary.height - VIEWPORT_MARGIN,
  );
  const primaryFitsBelow = belowTop + primary.height <= viewport.height - VIEWPORT_MARGIN;
  const abovePrimaryTop = selection.y - SELECTION_GAP - primary.height;
  const placement: "above" | "below" =
    primaryFitsBelow || abovePrimaryTop < VIEWPORT_MARGIN ? "below" : "above";
  const primaryTop = Math.min(
    Math.max(VIEWPORT_MARGIN, placement === "below" ? belowTop : abovePrimaryTop),
    maxPrimaryTop,
  );
  const center = selection.x + selection.width / 2;
  let secondaryPosition: ToolbarPosition | undefined;
  if (secondary) {
    const belowPrimaryTop = primaryTop + primary.height + TOOLBAR_GAP;
    const aboveSecondaryTop = primaryTop - TOOLBAR_GAP - secondary.height;
    const secondaryTop =
      placement === "below"
        ? belowPrimaryTop + secondary.height <= viewport.height - VIEWPORT_MARGIN
          ? belowPrimaryTop
          : Math.max(VIEWPORT_MARGIN, aboveSecondaryTop)
        : aboveSecondaryTop >= VIEWPORT_MARGIN
          ? aboveSecondaryTop
          : Math.min(
              Math.max(VIEWPORT_MARGIN, belowPrimaryTop),
              Math.max(VIEWPORT_MARGIN, viewport.height - secondary.height - VIEWPORT_MARGIN),
            );
    secondaryPosition = {
      left: centeredLeft(center, secondary.width, viewport.width),
      top: secondaryTop,
    };
  }
  return {
    placement,
    primary: {
      left: centeredLeft(center, primary.width, viewport.width),
      top: primaryTop,
    },
    secondary: secondaryPosition,
  };
}

export function shouldCompactToolbar(viewportWidth: number, expandedWidth: number): boolean {
  return viewportWidth < 680 || expandedWidth > viewportWidth - VIEWPORT_MARGIN * 2;
}
