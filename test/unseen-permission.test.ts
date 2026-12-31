// Allowing a request without seeing what it would do; see docs/specs/conversation-cards.md.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { canAllow, waitingOf } from "../src/ui/waiting";
import { permission, question } from "./envelope";
import { FakeApp, state } from "./fake-app.svelte";

const t = en.cards;
const offer = {
  id: "23aaf6cc-9357-4115-8ab1-941962b06d59",
  scope: "session",
  allows: [{ tool: "Bash", match: "prefix", value: "npm run" }],
};
/** `engine` and `ext` belong to the agent, the others are those of the request. */
const ask = ({ engine, ext, ...more }: Json, id = "p"): Json => {
  const agent = permission("a", id, { remember: offer, ...more });
  const own = { ...(engine ? { engine } : {}), ...(ext as Json) };
  return { ...agent, ext: { ...(agent.ext as Json), ...own } };
};
const snapshot = (more: Json) => [["snapshot", { agents: { a: ask(more) } }]] as const;
const ID = { tool_call_id: "x" };
const CHANGES = [{ path: "a.txt", kind: { type: "add" }, diff: "+a" }];
const NETWORK = { host: "example.org", protocol: "https" };
/** The same for the agent and for its helper. */
const codex = (tool: string, inputs: Json[]): Json[] =>
  ["codex:", "codex:subagent:"].flatMap((from) =>
    inputs.map((input) => ({ tool_name: from + tool, input: { reason: "why", ...input } })),
  );

const LONG: Json[] = [
  { truncated: true, input: undefined },
  { truncated: true },
  { truncated: 1 },
  { truncated: null },
  { truncated: true, input: { kaoiro_input_unavailable: "why", ...ID } },
  { input: { kaoiro_input_omitted: "too large", ...ID } },
  { truncated: false, input: { kaoiro_input_omitted: "too large", kaoiro_input_mismatch: "m" } },
  { input: { kaoiro_input_omitted: false } },
  { input: { kaoiro_input_omitted: null } },
];
const MISSING: Json[] = [
  { input: undefined },
  { truncated: false, input: undefined },
  { input: null },
  { input: "ls" },
  { input: ["ls"] },
  { input: { kaoiro_input_unavailable: "why" } },
  { input: { kaoiro_input_unavailable: "why", ...ID } },
  { input: ID },
  { truncated: false, input: ID },
  { input: { kaoiro_input_unavailable: false } },
  { input: { kaoiro_input_unavailable: null } },
  ...codex("file_change", [
    { item_id: "i" },
    { item_id: "i", changes_unavailable: true },
    { changes: null, grant_root: "/w" },
    { changes: [] },
    { changes: {} },
    { changes: CHANGES, changes_unavailable: false },
  ]),
  ...codex("command_execution", [
    { kind: "command", cwd: "/w", approval_id: "x" },
    { kind: "writeStdin" },
    { kind: "writeStdin", command: "sleep 12" },
    { kind: "writeStdin", command: "write_stdin --session-id 1" },
    { kind: "writeStdin", command: "write_stdin --session-id unknown y" },
    { kind: "writeStdin", command: "write_stdin --session-id 42x y" },
    { kind: "writeStdin", network: NETWORK },
    { command: null },
    { command: "" },
    { command: ["ls"] },
    { network: {} },
    { network: { protocol: "https" } },
    { network: null },
  ]),
  { engine: "opencode", input: {} },
];
const UNSEEN = [
  ...LONG.map((more) => [t.unseen.long, more] as const),
  ...MISSING.map((more) => [t.unseen.missing, more] as const),
];
const WHOLE: Json[] = [
  {},
  { truncated: false },
  { input: {} },
  { input: { command: "ls", ...ID } },
  { input: { tool_call: "x" } },
  { input: { kaoiro_input: { a: 1 }, kaoiro_input_mismatch: "m", ...ID } },
  { input: { deeper: { kaoiro_input_omitted: "of the tool itself" } } },
  { engine: "opencode", input: { command: "ls" } },
  { engine: "codex", input: {} },
  ...codex("file_change", [{ item_id: "i", changes: CHANGES }]),
  ...codex("command_execution", [
    { command: "ls", kind: "command" },
    { command: "write_stdin --session-id 1 y", kind: "writeStdin" },
    { command: "write_stdin --session-id 1 '\ny\n'", kind: "writeStdin" },
    { network: NETWORK, kind: "command" },
  ]),
  { input: { changes_unavailable: true } },
  { input: { changes: [], network: {} } },
  { tool_name: "codex:other", input: { kind: "command", changes_unavailable: true } },
];

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

