// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../src/ui/base.css", import.meta.url), "utf8");
const [light, dark] = [...css.matchAll(/:root \{(.*?)\}/gs)].map(
  ([, block]) =>
    new Map([...block!.matchAll(/--([\w-]+): (#[0-9a-f]+);/g)].map(([, name, hex]) => [name, hex])),
);

/** Which colours carry text on which surface. */
const TEXT: Record<string, string[]> = {
  paper: ["ink", "sub", "stop-text", "warn-text", "go-text", "link"],
  "paper-2": ["ink", "sub", "stop-text", "warn-text", "go-text", "link"],
  mine: ["ink", "sub", "link"],
  code: ["ink"],
  wall: ["wall-ink", "wall-sub", "go-text"],
  lamp: ["wall-ink"],
  mat: ["mat-ink", "mat-sub", "mat-run"],
  "mat-edge": ["mat-ink", "mat-sub", "mat-run"],
  act: ["act-ink"],
  stop: ["stop-ink"],
  warn: ["warn-ink"],
  "warn-soft": ["warn-text"],
};

function luminance(hex: string): number {
  const full = hex.length === 4 ? hex.replace(/[0-9a-f]/g, "$&$&") : hex;
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = parseInt(full.slice(at, at + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** The outer edge of each mark of an assignments table on the paper, and the signs in the discs. */
const MARKS: Record<string, string[]> = {
  paper: ["done", "warn-edge", "stop", "skip"],
  done: ["sign"],
  skip: ["sign"],
  warn: ["warn-ink"],
};

const SCHEMES: [string, Map<string | undefined, string | undefined>][] = [
  ["light", light!],
  ["dark", new Map([...light!, ...dark!])],
];
const KINDS = [
  ["text", TEXT, 4.5],
  ["marks", MARKS, 3],
] as const;

describe.each(SCHEMES)("in the %s colours", (_, colours) => {
  it.each(KINDS)("%s have enough contrast", (_, pairs, least) => {
    for (const [surface, inks] of Object.entries(pairs)) {
      for (const ink of inks) {
        const [a, b] = [ink, surface].map((name) => luminance(colours.get(name)!)) as [
          number,
          number,
        ];
        const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        expect(ratio, `${ink} on ${surface}`).toBeGreaterThanOrEqual(least);
      }
    }
  });
});
