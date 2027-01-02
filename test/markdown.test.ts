import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderMarkdown } from "../src/ui/markdown";

const dom = (text: string, wrapped = false) => {
  const holder = document.createElement("div");
  holder.innerHTML = renderMarkdown(text, wrapped)!;
  return holder;
};

describe("text of agents", () => {
  it("shows HTML as it was written and makes no element of it", () => {
    const text =
      '<img src=x onerror=alert(1)>\n\n<script>alert(1)</script>\n\n<form action="https://x.test"><input></form> <b style="position:fixed">b</b>';
    const result = dom(text);
    expect(result.querySelector("img, script, form, input, b, [style]")).toBeNull();
    expect(result.textContent).toContain("<img src=x onerror=alert(1)>");
    expect(result.textContent).toContain("<script>alert(1)</script>");
  });

  it("puts each table in a box of its own", () => {
    const result = dom("| a |\n|---|\n| b |\n\n- item\n\n  | c |\n  |---|\n  | d |");
    const boxes = [...result.querySelectorAll("table")].map(({ parentElement: box }) => [
      box!.className,
      box!.childElementCount,
    ]);
    expect(boxes).toEqual([
      ["table-box", 1],
      ["table-box", 1],
    ]);
  });

  it("loads no image", () => {
    const result = dom("![a <b>plan</b>](https://tracker.test/x.png)");
    expect(result.querySelector("img, b")).toBeNull();
    expect(result.textContent).toContain("a ");
  });

  it.each([
    "[x](javascript:alert(1))",
    "[x](JaVaScRiPt:alert(1))",
    "[x](data:text/html,1)",
    "[x](vbscript:1)",
    "[x](/desk/r1)",
    "[x](#/desk/r1)",
    "[x](tel:123)",
    "[x](ftp://files.test/a)",
    "[x](//evil.test)",
    "[x](https://)",
    "[x](https:report)",
    "[x](https:/report)",
    "[x](https:///report)",
    "[x](mailto:nobody)",
    "[x](mailto:user@)",
    "[x](mailto:@example.org)",
    "[x](mailto:?subject=a@b)",
    "[x](<java\nscript:alert(1)>)",
  ])("makes no link of %s", (text) => {
    expect(dom(text).querySelector("a")).toBeNull();
    expect(dom(text).textContent).toContain("x");
  });

  it("opens links apart from this page", () => {
    const link = dom('[x](https://example.org/a?b=1 "title")').querySelector("a")!;
    expect(link.getAttributeNames().sort()).toEqual(["href", "rel", "target"]);
    expect(link.href).toBe("https://example.org/a?b=1");
    expect(link.target).toBe("_blank");
    expect(link.rel).toBe("noopener noreferrer");
  });

  it("opens a complete mail address", () => {
    const href = "mailto:a.b@example.org";
    expect(dom(`[x](${href})`).querySelector("a")?.getAttribute("href")).toBe(href);
  });

  it("keeps no id, class or other attribute", () => {
    const result = dom("# app\n\n```js\nlet a;\n```\n\n- [x] done\n\n3. three");
    const names = [...result.querySelectorAll("*")].flatMap((node) => node.getAttributeNames());
    expect(names).toEqual(["start"]);
    expect(result.querySelector("pre code")?.textContent).toBe("let a;\n");
  });

  it("gives up on texts that could stall the page", () => {
    expect(renderMarkdown("a".repeat(100_001))).toBeNull();
    expect(renderMarkdown(">".repeat(33) + " deep")).toBeNull();
    expect(renderMarkdown("> ".repeat(5) + "fine")).not.toBeNull();
  });

  it("reads a long run of spaces without stalling, and keeps every space", () => {
    const text = `a${" ".repeat(99_998)}b`;
    const start = performance.now();
    const html = renderMarkdown(text);
    // A few milliseconds. With a time that grows with the square of the length it is above 5 s.
    expect(performance.now() - start).toBeLessThan(2_000);
    expect(html === `<p>${text}</p>\n`).toBe(true);
    const code = `a${" ".repeat(50_000)}b\n`;
    expect(renderMarkdown("```\n" + code + "```") === `<pre><code>${code}</code></pre>\n`).toBe(
      true,
    );
  });

  it("breaks a line at each line break, with and without spaces before it", () => {
    expect(renderMarkdown("a\nb  \nc   \nd")).toBe("<p>a<br>b<br>c<br>d</p>\n");
  });

  it("ends an address before the bracket around it", () => {
    const result = dom("[https://example.org/doc]");
    expect(result.querySelector("a")?.getAttribute("href")).toBe("https://example.org/doc");
    expect(result.textContent).toBe("[https://example.org/doc]\n");
  });
});