const waits: ((outcome: Outcome) => void)[] = [];
function open(more: Json, hash = "#/") {
  waits.length = 0;
  const request = vi.fn(() => new Promise<Outcome>((resolve) => waits.push(resolve)));
  const app = new FakeApp(hash, snapshot(more), {}, request);
  render(Root, { app: app.app });
  return { app, request, calls: request.mock.calls as unknown[][] };
}
const look = () => fireEvent.click(screen.getByRole("button", { name: en.waiting.look }));
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const box = () => screen.queryByLabelText<HTMLInputElement>(t.stated);
const answer = async (outcome: Outcome) => {
  waits.shift()!(outcome);
  await new Promise((resolve) => setTimeout(resolve));
  await tick();
};
const sent = (allow: boolean) => ["permission_decision", { agent_id: "a", request_id: "p", allow }];
/** Nothing is stated, and nothing can be allowed. */
const isOff = () => {
  expect(box()!.checked).toBe(false);
  expect(button(t.allow).disabled).toBe(true);
  expect(screen.queryByRole("button", { name: t.allowUnseen })).toBeNull();
};

describe.each(UNSEEN)("%s %j", (words, more) => {
  it("can be denied at once, and allowed only after the statement", async () => {
    const { calls } = open(more);
    await look();
    expect(screen.getByText(words)).toBeTruthy();
    expect(screen.queryByText(t.input)).toBeNull();
    const { input } = { input: { command: "ls" }, ...more } as { input?: unknown };
    const arrived = typeof input === "object" && input !== null && !Array.isArray(input);
    expect(screen.queryByText(t.arrived) !== null).toBe(arrived);
    expect(document.getElementById(box()!.getAttribute("aria-describedby")!)!.textContent).toBe(
      words,
    );
    expect(screen.queryByLabelText(t.remember.label)).toBeNull();
    expect(screen.queryByRole("link", { name: en.waiting.dashboard })).toBeNull();
    isOff();
    expect(button(t.deny).disabled).toBe(false);
    button(t.allow).click();
    expect(calls).toEqual([]);
    await fireEvent.click(box()!);
    expect(calls).toEqual([]);
    expect(screen.queryByLabelText(t.remember.label)).toBeNull();
    await fireEvent.click(button(t.allowUnseen));
    expect(calls).toEqual([sent(true)]);
    expect([box()!.checked, box()!.disabled]).toEqual([true, true]);
    expect(button(t.allowUnseen).disabled).toBe(true);
    await answer({ kind: "done", reply: {} });
    expect([box()!.checked, button(t.allowUnseen).disabled]).toEqual([true, true]);
    cleanup();
    const second = open(more);
    await look();
    await fireEvent.click(button(t.deny));
    expect(second.calls).toEqual([sent(false)]);
  });

  it("is not allowed by the store without the statement", async () => {
    const { app, calls } = open(more);
    const [waiting] = waitingOf(state(snapshot(more)), new Set());
    if (waiting?.kind !== "card") throw new Error("No card");
    const { card } = waiting;
    expect([canAllow(card, false), canAllow(card, true)]).toEqual([false, true]);
    void app.workspace.decide(card, true);
    void app.workspace.decide(card, true, true);
    void app.workspace.decide(card, true, true, true);
    expect(calls).toEqual([]);
    void app.workspace.decide(card, true, false, true);
    expect(calls).toEqual([sent(true)]);
  });
});

it.each(WHOLE)("asks for no statement if the input is whole: %j", async (more) => {
  const { calls } = open(more);
  await look();
  expect(box()).toBeNull();
  expect(screen.getByText(t.input)).toBeTruthy();
  expect(screen.getByLabelText(t.remember.label)).toBeTruthy();
  await fireEvent.click(button(t.allow));
  expect(calls).toEqual([sent(true)]);
});

