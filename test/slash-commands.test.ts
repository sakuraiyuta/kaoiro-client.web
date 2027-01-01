// Commands in the message field; see docs/specs/slash-commands.md.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import { parseEnvelope } from "../src/protocol/parse";
import type { Json } from "../src/protocol/types";
import { commandsOf, matching, resetIn } from "../src/ui/commands";
import Root from "../src/ui/Root.svelte";
import { wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";

const t = en.commands;
const BOTH = { supports_session_reset: true, session_reset_modes: ["new", "clear"] };
const agent = (slash_commands: unknown, session_capabilities: Json = BOTH) =>
  wire("a", { ext: { slash_commands, session_capabilities } });
const names = (reported: unknown, capabilities?: Json) =>
  commandsOf(parseEnvelope(agent(reported, capabilities))!);

describe("the names", () => {
  it.each([undefined, null, "compact", { 0: "compact" }])("are the resets for %s", (reported) => {
    expect(names(reported)).toEqual(["new", "clear"]);
  });

  it("leave out what is no name, what is reserved and what is there twice", () => {
    const bad = [1, null, "", "a b", "a\nb", "a\u200fb", "a\u0007", "\ufeffa", "reset", "clear"];
    expect(names(["compact", ...bad, "compact", "Reset"])).toEqual([
      "new",
      "clear",
      "compact",
      "Reset",
    ]);
  });

  it("have a reset only as far as the agent offers it", () => {
    expect(names(["clear", "x"], {})).toEqual(["x"]);
    expect(names([], { ...BOTH, supports_session_reset: "yes" })).toEqual([]);
    expect(names([], { ...BOTH, session_reset_modes: ["new"] })).toEqual(["new"]);
  });

  it.each([
    ["/", ["Compact", "cost"]],
    ["/CO", ["Compact", "cost"]],
    ["/com", ["Compact"]],
    ["/co mpact", []],
    ["/cost ", []],
    [" /co", []],
    ["a/co", []],
    ["/co\n", []],
    ["/ost", []],
    ["", []],
  ])("match %j as a whole from its start", (text, expected) => {
    expect(matching(text, ["Compact", "cost"])).toEqual(expected);
  });

  it.each([
    ["/new", "new"],
    ["/clear", "clear"],
    ["/reset", "clear"],
    ["/reset now", "clear"],
    [" \n/clear", "clear"],
    ["\ufeff/new\ufeffx", "new"],
    ["/new\u0085", null],
    ["/NEW", null],
    ["/resetx", null],
    ["/compact", null],
    ["a /new", null],
    ["new", null],
    ["", null],
  ])("of %j ask for the reset %s", (text, mode) => {
    expect(resetIn(text)?.mode ?? null).toBe(mode);
  });
});

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

const MANY = ["compact", "cost", ...Array.from({ length: 7 }, (_, i) => `x${i}`)];
const events = (reported: unknown = MANY, capabilities: Json = BOTH): Events => [
  ["snapshot", { agents: { a: agent(reported, capabilities), b: { ...wire("b") } } }],
  ["rooms_snapshot", { rooms: [{ id: "r1", name: "One" }], memberships: { a: "r1", b: "r1" } }],
];
function open(hash = "#/desk/r1/agent/a", from = events()) {
  const fake = new FakeApp(hash, from, { action_marker: "v1" });
  if (!hash.includes("agent")) fake.lead("a");
  render(Root, { app: fake.app });
  return fake;
}
const field = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: /^Message to/ });
async function type(text: string) {
  field().focus();
  await fireEvent.input(field(), { target: { value: text } });
}
const options = () => {
  const list = screen.queryByRole("listbox", { name: t.name });
  const rows = list ? within(list).getAllByRole("option") : [];
  return rows.map((row) => row.textContent!.trim());
};
const active = () =>
  document.getElementById(field().getAttribute("aria-activedescendant") ?? "")?.textContent?.trim();
/** Whether the page took the key. */
const press = async (key: string, more: KeyboardEventInit = {}) =>
  !(await fireEvent.keyDown(field(), { key, ...more }));
const settle = async () => {
  await new Promise((resolve) => setTimeout(resolve));
  await tick();
};
const confirmation = () => screen.queryByRole("dialog", { name: /^(Start a new|Clear)/ });

