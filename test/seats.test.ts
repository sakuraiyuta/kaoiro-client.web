import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { wire } from "./envelope";
import { FakeApp } from "./fake-app.svelte";
import { changeMedia } from "./setup";

/** "Seats of a desk" in docs/specs/places.md. A seat is 190 wide, and the row as given. */
let width = 1000;
const resized: (() => void)[] = [];

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  changeMedia();
  width = 1000;
  resized.length = 0;
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(callback: () => void) {
        resized.push(callback);
      }
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    },
  );
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", {
    configurable: true,
    get(this: HTMLElement) {
      return this.matches(".place, .empty") ? 190 : 0;
    },
  });
  vi.spyOn(Element.prototype, "clientWidth", "get").mockImplementation(function (this: Element) {
    return this.matches(".seats") ? width : 1440;
  });
});
afterEach(() => {
  cleanup();
  delete (HTMLElement.prototype as { offsetWidth?: number }).offsetWidth;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const resize = async (to: number) => {
  width = to;
  resized.forEach((callback) => callback());
  await tick();
};

function desk(agents: Record<string, Json>, operator = true): FakeApp {
  const ids = Object.keys(agents);
  const app = new FakeApp(
    "#/desk/r1",
    [
      ["snapshot", { agents: Object.fromEntries(ids.map((id) => [id, wire(id, agents[id])])) }],
      [
        "rooms_snapshot",
        {
          rooms: [{ id: "r1", name: "Team" }],
          memberships: Object.fromEntries(ids.map((id) => [id, "r1"])),
        },
      ],
    ],
    operator ? { action_marker: "v1" } : {},
  );
  app.operator = operator;
  render(Root, { app: app.app });
  return app;
}

const plain = (count: number) =>
  Object.fromEntries(Array.from({ length: count }, (_, i) => [`a${i + 1}`, {}]));
const shown = () =>
  [...document.querySelectorAll<HTMLElement>("[data-seat]")].map((s) => s.dataset.seat);
const fold = () => screen.queryByRole("button", { name: /^Show / });
const empty = () => document.querySelector(".seats .empty");
const marks = () => [...fold()!.querySelectorAll(".mark")].map((m) => m.textContent!.trim());

describe("the row of seats", () => {
  it("shows one row with the others behind a button, and the empty seat when opened", async () => {
    desk(plain(8));
    await tick();
    expect(shown()).toEqual(["a1", "a2", "a3", "a4", "a5"]);
    expect(empty()).toBeNull();
    expect(fold()!.textContent!.trim()).toBe(en.desks.moreSeats(3));
    await fireEvent.click(fold()!);
    expect(shown()).toHaveLength(8);
    expect(empty()).not.toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: en.desks.oneRow }));
    expect(shown()).toHaveLength(5);
  });

  it.each([5, 4])("offers nothing when all %i seats stand in the first row", async (count) => {
    desk(plain(count));
    await tick();
    expect(fold()).toBeNull();
    expect(shown()).toHaveLength(count);
    expect(empty()).not.toBeNull();
  });

  const limit = (window: object) => ({
    rate_limits: { seven_day: { resets_at: Date.now() / 1000 + 3600, ...window } },
  });
  const used = limit({ status: "rejected" });
  const context = (percentage: number) => ({ context: { used_percentage: percentage } });
  const folded = {
    a1: {},
    a2: { state: "error" },
    a3: {},
    a4: {},
    a5: { state: "waiting_permission", ext: context(90) },
    b1: { state: "error", ext: used },
    b2: { state: "waiting_permission", ext: used },
    b3: { state: "waiting_question", ext: context(90) },
    b4: { state: "disconnected" },
    b5: { ext: context(85) },
    b6: { ext: used },
    b7: { state: "something_new" },
    b8: { ext: limit({ utilization: 0.85 }) },
  };
  it("marks each kind that the folded seats show, and counts a seat in each", async () => {
    desk(folded);
    await tick();
    expect(shown()).toHaveLength(5);
    expect(marks()).toEqual(["Errors 3", "Waiting 2", "Not connected 1", "Warnings 4"]);
  });

  it("marks for a viewer only what the seats of a viewer show", async () => {
    desk(folded, false);
    await tick();
    expect(marks()).toEqual(["Errors 1", "Waiting 2", "Not connected 1", "Warnings 3"]);
  });

  it("follows the width, and gives the focus of a folded seat to the button", async () => {
    desk(plain(8));
    await tick();
    const last = document.querySelector<HTMLElement>('[data-seat="a5"] a')!;
    last.focus();
    await resize(600);
    expect(shown()).toEqual(["a1", "a2", "a3"]);
    expect(document.activeElement).toBe(fold());
    await resize(2000);
    expect(fold()).toBeNull();
    expect(shown()).toHaveLength(8);
  });

  it("does not fold a narrow window, and keeps the choice through one", async () => {
    const app = desk(plain(8));
    await tick();
    await fireEvent.click(fold()!);
    changeMedia("max-width: 640px");
    await tick();
    expect(screen.queryByRole("button", { name: en.desks.oneRow })).toBeNull();
    expect(shown()).toHaveLength(8);
    changeMedia();
    await tick();
    expect(shown()).toHaveLength(8);
    expect(app.router).toBeDefined();
  });
});
