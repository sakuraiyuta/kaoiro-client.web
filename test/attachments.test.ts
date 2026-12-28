/** Sending files with a message, each way it can fail. docs/specs/attachments.md. */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PersonaImages } from "../src/personas.svelte";
import { PIECE_BYTES, UPLOAD_LIMIT_MS } from "../src/protocol/attach";
import type { Channel, ConnectionView, Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import { atStake } from "../src/attachments.svelte";
import { Workspace, type SendState } from "../src/workspace.svelte";
import { wire } from "./envelope";
import { state, type Events } from "./fake-app.svelte";

const caps = (more: Json = { supports_attachments: true }) => ({
  ext: { session_capabilities: more },
});
const report = (more: Json) => ["envelope", wire("a", { ...caps(), ...more })] as const;
const refused = (type: string, payload: Json) =>
  ["envelope", wire("a", { type, payload, ext: {} })] as const;
/** A live line of the transcript; `session` null is a line that names none. */
const line = (type: string, session: string | null, more: Json = {}) =>
  ["envelope", wire("a", { type, session_id: session, ext: {}, ...more })] as const;
const replay = (id: string) => ["history_reset", { agent_id: "a", replay_id: id }] as const;
const replayed = (id: string) =>
  ["history_replay_complete", { agent_id: "a", replay_id: id }] as const;

const done: Outcome = { kind: "done", reply: {} };

function rig(first: Json = caps()) {
  let view = {
    phase: "live",
    lobby: state([["snapshot", { agents: { a: wire("a", first) } }]]),
  } as Pick<ConnectionView, "phase" | "lobby">;
  const requests: { event: string; payload: Json; answer: (outcome: Outcome) => void }[] = [];
  /** Events whose answer the test gives itself. */
  const held = new Set<string>();
  const frames: Uint8Array[] = [];
  const socket = { room: true, current: true };
  const request = (event: string, payload: Json) =>
    new Promise<Outcome>((answer) => {
      requests.push({ event, payload, answer });
      if (!held.has(event)) answer(done);
    });
  const channel: Channel = {
    current: () => socket.current,
    request,
    offer: (_, data) => {
      if (!socket.current) return "gone";
      if (!socket.room) return "full";
      frames.push(data.slice());
      return "sent";
    },
  };
  const images = { release: () => {} } as unknown as PersonaImages;
  const workspace = new Workspace(
    images,
    request,
    () => view,
    request,
    () => channel,
  );
  const files = workspace.attachments;
  const of = (event: string) => requests.filter((entry) => entry.event === event);
  return {
    workspace,
    files,
    requests,
    held,
    frames,
    socket,
    of,
    sent: () => workspace.sends.get("a"),
    tray: () => (files.trays.get("a") ?? []).map(({ file }) => file.name),
    notes: () => [...files.notes.values()],
    push(...events: Events) {
      view = { ...view, lobby: state(events, view.lobby!) };
      workspace.observe();
    },
    link(change: Partial<Pick<ConnectionView, "phase" | "lobby">>) {
      view = { ...view, ...change };
      workspace.observe();
    },
    /** Waits for the request of that name, which is on hold. */
    async asked(event: string, nth = 1) {
      await vi.waitFor(() => expect(of(event).length).toBeGreaterThanOrEqual(nth));
      return of(event)[nth - 1]!;
    },
    ids: () => of("instruction").at(-1)!.payload.attachment_ids as string[],
    uploads: () => of("attach_open").map((entry) => entry.payload.upload_id as string),
  };
}

const image = (name = "p.png", size = 10) =>
  new File([new Uint8Array(size).fill(1)], name, { type: "image/png" });

/** A rig with a draft and one chosen file. */
function ready(first?: Json, ...files: File[]) {
  const r = rig(first);
  r.workspace.write("a", "look");
  r.files.add("a", files.length > 0 ? files : [image()]);
  return r;
}

const notSent = (code: string, name: string | null = null) => ({
  kind: "not_sent",
  why: expect.objectContaining({ code, name }),
});

describe("choosing", () => {
  it("adds what fits and names what does not, and why", () => {
    const r = rig();
    const left = r.files.add("a", [
      image("a.png"),
      new File([], "empty.png", { type: "image/png" }),
      new File([new Uint8Array(1)], "a.zip", { type: "application/zip" }),
    ]);
    expect(r.tray()).toEqual(["a.png"]);
    expect(left).toEqual([
      { name: "empty.png", unfit: "empty" },
      { name: "a.zip", unfit: "kind" },
    ]);
  });

  it("takes no more than ten", () => {
    const r = rig();
    const left = r.files.add(
      "a",
      Array.from({ length: 11 }, (_, i) => image(`${i}.png`)),
    );
    expect(r.tray()).toHaveLength(10);
    expect(left).toEqual([{ name: "10.png", unfit: "count" }]);
  });

  it("takes no file over 128 MiB", () => {
    const r = rig();
    const big = { name: "big.png", type: "image/png", size: 128 * 1024 * 1024 + 1 } as File;
    expect(r.files.add("a", [big])).toEqual([{ name: "big.png", unfit: "size" }]);
    const full = { ...big, size: 128 * 1024 * 1024 } as File;
    expect(r.files.add("a", [full])).toEqual([]);
  });

  it("takes only what the agent takes", () => {
    const r = rig(caps({ supports_attachments: true, attachment_types: ["text"] }));
    expect(r.files.add("a", [image()])).toEqual([{ name: "p.png", unfit: "kind" }]);
    expect(r.files.add("a", [new File(["x"], "a.md")])).toEqual([]);
  });

  it("keeps what is chosen while the agent has not said, and waits", () => {
    const r = rig({});
    expect(r.files.add("a", [image()])).toEqual([]);
    expect(r.tray()).toEqual(["p.png"]);
    expect(r.workspace.canSend("a")).toBe(false);
    r.push(report(caps()));
    expect(r.workspace.canSend("a")).toBe(true);
  });

  it("does not add a file of a kind that no agent gets, whatever it has said", () => {
    const r = rig({});
    const zip = new File(["x"], "a.zip", { type: "application/zip" });
    expect(r.files.add("a", [zip])).toEqual([{ name: "a.zip", unfit: "kind" }]);
  });

  it("lets a file be removed", () => {
    const r = ready(caps(), image("a.png"), image("b.png"));
    r.files.remove("a", r.files.trays.get("a")![0]!.key);
    expect(r.tray()).toEqual(["b.png"]);
  });

  it("does not send a list that the agent stopped taking", () => {
    const r = ready();
    expect(r.workspace.canSend("a")).toBe(true);
    r.push(report(caps({ supports_attachments: false })));
    expect(r.workspace.canSend("a")).toBe(false);
  });
});

describe("a send that works", () => {
  it("opens, sends the pieces, closes and then names them in the message", async () => {
    const file = new File([new Uint8Array(PIECE_BYTES + 5).fill(7)], "p.png", {
      type: "image/png",
    });
    const r = ready(caps(), file, image("q.png", 3));
    await r.workspace.send("a");
    expect(r.requests.map((entry) => entry.event)).toEqual([
      "attach_open",
      "attach_close",
      "attach_open",
      "attach_close",
      "instruction",
    ]);
    const [first, second] = r.of("attach_open");
    expect(first!.payload).toMatchObject({
      agent_id: "a",
      filename: "p.png",
      mime: "image/png",
      size: PIECE_BYTES + 5,
      chunks: 2,
    });
    expect(second!.payload).toMatchObject({ size: 3, chunks: 1 });
    // 8 bytes of numbers and a 36 character id come before the bytes.
    expect(r.frames.map((frame) => frame.length - 44)).toEqual([PIECE_BYTES, 5, 3]);
    expect(r.of("instruction")[0]!.payload).toEqual({
      agent_id: "a",
      text: "look",
      attachment_ids: r.uploads(),
    });
    expect(r.sent()).toEqual({ kind: "passed_on", files: 2 });
    expect(r.tray()).toEqual([]);
    expect(r.workspace.drafts.has("a")).toBe(false);
  });

  it("drops the line about a message once the person writes again", async () => {
    const r = ready();
    await r.workspace.send("a");
    r.workspace.write("a", "next");
    expect(r.sent()).toBeUndefined();
    r.files.add("a", [image()]);
    r.socket.current = false;
    await r.workspace.send("a");
    expect(r.sent()?.kind).toBe("not_sent");
    r.workspace.write("a", "again");
    expect(r.sent()).toBeUndefined();
  });

  it("can send files without text", async () => {
    const r = rig();
    r.files.add("a", [image()]);
    expect(r.workspace.canSend("a")).toBe(true);
    await r.workspace.send("a");
    expect(r.of("instruction")[0]!.payload.text).toBe("");
  });

  it("uses new ids at every send", async () => {
    const r = ready();
    r.held.add("instruction");
    const first = r.workspace.send("a");
    (await r.asked("instruction")).answer({ kind: "refused", reason: "agent_unavailable" });
    await first;
    r.held.clear();
    await r.workspace.send("a");
    const [one, two] = r.uploads();
    expect(one).not.toBe(two);
  });

  // Control: as before this change.
  it("ends an upload for a completion that comes late, and dispatches nothing", async () => {
    const r = ready();
    r.push(report({ session_id: "s2" }));
    r.held.add("attach_close");
    void r.workspace.send("a");
    const close = await r.asked("attach_close");
    const reset = { agent_id: "a", mode: "new", request_id: "r0", to_session_id: "s2" };
    r.push(["session_reset_completed", reset]);
    close.answer(done);
    await new Promise((resolve) => setTimeout(resolve));
    expect(r.of("instruction")).toEqual([]);
    expect(r.sent()?.kind).toBe("not_sent");
    expect(r.tray()).toEqual(["p.png"]);
    expect(r.files.takes("a")).toBeNull();
    expect(r.workspace.canSend("a")).toBe(false);
  });

  // The line about a send: "under way, was refused, was not sent, was not taken, or got
  // no answer", with files or without. While files go up, a lost link or a reset ends
  // the send at once, so no page shows that one beside them.
  it.each([
    [{ kind: "uploading", file: 1, of: 1, sent: 0, total: 1 }, true],
    [{ kind: "sending" }, true],
    [{ kind: "refused", reason: "agent_unavailable" }, true],
    [{ kind: "not_sent", why: { from: "client", code: "slow", name: null } }, true],
    [{ kind: "not_taken", why: { from: "agent", code: "timeout", name: null } }, true],
    [{ kind: "unconfirmed" }, true],
    [{ kind: "passed_on" }, false],
    [{ kind: "passed_on", files: 1 }, false],
    [undefined, false],
  ] as [SendState | undefined, boolean][])("counts %o as at stake: %s", (state, counts) => {
    expect(atStake(state)).toBe(counts);
  });

  it("sends once while it is under way", async () => {
    const r = ready();
    r.held.add("attach_open");
    void r.workspace.send("a");
    await r.asked("attach_open");
    // Not awaited: a second upload would never end here.
    void r.workspace.send("a");
    expect(r.of("attach_open")).toHaveLength(1);
  });

  it("locks the list while the files go", async () => {
    const r = ready();
    r.held.add("attach_open");
    void r.workspace.send("a");
    await r.asked("attach_open");
    expect(r.files.add("a", [image("x.png")])).toEqual([]);
    r.files.remove("a", r.files.trays.get("a")![0]!.key);
    expect(r.tray()).toEqual(["p.png"]);
  });

  it("keeps what was typed during the upload", async () => {
    const r = ready();
    r.held.add("attach_close");
    const sending = r.workspace.send("a");
    const close = await r.asked("attach_close");
    r.workspace.write("a", "look again");
    close.answer(done);
    await sending;
    expect(r.of("instruction")[0]!.payload.text).toBe("look");
    expect(r.workspace.drafts.get("a")).toBe("look again");
  });

  it("gives no further piece to a full queue", async () => {
    const r = ready(caps(), image("p.png", PIECE_BYTES * 2));
    r.socket.room = false;
    const sending = r.workspace.send("a");
    await r.asked("attach_open");
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(r.frames).toHaveLength(0);
    expect(r.of("attach_close")).toHaveLength(0);
    r.socket.room = true;
    await sending;
    expect(r.frames).toHaveLength(2);
    expect(r.of("instruction")).toHaveLength(1);
  });
});

/** Holds `attach_close`, so that what ends the send happens before the dispatch. */
async function underWay(first?: Json, session?: string | null) {
  const r = ready(session === undefined ? first : { ...first, session_id: session });
  r.held.add("attach_close");
  const sending = r.workspace.send("a");
  const close = await r.asked("attach_close");
  return {
    ...r,
    async finish() {
      close.answer(done);
      await sending;
    },
  };
}

describe("before the dispatch, the instruction is not sent", () => {
  afterEach(() => vi.useRealTimers());

  const kept = (r: ReturnType<typeof rig>) => {
    expect(r.of("instruction")).toHaveLength(0);
    expect(r.workspace.drafts.get("a")).toBe("look");
    expect(r.tray()).toEqual(["p.png"]);
  };

  it.each(["cancelled", "stopped"] as const)("after %s", async (code) => {
    const r = await underWay();
    r.files.cancel("a", code);
    expect(r.sent()).toEqual(notSent(code));
    await r.finish();
    kept(r);
  });

  it.each([
    [
      "the connection waits",
      "connection",
      (r: Rig) => {
        r.socket.current = false;
        r.link({ phase: "waiting" });
      },
    ],
    ["the connection is replaced", "connection", (r: Rig) => (r.socket.current = false)],
    [
      "the agent disconnects",
      "disconnected",
      (r: Rig) => r.push(report({ state: "disconnected" })),
    ],
    ["the session changes", "session", (r: Rig) => r.push(report({ session_id: "s2" }))],
    [
      "a reset starts",
      "reset",
      (r: Rig) =>
        r.push(["session_reset_started", { agent_id: "a", request_id: "r", mode: "new" }]),
    ],
    [
      "a reset starts and fails before the next answer",
      "reset",
      (r: Rig) =>
        r.push(
          ["session_reset_started", { agent_id: "a", request_id: "r", mode: "new" }],
          ["session_reset_failed", { agent_id: "a", request_id: "r", reason: "x" }],
        ),
    ],
    [
      "the kind is withdrawn while the flag stays true",
      "kind",
      (r: Rig) => r.push(report(caps({ supports_attachments: true, attachment_types: ["text"] }))),
    ],
  ])("when %s", async (_, code, happen) => {
    const r = await underWay();
    happen(r);
    await r.finish();
    expect(r.sent()).toEqual(notSent(code));
    kept(r);
  });

  it.each(["log", "result", "inter_agent_message"])(
    "when a %s of another session arrives, before any report of the state says so",
    async (type) => {
      const r = await underWay();
      r.push(line(type, "s2"));
      await r.finish();
      expect(r.sent()).toEqual(notSent("session"));
      kept(r);
    },
  );

  it("when a line of another session arrives after an unfinished replay", async () => {
    const r = ready();
    r.push(replay("p1"), report({ state: "disconnected", ext: {} }), report(caps()));
    r.held.add("attach_close");
    const sending = r.workspace.send("a");
    const close = await r.asked("attach_close");
    r.push(line("log", "s2"));
    close.answer(done);
    await sending;
    expect(r.sent()).toEqual(notSent("session"));
    kept(r);
  });

  /** A refusal of another upload, as a report of the state of the agent. */
  const unrelated = (session: string | null) =>
    [
      "envelope",
      wire("a", {
        type: "attach_rejected",
        session_id: session,
        payload: { upload_id: "other", reason: "timeout" },
        ext: {},
      }),
    ] as const;

  it.each([
    ["the same session", "s1", "s1", true, null],
    ["no session id, to a declaration without one", null, null, false, "kind"],
    ["no session id, to a declaration of a session", "s1", null, false, "session"],
    ["another session", "s1", "s2", false, "session"],
  ] as const)(
    "a refusal of another upload in %s: the instruction goes, or not, by what it says of the state",
    async (_, declared, refusal, goes, code) => {
      const r = await underWay(caps({ supports_attachments: true }), declared);
      r.push(unrelated(refusal));
      await r.finish();
      expect(r.of("instruction")).toHaveLength(goes ? 1 : 0);
      if (code !== null) expect(r.sent()).toEqual(notSent(code));
    },
  );

  it("when the history is cleared for another session", async () => {
    const r = await underWay();
    r.push(["history_cleared", { agent_id: "a", session_id: "s2" }]);
    await r.finish();
    expect(r.sent()).toEqual(notSent("session"));
    kept(r);
  });

  it("when a line arrives after the replay is complete", async () => {
    const r = await underWay();
    r.push(replay("p1"), replayed("p1"), line("log", "s2"));
    await r.finish();
    expect(r.sent()).toEqual(notSent("session"));
  });

  it.each([
    ["a line of the same session", [line("log", "s1")]],
    ["a line that names no session", [line("session_boundary", null)]],
    ["lines of a replay", [replay("p1"), line("log", "s0"), replayed("p1")]],
    [
      "a replaced replay that the earlier one does not complete",
      [replay("p1"), replay("p2"), replayed("p1"), line("log", "s0"), replayed("p2")],
    ],
    [
      "a replay of another agent and a completion without one",
      [["history_replay_complete", { agent_id: "b", replay_id: "p1" }] as const],
    ],
  ])("but not through %s", async (_, events) => {
    const r = await underWay();
    r.push(...events);
    await r.finish();
    expect(r.of("instruction")).toHaveLength(1);
  });

  it.each(["attach_open", "attach_close"])(
    "when the answer to %s comes after the time, before the timer ran",
    async (event) => {
      vi.useFakeTimers({ toFake: ["Date"] });
      const r = ready();
      r.held.add(event);
      const sending = r.workspace.send("a");
      const asked = await r.asked(event);
      vi.setSystemTime(Date.now() + UPLOAD_LIMIT_MS);
      asked.answer(done);
      await sending;
      expect(r.sent()).toEqual(notSent("slow"));
      kept(r);
      if (event === "attach_open") expect(r.frames).toHaveLength(0);
    },
  );

  it("when the time passes while a piece is read, before the timer ran", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const slow = image();
    slow.slice = () =>
      ({
        arrayBuffer: async () => {
          vi.setSystemTime(Date.now() + UPLOAD_LIMIT_MS);
          return new ArrayBuffer(10);
        },
      }) as Blob;
    const r = ready(caps(), slow);
    await r.workspace.send("a");
    expect(r.frames).toHaveLength(0);
    expect(r.sent()).toEqual(notSent("slow"));
    kept(r);
  });

  it("when the time passes while the socket is full, before the timer ran", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const r = ready();
    r.socket.room = false;
    const sending = r.workspace.send("a");
    await r.asked("attach_open");
    await new Promise((resolve) => setTimeout(resolve, 50));
    vi.setSystemTime(Date.now() + UPLOAD_LIMIT_MS);
    r.socket.room = true;
    await sending;
    expect(r.frames).toHaveLength(0);
    expect(r.sent()).toEqual(notSent("slow"));
    kept(r);
  });

  it("asks for nothing more when the answer arrives after it ended", async () => {
    const r = ready(caps(), image("a.png"), image("b.png"));
    r.held.add("attach_close");
    const sending = r.workspace.send("a");
    const close = await r.asked("attach_close");
    r.files.cancel("a", "cancelled");
    close.answer(done);
    await sending;
    expect(r.of("attach_open")).toHaveLength(1);
    expect(r.sent()).toEqual(notSent("cancelled"));
  });

  it("also when the former state comes back", async () => {
    const r = await underWay();
    r.push(report(caps({ supports_attachments: false })));
    r.push(report(caps()));
    await r.finish();
    expect(r.sent()).toEqual(notSent("kind"));
    kept(r);
  });

  it.each(["attach_open", "attach_close"])("when %s is refused", async (event) => {
    const r = ready();
    r.held.add(event);
    const sending = r.workspace.send("a");
    (await r.asked(event)).answer({ kind: "refused", reason: "unknown_upload" });
    await sending;
    expect(r.sent()).toEqual(notSent("unknown_upload"));
    expect(r.sent()).toMatchObject({ why: { from: "server" } });
    kept(r);
  });

  it.each(["attach_open", "attach_close"])("when %s gets no answer", async (event) => {
    const r = ready();
    r.held.add(event);
    const sending = r.workspace.send("a");
    (await r.asked(event)).answer({ kind: "unconfirmed" });
    await sending;
    expect(r.sent()).toEqual(notSent("no_answer"));
    kept(r);
  });

  it("when the agent's computer refuses the file, with its name", async () => {
    const r = await underWay();
    const [id] = r.uploads();
    r.push(refused("attach_rejected", { upload_id: id, reason: "mime_denied" }));
    await r.finish();
    expect(r.sent()).toEqual(notSent("mime_denied", "p.png"));
    expect(r.sent()).toMatchObject({ why: { from: "agent" } });
    kept(r);
    expect(r.notes()).toEqual([]);
  });

  it("when a file cannot be read", async () => {
    const r = rig();
    const gone = image("gone.png");
    gone.slice = () => {
      throw new Error("changed");
    };
    r.files.add("a", [gone]);
    await r.workspace.send("a");
    expect(r.sent()).toEqual(notSent("unreadable", "gone.png"));
    expect(r.of("instruction")).toHaveLength(0);
  });

  it("when the file is shorter than it was", async () => {
    const r = rig();
    const cut = image("cut.png", 10);
    cut.slice = () => new Blob([new Uint8Array(9)]);
    r.files.add("a", [cut]);
    await r.workspace.send("a");
    expect(r.sent()).toEqual(notSent("unreadable", "cut.png"));
  });

  it("after four and a half minutes", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const r = ready();
    r.socket.room = false;
    const sending = r.workspace.send("a");
    await vi.advanceTimersByTimeAsync(UPLOAD_LIMIT_MS - 100);
    expect(r.sent()?.kind).toBe("uploading");
    await vi.advanceTimersByTimeAsync(200);
    expect(r.sent()).toEqual(notSent("slow"));
    await sending;
    r.socket.room = true;
    await vi.advanceTimersByTimeAsync(100);
    expect(r.frames).toHaveLength(0);
    kept(r);
  });

  it("and nothing is left after the login ended", async () => {
    const r = await underWay();
    r.workspace.end();
    await r.finish();
    expect(r.of("instruction")).toHaveLength(0);
    expect(r.tray()).toEqual([]);
    expect(r.sent()).toBeUndefined();
  });
});

