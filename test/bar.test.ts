// The bar that stays at the top of the window; see docs/specs/places.md.
import { cleanup, render } from "@testing-library/svelte";
import { readFileSync } from "node:fs";
import { tick } from "svelte";
import { afterEach, describe, expect, it } from "vitest";
import Root from "../src/ui/Root.svelte";
import { FakeApp } from "./fake-app.svelte";

/** Stands for the observer of the browser, so that a test can say that the bar changed. */
const observed = new Map<Element, ResizeObserverCallback>();
globalThis.ResizeObserver = class {
  constructor(private callback: ResizeObserverCallback) {}
  observe(target: Element): void {
    observed.set(target, this.callback);
  }
  unobserve(): void {}
  disconnect(): void {}
};

let barHeight = 0;
Object.defineProperty(HTMLElement.prototype, "offsetHeight", {
  configurable: true,
  get(this: HTMLElement) {
    return this.tagName === "HEADER" ? barHeight : 0;
  },
});

afterEach(cleanup);

describe("the bar at the top", () => {
  const told = () => document.documentElement.style.getPropertyValue("--bar-height");

  it("tells the page how high it is, also when it changes, and takes that back", async () => {
    barHeight = 189;
    render(Root, { app: new FakeApp("#/", [], {}).app });
    expect(told()).toBe("189px");
    barHeight = 56;
    const bar = document.querySelector("header")!;
    observed.get(bar)!([{ target: bar } as unknown as ResizeObserverEntry], {} as ResizeObserver);
    await tick();
    expect(told()).toBe("56px");
    cleanup();
    expect(told()).toBe("");
  });

  // Layout is checked in a real browser; this keeps the rules from being lost.
  it("stays only in a high enough window on a screen, with room kept at the top", () => {
    const source = readFileSync("src/ui/Bar.svelte", "utf8");
    const block = /@media screen and \(min-height: 500px\) \{\n(.*?)\n {2}\}\n/s.exec(source)?.[1];
    for (const rule of [
      /header \{[^}]*position: sticky;/,
      /header \{[^}]*top: 0;/,
      /header \{[^}]*z-index: 2;/,
      /header \{[^}]*max-height: 50dvh;/,
      /header \{[^}]*overflow-y: auto;/,
      /header \{[^}]*scroll-padding: 8px;/,
      /:global\(html\) \{[^}]*scroll-padding-top: calc\(var\(--bar-height, 0px\) \+ 8px\);/,
    ]) {
      expect(block).toMatch(rule);
    }
    expect(source.match(/position: sticky/g)).toHaveLength(1);
  });
});