describe.each(["#/desk/r1/agent/a", "#/desk/r1"])("the list at %s", (hash) => {
  it("shows eight, says how many there are and completes without sending", async () => {
    const fake = open(hash);
    await type("/");
    expect(options()).toEqual(["new", "clear", ...MANY.slice(0, 6)].map((name) => `/${name}`));
    expect(screen.getByText(t.more(3))).toBeTruthy();
    expect(screen.getByText(t.count(11)).getAttribute("role")).toBe("status");
    const list = screen.getByRole("listbox", { name: t.name });
    expect(field().getAttribute("aria-controls")).toBe(list.id);
    expect(active()).toBe("/new");
    expect(await press("ArrowUp")).toBe(true);
    expect(active()).toBe("/x3");
    await press("ArrowDown");
    await press("ArrowDown");
    expect(active()).toBe("/clear");
    expect(within(list).getAllByRole("option", { selected: true })).toHaveLength(1);
    expect(await press("Tab")).toBe(true);
    expect(field().value).toBe("/clear ");
    expect(field().selectionStart).toBe(7);
    expect(options()).toEqual([]);
    for (const name of ["aria-controls", "aria-activedescendant", "aria-autocomplete"])
      expect(field().hasAttribute(name)).toBe(false);
    expect(screen.queryByText(t.count(11))).toBeNull();
    expect(fake.request).not.toHaveBeenCalled();
  });
});

it("chooses by a press that leaves the focus where it is", async () => {
  open();
  await type("/co");
  const row = screen.getByRole("option", { name: "/cost" });
  expect(await fireEvent.mouseDown(row)).toBe(false);
  await fireEvent.click(row);
  expect(field().value).toBe("/cost ");
  expect(document.activeElement).toBe(field());
});

it("ignores a click on a row that came under the finger", async () => {
  const fake = open();
  await type("/co");
  const at = { isPrimary: true, button: 0 };
  await fireEvent.pointerDown(screen.getByRole("option", { name: "/compact" }), at);
  fake.push(["envelope", agent(["cost"])]);
  await tick();
  await fireEvent.click(screen.getByRole("option", { name: "/cost" }), { detail: 1 });
  expect(field().value).toBe("/co");
});

it("keeps the highlight over a report with the same matches, and no longer", async () => {
  const fake = open();
  await type("/co");
  await press("ArrowDown");
  fake.push(["envelope", agent([...MANY, "other"])]);
  await tick();
  expect(active()).toBe("/cost");
  fake.push(["envelope", agent([...MANY, "copy"])]);
  await tick();
  expect(active()).toBe("/compact");
  fake.push(["envelope", agent(MANY)]);
  await tick();
  expect(active()).toBe("/compact");
  await press("ArrowDown");
  await type("/com");
  await type("/co");
  expect(active()).toBe("/compact");
});

it("takes no other key, and none during a composition or without a list", async () => {
  const fake = open();
  await type("/co");
  for (const key of ["Enter", "Escape", "Tab", "ArrowDown"])
    expect(await press(key, { isComposing: true })).toBe(false);
  expect(await press("Tab", { shiftKey: true })).toBe(false);
  expect(await press("Enter", { shiftKey: true })).toBe(false);
  expect(active()).toBe("/compact");
  await press("Enter", { ctrlKey: true });
  expect(fake.request.mock.calls).toEqual([["instruction", { agent_id: "a", text: "/co" }]]);
  await type("hello");
  for (const key of ["Enter", "Escape", "Tab", "ArrowDown"]) expect(await press(key)).toBe(false);
});

it("closes on Escape until the text changes, also while the key is held", async () => {
  open();
  await type("/co");
  expect(await press("Escape")).toBe(true);
  expect(options()).toEqual([]);
  expect(await press("Escape", { repeat: true })).toBe(true);
  expect(await press("Escape")).toBe(false);
  expect(await press("Escape", { repeat: true })).toBe(false);
  await type("/c");
  await type("/co");
  expect(options()).toHaveLength(2);
  await fireEvent.blur(field());
  expect(options()).toEqual([]);
});

