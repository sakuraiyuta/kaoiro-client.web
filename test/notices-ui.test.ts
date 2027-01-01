import { Push } from "../src/push.svelte";
import type { Session } from "../src/auth/session";
import { LOGGED_OUT } from "../src/auth/session";
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { parsePlace } from "../src/ui/router.svelte";
import { PRODUCT_NAME } from "../src/product";
import Root from "../src/ui/Root.svelte";
import { audio } from "./audio";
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
/** After the login the controls of the bar are in its menu. */
function openMenu(): void {
  const menu = screen.queryByRole("button", { name: en.menu });
  if (menu?.getAttribute("aria-expanded") === "false") menu.click();
  flushSync();
}
const control = () => {
  openMenu();
  return screen.getByRole<HTMLButtonElement>("switch", { name: t.label });
};
const isOn = () => control().getAttribute("aria-checked");
const words = () =>
  document.getElementById(control().getAttribute("aria-describedby")!)!.textContent.trim();

it("has the number of those waiting in the title", async () => {
  const fake = open();
  expect(document.title).toBe(PRODUCT_NAME);
  fake.push(["envelope", question("a", "q1")], ["envelope", result("b", 1, true)]);
  await tick();
  expect(document.title).toBe(`(2) ${PRODUCT_NAME}`);
  fake.push(["envelope", wire("a")]);
  await tick();
  expect(document.title).toBe(`(1) ${PRODUCT_NAME}`);
  cleanup();
  open([["envelope", question("a", "q1")]], "#/", false);
  expect(document.title).toBe(PRODUCT_NAME);
  openMenu();
  expect(screen.getByRole("combobox", { name: en.language })).toBeDefined();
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

it("keeps sound choices while disabled, and previews only with notifications on", async () => {
  const heard = audio();
  const fake = open();
  const sound = () => screen.getByRole("switch", { name: t.sound });
  openMenu();
  const items = () => screen.getByRole("button", { name: t.items });
  await fireEvent.click(items());
  expect(screen.getByText(t.disabled).getAttribute("role")).toBe("status");
  expect(screen.getByRole("dialog", { name: t.heading })).toBeDefined();
  const boxes = screen.getAllByRole<HTMLInputElement>("checkbox");
  expect(boxes.map((box) => box.checked)).toEqual([...Array(12).fill(true), false, false]);
  expect(boxes[13]!.disabled).toBe(true);
  const permission = screen.getByRole<HTMLInputElement>("checkbox", {
    name: "Permission request Notification",
  });
  const cue = boxes[1]!;
  await fireEvent.click(permission);
  expect([cue.checked, cue.disabled]).toEqual([true, true]);
  await fireEvent.click(permission);
  expect(cue.disabled).toBe(false);
  await fireEvent.click(sound());
  expect([cue.checked, cue.disabled]).toEqual([true, true]);
  await fireEvent.click(sound());
  expect(heard.contexts).toBe(0);
  expect(heard.played).toEqual([]);
  await fake.notifier.press();
  await tick();
  expect(screen.queryByText(t.disabled)).toBeNull();
  const mark = screen.getByRole("button", { name: en.explanation.about(en.explanation.sound) });
  expect(document.getElementById(mark.getAttribute("aria-describedby")!)!.textContent.trim()).toBe(
    t.soundNote,
  );
  await fireEvent.click(sound());
  await fireEvent.click(sound());
  await vi.waitFor(() => expect(heard.played).toHaveLength(1));
  fake.operator = false;
  await tick();
  expect(screen.queryByRole("dialog")).toBeNull();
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
  expect([seen(), document.title]).toEqual([0, `(1) ${PRODUCT_NAME}`]);
  its.focus(true);
  await tick();
  expect([seen(), document.title]).toEqual([1, PRODUCT_NAME]);
  its.focus(false);
  fake.push(["envelope", result("a", 2, true)]);
  await tick();
  expect([seen(), document.title]).toEqual([1, `(1) ${PRODUCT_NAME}`]);
  // With the focus and without the conversation it is not looked at either.
  fake.router.place = parsePlace("#/");
  its.focus(true);
  await tick();
  expect([seen(), document.title]).toEqual([1, `(1) ${PRODUCT_NAME}`]);
});

const entry = () => {
  openMenu();
  return screen.getByRole("button", { name: en.push.title });
};
const toggle = () => document.querySelector<HTMLButtonElement>('dialog [role="switch"]')!;
const boxes = () => screen.getAllByRole<HTMLInputElement>("checkbox");
const saved = { language: "en" as const, turn_ends: true, excluded: ["absent"] };
const initial = { kind: "state" as const, matches: false, generation: "one" };

function settings(kept = true, loggedIn = true, agents = { a: wire("a") }) {
  vi.stubGlobal("PushManager", class {});
  vi.stubGlobal("indexedDB", {});
  const fake = new FakeApp("#/", [ROOMS, ["snapshot", { agents }]], {});
  fake.session.kept = kept;
  fake.notifier.start(abort.signal);
  const push = new Push({ saved: true, login: fake.session } as unknown as Session, fake.notifier);
  push.joined(true);
  push.state = initial;
  vi.spyOn(push, "prepare").mockImplementation(async () => {
    push.ready = true;
  });
  vi.spyOn(push, "on").mockResolvedValue();
  vi.spyOn(push, "update").mockResolvedValue();
  vi.spyOn(push, "stop").mockResolvedValue();
  Object.assign(fake, { push, session: loggedIn ? fake.session : LOGGED_OUT });
  render(Root, { app: fake.app });
  return { push, fake };
}

it("reports only the dashboard when its removal fails after registration", async () => {
  const { push } = settings();
  push.state = { ...initial, choices: saved, matches: true, expiresAt: Date.now() + 60000 };
  push.dashboardWarning = true;
  await fireEvent.click(entry());
  expect(screen.getByText(en.push.dashboardWarning)).toBeDefined();
  expect(screen.queryByText(en.notices.states.failed)).toBeNull();
});

it("keeps the two switches independent and sends unchecked IDs even with turn ends off", async () => {
  const { push } = settings();
  await fireEvent.click(entry());
  expect(document.activeElement?.tagName).toBe("H2");
  expect(boxes().map((b) => b.checked)).toEqual([true, true]);
  await fireEvent.click(boxes()[1]!);
  await fireEvent.click(boxes()[0]!);
  expect(boxes()[1]!.disabled).toBe(true);
  await fireEvent.click(toggle());
  expect(push.on).toHaveBeenCalledWith({ ...saved, turn_ends: false, excluded: ["a"] });
  expect(isOn()).toBe("false");
  expect(boxes().map((b) => b.checked)).toEqual([false, false]);
  push.state = { ...initial, choices: saved };
  await tick();
  expect(boxes().map((b) => b.checked)).toEqual([true, true, false]);
  await fireEvent.click(screen.getByLabelText("absent"));
  expect(push.update).toHaveBeenCalledWith({ ...saved, excluded: [] });
  await fireEvent.click(boxes()[0]!);
  expect(push.update).toHaveBeenLastCalledWith({ ...saved, turn_ends: false });
});

it("orders agents by name and falls back to the ID for missing names and ties", async () => {
  const agents = {
    a: wire("a", { display_name: "Zoe" }),
    z: wire("z", { display_name: "Bella" }),
    b: wire("b", { display_name: "Bella" }),
  };
  const { push } = settings(true, true, agents);
  push.state = { ...initial, choices: saved };
  await fireEvent.click(entry());
  const list = boxes();
  expect(list[1]).toBe(screen.getByLabelText("absent"));
  expect(list[2]).toBe(screen.getByLabelText(/Bella\s*b/));
  expect(list[3]).toBe(screen.getByLabelText(/Bella\s*z/));
  expect(list[4]).toBe(screen.getByLabelText(/Zoe\s*a/));
});

it("keeps checkboxes available and combines edits while a save is in progress", async () => {
  const { push } = settings();
  push.state = { ...initial, choices: saved };
  vi.mocked(push.update).mockImplementation(async () => {
    push.busy = true;
  });
  await fireEvent.click(entry());
  const [turns, agent, absent] = boxes();
  await fireEvent.click(agent!);
  expect(boxes().every((box) => !box.disabled)).toBe(true);
  await fireEvent.click(absent!);
  expect(agent!.checked).toBe(false);
  await fireEvent.click(turns!);
  expect(push.update).toHaveBeenLastCalledWith({ ...saved, turn_ends: false, excluded: ["a"] });
  expect(agent!.disabled).toBe(true);
  push.busy = false;
  await tick();
  push.busy = true;
  await tick();
  expect(boxes().every((box) => box.disabled)).toBe(true);
  expect(boxes().map((b) => b.checked)).toEqual([true, true, false]);
});

it("only offers stop during setup, including after a disconnect", async () => {
  const { push, fake } = settings();
  await fireEvent.click(entry());
  push.starting = push.busy = true;
  await tick();
  expect(screen.getByText(t.states.preparing)).toBeTruthy();
  fake.link = { ...fake.link, phase: "waiting" };
  await tick();
  expect(toggle().getAttribute("aria-checked")).toBe("true");
  expect(screen.queryByText(en.push.retry)).toBeNull();
  expect(screen.getByText(en.push.offline)).toBeTruthy();
  expect(toggle().disabled).toBe(false);
  await fireEvent.click(toggle());
  expect(push.stop).toHaveBeenCalledWith("off");
  expect(push.on).not.toHaveBeenCalled();
});

it("shows only confirmed future expiry and retries paused consent with saved choices", async () => {
  const { push } = settings();
  await fireEvent.click(entry());
  const expiresAt = Date.now() + 120000;
  for (const state of [
    { matches: false, expiresAt },
    { matches: true, expiresAt: 1 },
  ]) {
    push.state = { ...initial, choices: saved, ...state };
    await tick();
    expect(screen.queryByText(/Until /)).toBeNull();
    await fireEvent.click(screen.getByText(en.push.retry));
    expect(push.on).toHaveBeenCalledWith(saved);
  }
  push.state = { ...initial, matches: true, choices: saved, expiresAt };
  await tick();
  expect(screen.getByText(en.push.until(i18n.dayTime(expiresAt)))).toBeTruthy();
  expect(screen.queryByText(en.push.retry)).toBeNull();
});

it("offers Off but no choice change for a tab-only visit", async () => {
  const { push } = settings(false);
  push.state = { ...initial, choices: saved };
  await fireEvent.click(entry());
  expect(screen.getByText(en.push.keep)).toBeTruthy();
  expect(toggle().disabled).toBe(false);
  expect(push.prepare).not.toHaveBeenCalled();
  expect(boxes().every((b) => b.disabled)).toBe(true);
  await fireEvent.click(toggle());
  expect(push.stop).toHaveBeenCalledWith("off");
});

it("puts removal ahead of a registration failure even on the login screen", async () => {
  const { push } = settings(false, false);
  push.warning = true;
  push.failure = "limit";
  await tick();
  expect(screen.getByText(en.push.warning)).toBeTruthy();
  expect(screen.queryByText(en.push.check)).toBeNull();
  expect(screen.queryByText(en.push.title)).toBeNull();
});

it("keeps preparation and opt-in failures out of the bar without consent", async () => {
  const { push } = settings();
  await fireEvent.click(entry());
  for (const failure of ["unavailable", "limit"] as const) {
    push.failure = failure;
    await tick();
    expect(screen.getByText(en.push[failure])).toBeTruthy();
    expect(screen.queryByText(en.push.check)).toBeNull();
  }
});

it("explains a failed registration in the dialog and disables edits during a warning", async () => {
  const { push } = settings();
  push.state = { ...initial, choices: saved };
  push.failure = "limit";
  await tick();
  await fireEvent.click(screen.getByText(en.push.check));
  expect(screen.getByText(en.push.limit)).toBeTruthy();
  push.state = initial;
  push.warning = true;
  await tick();
  expect(toggle().disabled).toBe(true);
  expect(boxes().every((b) => b.disabled)).toBe(true);
});

it("keeps the last allowed exclusions when the next change is too large", async () => {
  const { push } = settings();
  const choices = { ...saved, excluded: Array.from({ length: 256 }, (_, i) => String(i)) };
  push.state = { ...initial, choices };
  await fireEvent.click(entry());
  const box = screen.getByLabelText<HTMLInputElement>(/A\s*a/);
  await fireEvent.click(box);
  expect(box.checked).toBe(true);
  expect(screen.getByText(en.push.too_large)).toBeTruthy();
  expect(screen.queryByText(en.push.check)).toBeNull();
  expect(push.failure).toBeUndefined();
  expect(push.update).not.toHaveBeenCalled();
  expect(push.state.choices?.excluded).toHaveLength(256);
  await fireEvent.click(screen.getByLabelText("1"));
  expect(screen.queryByText(en.push.too_large)).toBeNull();
});

it("keeps expiry and errors visible during an edit and distinguishes a failed update", async () => {
  const { push } = settings();
  const expiresAt = Date.now() + 120000;
  push.state = { ...initial, choices: saved, matches: true, expiresAt };
  await fireEvent.click(entry());
  push.failure = "uncertain";
  push.busy = true;
  await tick();
  expect(screen.queryByText(t.states.preparing)).toBeNull();
  expect(screen.getByText(en.push.uncertain)).toBeTruthy();
  expect(screen.getByText(en.push.until(i18n.dayTime(expiresAt)))).toBeTruthy();
  push.busy = false;
  push.failure = "unavailable";
  await tick();
  expect(screen.getByText(en.push.cannotUpdate)).toBeTruthy();
  expect(screen.queryByText(en.push.unavailable)).toBeNull();
  expect(screen.getByText(en.push.until(i18n.dayTime(expiresAt)))).toBeTruthy();
  push.state = { ...push.state, expiresAt: 1 };
  await tick();
  expect(screen.getByText(en.push.unavailable)).toBeTruthy();
});

it("requires a new preparation after a missing key and keeps the switch off during a read", async () => {
  const { push } = settings();
  await fireEvent.click(entry());
  push.failure = "unavailable";
  await tick();
  expect(toggle().disabled).toBe(true);
  expect(screen.getByText(en.push.unavailable)).toBeTruthy();
  await fireEvent.click(screen.getByText(en.push.retry));
  expect(push.prepare).toHaveBeenCalledTimes(2);
  push.failure = undefined;
  push.busy = true;
  await tick();
  expect(toggle().getAttribute("aria-checked")).toBe("false");
  expect(toggle().disabled).toBe(true);
  expect(screen.queryByText(t.states.preparing)).toBeNull();
});