/** "Personality" in docs/specs/persona-details.md. */
describe("a file that was wrapped by hand", () => {
  const link = "[あ](https://example.org/)";
  it.each([
    ["挟\nむ", "挟む"],
    ["た。\n「次」", "た。「次」"],
    ["次…\n次", "次…次"],
    ["！\n？", "！？"],
    ["𠮷\n𠮷", "𠮷𠮷"],
    ["の\nkaoiro", "の\nkaoiro"],
    ["kaoiro\nの", "kaoiro\nの"],
    ["よい\n(例)", "よい\n(例)"],
    ["第\n1", "第\n1"],
    ["a\nb", "a\nb"],
    ["word…\nnext", "word…\nnext"],
    ["한국\n어", "한국\n어"],
    ["は\n`c`", "は\n<code>c</code>"],
    ["は\n`あ`", "は\n<code>あ</code>"],
    ["`あ`\nは", "<code>あ</code>\nは"],
    ["**は**\n`あ`\n**は**", "<strong>は</strong>\n<code>あ</code>\n<strong>は</strong>"],
    ["**強い**\n次", "<strong>強い</strong>次"],
    ["次\n**強い**", "次<strong>強い</strong>"],
    ["[あ](https://kaoiro.test/)\nい", "あい"],
    ["あ \nい", "あ \nい"],
    ["あ  \nい", "あ<br>い"],
    ["あ\\\nい", "あ<br>い"],
  ])("joins %j as a browser should show it", (text, html) => {
    expect(renderMarkdown(text, true)).toBe(`<p>${html}</p>\n`);
  });

  it("joins before and in a link, and not after its destination", () => {
    const text = (source: string) => dom(source, true).textContent;
    expect(text(`い\n${link}`)).toBe("いあ (example.org)\n");
    expect(text("[あ\nい](https://example.org/)")).toBe("あい (example.org)\n");
    expect(text(`${link}\nい`)).toBe("あ (example.org)\nい\n");
  });

  it("joins in items and quotations, and keeps paragraphs, items and code blocks", () => {
    const text = "- あ\n  い\n- う\n\n> え\n> お\n\nか\n\nき\n\n```\nく\n  け\n```";
    const result = dom(text, true);
    const texts = (name: string) => [...result.querySelectorAll(name)].map((e) => e.textContent);
    expect(texts("li")).toEqual(["あい", "う"]);
    expect(texts("p")).toEqual(["えお", "か", "き"]);
    expect(texts("pre")).toEqual(["く\n  け\n"]);
  });

  it("puts its headings below level 3", () => {
    const levels = (text: string) =>
      [...dom(text, true).querySelectorAll("h1, h2, h3, h4, h5, h6")].map((e) => e.localName);
    const all = [1, 2, 3, 4, 5, 6].map((level) => `${"#".repeat(level)} x`).join("\n");
    expect(levels(all)).toEqual(["h4", "h4", "h5", "h6", "h6", "h6"]);
    expect(levels("x\n===\n\nx\n---\n\n- # x\n\n> ### x")).toEqual(["h4", "h4", "h4", "h5"]);
  });

  it("has the same limits, and joining makes no element", () => {
    expect(renderMarkdown("a".repeat(100_001), true)).toBeNull();
    expect(renderMarkdown(">".repeat(33) + " deep", true)).toBeNull();
    const text = "a <あ\nい> <script>alert(1)</script> &lt;b\n> ![絵](https://x.test/x.png)";
    const result = dom(text, true);
    expect(result.querySelector("script, img, b")).toBeNull();
    expect(result.textContent).toContain("<script>alert(1)</script>");
    expect(dom("[x](javascript:alert(1))", true).querySelector("a")).toBeNull();
  });

  it("changes nothing for other texts", () => {
    const text =
      "# 一\n## 二\n### 三\n#### 四\n##### 五\n###### 六\n\n挟\nむ  \nword\n次 \n**強い**\n`日本`\nの [あ](https://example.org/)\nい\n\n- あ\n  い\n\n```\nあ\n  い\n```";
    // Taken from the client before it knew wrapped files (1be7db0).
    const before =
      '<h1>一</h1>\n<h2>二</h2>\n<h3>三</h3>\n<h4>四</h4>\n<h5>五</h5>\n<h6>六</h6>\n<p>挟<br>む<br>word<br>次<br><strong>強い</strong><br><code>日本</code><br>の <a href="https://example.org/" target="_blank" rel="noopener noreferrer">あ</a> <span class="where" dir="ltr">(example.org)</span><br>い</p>\n<ul>\n<li>あ<br>い</li>\n</ul>\n<pre><code>あ\n  い\n</code></pre>\n';
    renderMarkdown(text, true);
    expect(renderMarkdown(text)).toBe(before);
    expect(renderMarkdown(text, false)).toBe(before);
  });
});

