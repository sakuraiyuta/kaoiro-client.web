// The grant on one copy of a message. See docs/specs/delivery-results.md.
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { itemReader } from "../src/ui/transcript";
import { at, message, wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";

const agents: Events[number] = ["snapshot", { agents: { a: wire("a"), b: wire("b") } }];
const historyOf = (a: Json[], b: Json[] = []): Events[number] => ["history", { agents: { a, b } }];
const stop = { requested: "yield", granted: "normal" };
const row = (second: number, authority: unknown, extra: Json = {}, from = "a") =>
  message(from, "b", second, {
    payload: { to: "b", body: "Body", delivery_authority: authority, ...extra },
  });

beforeEach(() => {
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  i18n.locale = "en";
});
afterEach(cleanup);

function open(rows: Json[] = []) {
  const fake = new FakeApp("#/agent/a", [agents, historyOf(rows)], {});
  render(Root, { app: fake.app });
  return fake;
}
const toggle = () => fireEvent.click(screen.getByLabelText(en.talk.messages));
const marks = () => Array.from(document.querySelectorAll(".peer .mark"), (el) => el.textContent);
const read = (fake: FakeApp, id: string) =>
  itemReader(id)(fake.link.lobby!.transcripts.get(id) ?? []).flatMap((item) =>
    item.kind === "message" && item.delivery ? [item.delivery] : [],
  );

it("marks only the three lesser grants, even on errors, for readers of the transcript", async () => {
  const modes = ["normal", "early", "yield"];
  const pairs = modes.flatMap((requested) => modes.map((granted) => ({ requested, granted })));
  const fake = open([
    ...pairs.map((pair, i) => row(i, pair, { work_id: "task" })),
    row(9, undefined, { delivery_intent: "yield" }),
    row(10, { granted: "normal", downgrade: "early_quota" }, { delivery_intent: "early" }),
    row(11, { requested: "yield", granted: "other" }),
    row(12, stop, { turn_number: 0 }, "server"),
    row(13, stop, { error: { message: "Failure" }, turn_number: 0 }),
    row(14, null),
    row(15, { requested: "yield", downgrade: "yield_interval" }),
    row(16, { requested: "other", granted: "normal" }),
  ]);
  const note = () => screen.queryAllByText(en.talk.delivery.note).length;
  expect([note(), marks()]).toEqual([0, []]);
  await toggle();
  expect(note()).toBe(1);
  expect(marks()).toEqual([
    "Requested During the turn, allowed Queue",
    "Requested Stop work, allowed Queue",
    "Requested Stop work, allowed During the turn",
    "Requested Stop work, allowed Queue",
  ]);
  expect(screen.getByText("Failure").closest("li")?.textContent).toContain("Work: Unknown");
  expect(screen.getAllByText("Work: task")).toHaveLength(2);
  const early = screen.getByText("Requested During the turn, allowed Queue").closest("li");
  expect(early?.textContent).not.toContain("Work:");
  expect(read(fake, "a")[0]?.work).toBeNull();
  await toggle();
  expect([note(), marks()]).toEqual([0, []]);
  await toggle();
  fake.operator = false;
  await tick();
  expect([note(), marks()]).toEqual([0, []]);
});

it("puts the attention mark after the peer and before the body or error", async () => {
  open([row(1, stop), row(2, stop, { to: "a", error: { message: "Failure" } }, "b")]);
  await toggle();
  for (const [peer, text] of [
    ["to B", "Body"],
    ["from B", "Failure"],
  ] as const) {
    const label = screen.getByText(peer);
    const mark = label.closest("li")!.querySelector(".mark")!;
    expect(mark.getAttribute("data-level")).toBe("attention");
    expect(label.compareDocumentPosition(mark)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(mark.compareDocumentPosition(screen.getByText(text))).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
  }
});

it("translates the ten recorded reasons when the language changes", async () => {
  const codes = [
    "recipient_policy_off",
    "policy_unknown",
    "policy_unconfirmed",
    "recipient_legacy",
    "unsupported_by_recipient",
    "early_quota",
    "yield_capacity",
    "yield_interval",
    "yield_not_authorized",
    "yield_token_unavailable",
  ];
  open(codes.map((downgrade, i) => row(i, { ...stop, downgrade })));
  await toggle();
  for (const [locale, words] of [
    ["en", en],
    ["ja", ja],
  ] as const) {
    i18n.locale = locale;
    await tick();
    const t = words.talk.delivery;
    const name = words.explanation.about(words.explanation.delivery);
    const help = screen.getByRole("button", { name });
    const note = screen.getByText(t.note);
    expect(help.getAttribute("aria-describedby")).toBe(note.id);
    expect(note.getAttribute("popover")).toBe("auto");
    expect(marks()).toEqual(codes.map(() => t.mark(t.yield, t.normal)));
    for (const code of codes) expect(screen.getByText(t.reason(t.reasons[code]!))).toBeTruthy();
  }
});

it("keeps only bounded plain text and prefers the recorded work id", async () => {
  const reason = "<em>" + "\u{20bb7}".repeat(30);
  const work = reason.repeat(2);
  const fake = open([
    row(1, { ...stop, downgrade: reason, work_id: work, token: "SENTINEL" }, { work_id: "other" }),
    row(2, { ...stop, downgrade: reason + "!", work_id: work + "!" }, { work_id: "fallback" }),
    row(3, { ...stop, downgrade: " ", work_id: "\t" }, { work_id: work + "!" }),
    row(4, { ...stop, downgrade: "toString", work_id: false }),
    row(5, { ...stop, downgrade: 7 }),
  ]);
  await toggle();
  expect(screen.getByText("Reason: " + reason)).toBeTruthy();
  expect(screen.getByText("Reason: toString")).toBeTruthy();
  expect(screen.getAllByText("Reason: Unknown")).toHaveLength(3);
  expect(screen.getByText("Work: " + work)).toBeTruthy();
  expect(screen.getByText("Work: fallback")).toBeTruthy();
  expect(screen.getAllByText("Work: Unknown")).toHaveLength(3);
  expect(JSON.stringify(read(fake, "a"))).not.toContain("SENTINEL");
  expect(document.body.innerHTML).not.toContain("SENTINEL");
});

it("follows each copy through live delivery, reconnection, replay and clearing", async () => {
  const fake = open();
  await toggle();
  const granted = row(1, stop);
  fake.push(["envelope", granted]);
  const counts = () => [marks().length, read(fake, "a").length, read(fake, "b").length];
  await tick();
  expect(counts()).toEqual([1, 1, 1]);
  fake.link = { ...fake.link, phase: "waiting" };
  await tick();
  expect(counts()).toEqual([1, 1, 1]);
  fake.reconnected([agents, historyOf([row(1, undefined)], [granted])]);
  await tick();
  expect(counts()).toEqual([0, 0, 1]);
  expect(screen.getByText(en.talk.delivery.note)).toBeTruthy();
  fake.push(["history_replay_envelope", { pane_agent_id: "a", envelope: row(2, stop) }]);
  await tick();
  expect(counts()).toEqual([1, 1, 1]);
  fake.push(["history_cleared", { agent_id: "a", session_id: "s1", clear_watermark: at(2) }]);
  await tick();
  expect(counts()).toEqual([0, 0, 1]);
  fake.push(["envelope", row(3, stop, { to: "a" }, "b")]);
  await tick();
  expect(counts()).toEqual([1, 1, 2]);
  expect(screen.getByText("from B").closest("li")?.textContent).toContain("Requested Stop work");
});
