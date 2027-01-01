// @vitest-environment node
// Mermaid itself, without a page, as the worker of docs/specs/diagrams.md uses it.
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { usable } from "../src/ui/diagrams";

const answers: unknown[] = [];
let ask: (text: string, dark?: boolean) => Promise<unknown>;

beforeAll(async () => {
  vi.stubGlobal("onmessage", null);
  vi.stubGlobal("postMessage", (answer: unknown) => answers.push(answer));
  await import("../src/diagram-worker");
  ask = async (text, dark = false) => {
    await (onmessage as unknown as (event: object) => Promise<void>)({ data: { text, dark } });
    return answers.at(-1);
  };
}, 30_000);
afterAll(() => vi.unstubAllGlobals());

const sized = {
  svg: expect.stringMatching(/^<svg[^]*<\/svg>$/),
  width: expect.any(Number),
  height: expect.any(Number),
};

it.each([
  "flowchart LR\n  A[はい] --> B",
  "sequenceDiagram\n  A->>B: hello",
  // Its picture has no width of its own then, and the numbers beside it still say it.
  '%%{init: {"flowchart": {"useMaxWidth": true}}}%%\nflowchart LR\n  A --> B',
])("draws %j with its size", async (text) => {
  const answer = await ask(text);
  expect(answer).toEqual(sized);
  expect((answer as { width: number }).width).toBeGreaterThan(50);
});

it("has other colours in the dark", async () => {
  const text = "flowchart LR\n  A --> B";
  expect(await ask(text, true)).toEqual(sized);
  expect(await ask(text, true)).not.toEqual(await ask(text));
});

it("says that it refuses a text", async () => {
  expect(await ask("flowchart LR\n  A[ -->")).toBeNull();
  expect(await ask("no diagram")).toBeNull();
});

it("takes HTML and a lower level from the text as words", async () => {
  const text = `%%{init: {"securityLevel": "loose"}}%%
flowchart LR
  A["<img src=https://evil.test/i.png onerror=alert(1)><script>alert(2)</script>"] --> B
  click A href "javascript:alert(3)"`;
  const { svg } = (await ask(text)) as { svg: string };
  expect(svg).not.toMatch(/<(img|script|foreignObject)|javascript:/i);
  expect(svg).toContain("&lt;script");
});

it("has an image in the drawing only for a node that is one, and then it is not used", async () => {
  // 1 by 1 pixel here. A few bytes can say that they are 16,383 by 16,383.
  const url = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
  const image = await ask(`flowchart LR\n  a@{ img: "${url}", w: 60, h: 60 } --> b`);
  expect((image as { svg: string }).svg).toContain("<image");
  expect(usable(image as never)).toBe("failed");
  const words = await ask('flowchart LR\n  a["<image> and <script> and <foreignObject>"] --> b');
  expect((words as { svg: string }).svg).toContain("image");
  expect(usable(words as never)).toBe(words);
});
