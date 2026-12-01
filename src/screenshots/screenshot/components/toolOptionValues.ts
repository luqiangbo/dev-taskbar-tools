export function selectNumber(value: string | number): number {
  return typeof value === "number" ? value : Number(value);
}

export function defaultOptionValue(name: string): string | number | undefined {
  if (name === "text-outline-width") return 1;
  if (name.endsWith("-width")) return name.startsWith("highlight") ? 24 : 6;
  if (name.endsWith("-opacity")) return name.startsWith("highlight") ? 32 : 100;
  if (name.endsWith("-roughness")) return 2;
  if (name.endsWith("-fill-style")) return "none";
  if (name.endsWith("-line-style")) return "solid";
  if (name === "arrow-start") return "none";
  if (name === "arrow-end") return "arrow";
  if (name === "arrow-style" || name === "rectangle-roundness") return "sharp";
  if (name === "text-font") return "microsoft-yahei";
  if (name === "text-size") return 24;
  if (name === "text-align") return "left";
  if (name === "number-size") return 36;
  if (name === "mosaic-strength") return 12;
  if (name === "mosaic-effect") return "pixelate";
  if (name === "picker-format") return "hex";
  return undefined;
}
export function defaultFirst<T extends { value: string | number }>(
  options: readonly T[],
  defaultValue: string | number | undefined,
): T[] {
  return [
    ...options.filter((option) => option.value === defaultValue),
    ...options.filter((option) => option.value !== defaultValue),
  ];
}

export function normalizeHexColor(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(normalized)) return normalized;
  if (/^#[0-9a-f]{3}$/.test(normalized)) {
    return `#${normalized
      .slice(1)
      .split("")
      .map((part) => part + part)
      .join("")}`;
  }
  return "#000000";
}

function hexLuminance(hex: string): number {
  const clean = normalizeHexColor(hex);
  const r = parseInt(clean.slice(1, 3), 16) / 255;
  const g = parseInt(clean.slice(3, 5), 16) / 255;
  const b = parseInt(clean.slice(5, 7), 16) / 255;
  const lin = (v: number) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

/** Returns a crisp contrasting outline hex color (#171717 for light text, #ffffff for dark/vivid text). */
export function autoContrastOutlineColor(textColor: string): string {
  return hexLuminance(textColor) > 0.55 ? "#171717" : "#ffffff";
}

/** Returns a translucent rounded capsule fill & border contrasting with the text color. */
export function autoContrastBackdropColor(textColor: string): {
  background: string;
  border: string;
} {
  return hexLuminance(textColor) > 0.55
    ? { background: "rgba(18, 22, 28, 0.82)", border: "rgba(255, 255, 255, 0.16)" }
    : { background: "rgba(255, 255, 255, 0.88)", border: "rgba(15, 23, 42, 0.14)" };
}
