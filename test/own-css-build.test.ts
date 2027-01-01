// @vitest-environment node
// What a build has to hold for a person's own CSS; see docs/specs/own-css.md.
import { build } from "vite";
import { expect, it, vi } from "vitest";

/** What is left of a built style sheet without the blocks of the layer of the client. */
function outside(css: string): string {
  let rest = "";
  for (let i = 0; i < css.length;) {
    if (!css.startsWith("@layer client{", i)) rest += css[i++];
    else {
      let depth = 1;
      for (i += "@layer client{".length; depth > 0; i += 1) {
        // A brace in a string is counted too: better a failure than no end.
        if (i >= css.length) throw Error("The layer of the client does not end");
        if (css[i] === "{") depth += 1;
        else if (css[i] === "}") depth -= 1;
      }
    }
  }
  return rest.trim();
}

it("reads the policy, then the own CSS, then the client, whose CSS is in one layer", async () => {
  vi.stubEnv("KAOIRO_SERVER_ORIGIN", "https://kaoiro.test");
  const result = await build({ logLevel: "silent", build: { write: false } });
  const output = (Array.isArray(result) ? result[0]! : result) as {
    output: { fileName: string; source?: unknown }[];
  };
  const files = new Map(output.output.map((f) => [f.fileName, String(f.source ?? "")]));

  const html = files.get("index.html")!;
  const own = /<script src="\/(assets\/own-css-[0-9a-f]{8}\.js)"><\/script>/.exec(html)!;
  expect(files.get(own[1]!)).toContain("adoptedStyleSheets");
  expect(html.indexOf("Content-Security-Policy")).toBeGreaterThan(-1);
  expect(html.indexOf("Content-Security-Policy")).toBeLessThan(own.index);
  expect(own.index).toBeLessThan(html.indexOf('<script type="module"'));

  const sheets = [...files].filter(([name]) => name.endsWith(".css"));
  expect(sheets.length).toBeGreaterThan(0);
  for (const [name, css] of sheets) {
    expect(css, name).toContain("@layer client{");
    expect(outside(css), name).toBe("");
    expect(css, name).not.toContain("!important");
  }
}, 30_000);
