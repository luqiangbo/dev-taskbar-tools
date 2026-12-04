export interface RulerTick {
  offset: number;
  value: number;
  major: boolean;
}

export interface RulerSpec {
  ticks: RulerTick[];
  majorStep: number;
  minorStep: number;
}

export function computeRulerTicks(
  displayLength: number,
  unitLength: number,
): RulerSpec {
  if (displayLength <= 0 || unitLength <= 0) {
    return { ticks: [], majorStep: 50, minorStep: 10 };
  }
  const unitsPerPx = unitLength / displayLength;
  const majorStep = unitsPerPx * 80 >= 100 ? 100 : 50;
  const minorStep = majorStep / 5;
  const ticks: RulerTick[] = [];
  for (let value = 0; value <= Math.floor(unitLength); value += minorStep) {
    const offset = (value / unitLength) * displayLength;
    if (offset > displayLength + 0.5) break;
    ticks.push({
      offset,
      value,
      major: value % majorStep === 0,
    });
  }
  return { ticks, majorStep, minorStep };
}