describe("the statement", () => {
  const state = async (more: Json = { input: ID }) => {
    const opened = open(more);
    await look();
    await fireEvent.click(box()!);
    expect(button(t.allowUnseen).disabled).toBe(false);
    return opened;
  };

  it.each([{ kind: "refused", reason: "forbidden" }, { kind: "unconfirmed" }] as Outcome[])(
    "is gone after an answer that was $kind",
    async (outcome) => {
      await state();
      await fireEvent.click(button(t.allowUnseen));
      await answer(outcome);
      isOff();
    },
  );

  it("is gone when the card is opened again, also after the role was lost", async () => {
    const { app } = await state();
    await fireEvent(screen.getByRole("dialog"), new Event("close"));
    await look();
    isOff();
    await fireEvent.click(box()!);
    app.operator = false;
    await tick();
    app.operator = true;
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
    await look();
    isOff();
  });

  it("is gone after a reconnect within one update", async () => {
    const { app } = await state();
    app.reconnected(snapshot({ input: ID }));
    await tick();
    isOff();
  });

  it.each([{ input: { command: "rm" } }, { truncated: true, input: ID }, { tool_name: "Write" }])(
    "is gone when the content changes to %j and back under one id",
    async (other) => {
      const { app, calls } = await state();
      app.push(["envelope", ask({ input: ID, ...other })]);
      await tick();
      expect(screen.getByText(t.unknown)).toBeTruthy();
      expect(button(t.allowUnseen).disabled).toBe(true);
      app.push(["envelope", ask({ input: ID })]);
      await tick();
      isOff();
      expect(calls).toEqual([]);
    },
  );

  // The card looks the same for both contents.
  it.each<[Json, Json]>([
    [{ input: "first" }, { input: "second" }],
    [{ input: undefined }, { input: null }],
    [
      { truncated: false, input: { kaoiro_input_omitted: "m" } },
      { truncated: true, input: { kaoiro_input_omitted: "m" } },
    ],
    [
      { truncated: true, input: ID },
      { truncated: 1, input: ID },
    ],
  ])(
    "is gone when %j becomes %j and back, and the store takes neither for the other",
    async (one, two) => {
      const { app, calls } = await state(one);
      const [waiting] = waitingOf(app.link.lobby!, new Set());
      if (waiting?.kind !== "card") throw new Error("No card");
      app.push(["envelope", ask(two)]);
      await tick();
      expect(screen.getByText(t.unknown)).toBeTruthy();
      expect(button(t.allowUnseen).disabled).toBe(true);
      void app.workspace.decide(waiting.card, true, false, true);
      void app.workspace.decide(waiting.card, false);
      expect(calls).toEqual([]);
      app.push(["envelope", ask(one)]);
      await tick();
      isOff();
      expect(calls).toEqual([]);
    },
  );
});

describe("a second press where the card was opened", () => {
  const rect = new DOMRect(0, 0, 100, 40);
  const press = (target: Element, time: number) => {
    const send = (type: string) => {
      const event = new PointerEvent(type, {
        bubbles: true,
        cancelable: true,
        isPrimary: true,
        detail: 1,
        clientX: 50,
        clientY: 20,
      });
      Object.defineProperty(event, "timeStamp", { value: time });
      target.dispatchEvent(event);
    };
    send("pointerdown");
    send("click");
  };
  const place = (target: Element) => {
    target.getBoundingClientRect = () => rect;
    return target;
  };

  const list = () => place(button(en.waiting.look));
  const conversation = () => place(button(`${en.waiting.answerPermission}, ${en.waiting.stopped}`));
  const boxes = [
    [t.stated, { input: ID }],
    [t.remember.label, {}],
  ] as const;
  it.each([
    ...boxes.map((box) => ["#/", list, ...box] as const),
    ...boxes.map((box) => ["#/agent/a", conversation, ...box] as const),
  ])("leaves the box empty: %s %s %s", async (hash, opener, label, more) => {
    open(more, hash);
    press(opener(), 1000);
    await tick();
    const input = screen.getByLabelText<HTMLInputElement>(label);
    for (const [target, time] of [
      [input, 1040],
      [input.closest("label")!, 1500],
      [input, 1950],
    ] as const) {
      press(target, time);
      await tick();
      expect(input.checked).toBe(false);
    }
    press(input, 2460);
    await tick();
    expect(input.checked).toBe(true);
  });

  it("leaves the box empty when the card was chosen from the list of a conversation", async () => {
    open({ input: ID, ext: question("a", "q").ext }, "#/agent/a");
    await fireEvent.click(button(`${en.waiting.inConversation(2)}, ${en.waiting.stopped}`));
    const chooser = within(screen.getByRole("dialog", { name: en.waiting.fromAgent("A") }));
    press(place(chooser.getByRole("button", { name: en.waiting.look })), 1000);
    await tick();
    await tick();
    press(box()!, 1100);
    await tick();
    expect(box()!.checked).toBe(false);
    press(box()!, 1610);
    await tick();
    expect(box()!.checked).toBe(true);
  });
});
