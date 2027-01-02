import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import Root from "../src/ui/Root.svelte";
import { wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";

const t = en.launch;
const both = ["pc.a", "pc.b"];
const done: Outcome = { kind: "done", reply: {} };
const hosts = (ids = ["pc"], cut = false) =>
  [
    "hosts",
    {
      hosts: Object.fromEntries(
        ids.map((host_id) => [host_id, { host_id, personas: [], cwd_allowlist: [] }]),
      ),
      hosts_incomplete: cut,
    },
  ] as const;
const rooms = (ids: string[], last = "r1") =>
  [
    "rooms_snapshot",
    {
      rooms: [
        { id: "r1", name: "One", representative_agent_id: "pc.a" },
        { id: "lobby", name: null },
      ],
      memberships: Object.fromEntries(ids.map((id) => [id, id === ids.at(-1) ? last : "r1"])),
    },
  ] as const;
const offline = (id: string) => wire(id, { state: "disconnected" });
function events(ids = both): Events {
  return [
    ["snapshot", { agents: Object.fromEntries(ids.map((id) => [id, offline(id)])) }],
    rooms(ids),
    hosts(),
  ];
}
const connected = (id: string) => ["envelope", wire(id, { seq: 2 })] as const;
const failure = (id: string) =>
  ["spawn_result", { agent_id: id, ok: false, reason: "already_running" }] as const;
function open(list = events(), desk = true, operator = true) {
  const fake = new FakeApp(desk ? "#/desk/r1" : "#/", list, {});
  fake.operator = operator;
  render(Root, { app: fake.app });
  return fake;
}
const paper = () => document.querySelector<HTMLElement>(".notes .paper.note")!;
const dialog = () => within(screen.getByRole("dialog"));
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const show = () => fireEvent.click(button(t.together));
const check = () => dialog().getAllByRole<HTMLInputElement>("checkbox");
const marks = () => check().map((c) => c.checked);
const submit = (n: number) => fireEvent.click(button(t.selected(n)));
const sent = (fake: FakeApp) =>
  fake.request.mock.calls.filter(([name]) => name === "restore").map(([, body]) => body);
const ids = (...names: string[]) => names.map((agent_id) => ({ agent_id }));
async function hold(fake: FakeApp, n = 2) {
  let release!: (answer: Outcome) => void;
  const first = new Promise<Outcome>((resolve) => (release = resolve));
  fake.request.mockImplementation(async (event) =>
    event === "restore" && sent(fake).length === 1 ? first : done,
  );
  await show();
  const go = button(t.selected(n));
  await fireEvent.click(go);
  await fireEvent.click(go);
  expect(sent(fake)).toEqual(ids("pc.a"));
  return async (answer = done) => {
    release(answer);
    await new Promise((r) => setTimeout(r));
  };
}
beforeEach(() => {
  localStorage.clear();
  i18n.locale = "en";
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("offers one that was started in the lobby and ended before a new list", async () => {
  const entries = Object.fromEntries(
    both.map((id) => [id, { display_name: id, persona: { id: "ao", name: "Ao" } }]),
  );
  const fake = open(
    [
      ["snapshot", { agents: { "pc.a": offline("pc.a"), "pc.b": offline("pc.b") } }],
      rooms(["pc.a"]),
      ["directory", { entries }],
      hosts(),
    ],
    false,
  );
  await show();
  expect(check().map((box) => box.getAttribute("aria-disabled"))).toEqual(["false", "false"]);
  await submit(2);
  await vi.waitFor(() => expect(sent(fake)).toEqual(ids("pc.a", "pc.b")));
});

it("counts known offline ids per desk and across desks, with lobby names last", async () => {
  const listed: Events = [
    ...events(["pc.a"]),
    rooms(both, "lobby"),
    [
      "directory",
      {
        entries: {
          "pc.b": { persona: { id: "p", name: "P", sprite_set: "p" }, display_name: "PC.A" },
        },
      },
    ],
  ];
  for (const [list, desk, operator] of [
    [events([]), false, true],
    [listed, true, true],
    [listed, false, false],
    [
      [...listed, ["snapshot", { agents: { "pc.a": offline("pc.a") }, snapshot_incomplete: true }]],
      false,
      true,
    ],
  ] as const) {
    open(list, desk, operator);
    expect(screen.queryByText(t.together)).toBeNull();
    cleanup();
  }
  const fake = open(listed, false);
  await show();
  expect(dialog().getByText(t.across)).toBe(document.activeElement);
  expect(dialog().getByText(en.desks.waitingRoom)).toBeTruthy();
  expect(check().map((c) => c.labels![0]!.textContent?.trim())).toEqual([
    "PC.A (pc.a)",
    "PC.A (pc.b)",
  ]);
  await fireEvent.click(button(en.matters.cancel));
  expect(sent(fake)).toEqual([]);
  await show();
  fake.request.mockResolvedValue({ kind: "refused", reason: "no_session" });
  await submit(2);
  await vi.waitFor(() => expect(sent(fake)).toHaveLength(2));
  expect(sent(fake)).toEqual(ids(...both));
  await finished();
  for (const id of both) expect(paper().textContent).toContain(`PC.A (${id}): `);
});

it("ignores a click outside the confirmation and keeps the choices", async () => {
  const fake = open();
  await show();
  await fireEvent.click(check()[1]!);
  const box = screen.getByRole<HTMLDialogElement>("dialog");
  box.close = vi.fn();
  // jsdom gives the dialog a zero-sized rectangle at the origin.
  const beside = { clientX: 30, clientY: 30 };
  const press = new MouseEvent("pointerdown", beside);
  Object.defineProperty(press, "isPrimary", { value: true });
  box.dispatchEvent(press);
  await fireEvent.click(box, beside);
  expect(box.close).not.toHaveBeenCalled();
  expect(marks()).toEqual([true, false]);
  expect(sent(fake)).toEqual([]);
});

it("remembers exclusions and focus through host and client changes", async () => {
  const list = events([...both, "z.c"]);
  const fake = open(list);
  await show();
  expect(marks()).toEqual([true, true, false]);
  await fireEvent.click(check()[1]!);
  const first = check()[0]!;
  first.focus();
  fake.push(hosts([], true));
  await tick();
  expect(button(t.selected(0)).disabled).toBe(true);
  expect(marks()).toEqual([false, false, false]);
  expect(document.activeElement).toBe(first);
  expect(first.disabled).toBe(false);
  expect(first.getAttribute("aria-disabled")).toBe("true");
  expect(first.labels![0]!.textContent).toContain(t.hostUnknown);
  await fireEvent.click(first);
  fake.link = { ...fake.link, phase: "connecting" };
  await tick();
  expect(check()[0]).toBe(first);
  fake.reconnected([
    ...list,
    hosts(["pc", "z"]),
    ["envelope", offline("pc.new")],
    rooms([...both, "z.c", "pc.new"]),
  ]);
  await tick();
  expect(marks()).toEqual([true, false, true]);
  expect(first.getAttribute("aria-disabled")).toBe("false");
  await submit(2);
  await vi.waitFor(() => expect(sent(fake)).toHaveLength(2));
  expect(sent(fake)).toEqual(ids("pc.a", "z.c"));
  expect(fake.link.lobby?.rooms?.rooms[0]?.lead).toBe("pc.a");
});

it.each([done, { kind: "refused", reason: "no_session" } as const])(
  "keeps the confirmed count and checks only this run's requests after $kind",
  async (first) => {
    const fake = open(events([...both, "pc.c"]));
    await fake.launches.ask("restore", "pc.c", "pc");
    await show();
    let release!: (answer: Outcome) => void;
    const last = new Promise<Outcome>((resolve) => (release = resolve));
    fake.request.mockResolvedValueOnce(first).mockReturnValueOnce(last);
    await submit(2);
    await vi.waitFor(() => expect(sent(fake)).toEqual(ids("pc.c", ...both)));
    expect(button(t.selected(2)).disabled).toBe(true);
    expect(marks()).toEqual([true, true, false]);
    const labels = check().map((c) => c.labels![0]!.textContent);
    expect(labels[0]).toContain(t.asked);
    expect(labels[1]).toContain(t.asked);
    expect(labels[2]).toContain(t.restoreWait);
    release(done);
    await finished();
  },
);

it("fixes the checked set, rechecks the host, and continues past refusal", async () => {
  const list = ["pc.a", "second.b", "third.c", "pc.z"];
  const fake = open([...events(list), hosts(["pc", "second"])]);
  const reply = await hold(fake, 3);
  fake.push(hosts(["pc", "third"]));
  await reply({ kind: "refused", reason: "no_session" });
  expect(sent(fake)).toEqual(ids("pc.a", "pc.z"));
  expect(screen.getByText(t.pending(1))).toBeTruthy();
  expect(
    within(paper())
      .getAllByText(/^(PC.A|SECOND.B|THIRD.C): /)
      .map((p) => p.textContent?.split(":")[0]),
  ).toEqual(["PC.A", "SECOND.B", "THIRD.C"]);
  expect(screen.getByText(/PC.A: /).textContent).toContain(en.reasons.no_session);
  for (const name of ["SECOND.B", "THIRD.C"])
    expect(within(paper()).getByText(name + ": " + t.noHost)).toBeTruthy();
  fake.push(connected("pc.a"), connected("third.c"));
  await tick();
  expect(within(paper()).queryByText(/PC.A: |THIRD.C: /)).toBeNull();
});

it.each(["connected", "deleted", "unknown", "moved", "across"])(
  "checks the next membership and state: %s",
  async (change) => {
    const fake = open(events(), change !== "across");
    const reply = await hold(fake);
    if (change === "connected") fake.push(connected("pc.b"));
    else if (change === "deleted") fake.push(["agent_deleted", { agent_id: "pc.b" }]);
    else if (change === "unknown") fake.push(rooms(["pc.a"]));
    else fake.push(rooms(both, "lobby"));
    await reply();
    expect(sent(fake)).toEqual(ids(...(change === "across" ? both : ["pc.a"])));
    if (change === "connected") expect(screen.queryByText(/PC.B: /)).toBeNull();
    if (change === "unknown") expect(screen.getByText("PC.B: " + t.unsure)).toBeTruthy();
    if (change === "deleted") expect(screen.getByText("PC.B (pc.b): " + t.deleted)).toBeTruthy();
    if (change === "moved") expect(screen.getByText("PC.B: " + t.moved)).toBeTruthy();
  },
);

it.each(["close", "channel", "leave", "conversation", "role", "login", "forbidden", "unconfirmed"])(
  "stops the remaining requests on %s",
  async (reason) => {
    const fake = open();
    const reply = await hold(fake);
    if (reason === "close") await fireEvent.click(dialog().getByText(en.agent.close));
    if (reason === "channel") fake.reconnected(events());
    if (reason === "conversation") fake.router.place.agent = "pc.a";
    if (reason === "leave") {
      fake.router.place.desk = null;
      await tick();
      fake.router.place.desk = "r1";
    }
    if (reason === "role") fake.operator = false;
    if (reason === "login") fake.nextLogin();
    await tick();
    await reply(
      reason === "forbidden"
        ? { kind: "refused", reason }
        : reason === "unconfirmed"
          ? { kind: reason }
          : done,
    );
    expect(sent(fake)).toEqual(ids("pc.a"));
    if (reason === "role" || reason === "login")
      expect(document.querySelector(".notes .paper.note")).toBeNull();
    else {
      expect(screen.getByText("PC.B: " + t.skipped)).toBeTruthy();
      expect(screen.getByText(t.stoppedGroup)).toBeTruthy();
      expect(fake.launches.notes.some((n) => n.agentId === "pc.a")).toBe(true);
    }
  },
);

const finished = async () => vi.waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
const dismiss = () =>
  fireEvent.click(within(paper()).getByRole("button", { name: en.roomActions.dismiss }));
it("leaves one paper, preserves the remedy and dismisses only problems", async () => {
  const fake = open();
  const reply = await hold(fake);
  fake.push(failure("pc.a"));
  await reply();
  const one = within(paper());
  expect(one.getByText(t.pending(1))).toBeTruthy();
  expect(one.getByText(/PC.A: /).textContent).toContain(t.reports.already_running);
  expect(one.getByText(t.end)).toBeTruthy();
  await dismiss();
  expect(fake.launches.notes.map((n) => n.agentId)).toEqual(["pc.b"]);
  fake.push(failure("pc.b"));
  await tick();
  expect(one.getByText(t.group)).toBeTruthy();
  expect(one.getByText(/PC.B: /).textContent).toContain(t.reports.already_running);
  await dismiss();
  expect(paper()).toBeNull();
});

it.each(["failure then start", "arrival before reply"])(
  "keeps the one-minute notice and Close after %s",
  async (order) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const fake = open();
    await show();
    await fireEvent.click(check()[1]!);
    let release!: (answer: Outcome) => void;
    fake.request.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    await submit(1);
    expect(sent(fake)).toEqual(ids("pc.a"));
    if (order === "arrival before reply") {
      fake.push(connected("pc.a"));
      fake.push(["envelope", wire("pc.a", { seq: 3, state: "disconnected" })]);
    }
    release(done);
    await vi.advanceTimersByTimeAsync(0);
    if (order === "failure then start") {
      fake.push(failure("pc.a"));
      fake.push(["spawn_result", { agent_id: "pc.a", ok: true }]);
    }
    expect(fake.launches.waitOf("pc.a")).toBeNull();
    await vi.advanceTimersByTimeAsync(59999);
    expect(within(paper()).getByText(t.pending(1))).toBeTruthy();
    await vi.advanceTimersByTimeAsync(1);
    const reason = order === "failure then start" ? t.quietStarted : t.quiet;
    expect(within(paper()).getByText("PC.A: " + reason)).toBeTruthy();
    await dismiss();
    expect(paper()).toBeNull();
  },
);

it.each(["failure while sending", "move before sending"])(
  "keeps the skipped agent's failure and remedy on the new paper: %s",
  async (order) => {
    const fake = open();
    await show();
    await fireEvent.click(check()[0]!);
    await submit(1);
    await finished();
    await show();
    if (order === "move before sending") {
      fake.push(rooms(both, "lobby"));
      await tick();
      expect(check()[1]!.labels![0]!.textContent).toContain(t.moved);
    }
    expect(marks()).toEqual([true, false]);
    let release!: (answer: Outcome) => void;
    fake.request.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    await submit(1);
    expect(sent(fake)).toEqual(ids("pc.b", "pc.a"));
    if (order === "failure while sending") fake.push(failure("pc.b"));
    release(done);
    await finished();
    if (order === "move before sending") {
      expect(within(paper()).getByText("PC.B: " + t.moved)).toBeTruthy();
      fake.push(failure("pc.b"));
      await tick();
    }
    expect(document.querySelectorAll(".notes .paper.note")).toHaveLength(1);
    const one = within(paper());
    expect(one.getByText(t.pending(1))).toBeTruthy();
    expect(one.getByText(/PC.B: /).textContent).toContain(t.reports.already_running);
    expect(one.getByText(t.end)).toBeTruthy();
  },
);

it.each(["silence", "lost"])(
  "announces once and releases all 46 only at the original deadline after %s",
  async (mode) => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const list = events(Array.from({ length: 46 }, (_, i) => "pc." + i));
    const fake = open(list);
    await show();
    const status = document.querySelector<HTMLElement>(".notes .unseen[role=status]")!;
    const announcements: string[] = [];
    const watch = new MutationObserver(() => announcements.push(status.textContent!.trim()));
    watch.observe(status, { subtree: true, childList: true, characterData: true });
    await submit(46);
    await vi.advanceTimersByTimeAsync(0);
    expect(sent(fake)).toHaveLength(46);
    expect(screen.getByText(t.pending(46))).toBeTruthy();
    fake.push(hosts([]));
    await vi.advanceTimersByTimeAsync(59999);
    fake.push(hosts());
    await tick();
    await show();
    expect(button(t.selected(0)).disabled).toBe(true);
    if (mode === "lost") {
      fake.reconnected(list);
      await tick();
      expect(button(t.selected(0)).disabled).toBe(true);
    }
    await vi.advanceTimersByTimeAsync(1);
    await tick();
    expect(button(t.selected(46)).disabled).toBe(false);
    expect(document.querySelectorAll(".notes .paper.note")).toHaveLength(1);
    expect(paper().querySelectorAll("[role=status]")).toHaveLength(0);
    expect(paper().querySelectorAll(":scope > p")).toHaveLength(46);
    expect(within(paper()).getByText("PC.0: " + (mode === "lost" ? t.lost : t.quiet))).toBeTruthy();
    expect(announcements).toEqual([t.sentGroup]);
    watch.disconnect();
    await fireEvent.click(button(en.matters.cancel));
    await dismiss();
    expect(paper()).toBeNull();
  },
  20000,
);

it("replaces skipped rows on later individual and group requests", async () => {
  const fake = open([...events(["pc.a", "z.b", "z.c"])]);
  await show();
  await submit(1);
  await finished();
  expect(within(paper()).getAllByText(/Z\..: /)).toHaveLength(2);
  fake.push(hosts(["pc", "z"]));
  await tick();
  await fireEvent.click(button(t.restoreNamed("Z.B")));
  expect(within(paper()).queryByText(/Z.B: /)).toBeNull();
  await show();
  expect(marks()).toEqual([false, false, true]);
  await submit(1);
  await finished();
  expect(sent(fake)).toEqual(ids("pc.a", "z.b", "z.c"));
  expect(document.querySelectorAll(".notes .paper.note summary")).toHaveLength(1);
  expect(screen.queryByText(/Z.C: /)).toBeNull();
});

it("does not let a late reply undo a later run or close its dialog", async () => {
  const fake = open(events([...both, "pc.c"]));
  const reply = await hold(fake, 3);
  await fireEvent.click(dialog().getByText(en.agent.close));
  expect(within(paper()).getAllByText(/PC.[BC]: /)).toHaveLength(2);
  await show();
  expect(marks()).toEqual([false, true, true]);
  await submit(2);
  await finished();
  await show();
  await reply();
  expect(marks()).toEqual([false, false, false]);
  expect(screen.queryByText(/PC.[BC]: /)).toBeNull();
  expect(sent(fake)).toEqual(ids(...both, "pc.c"));
});

async function start(fake: FakeApp, room: string) {
  fake.request.mockResolvedValueOnce({ kind: "done", reply: { agent_id: "pc.a", room_id: "r1" } });
  await fake.launches.start({
    host: null,
    persona: null,
    name: "",
    directory: null,
    engine: null,
    model: null,
    effort: null,
    mode: null,
    sandbox: null,
    network: null,
    approval: null,
    prompt: "",
    room,
  });
}

it("allows a restore after arrival even if the start note remains for placement", async () => {
  const fake = open();
  await start(fake, "lobby");
  fake.push(connected("pc.a"));
  fake.push(["envelope", wire("pc.a", { seq: 3, state: "disconnected" })]);
  expect(fake.launches.notes[0]?.arrived).toBe(true);
  await show();
  expect(marks()).toEqual([true, true]);
});

it("keeps a never-connected start separate and releases only the failed restore", async () => {
  const fake = open(events([...both, "pc.c"]));
  await start(fake, "r1");
  fake.push(failure("pc.a"));
  await fake.launches.ask("restore", "pc.b", "pc");
  await fake.launches.ask("restore", "pc.c", "pc");
  await show();
  expect(marks()).toEqual([false, false, false]);
  expect(check()[0]!.labels![0]!.textContent).toContain(t.openStart);
  fake.push(failure("pc.b"));
  fake.launches.dismiss(fake.launches.notes.find((n) => n.agentId === "pc.c")!);
  await tick();
  expect(marks()).toEqual([false, true, false]);
  await submit(1);
  await finished();
  expect(sent(fake)).toEqual(ids("pc.b", "pc.c", "pc.b"));
  expect(fake.launches.notes.filter((n) => n.agentId === "pc.a").map((n) => n.action)).toEqual([
    "start",
  ]);
});

function timed() {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  const fake = new FakeApp("#/", events(), {});
  const ask = (id = "pc.a") => fake.launches.ask("restore", id, "pc");
  return { fake, ask };
}

it("starts at acceptance and keeps the deadline without a note or a connection", async () => {
  const { fake, ask } = timed();
  let release!: (answer: Outcome) => void;
  fake.request.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
  const first = ask();
  await vi.advanceTimersByTimeAsync(5000);
  await ask();
  release(done);
  await first;
  expect(fake.launches.waitOf("pc.a")).toBe("restore");
  fake.launches.dismiss(fake.launches.notes[0]!);
  await ask();
  await vi.advanceTimersByTimeAsync(59999);
  fake.reconnected(events());
  await ask();
  expect(sent(fake)).toEqual(ids("pc.a"));
  await vi.advanceTimersByTimeAsync(1);
  expect(sent(fake)).toEqual(ids("pc.a"));
  await ask();
  expect(sent(fake)).toEqual(ids("pc.a", "pc.a"));
});

it("distinguishes fresh failure from old failure and a started process, per agent", async () => {
  const { fake, ask } = timed();
  fake.push(failure("pc.a"));
  await ask();
  fake.launches.dismiss(fake.launches.notes[0]!);
  fake.push(hosts([]), hosts());
  await ask();
  await ask("pc.b");
  expect(sent(fake)).toEqual(ids(...both));
  fake.push(["spawn_result", { agent_id: "pc.a", ok: true }]);
  await ask();
  expect(sent(fake)).toEqual(ids(...both));
  await vi.advanceTimersByTimeAsync(10000);
  fake.push(failure("pc.a"));
  await ask();
  await vi.advanceTimersByTimeAsync(50000);
  expect(fake.launches.waitOf("pc.b")).toBeNull();
  // The first request's note was dismissed. Its timer still fires now.
  expect(fake.launches.waitOf("pc.a")).toBe("restore");
  await ask();
  expect(sent(fake)).toEqual(ids(...both, "pc.a"));
  await vi.advanceTimersByTimeAsync(10000);
  await ask();
  expect(sent(fake)).toEqual(ids(...both, "pc.a", "pc.a"));
});

it.each(["arrival", "failure", "deletion"])(
  "remembers %s before or after the reply",
  async (which) => {
    for (const early of [true, false]) {
      const { fake, ask } = timed();
      fake.push(failure("pc.a"));
      const first = ask();
      if (!early) await first;
      if (which === "arrival") {
        fake.push(connected("pc.a"));
        fake.push(["envelope", wire("pc.a", { seq: 3, state: "disconnected" })]);
      } else if (which === "failure") fake.push(failure("pc.a"));
      else fake.push(["agent_deleted", { agent_id: "pc.a" }]);
      const retry = early ? ask() : null;
      await first;
      await retry;
      expect(sent(fake)).toEqual(ids("pc.a"));
      expect(fake.launches.waitOf("pc.a")).toBeNull();
      if (which !== "deletion") {
        await ask();
        expect(sent(fake)).toEqual(ids("pc.a", "pc.a"));
      }
      vi.useRealTimers();
    }
  },
);

it("does not keep a refused restore or carry a dismissed wait into another login", async () => {
  const { fake, ask } = timed();
  fake.request.mockResolvedValueOnce({ kind: "refused", reason: "no_session" });
  await ask();
  await ask();
  expect(sent(fake)).toEqual(ids("pc.a", "pc.a"));
  const previous = fake.launches;
  previous.dismiss(previous.notes[0]!);
  expect(vi.getTimerCount()).toBe(1);
  fake.nextLogin();
  expect(previous.waitOf("pc.a")).toBeNull();
  expect(vi.getTimerCount()).toBe(0);
  await ask();
  expect(sent(fake)).toEqual(ids("pc.a", "pc.a", "pc.a"));
});

it("keeps focus and states why an individual restore cannot be repeated", async () => {
  const fake = open();
  const name = t.restoreNamed("PC.A");
  const restore = button(name);
  restore.focus();
  await fireEvent.click(restore);
  fake.push(hosts([]));
  await tick();
  expect(button(name)).toBe(restore);
  expect(document.activeElement).toBe(restore);
  expect(restore.title).toBe(t.restoreWait);
  expect(document.getElementById(restore.getAttribute("aria-describedby")!)!.textContent).toBe(
    t.restoreWait,
  );
  fake.push(hosts());
  await tick();
  expect(restore.getAttribute("aria-disabled")).toBe("true");
  await fireEvent.click(restore);
  expect(sent(fake)).toEqual(ids("pc.a"));
  fake.push(failure("pc.a"));
  await tick();
  expect(restore.title).toBe(t.restoreHint);
  await fireEvent.click(restore);
  expect(sent(fake)).toEqual(ids("pc.a", "pc.a"));
});

it("explains how to release an unanswered individual request", async () => {
  const fake = open();
  fake.request.mockResolvedValueOnce({ kind: "unconfirmed" });
  await fake.launches.ask("restore", "pc.a", "pc");
  await show();
  expect(marks()).toEqual([false, true]);
  expect(check()[0]!.labels![0]!.textContent).toContain(t.unknownReply);
});

it.each(["individual", "group"])(
  "moves a pending %s note and still gets its host result",
  async (from) => {
    const fake = open();
    if (from === "individual") await fake.launches.ask("restore", "pc.a", "pc");
    else {
      await show();
      await fireEvent.click(check()[1]!);
      await submit(1);
      await finished();
    }
    await show();
    expect(marks()).toEqual([false, true]);
    await submit(1);
    await finished();
    expect(sent(fake)).toEqual(ids(...both));
    expect(document.querySelectorAll(".notes .paper.note")).toHaveLength(1);
    expect(within(paper()).getByText("PC.A: " + t.previous)).toBeTruthy();
    fake.push(failure("pc.a"));
    await tick();
    expect(within(paper()).getByText(/PC.A: /).textContent).toContain(t.reports.already_running);
    expect(within(paper()).getByText(t.pending(1))).toBeTruthy();
  },
);

const named = (...names: string[]) => {
  const entries = names.map((n, i) => [both[i], { display_name: n, persona: wire(n).persona }]);
  return ["directory", { entries: Object.fromEntries(entries) }] as const;
};
const labels = () =>
  check().map((box) => box.closest("label")!.textContent!.replace(/\s+/g, " ").trim());

it.each([true, false])("follows names and keeps the choice with its id, desk %s", async (desk) => {
  const fake = open(events(), desk);
  await show();
  await fireEvent.click(check()[1]!);
  fake.push(named("B", "A"));
  await tick();
  expect(labels()).toEqual(["B", "A"]);
  fake.push(named("Twin", "Twin"));
  await tick();
  expect(labels()).toEqual(["Twin (pc.a)", "Twin (pc.b)"]);
  fake.push(named("pc.a", "pc.a"));
  await tick();
  expect(labels()).toEqual(["pc.a (pc.a)", "pc.a (pc.b)"]);
  fake.push(named("pc.a", "B"));
  await tick();
  expect(labels()).toEqual(["pc.a", "B"]);
  expect(marks()).toEqual([true, false]);
  await submit(1);
  await vi.waitFor(() => expect(sent(fake)).toEqual(ids("pc.a")));
});

it("shows a deleted agent by its name of the opening and its id", async () => {
  const fake = open();
  const reply = await hold(fake);
  fake.push(named("PC.B", "Bea"), ["agent_deleted", { agent_id: "pc.b" }]);
  await tick();
  expect(labels()).toEqual([`PC.B (pc.a) · ${t.asked}`, `PC.B (pc.b) · ${t.deleted}`]);
  await reply();
  expect(sent(fake)).toEqual(ids("pc.a"));
  expect(within(paper()).getByText("PC.B (pc.b): " + t.deleted)).toBeTruthy();
});

it("tells equal names apart in the opened notes, but not in an individual one", async () => {
  const fake = open();
  await (
    await hold(fake)
  )();
  const notes = () => [...paper().querySelectorAll("details strong")].map((n) => n.textContent);
  expect(notes()).toEqual(both.map((id) => t.notes.restore(id.toUpperCase())));
  fake.push(named("Twin", "Twin"), failure("pc.b"));
  await tick();
  expect(notes()).toEqual(both.map((id) => t.notes.restore(`Twin (${id})`)));
  expect(within(paper()).getByText(/^Twin \(pc\.b\): /)).toBeTruthy();
  fake.router.place.agent = "pc.a";
  await tick();
  expect(screen.getAllByText(t.notes.restore("Twin")).length).toBeGreaterThan(0);
});
