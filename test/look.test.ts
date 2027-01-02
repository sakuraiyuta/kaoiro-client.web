// @vitest-environment node
// What docs/specs/look.md says about the style sheets. The levels on the pages are in
// look-ui.test.ts, the contrast of the colours in contrast.test.ts.
import { readdirSync, readFileSync } from "node:fs";
import { parse } from "svelte/compiler";
import { describe, expect, it } from "vitest";

const ui = new URL("../src/ui/", import.meta.url);
const read = (name: string) => readFileSync(new URL(name, ui), "utf8");
const sheet = read("base.css");
const components = readdirSync(ui)
  .filter((name) => name.endsWith(".svelte"))
  .map((name) => [name, read(name)] as const);

const uncommented = (css: string) => css.replace(/\/\*.*?\*\//gs, "");
const styleOf = (source: string) =>
  uncommented([...source.matchAll(/<style>(.*?)<\/style>/gs)].map(([, css]) => css).join("\n"));

interface Declaration {
  property: string;
  value: string;
}
const declarations = (css: string): Declaration[] =>
  [...css.matchAll(/(?<=[;{]\s*)([\w-]+):\s*([^;{}]+)(?=[;}])/g)].map(([, property, value]) => ({
    property: property!,
    value: value!.replace(/\s+/g, " "),
  }));
const rulesOf = (css: string) =>
  [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: selector!.trim(),
    declarations: declarations(`{${body}}`),
  }));

const COLOURED =
  /^(color|background(-color|-image)?|border(-\w+)*|outline(-color)?|box-shadow|fill|stroke|accent-color|text-decoration(-color)?)$/;
/** The words that such a value may have beside a name of the sheet. */
const PLAIN = new Set([
  "closest-side",
  "currentcolor",
  "dashed",
  "inherit",
  "inset",
  "none",
  "radial-gradient",
  "solid",
  "transparent",
  "underline",
]);