type Rig = ReturnType<typeof rig>;

/** Holds the answer to the instruction, so that what follows happens after the dispatch. */
async function dispatched(first?: Json) {
  const r = ready(first);
  r.held.add("instruction");
  const sending = r.workspace.send("a");
  const instruction = await r.asked("instruction");
  return {
    ...r,
    async answer(outcome: Outcome) {
      instruction.answer(outcome);
      await sending;
    },
  };
}

describe("after the dispatch", () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    [{ kind: "refused", reason: "agent_unavailable" } as Outcome, "refused"],
    [{ kind: "unconfirmed" } as Outcome, "unconfirmed"],
  ])("keeps the input after %j", async (outcome, kind) => {
    const r = await dispatched();
    await r.answer(outcome);
    expect(r.sent()?.kind).toBe(kind);
    expect(r.workspace.drafts.get("a")).toBe("look");
    expect(r.tray()).toEqual(["p.png"]);
    expect(r.of("instruction")).toHaveLength(1);
  });

  it("keeps the outcome against cancel, stop, the time limit and a lost connection", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const r = ready();
    r.held.add("instruction");
    const sending = r.workspace.send("a");
    await vi.advanceTimersByTimeAsync(0);
    await vi.waitFor(() => expect(r.of("instruction")).toHaveLength(1));
    r.files.cancel("a", "cancelled");
    r.files.cancel("a", "stopped");
    await vi.advanceTimersByTimeAsync(UPLOAD_LIMIT_MS + 1);
    r.socket.current = false;
    r.link({ phase: "waiting" });
    expect(r.sent()).toEqual({ kind: "sending", files: 1 });
    r.of("instruction")[0]!.answer(done);
    await sending;
    expect(r.sent()).toEqual({ kind: "passed_on", files: 1 });
    expect(r.of("instruction")).toHaveLength(1);
  });

  it("says not taken when the refusal comes first, and clears nothing", async () => {
    const r = await dispatched();
    r.push(refused("instruction_rejected", { attachment_ids: r.ids(), reason: "timeout" }));
    expect(r.sent()).toMatchObject({ kind: "not_taken", why: { code: "timeout" } });
    await r.answer(done);
    expect(r.sent()?.kind).toBe("not_taken");
    expect(r.workspace.drafts.get("a")).toBe("look");
    expect(r.tray()).toEqual(["p.png"]);
    expect(r.notes()).toEqual([]);
  });

  it("keeps a note of what was cleared when the refusal comes later", async () => {
    const r = await dispatched();
    await r.answer(done);
    r.push(refused("instruction_rejected", { attachment_ids: r.ids(), reason: "count_over" }));
    expect(r.sent()).toMatchObject({ kind: "not_taken", why: { code: "count_over" } });
    expect(r.notes()).toMatchObject([{ agentId: "a", text: "look", why: { code: "count_over" } }]);
    expect(r.notes()[0]!.files.map(({ file }) => file.name)).toEqual(["p.png"]);
  });

  /** The person changes the input while the answer to the message is still out. */
  async function changed(change: (r: ReturnType<typeof rig>) => void, draft = "look") {
    const r = ready(caps(), image("a.png"), image("b.png"));
    r.workspace.write("a", draft);
    r.held.add("instruction");
    const sending = r.workspace.send("a");
    const instruction = await r.asked("instruction");
    change(r);
    instruction.answer(done);
    await sending;
    r.push(refused("instruction_rejected", { attachment_ids: r.ids(), reason: "timeout" }));
    return r;
  }
  const first = (r: ReturnType<typeof rig>) => r.files.trays.get("a")![0]!.key;
  const held = (r: ReturnType<typeof rig>) =>
    r.notes().map(({ text, files }) => ({ text, files: files.map(({ file }) => file.name) }));

  it("keeps in the note only what the relay took out of the input", async () => {
    const r = await changed((r) => {
      r.files.remove("a", first(r));
      r.workspace.write("a", "newer");
    });
    expect(held(r)).toEqual([{ text: "", files: ["b.png"] }]);
    r.files.putBack([...r.files.notes.keys()][0]!);
    expect(r.tray()).toEqual(["b.png"]);
    expect(r.workspace.drafts.get("a")).toBe("newer");
    expect(r.notes()).toEqual([]);
  });

  it("keeps the text in the note when only a file was removed", async () => {
    const r = await changed((r) => r.files.remove("a", first(r)));
    expect(held(r)).toEqual([{ text: "look", files: ["b.png"] }]);
  });

  it("keeps the files in the note when only the text was changed", async () => {
    const r = await changed((r) => r.workspace.write("a", "newer"));
    expect(held(r)).toEqual([{ text: "", files: ["a.png", "b.png"] }]);
  });

  it("makes no note if the person had taken all of it out before the relay", async () => {
    const r = await changed((r) => {
      for (const { key } of r.files.trays.get("a")!) r.files.remove("a", key);
      r.workspace.write("a", "");
    });
    expect(r.sent()?.kind).toBe("not_taken");
    expect(r.notes()).toEqual([]);
  });

  it("leaves an edit of blanks only in the field, and keeps the words out of the note", async () => {
    const r = await changed((r) => r.workspace.write("a", "    look"));
    expect(r.of("instruction")[0]!.payload.text).toBe("look");
    expect(r.workspace.drafts.get("a")).toBe("    look");
    expect(held(r)).toEqual([{ text: "", files: ["a.png", "b.png"] }]);
  });

  it("keeps in the note the draft as it was taken out, blanks and all", async () => {
    const r = ready();
    r.workspace.write("a", "  look\n");
    r.held.add("instruction");
    const sending = r.workspace.send("a");
    const instruction = await r.asked("instruction");
    instruction.answer(done);
    await sending;
    expect(instruction.payload.text).toBe("look");
    expect(r.workspace.drafts.has("a")).toBe(false);
    r.push(refused("instruction_rejected", { attachment_ids: r.ids(), reason: "timeout" }));
    expect(r.notes()[0]!.text).toBe("  look\n");
  });

  it("leaves blanks, which were not sent, and keeps them out of the note", async () => {
    const r = await changed(() => {}, "  \n");
    expect(r.of("instruction")[0]!.payload.text).toBe("");
    expect(r.workspace.drafts.get("a")).toBe("  \n");
    expect(held(r)).toEqual([{ text: "", files: ["a.png", "b.png"] }]);
    r.files.putBack([...r.files.notes.keys()][0]!);
    expect(r.tray()).toEqual(["a.png", "b.png"]);
    expect(r.workspace.drafts.get("a")).toBe("  \n");
  });

  it("does not put a text over a field that holds blanks", async () => {
    const r = await changed(() => {});
    r.workspace.write("a", "  ");
    r.files.putBack([...r.files.notes.keys()][0]!);
    expect(r.workspace.drafts.get("a")).toBe("  ");
    expect(r.notes()).toMatchObject([{ text: "look" }]);
  });

  it("prefers the reason of a file to that of the message", async () => {
    const r = await dispatched();
    await r.answer(done);
    const [id] = r.ids();
    r.push(refused("instruction_rejected", { attachment_ids: r.ids(), reason: "timeout" }));
    r.push(refused("attach_rejected", { upload_id: id, reason: "unfittable_image" }));
    r.push(refused("instruction_rejected", { attachment_ids: r.ids(), reason: "timeout" }));
    expect(r.notes()).toMatchObject([{ why: { code: "unfittable_image", name: "p.png" } }]);
    expect(r.sent()).toMatchObject({ why: { code: "unfittable_image" } });
  });

  it.each([
    ["no ids", () => ({ reason: "timeout" })],
    ["other ids", () => ({ attachment_ids: ["x"], reason: "timeout" })],
    ["a part of the ids", (ids: string[]) => ({ attachment_ids: ids.slice(1), reason: "t" })],
    ["more than the ids", (ids: string[]) => ({ attachment_ids: [...ids, "x"], reason: "t" })],
  ])("ignores a refusal with %s", async (_, payload) => {
    const r = await dispatched(caps());
    r.files.add("a", [image("q.png")]);
    await r.answer(done);
    r.push(refused("instruction_rejected", payload(r.ids()) as Json));
    expect(r.sent()?.kind).toBe("passed_on");
    expect(r.notes()).toEqual([]);
  });

  it("ignores a refusal with as many ids of which one is another", async () => {
    const r = ready(caps(), image("a.png"), image("b.png"));
    await r.workspace.send("a");
    r.push(refused("instruction_rejected", { attachment_ids: [r.ids()[0], "x"], reason: "t" }));
    expect(r.sent()?.kind).toBe("passed_on");
  });

  it("ignores a refusal that names no file of it", async () => {
    const r = await dispatched();
    await r.answer(done);
    r.push(refused("attach_rejected", { upload_id: "other", reason: "timeout" }));
    expect(r.sent()?.kind).toBe("passed_on");
  });

  it("ignores the refusal of the uploads of a message the server refused", async () => {
    const r = await dispatched();
    await r.answer({ kind: "refused", reason: "agent_unavailable" });
    const [id] = r.ids();
    r.push(refused("attach_rejected", { upload_id: id, reason: "timeout" }));
    expect(r.sent()).toEqual({ kind: "refused", reason: "agent_unavailable", files: 1 });
    expect(r.notes()).toEqual([]);
  });

  it("ignores a refusal of a send that another one replaced", async () => {
    const r = await dispatched();
    await r.answer(done);
    const old = r.ids();
    r.held.clear();
    r.files.add("a", [image("next.png")]);
    await r.workspace.send("a");
    r.push(refused("instruction_rejected", { attachment_ids: old, reason: "timeout" }));
    expect(r.sent()).toEqual({ kind: "passed_on", files: 1 });
    expect(r.notes()).toEqual([]);
  });

  it("keeps the last one while a new one fails before its dispatch", async () => {
    const r = await dispatched();
    await r.answer(done);
    const old = r.ids();
    r.held.add("attach_open");
    r.files.add("a", [image("next.png")]);
    const next = r.workspace.send("a");
    (await r.asked("attach_open", 2)).answer({ kind: "unconfirmed" });
    await next;
    r.push(refused("instruction_rejected", { attachment_ids: old, reason: "timeout" }));
    expect(r.notes()).toHaveLength(1);
    // The line under the input is about the newer message.
    expect(r.sent()).toEqual(notSent("no_answer"));
  });

  it("does not show a refusal over a newer upload", async () => {
    const r = await dispatched();
    await r.answer(done);
    const old = r.ids();
    r.held.add("attach_close");
    r.files.add("a", [image("next.png")]);
    void r.workspace.send("a");
    await r.asked("attach_close", 2);
    r.push(refused("instruction_rejected", { attachment_ids: old, reason: "timeout" }));
    expect(r.sent()?.kind).toBe("uploading");
    expect(r.notes()).toHaveLength(1);
  });
});

