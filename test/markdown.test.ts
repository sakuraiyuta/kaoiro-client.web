import { describe, expect, it } from "vitest";
import { renderMarkdown } from "../src/ui/markdown";

const dom = (text: string) => {
  const holder = document.createElement("div");
  holder.innerHTML = renderMarkdown(text)!;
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
    for (const href of ["mailto:a.b@example.org", "mailto:a@example.org?subject=x"]) {
      expect(dom(`[x](${href})`).querySelector("a")?.getAttribute("href")).toBe(href);
    }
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
});