/**
 * The table of "Links in agent text" in docs/specs/connection.md. Its two hosts are
 * here the server and the page of the tests.
 */
function table(): { input: string; shown: string; after: string }[] {
  const spec = readFileSync("docs/specs/connection.md", "utf8");
  const rows = spec.split("| In the text of an agent |")[1]!.split("\n\n")[0]!.split("\n");
  return rows.slice(2).flatMap((row) => {
    const cells = row.split(" | ").map((cell) => cell.replace(/^\| | \|$/g, "").trim());
    const [first, shown, after] = cells as [string, string, string];
    const inputs = [...first.matchAll(/`([^`]+)`/g)].map((found) =>
      found[1]!
        .replaceAll("kaoiro.example.org", "kaoiro.test")
        .replaceAll("KAOIRO.example.org", "KAOIRO.test")
        .replaceAll("desk.example.org", location.hostname),
    );
    // A row without code spans would otherwise be left out and nothing would fail.
    if (inputs.length === 0) throw new Error(`No input in this row of the table: ${row}`);
    // The one input that a cell of a table cannot hold.
    if (first.includes("a line break")) {
      inputs.push("[https://docs.example/\nmore](https://docs.example/)");
    }
    return inputs.map((input) => ({ input, shown, after: after.replaceAll("`", "") }));
  });
}

/** What the text shows of its first link, in the words of the table. */
function seen(text: string): { shown: string; after: string } {
  const result = dom(text);
  const link = result.querySelector("a");
  const where = result.querySelector(".where");
  if (link === null) expect(where).toBeNull();
  if (where !== null) {
    expect(link!.nextSibling?.textContent).toBe(" ");
    expect(link!.nextSibling?.nextSibling).toBe(where);
    expect(where.getAttribute("dir")).toBe("ltr");
    expect(where.textContent).toMatch(/^\(.+\)$/);
  }
  return {
    shown: link === null ? "text" : "link",
    after: where === null ? "nothing" : where.textContent!.slice(1, -1),
  };
}

describe("links of agents", () => {
  const cases = table();

  it("has every row of the table", () => expect(cases).toHaveLength(31));

  // The name of a test is one line, so the input with a break is written out in it.
  const named = cases.map((each) => ({ ...each, name: JSON.stringify(each.input) }));
  it.each(named)("$name: $shown, then $after", ({ input, shown, after }) => {
    expect(seen(input)).toEqual({ shown, after });
  });

  it.each([
    ["[to:a@b.example](mailto:a@b.example)", "link", "a@b.example"],
    ["[x](https://docs.example:8443/ref)", "link", "docs.example:8443"],
    ["[x](MAILTO:a@b.example)", "link", "a@b.example"],
    ["[x](mailto:A+1.b_c~@d-e.example)", "link", "A+1.b_c~@d-e.example"],
    ["[x](mailto:a@b_c.example)", "text", "nothing"],
    ["[x](mailto:a#b@c.example)", "text", "nothing"],
    ["[x](mailto:a,b@c.example)", "text", "nothing"],
    ["[x](mailto:a;b@c.example)", "text", "nothing"],
    ["[https://evil.example/https://docs.example](https://docs.example/)", "link", "docs.example"],
    ["[x](tel:mailto:a@b.example)", "text", "nothing"],
    ["[https://docs.example.other.example/](https://docs.example/)", "link", "docs.example"],
    ["[https://docs.example?q](https://docs.example/)", "link", "nothing"],
    ["[https://docs.example#q](https://docs.example/)", "link", "nothing"],
  ])("%s: %s, then %s", (input, shown, after) => {
    expect(seen(input)).toEqual({ shown, after });
  });

  it("costs an address that cannot be read only its own link", () => {
    const result = dom("**bold** [x](https://[2001:db8::1]/)");
    expect(result.querySelector("strong")?.textContent).toBe("bold");
    expect(result.querySelector("a")).toBeNull();
  });

  it("keeps the words of a link that is none, and says nothing after it", () => {
    const result = dom("see [**the** page](https://kaoiro.test/device) now");
    expect(result.querySelector("a, .where")).toBeNull();
    expect(result.querySelector("strong")?.textContent).toBe("the");
    expect(result.textContent?.trim()).toBe("see the page now");
  });
});