describe("putting back", () => {
  async function noted() {
    const r = await dispatched();
    await r.answer(done);
    r.push(refused("instruction_rejected", { attachment_ids: r.ids(), reason: "timeout" }));
    r.held.clear();
    return { ...r, key: () => [...r.files.notes.keys()][0]! };
  }

  it("returns text and files to an empty input, and sends nothing", async () => {
    const r = await noted();
    const before = r.requests.length;
    r.files.putBack(r.key());
    expect(r.tray()).toEqual(["p.png"]);
    expect(r.workspace.drafts.get("a")).toBe("look");
    expect(r.notes()).toEqual([]);
    expect(r.requests).toHaveLength(before);
  });

  it("does not overwrite newer text, which stays in the note", async () => {
    const r = await noted();
    r.workspace.write("a", "newer");
    r.files.putBack(r.key());
    expect(r.workspace.drafts.get("a")).toBe("newer");
    expect(r.tray()).toEqual(["p.png"]);
    expect(r.notes()).toMatchObject([{ text: "look", files: [] }]);
  });

  it("keeps what does not fit into a full list", async () => {
    const r = await noted();
    r.files.add(
      "a",
      Array.from({ length: 10 }, (_, i) => image(`${i}.png`)),
    );
    r.files.putBack(r.key());
    expect(r.tray()).toHaveLength(10);
    expect(r.notes()[0]!.files).toHaveLength(1);
  });

  it("keeps what the agent does not take now", async () => {
    const r = await noted();
    r.push(report(caps({ supports_attachments: true, attachment_types: ["text"] })));
    r.files.putBack(r.key());
    expect(r.tray()).toEqual([]);
    expect(r.notes()[0]!.files).toHaveLength(1);
  });

  it("ends the note when the person closes it", async () => {
    const r = await noted();
    r.files.close(r.key());
    expect(r.notes()).toEqual([]);
  });
});

