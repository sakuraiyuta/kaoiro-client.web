// The last instruction back in the field; see docs/specs/putting-an-instruction-back.md.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { at, log, message, result, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";

const t = en.talk;
const TEXT = "  first line\n\n\tsecond *line*  ";
const said = (second: number, text: unknown, more: Json = {}) =>
  log("a", second, { payload: { kind: "user", text, ...more } });
const failed = (second: number) => result("a", second, true);
const events = (...entries: Json[]): Events => [
  ["snapshot", { agents: { a: wire("a"), b: wire("b") } }],
  [
    "history",
    {
      agents: {
        a: entries,
        b: [log("b", 1, { payload: { kind: "user", text: "to b" } }), result("b", 2, true)],
      },
    },
  ],
];

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

function open(entries: Json[], operator = true) {
  const app = new FakeApp("#/agent/a", events(...entries), { action_marker: "v1" });
  app.operator = operator;
  render(Root, { app: app.app });
  return app;
}
const buttons = () => screen.queryAllByRole<HTMLButtonElement>("button", { name: t.putBack });
const field = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: /^Message to/ });

it("puts the text back to the letter, sends nothing and moves the focus there", async () => {
  const app = open([said(1, TEXT), failed(2)]);
  const [button] = buttons();
  const notes = () =>
    button!
      .getAttribute("aria-describedby")!
      .split(" ")
      .map((id) => document.getElementById(id)!.textContent);
  expect(notes()).toEqual([t.withoutFiles]);
  button!.focus();
  await fireEvent.click(button!);
  expect(app.workspace.drafts.get("a")).toBe(TEXT);
  expect([field().value, field().selectionStart]).toEqual([TEXT, TEXT.length]);
  expect(document.activeElement).toBe(field());
  expect(button!.disabled).toBe(true);
  expect(notes()).toEqual([t.fieldInUse, t.withoutFiles]);
  expect(app.workspace.drafts.has("b")).toBe(false);
  expect(app.request).not.toHaveBeenCalled();
});

const replies = (count: number) => Array.from({ length: count }, (_, i) => log("a", 3, { seq: i }));
it.each<[string, Json[], string | null]>([
  [
    "with tools, messages and a good turn between",
    [
      said(1, "one"),
      log("a", 2, { payload: { kind: "tool_use", tool_name: "x", tool_use_id: "1" } }),
      message("a", "b", 3),
      result("a", 4, false),
      failed(5),
    ],
    "one",
  ],
  ["of two the nearest", [said(1, "one"), said(2, "two"), failed(3)], "two"],
  ["not one after it", [said(1, "one"), failed(2), said(3, "two")], "one"],
  ["that is kept but not drawn", [said(1, "one"), ...replies(60), failed(4)], "one"],
  ["none", [log("a", 1), failed(2)], null],
  ["none for an empty one after a whole one", [said(1, "one"), said(2, ""), failed(3)], null],
  ["none for no text", [said(1, "one"), said(2, undefined), failed(3)], null],
  ["none for a cut one", [said(1, "one"), said(2, "tw", { truncated: true }), failed(3)], null],
  ["none after a good turn", [said(1, "one"), result("a", 2, false)], null],
])("takes the instruction %s", async (_what, entries, text) => {
  const app = open(entries);
  expect(buttons()).toHaveLength(text === null ? 0 : 1);
  if (text === null) return;
  if (entries.length > 60) expect(screen.queryByText("one")).toBeNull();
  await fireEvent.click(buttons()[0]!);
  expect(app.workspace.drafts.get("a")).toBe(text);
});

it("has a button of its own at every failed turn", async () => {
  const app = open([said(1, "one"), failed(2), said(3, "two"), failed(4)]);
  expect(buttons()).toHaveLength(2);
  await fireEvent.click(buttons()[0]!);
  expect(app.workspace.drafts.get("a")).toBe("one");
});

it.each(["  ", "\n", "a draft"])("leaves %j in the field alone", async (draft) => {
  const app = open([said(1, "one"), failed(2)]);
  await fireEvent.input(field(), { target: { value: draft } });
  expect(buttons()[0]!.disabled).toBe(true);
  expect(screen.getByText(t.fieldInUse)).toBeTruthy();
  await fireEvent.click(buttons()[0]!);
  expect(app.workspace.drafts.get("a")).toBe(draft);
  await fireEvent.input(field(), { target: { value: "" } });
  expect(buttons()[0]!.disabled).toBe(false);
});

it("waits while a message is on its way, and works without a connection", async () => {
  const app = open([said(1, "one"), failed(2)]);
  app.request.mockImplementation(() => new Promise(() => {}));
  app.workspace.write("a", "on its way");
  void app.workspace.send("a");
  await tick();
  expect(buttons()[0]!.disabled).toBe(true);
  cleanup();
  const second = open([said(1, "one"), failed(2)]);
  second.link = { ...second.link, phase: "waiting" };
  await tick();
  await fireEvent.click(buttons()[0]!);
  expect(second.workspace.drafts.get("a")).toBe("one");
  expect(second.request).not.toHaveBeenCalled();
});

it("is there only with the field, and for an operator", async () => {
  const app = open([said(1, "one"), failed(2)], false);
  expect(buttons()).toHaveLength(0);
  app.operator = true;
  await tick();
  expect(buttons()).toHaveLength(1);
  app.push(["envelope", wire("a", { state: "disconnected", ts: at(9), seq: 9 })]);
  await tick();
  expect(within(screen.getByRole("log")).getByText(t.error)).toBeTruthy();
  expect(buttons()).toHaveLength(0);
});

it("leaves the chosen files where they are", async () => {
  const app = open([said(1, "one"), failed(2)]);
  const takes = { session_capabilities: { supports_attachments: true } };
  app.push(["envelope", wire("a", { ext: takes, ts: at(3), seq: 3 })]);
  await tick();
  const file = new File(["x"], "p.png", { type: "image/png" });
  await fireEvent.click(screen.getByRole("button", { name: en.attach.button }));
  await fireEvent.change(document.querySelector("input[type=file]")!, {
    target: { files: [file] },
  });
  const chosen = app.workspace.attachments.trays.get("a");
  expect(chosen).toHaveLength(1);
  expect(buttons()[0]!.disabled).toBe(false);
  await fireEvent.click(buttons()[0]!);
  expect(app.workspace.drafts.get("a")).toBe("one");
  expect(app.workspace.attachments.trays.get("a")).toBe(chosen);
  expect(app.request).not.toHaveBeenCalled();
});

it("takes a nearer instruction that a replay brings after the error", async () => {
  const app = open([said(1, "one"), failed(4)]);
  const replay = { pane_agent_id: "a", envelope: said(3, "nearer") };
  app.push(["history_replay_envelope", replay]);
  app.push(["history_replay_envelope", { pane_agent_id: "a", envelope: said(2, "older") }]);
  await tick();
  await fireEvent.click(buttons()[0]!);
  expect(app.workspace.drafts.get("a")).toBe("nearer");
});

it("goes by the time of the entries and not by their arrival", async () => {
  const app = open([]);
  for (const entry of [failed(4), said(5, "later"), said(3, "nearest"), said(1, "first")]) {
    app.push(["envelope", entry]);
  }
  await tick();
  expect(buttons()).toHaveLength(1);
  await fireEvent.click(buttons()[0]!);
  expect(app.workspace.drafts.get("a")).toBe("nearest");
});
