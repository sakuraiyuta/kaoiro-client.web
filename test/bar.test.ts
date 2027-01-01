// The bar that stays at the top of the window; see docs/specs/places.md.
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { readFileSync } from "node:fs";
import { tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import Root from "../src/ui/Root.svelte";
import { permission, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";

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

  const WAITING: Events = [
    ["snapshot", { agents: { a: wire("a") } }],
    ["envelope", permission("a", "p1")],
  ];
  const later = () => new Promise((resolve) => setTimeout(resolve));

  it("takes a person who asks for what waits to the top, after the change of place", async () => {
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    render(Root, { app: new FakeApp("#/desk/r1", WAITING, { action_marker: "v1" }).app });
    const link = screen.getByRole("link", { name: /waiting/ });
    // A new tab is left to the browser.
    for (const key of ["ctrlKey", "metaKey", "shiftKey", "altKey"]) {
      await fireEvent.click(link, { [key]: true });
    }
    await later();
    expect(scroll).not.toHaveBeenCalled();
    link.click();
    // Not yet, so that the entry of the desk keeps its place in the history.
    expect(scroll).not.toHaveBeenCalled();
    await later();
    expect(scroll).toHaveBeenCalledExactlyOnceWith(0, 0);
  });

  it("makes the logo a link to the top of the list of desks", async () => {
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    render(Root, { app: new FakeApp("#/desk/r1", [], {}).app });
    const link = screen.getByRole("link", { name: "kaoiro://agents" });
    expect(link.closest("header h1")).not.toBeNull();
    expect(link.getAttribute("href")).toBe("#/");
    link.click();
    await later();
    expect(scroll).toHaveBeenCalledExactlyOnceWith(0, 0);
  });

  /** The page is at `y`, and the browser has told it. */
  function scrolledTo(y: number): void {
    Object.defineProperty(window, "scrollY", { configurable: true, value: y });
    fireEvent.scroll(window);
  }

  it.each([
    ["sticky", [[0, 1100]]],
    // A bar that has scrolled away has to come into view for its focus.
    ["static", []],
  ])("keeps the page where it is for a focus in a %s bar", async (position, expected) => {
    const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    const real = window.getComputedStyle.bind(window);
    vi.spyOn(window, "getComputedStyle").mockImplementation((element, pseudo) =>
      element.tagName === "HEADER" ? ({ position } as CSSStyleDeclaration) : real(element, pseudo),
    );
    render(Root, { app: new FakeApp("#/", WAITING, { action_marker: "v1" }).app });
    scrolledTo(1100);
    // The browser has moved the page for the focus, and has not told of it yet.
    Object.defineProperty(window, "scrollY", { configurable: true, value: 696 });
    await fireEvent.focusIn(screen.getByRole("link", { name: /waiting/ }));
    expect(scroll.mock.calls).toEqual(expected);
    Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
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

  it("starts the second row of a folded bar below Menu", () => {
    const source = readFileSync("src/ui/Bar.svelte", "utf8");
    const block = /@media \(max-width: 1100px\) \{\n(.*?)\n {2}\}\n/s.exec(source)?.[1];
    expect(block).toMatch(/\.folded \{[^}]*justify-content: flex-end;/);
    expect(block).toMatch(/\.folded \.status,\s+\.folded \.retry \{\s+order: 1;/);
    // At every width, so outside the blocks for one.
    const always = source.slice(0, source.indexOf("@media (max-width: 1100px)"));
    expect(always).toMatch(/\.folded::before \{[^}]*order: 1;[^}]*flex-basis: 100%;/);
    expect(always).toMatch(
      /\.folded > :global\(:is\(\[data-control="push"\], \[role="alert"\]\)\) \{\s+order: 1;/,
    );
  });
});