describe("a command for a new session", () => {
  const waits: ((outcome: Outcome) => void)[] = [];
  const hold = (fake: FakeApp) => {
    waits.length = 0;
    fake.request.mockImplementation(() => new Promise((resolve) => waits.push(resolve)));
  };
  const answer = async (outcome: Outcome) => {
    waits.shift()!(outcome);
    await settle();
  };
  const send = () => press("Enter", { ctrlKey: true });
  const start = () =>
    fireEvent.click(within(confirmation()!).getByRole("button", { name: en.settings.start }));

  it.each(["#/desk/r1/agent/a", "#/desk/r1"])("asks first at %s", async (hash) => {
    const fake = open(hash);
    hold(fake);
    await type("/reset now");
    await send();
    expect(within(confirmation()!).getByText(en.settings.clearLoses)).toBeTruthy();
    await fireEvent.click(within(confirmation()!).getByRole("button", { name: en.matters.cancel }));
    expect([confirmation(), field().value]).toEqual([null, "/reset now"]);
    expect(fake.request).not.toHaveBeenCalled();
    await send();
    await start();
    expect(fake.request.mock.calls).toEqual([["session_reset", { agent_id: "a", mode: "clear" }]]);
    await answer({ kind: "done", reply: {} });
    expect([confirmation(), field().value]).toEqual([null, ""]);
  });

  it("keeps the text without an acceptance, and says a refusal once", async () => {
    const fake = open();
    hold(fake);
    await type("/new");
    await send();
    await start();
    await answer({ kind: "refused", reason: "forbidden" });
    const words = en.composer.refused(en.reasons.forbidden!);
    expect([field().value, screen.getAllByText(words).length]).toEqual(["/new", 1]);
    expect(fake.changes.resets.size).toBe(0);
    await send();
    expect(screen.queryByText(words)).toBeNull();
    await start();
    await answer({ kind: "unconfirmed" });
    expect(field().value).toBe("/new");
    expect(fake.changes.notes).toMatchObject([{ kind: "setting", setting: "session" }]);
    expect(fake.request).toHaveBeenCalledTimes(2);
  });

  it("removes only the draft that it came from, also with another lead by then", async () => {
    const fake = open("#/desk/r1");
    hold(fake);
    await type("/new");
    await send();
    await start();
    fake.lead("b");
    await tick();
    fake.workspace.write("b", "/new");
    await answer({ kind: "done", reply: {} });
    expect([...fake.workspace.drafts]).toEqual([["b", "/new"]]);
  });

  it("goes once to the agent it was asked for, whoever is the lead when it starts", async () => {
    const fake = open("#/desk/r1");
    hold(fake);
    await type("/clear");
    await send();
    fake.lead("b");
    await tick();
    const go = within(confirmation()!).getByRole("button", { name: en.settings.start });
    go.click();
    go.click();
    await settle();
    expect(fake.request.mock.calls).toEqual([["session_reset", { agent_id: "a", mode: "clear" }]]);
  });

  it("keeps what was typed meanwhile, and says that an earlier one is not over", async () => {
    const fake = open();
    hold(fake);
    await type("/new");
    await send();
    await start();
    fake.workspace.write("a", "typed meanwhile");
    await answer({ kind: "done", reply: {} });
    expect(fake.workspace.drafts.get("a")).toBe("typed meanwhile");
    await type("/reset");
    await send();
    await start();
    await settle();
    expect([confirmation(), field().value]).toEqual([null, "/reset"]);
    expect(screen.getByText(t.none("/reset"))).toBeTruthy();
    expect(fake.request).toHaveBeenCalledOnce();
  });

  it("stays unsent if the agent does not offer it, or with files", async () => {
    const one = { ...BOTH, session_reset_modes: ["new"], supports_attachments: true };
    const fake = open(undefined, events([], { ...one, attachment_types: ["text"] }));
    await type("/clear");
    await send();
    expect(screen.getByText(t.none("/clear"))).toBeTruthy();
    fake.workspace.attachments.add("a", [new File(["x"], "x.txt", { type: "text/plain" })]);
    await type("/new");
    await send();
    expect(screen.getByText(t.withFiles)).toBeTruthy();
    expect(fake.workspace.attachments.trays.get("a")).toHaveLength(1);
    expect([confirmation(), field().value]).toEqual([null, "/new"]);
    expect(fake.request).not.toHaveBeenCalled();
  });

  it("becomes invalid with the session", async () => {
    const fake = open();
    await type("/new");
    await send();
    fake.push(["envelope", { ...agent(MANY), session_id: "s2" }]);
    await tick();
    expect(within(confirmation()!).getByText(en.settings.askAgain)).toBeTruthy();
    await start();
    expect(fake.request).not.toHaveBeenCalled();
  });
});