describe("when the role is taken back", () => {
  async function refusedLater() {
    const r = ready();
    await r.workspace.send("a");
    const refusal = () =>
      r.push(refused("instruction_rejected", { attachment_ids: r.ids(), reason: "timeout" }));
    return { ...r, refusal };
  }

  it("ends the notes, and keeps the draft and the chosen files", async () => {
    const r = await refusedLater();
    r.refusal();
    r.files.add("a", [image("next.png")]);
    r.workspace.write("a", "draft");
    expect(r.notes()).toHaveLength(1);
    r.workspace.revoke();
    expect(r.notes()).toEqual([]);
    expect(r.tray()).toEqual(["next.png"]);
    expect(r.workspace.drafts.get("a")).toBe("draft");
  });

  it("makes no note for a refusal that arrives after it", async () => {
    const r = await refusedLater();
    r.workspace.revoke();
    r.refusal();
    expect(r.notes()).toEqual([]);
    expect(r.sent()?.kind).toBe("not_taken");
  });
});

it("sends nothing to an agent that is not connected, also not text alone", () => {
  const r = rig();
  r.workspace.write("a", "hi");
  expect(r.workspace.canSend("a")).toBe(true);
  r.push(report({ state: "disconnected" }));
  expect(r.workspace.canSend("a")).toBe(false);
});

