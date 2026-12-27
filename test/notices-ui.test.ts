import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { parsePlace } from "../src/ui/router.svelte";
import Root from "../src/ui/Root.svelte";
import { browser, noBrowser } from "./browser";
import { question, result, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";
import { matching } from "./setup";

const t = en.notices;
let its: ReturnType<typeof browser>;
let abort: AbortController;
beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  its = browser();
  abort = new AbortController();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  abort.abort();
  matching.clear();
  noBrowser();
});

const ROOMS: Events[number] = [
  "rooms_snapshot",
  { rooms: [{ id: "lobby", name: null }], memberships: { a: "lobby" } },
];
function open(events: Events = [], hash = "#/", operator = true) {
  const fake = new FakeApp(
    hash,
    [ROOMS, ["history", { agents: {} }], ["snapshot", { agents: { a: wire("a") } }], ...events],
    {},
  );
  fake.operator = operator;
  fake.notifier.start(abort.signal);
  render(Root, { app: Object.assign(fake, { logOut: vi.fn(), retry: vi.fn() }).app });
  return fake;
}
const control = () => screen.getByRole<HTMLButtonElement>("switch", { name: t.label });
const isOn = () => control().getAttribute("aria-checked");
const words = () =>
  document.getElementById(control().getAttribute("aria-describedby")!)!.textContent.trim();

it("has the number of those waiting in the title", async () => {
  const fake = open();
  expect(document.title).toBe("kaoiro");
  fake.push(["envelope", question("a", "q1")], ["envelope", result("b", 1, true)]);
  await tick();
  expect(document.title).toBe("(2) kaoiro");
  fake.push(["envelope", wire("a")]);
  await tick();
  expect(document.title).toBe("(1) kaoiro");
  cleanup();
  open([["envelope", question("a", "q1")]], "#/", false);
  expect(document.title).toBe("kaoiro");
  expect(screen.queryByRole("switch")).toBeNull();
});

it("turns the notifications on and off, and says how it stands", async () => {
  let give: (registration: object) => void = () => {};
  its.register.mockImplementation(() => new Promise((resolve) => (give = resolve)));
  open();
  expect([isOn(), words()]).toEqual(["false", ""]);
  await fireEvent.click(control());
  await vi.waitFor(() => expect([isOn(), words()]).toEqual(["false", t.states.preparing]));
  give(its.registration);
  await vi.waitFor(() => expect([isOn(), words()]).toEqual(["true", ""]));
  await fireEvent.click(control());
  expect([isOn(), words()]).toEqual(["false", ""]);
  its.register.mockRejectedValue(new TypeError("404"));
  await fireEvent.click(control());
  await vi.waitFor(() => expect([isOn(), words()]).toEqual(["false", t.states.failed]));
  expect(control().disabled).toBe(false);
});

it("says that the browser blocks or lacks them", async () => {
  its.Notification.permission = "denied";
  open();
  expect([isOn(), words(), control().disabled]).toEqual(["false", t.states.blocked, false]);
  cleanup();
  noBrowser();
  open();
  expect([isOn(), words(), control().disabled]).toEqual(["false", t.states.unavailable, true]);
});

it("is in the menu of a phone", async () => {
  matching.add("max-width: 640px");
  open();
  expect(screen.queryByRole("switch")).toBeNull();
  await fireEvent.click(screen.getByRole("button", { name: en.menu }));
  expect(isOn()).toBe("false");
});

it("counts an error as looked at only while the page has the focus", async () => {
  its.focus(false);
  const fake = open([["envelope", result("a", 1, true)]], "#/agent/a");
  await tick();
  const seen = () => fake.workspace.seenErrors.size;
  expect([seen(), document.title]).toEqual([0, "(1) kaoiro"]);
  its.focus(true);
  await tick();
  expect([seen(), document.title]).toEqual([1, "kaoiro"]);
  its.focus(false);
  fake.push(["envelope", result("a", 2, true)]);
  await tick();
  expect([seen(), document.title]).toEqual([1, "(1) kaoiro"]);
  // With the focus and without the conversation it is not looked at either.
  fake.router.place = parsePlace("#/");
  its.focus(true);
  await tick();
  expect([seen(), document.title]).toEqual([1, "(1) kaoiro"]);
});