function colourOf({ property, value }: Declaration): string[] {
  if (!COLOURED.test(property) || /-(radius|collapse)$/.test(property)) return [];
  const rest = value.replace(/var\(--[\w-]+\)/g, " ");
  const hex = rest.match(/#[\da-f]{3,8}\b/gi) ?? [];
  const words = rest.replace(/#[\da-f]+|-?[\d.]+(px|em|%|deg)?/gi, " ").match(/[a-z][\w-]*/gi);
  return [...hex, ...(words ?? []).filter((word) => !PLAIN.has(word.toLowerCase()))];
}

const sizeOf = ({ property, value }: Declaration): boolean =>
  (property === "font-size" && !/^(var\(--fs-[\w-]+\)|inherit)$/.test(value)) ||
  (property === "font" && /\d(px|pt|em|rem|%|vw|vh)/.test(value));

// A Japanese face that is the default for monospace draws `\` as a yen sign (docs/guides/design.md).
describe("code", () => {
  it("names Latin faces before the monospace of the browser", () => {
    const stack = declarations(uncommented(sheet)).find(
      ({ property }) => property === "--font-code",
    );
    expect(stack?.value).toBe('Consolas, Menlo, "DejaVu Sans Mono", "Liberation Mono", monospace');
    const rule = rulesOf(uncommented(sheet)).find(({ selector }) =>
      selector.endsWith("pre,\ncode,\nkbd,\nsamp"),
    );
    expect(rule?.declarations).toEqual([{ property: "font-family", value: "var(--font-code)" }]);
  });

  it("has no monospace of a component of its own", () => {
    const own = components.filter(([, source]) => styleOf(source).includes("monospace"));
    expect(own.map(([name]) => name)).toEqual([]);
  });
});

// The page never scrolls sideways; wide content scrolls in itself (docs/guides/design.md).
// jsdom lays nothing out, so this pins the rules that a browser needs for it.
describe("a table in the text of an agent", () => {
  const rules = rulesOf(styleOf(read("Markdown.svelte")));
  const of = (selector: string) => rules.find((rule) => rule.selector === selector)!.declarations;

  it("keeps the words of its cells whole and scrolls in itself", () => {
    expect(of(".md :global(:is(td, th))")).toEqual(
      expect.arrayContaining([
        { property: "overflow-wrap", value: "normal" },
        // Three characters of the text itself, so not the border box of the page.
        { property: "box-sizing", value: "content-box" },
        { property: "min-width", value: "3em" },
      ]),
    );
    expect(of(".md :global(table)")).toContainEqual({ property: "overflow-x", value: "auto" });
  });

  it("does not widen what stands around it", () => {
    expect(of(".md :global(.table-box)")).toEqual([
      { property: "display", value: "grid" },
      { property: "grid-template-columns", value: "minmax(0, 1fr)" },
    ]);
    // The text itself stays a block: in a grid a ruled line is a dot and margins add up.
    const body = rules.filter(({ selector }) => /(^|,\s*)\.md(:[^\s,]*)?\s*(,|$)/.test(selector));
    expect(body.length).toBeGreaterThan(0);
    const given = body.flatMap(({ declarations }) => declarations.map(({ property }) => property));
    expect(given).not.toContain("display");
  });
});

describe("the one style sheet", () => {
  it.each(components)("has every size of text and colour that %s uses", (_, source) => {
    const own = declarations(styleOf(source));
    expect(own.filter(sizeOf)).toEqual([]);
    expect(own.flatMap(colourOf)).toEqual([]);
    expect(source).not.toMatch(/\sstyle="|style:(color|background|border|font)/);
  });

  it("gives a shape to a button, a band or a mark and to nothing else", () => {
    const shaped = rulesOf(uncommented(sheet))
      .filter(({ selector }) => selector.includes("::before"))
      // The commas of the list, not those inside :is().
      .flatMap(({ selector }) => selector.split(/,(?![^(]*\))/));
    expect(shaped.length).toBeGreaterThan(5);
    for (const selector of shaped) {
      expect(selector.trim()).toMatch(/^(:is\(\.btn, \.band\)|\.mark)/);
    }
  });

  it("is checked by a test that finds a value of its own", () => {
    const planted = `<style>a { font-size: 13px; color: #abc; border: 1px solid red; }</style>`;
    const own = declarations(styleOf(planted));
    expect([own.filter(sizeOf).length, own.flatMap(colourOf)]).toEqual([1, ["#abc", "red"]]);
  });

  it("draws every shape without a text, so that no screen reader reads one", () => {
    const all = [uncommented(sheet), ...components.map(([, source]) => styleOf(source))];
    const contents = all
      .flatMap(declarations)
      .filter(({ property }) => property === "content")
      .map(({ value }) => value);
    expect(contents.length).toBeGreaterThan(0);
    expect(new Set(contents)).toEqual(new Set(['""']));
  });
});

it("moves nothing for a person who wishes reduced motion", () => {
  const wished = /@media \(prefers-reduced-motion: no-preference\) \{(?:[^{}]*\{[^{}]*\})*\s*\}/g;
  const styles = [
    ["base.css", uncommented(sheet)] as const,
    ...components.map(([name, source]) => [name, styleOf(source)] as const),
  ];
  for (const [name, css] of styles) {
    const moving = declarations(css.replace(wished, "")).filter(({ property }) =>
      property.startsWith("animation"),
    );
    expect([name, moving]).toEqual([name, []]);
  }
});

it("keeps the focus ring of an unavailable restore checkbox at full opacity", () => {
  const dimmed = rulesOf(styleOf(read("RestoreDialog.svelte")))
    .filter((rule) => rule.declarations.some((d) => d.property === "opacity"))
    .map((rule) => rule.selector);
  expect(dimmed).toEqual(['input[aria-disabled="true"]:not(:focus-visible)']);
});

it("keeps Settings actions on the left half above phone width", () => {
  const css = styleOf(read("AgentSettings.svelte"));
  const wide = rulesOf(css.split("@media (width > 640px)")[1]!);
  const widths = (selector: string) =>
    wide.filter((r) => r.selector === selector).flatMap((r) => r.declarations);
  expect(widths(".agent-actions")).toContainEqual({
    property: "max-width",
    value: "min(30em, 50%)",
  });
  expect(widths(".ends > .pick")).toContainEqual({ property: "max-width", value: "50%" });
});

it("lets long timestamps wrap within a panel", () => {
  const spans = rulesOf(styleOf(read("Panel.svelte"))).find((r) => r.selector === "time span");
  expect(spans?.declarations).toContainEqual({ property: "display", value: "inline-block" });
  expect(spans?.declarations).toContainEqual({ property: "max-width", value: "100%" });
});

it("keeps two lines for the names on a tile of the list of desks", () => {
  const source = read("Home.svelte");
  expect(rulesOf(styleOf(source)).filter(({ selector }) => selector === ".who")).toEqual([
    { selector: ".who", declarations: [{ property: "min-height", value: "2lh" }] },
  ]);
  expect(source.match(/class="sub who"/g)).toHaveLength(1);
});

it("writes the quiet marks on the button of the folded seats in a colour of paper", () => {
  const rule = rulesOf(styleOf(read("Desk.svelte"))).find(({ selector }) => selector === ".more");
  expect(rule?.declarations).toContainEqual({ property: "--dim", value: "var(--sub)" });
});

it("applies the desk layout rules for scroll anchoring unconditionally", () => {
  const source = read("Desk.svelte");
  const { css } = parse(source, { modern: true });
  // Both rules must be outside media queries and the condition for the two papers.
  const values = (selector: string, property: string) =>
    css!.children.flatMap((rule) => {
      if (rule.type !== "Rule") return [];
      const { start, end } = rule.prelude;
      if (source.slice(start, end).trim() !== selector) return [];
      return rule.block.children.flatMap((d) =>
        d.type === "Declaration" && d.property === property ? [d.value] : [],
      );
    });
  expect(values(".work", "display")).toEqual(["contents"]);
  expect(values(".work > :global(*)", "grid-column")).toEqual(["1 / -1"]);
});

describe("a mark does not look like a button", () => {
  const rules = [uncommented(sheet), ...components.map(([, source]) => styleOf(source))].flatMap(
    rulesOf,
  );
  // The shape of a level is a part of its own, with edges of its own.
  const of = (name: string) =>
    rules.filter(
      ({ selector }) =>
        !selector.includes("::before") && new RegExp(`\\.${name}\\b`).test(selector),
    );
  /** The widths of the edges and the corners that the rules of a class set. */
  const shapes = (name: string) =>
    new Set(
      of(name)
        .flatMap((rule) => rule.declarations)
        .flatMap(({ property, value }) => {
          if (property === "border-radius") return [`corners ${value}`];
          return /^border(-width)?$/.test(property) ? [`edge ${value.split(" ")[0]}`] : [];
        }),
    );

  it("has another edge and other corners, at every level of each", () => {
    expect(shapes("btn")).toEqual(new Set(["edge 2px", "corners 8px"]));
    expect(shapes("mark")).toEqual(new Set(["edge 1px", "corners 3px"]));
  });

  it.each([".btn.btn:disabled", '.btn.restore[aria-disabled="true"]'])(
    "draws %s with a dashed edge, no fill and grey text",
    (target) => {
      const disabled = rules.find(({ selector }) => selector.split(/,\s*/).includes(target));
      expect(disabled!.declarations).toEqual(
        expect.arrayContaining([
          { property: "border", value: "2px dashed var(--edge)" },
          { property: "background", value: "transparent" },
          { property: "color", value: "var(--dim)" },
        ]),
      );
      // Whatever the level: after the rules of the levels, and as specific as the most specific.
      const at = (name: string) => sheet.indexOf(name);
      for (const level of [".btn:is(.careful, .halt).main", ".btn.gone.main", ".btn.main {"]) {
        expect(at(target), level).toBeGreaterThan(at(level));
      }
    },
  );

  it("is lower and does not change under the pointer", () => {
    const marks = of("mark");
    expect(
      marks.flatMap((rule) => rule.declarations).map(({ property }) => property),
    ).not.toContain("min-height");
    expect(marks.filter(({ selector }) => selector.includes(":hover"))).toEqual([]);
    const button = of("btn").flatMap((rule) => rule.declarations);
    expect(button).toContainEqual({ property: "min-height", value: "40px" });
  });
});