const deleted = (id: string) => ["agent_deleted", { agent_id: id }] as const;
/** A new connection, which lists nobody and tells of no deletion. */
const emptied = () => state([["snapshot", { agents: {} }]]);

describe("a deleted agent", () => {
  /** What the workspace holds for an input, over all agents. */
  const held = (r: ReturnType<typeof rig>) => [
    r.files.trays.size,
    r.files.notes.size,
    r.workspace.drafts.size,
    r.workspace.sends.size,
  ];

  it("leaves nothing of its input, and takes nothing more", async () => {
    const r = ready();
    await r.workspace.send("a");
    r.push(refused("instruction_rejected", { attachment_ids: r.ids(), reason: "timeout" }));
    r.workspace.write("a", "draft");
    r.files.add("a", [image("next.png")]);
    r.push(deleted("a"));
    expect(held(r)).toEqual([0, 0, 0, 0]);
    expect(r.files.add("a", [image()])).toEqual([]);
    r.workspace.write("a", "again");
    expect(held(r)).toEqual([0, 0, 0, 0]);
    r.link({ lobby: emptied() });
    r.files.add("a", [image()]);
    r.workspace.write("a", "again");
    expect(held(r)).toEqual([0, 0, 0, 0]);
  });

  it("leaves what the input of another agent holds", async () => {
    const r = ready();
    await r.workspace.send("a");
    r.push(refused("instruction_rejected", { attachment_ids: r.ids(), reason: "timeout" }));
    r.workspace.write("a", "draft");
    r.push(deleted("b"));
    expect(held(r)).toEqual([0, 1, 1, 0]);
  });

  it("gets no instruction for a send that is not dispatched, also not later", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const r = ready();
    r.socket.room = false;
    const sending = r.workspace.send("a");
    await vi.advanceTimersByTimeAsync(100);
    r.push(deleted("a"));
    r.socket.room = true;
    await vi.advanceTimersByTimeAsync(UPLOAD_LIMIT_MS);
    await sending;
    expect(r.frames).toHaveLength(0);
    expect(r.of("instruction")).toHaveLength(0);
    expect(held(r)).toEqual([0, 0, 0, 0]);
  });

  it.each([
    ["ok", done],
    ["a refusal", { kind: "refused", reason: "forbidden" } as Outcome],
    ["no answer", { kind: "unconfirmed" } as Outcome],
  ])("shows nothing more of a dispatched message with files after %s", async (_, outcome) => {
    const r = ready();
    r.held.add("instruction");
    const sending = r.workspace.send("a");
    const asked = await r.asked("instruction");
    const ids = r.ids();
    r.push(deleted("a"));
    asked.answer(outcome);
    await sending;
    // Looked at before the next change of the state, which would end it once more.
    expect(held(r)).toEqual([0, 0, 0, 0]);
    r.push(refused("instruction_rejected", { attachment_ids: ids, reason: "timeout" }));
    expect(held(r)).toEqual([0, 0, 0, 0]);
  });

  it("gets no line for a text message that returns on a new connection", async () => {
    const r = rig();
    r.held.add("instruction");
    r.workspace.write("a", "hi");
    const sending = r.workspace.send("a");
    const asked = await r.asked("instruction");
    r.push(deleted("a"));
    r.link({ lobby: emptied() });
    asked.answer({ kind: "unconfirmed" });
    await sending;
    expect(held(r)).toEqual([0, 0, 0, 0]);
  });
});

describe("an agent that only the directory names", () => {
  const named = (more: Json, persona: Json | null = { id: "mio", name: "Mio" }) =>
    state([
      ["snapshot", { agents: {}, ...more }],
      ["directory", { entries: persona === null ? {} : { a: { persona, display_name: "A" } } }],
    ]);

  it.each([
    ["a complete list leaves it out", named({}), false],
    ["a cut list leaves it out", named({ snapshot_incomplete: true }), true],
    [
      "a cut list leaves it out without a persona",
      named({ snapshot_incomplete: true }, null),
      false,
    ],
  ])("may be sent text only while it may be connected: %s", async (_, lobby, may) => {
    const r = rig();
    r.workspace.write("a", "hi");
    r.link({ lobby });
    expect(r.workspace.canSend("a")).toBe(may);
    await r.workspace.send("a");
    expect(r.of("instruction")).toHaveLength(may ? 1 : 0);
  });
});
