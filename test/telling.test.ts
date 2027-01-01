import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/app.svelte";
import type { TransportHandlers } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import { waitingOf } from "../src/ui/waiting";
import { audio } from "./audio";
import { browser, noBrowser } from "./browser";
import { at, later, permission, question, result, wire } from "./envelope";

const { transports } = vi.hoisted(() => ({ transports: [] as TransportHandlers[] }));
vi.mock("../src/protocol/channel", () => ({
  channelTransport: () => (_: string, on: TransportHandlers) => {
    transports.push(on);
    return { push: () => new Promise(() => {}), close: () => {} };
  },
}));

const LOGIN = "kaoiro-client-ng.login.";
const login = (id: string) => ({
  id,
  token: `token-${id}`,
  role: "operator",
  user: "x:y",
  approvedAt: Date.now(),
  receivedAt: Date.now(),
  expiresAt: Date.now() + 86_400_000,
});
const flush = () => vi.advanceTimersByTimeAsync(0);
const on = () => transports.at(-1)!;
const OPERATOR = { action_marker: "v1" };
const parts = {
  snapshot: (...rows: Json[]) =>
    on().event("snapshot", { agents: Object.fromEntries(rows.map((row) => [row.agent_id, row])) }),
  marks: () => on().event("action_marker_snapshot", { agents: {}, requests: {} }),
  history: () => on().event("history", { agents: {} }),
};
function goLive(rows: Json[], capabilities: Json = OPERATOR): void {
  on().joined(capabilities);
  parts.snapshot(...rows);
  vi.advanceTimersByTime(1_000);
  parts.marks();
  parts.history();
}
const envelope = (row: Json) => on().event("envelope", row);
const shown = () =>
  its.asked.splice(0).map(({ type, title, all }) => title ?? (all ? `${type} all` : type));

let its: ReturnType<typeof browser>;
let app: App;
let stop: () => void;
beforeEach(async () => {
  vi.useFakeTimers();
  localStorage.clear();
  sessionStorage.clear();
  transports.length = 0;
  its = browser();
  its.focus(false);
  vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ ticket: "t" })));
  localStorage.setItem(`${LOGIN}1`, JSON.stringify(login("1")));
  localStorage.setItem("kaoiro-client-ng.notifications", "on");
  app = new App();
  stop = app.start();
  await flush();
});
afterEach(() => {
  stop();
  vi.useRealTimers();
  noBrowser();
});

it("tells what is new, and closes it when nothing waits any more", () => {
  goLive([wire("a"), question("b", "q0")]);
  expect(shown()).toEqual([]);
  envelope(question("a", "q1"));
  expect(its.asked).toMatchObject([{ body: "2 waiting for you" }]);
  expect(shown()).toEqual(["A: question"]);
  envelope(wire("a", { ts: at(2) }));
  expect(shown()).toEqual([]);
  envelope(wire("b", { ts: at(2) }));
  expect(shown()).toEqual(["close"]);
});

it("does not count an error that the person has looked at", () => {
  goLive([wire("a")]);
  envelope(result("a", 1, true));
  expect(shown()).toEqual(["A: ended with an error"]);
  const [item] = waitingOf(app.link.lobby!, new Set());
  if (item?.kind !== "error") throw new Error("no error");
  app.workspace!.seenErrors.add(item.key);
  envelope(question("a", "q1"));
  expect(its.asked).toMatchObject([{ title: "A: question", body: "1 waiting for you" }]);
});

it("tells the first of several, in the order of the list", () => {
  goLive([wire("a"), wire("b")]);
  on().ended();
  vi.advanceTimersByTime(3_000);
  return flush().then(() => {
    on().joined(OPERATOR);
    parts.snapshot(wire("a"), question("b", "q1"));
    parts.marks();
    vi.advanceTimersByTime(1_000);
    expect(app.link.phase).toBe("live");
    expect(shown()).toEqual([]);
    on().event("history", { agents: { a: [result("a", 1, true)] } });
    expect(its.asked).toMatchObject([{ title: "B: question", body: "2 waiting for you" }]);
  });
});

type Part = "snapshot" | "marks" | "history";
const ORDERS: Part[][] = [
  ["snapshot", "marks", "history"],
  ["snapshot", "history", "marks"],
  ["marks", "history", "snapshot"],
  ["history", "snapshot", "marks"],
];
it.each(ORDERS.flatMap((order) => [[order, "with the rooms"] as const, [order, "late"] as const]))(
  "looks only when all has arrived: %s, %s",
  (order, rooms) => {
    const send = {
      snapshot: () => parts.snapshot(question("a", "q1")),
      marks: () =>
        on().event("action_marker_snapshot", {
          agents: { a: [{ id: "m1", reason: "x", updated_at: at(1) }] },
          requests: {},
        }),
      history: () => on().event("history", { agents: { b: [result("b", 1, true)] } }),
    };
    on().joined(OPERATOR);
    if (rooms !== "late") on().event("rooms_snapshot", { rooms: [], memberships: {} });
    for (const part of order) {
      send[part]();
      expect(shown()).toEqual([]);
      if (rooms === "late" && part === "snapshot") vi.advanceTimersByTime(1_000);
    }
    expect(app.link.phase).toBe("live");
    expect(shown()).toEqual([]);
    envelope(question("a", "q2"));
    expect(shown()).toEqual(["A: question"]);
  },
);

it("tells after a new connection what came up meanwhile, and nothing that was seen", async () => {
  goLive([question("a", "q1")]);
  on().ended();
  await vi.advanceTimersByTimeAsync(3_000);
  expect(shown()).toEqual([]);
  goLive([question("a", "q1"), question("b", "q2")]);
  expect(shown()).toEqual(["B: question"]);
});

it.each([
  ["goes again", ["permission", "idle"], []],
  ["stays", ["permission"], ["B: permission"]],
])("tells nothing while only the rooms are missing: one that %s", async (_, states, told) => {
  goLive([wire("a"), wire("b")]);
  on().ended();
  await vi.advanceTimersByTimeAsync(3_000);
  on().joined(OPERATOR);
  parts.snapshot(wire("a"), wire("b"));
  parts.marks();
  parts.history();
  for (const state of states) {
    envelope(state === "idle" ? wire("b", { ts: at(2), seq: 3 }) : permission("b", "p1"));
    expect(shown()).toEqual([]);
  }
  vi.advanceTimersByTime(999);
  expect(app.link.phase).toBe("connecting");
  expect(shown()).toEqual([]);
  vi.advanceTimersByTime(1);
  expect(app.link.phase).toBe("live");
  expect(shown()).toEqual(told);
});

it("does not tell a person who is at the page, also not later", () => {
  goLive([wire("a")]);
  its.focus(true);
  expect(shown()).toEqual(["close all"]);
  envelope(question("a", "q1"));
  its.focus(false);
  envelope(question("a", "q1", { ts: at(3) }));
  expect(shown()).toEqual([]);
  envelope(question("a", "q2"));
  expect(shown()).toEqual(["A: question"]);
});

it("tells a viewer nothing, and closes what it told when the role is taken back", async () => {
  goLive([wire("a")]);
  envelope(question("a", "q1"));
  on().ended();
  await vi.advanceTimersByTimeAsync(3_000);
  expect(shown()).toEqual(["A: question"]);
  goLive([question("b", "q2")], {});
  expect(app.operator).toBe(false);
  expect(shown()).toEqual(["close"]);
  envelope(question("b", "q3"));
  expect(shown()).toEqual([]);
});

it("closes what it told at a logout, and begins anew with the next login", async () => {
  goLive([wire("a")]);
  envelope(question("a", "q1"));
  app.logOut();
  expect(shown()).toEqual(["A: question", "close"]);
  // The next one logs in at the same page.
  stop();
  localStorage.setItem(`${LOGIN}2`, JSON.stringify(login("2")));
  stop = app.start();
  await flush();
  expect(app.session).toMatchObject({ id: "2" });
  goLive([question("a", "q5")]);
  expect(shown()).toEqual([]);
});

it("follows the switch of another tab", async () => {
  goLive([wire("a")]);
  envelope(question("a", "q1"));
  expect(shown()).toEqual(["A: question"]);
  localStorage.setItem("kaoiro-client-ng.notifications", "off");
  window.dispatchEvent(new StorageEvent("storage", { key: "kaoiro-client-ng.notifications" }));
  expect(shown()).toEqual(["close"]);
  envelope(question("a", "q2"));
  expect(shown()).toEqual([]);
});

describe("the sound", () => {
  const STOPPED = [1047, 1319, 1568];
  const OTHER = [1319, 1568, 2093];
  const mark = (id: string) => ({ id, reason: "x", created_at: at(1), updated_at: at(1) });
  let heard: ReturnType<typeof audio>;
  beforeEach(async () => {
    heard = audio();
    app.notifier.sound.open();
    await flush();
    goLive([wire("a")], { ...OPERATOR, operator_questions: "v1" });
  });
  const answer = async () => {
    for (const port of its.ports.splice(0).flat()) port.postMessage(null);
    await flush();
    return heard.played.splice(0);
  };

  it("is another one for an agent that is stopped", async () => {
    envelope(question("a", "q1"));
    expect(await answer()).toEqual([STOPPED]);
    envelope(permission("a", "p1"));
    expect(await answer()).toEqual([STOPPED]);
    envelope(result("b", 1, true));
    expect(await answer()).toEqual([OTHER]);
    on().event("action_marker_snapshot", { agents: { a: [mark("m1")] }, requests: {} });
    expect(await answer()).toEqual([OTHER]);
  });

  it("is that of a stopped agent for a question for later only if the agent waits for it", async () => {
    on().event("operator_questions_snapshot", { questions: [] });
    app.notifier.choose("later", "notice", false);
    for (const [id, waiting] of [
      ["q1", true],
      ["q2", false],
    ] as const) {
      const row = later(id);
      const question = { ...row, content: { ...(row.content as Json), waiting } };
      on().event("operator_question_changed", { question, removed: [] });
      expect(await answer()).toEqual([waiting ? STOPPED : OTHER]);
      app.notifier.choose("question", "notice", false);
      app.notifier.choose("later", "notice", true);
    }
  });

  it("keeps the completion port when a shared permission clears, including after Push coverage", async () => {
    app.push.state = {
      kind: "state",
      generation: "g",
      matches: true,
      expiresAt: Date.now() + 5000,
      choices: { language: "en", turn_ends: true, excluded: [] },
    };
    envelope(permission("b", "p1"));
    expect(its.asked.at(-1)?.tag).toBe("kaoiro:wait");
    await answer();
    for (const state of ["thinking", "done", "waiting_input"]) envelope(wire("a", { state }));
    vi.advanceTimersByTime(2000);
    expect(its.asked.at(-1)).toMatchObject({
      type: "completion",
      tag: "kaoiro:wait",
      body: "Waiting for input",
    });
    envelope(wire("b"));
    expect(its.asked.at(-1)).toEqual({ type: "close", all: false, waiting: true });
    expect(await answer()).toEqual([OTHER]);
  });
  it("keeps all waits, skips disabled items and observes them while disabled", async () => {
    app.notifier.choose("question", "notice", false);
    app.notifier.choose("permission", "sound", false);
    parts.snapshot(question("a", "q1"), permission("b", "p1"));
    expect(its.asked).toMatchObject([{ title: "B: permission", body: "2 waiting for you" }]);
    expect(await answer()).toEqual([]);
    app.notifier.choose("question", "notice", true);
    parts.marks();
    expect(shown()).toEqual(["B: permission"]);
  });
  it("is dropped with the login", async () => {
    envelope(question("a", "q1"));
    app.logOut();
    expect(await answer()).toEqual([]);
  });

  it("is dropped with the role", async () => {
    envelope(question("a", "q1"));
    on().joined({});
    expect(await answer()).toEqual([]);
  });
});

describe("live turn ends", () => {
  const wait = (ms = 2000) => vi.advanceTimersByTime(ms);
  let seq = 0;
  function state(id: string, ...steps: string[]) {
    for (const step of steps)
      envelope(
        wire(id, {
          seq: ++seq,
          state: step === "peer" ? "waiting_input" : step,
          ext: step === "peer" ? { turn_origin: "peer" } : {},
        }),
      );
  }
  const end = (id = "a", origin = "waiting_input") => state(id, "thinking", "done", origin);
  const titles = () =>
    its.asked
      .splice(0)
      .filter((x) => x.type === "completion")
      .map((x) => x.title);
  const one = ["Turn ended - A"];
  it("does not tell on first sight, a snapshot, a result alone or a request-to-input change", () => {
    goLive([wire("a", { state: "waiting_input" })]);
    wait();
    state("a", "thinking");
    parts.snapshot(wire("a", { state: "waiting_input" }));
    wait();
    envelope(result("a", 1, false));
    for (const request of ["waiting_permission", "waiting_question"])
      state("a", "thinking", request, "waiting_input");
    wait();
    expect(titles()).toEqual([]);
  });
  it.each(["sending", "thinking"])("starts over for queued work entering %s", (next) => {
    goLive([]);
    end();
    wait(1500);
    expect(titles()).toEqual([]);
    state("a", next, "thinking");
    wait(2000);
    expect(titles()).toEqual([]);
    state("a", "waiting_input");
    wait(1999);
    state("a", "waiting_input");
    expect(titles()).toEqual([]);
    wait(1);
    expect(titles()).toEqual(one);
  });
  it("groups three close ends and does not postpone them for a stream across the check", () => {
    goLive([]);
    for (const id of ["c", "a", "b"]) {
      end(id);
      wait(4);
    }
    wait(988);
    expect(titles()).toEqual([]);
    for (const id of ["d", "e", "f"]) {
      end(id);
      wait(1000);
    }
    expect(titles()).toEqual(["3 turns ended", "Turn ended - D", "Turn ended - E"]);
  });
  it.each([true, false])("blocks an error even before history, result first: %s", (first) => {
    on().joined(OPERATOR);
    parts.snapshot(wire("a", { state: "thinking" }));
    wait(1000);
    if (first) envelope(result("a", 1, true));
    state("a", "error", "waiting_input");
    if (!first) envelope(result("a", 1, true));
    expect(app.link.phase).toBe("live");
    expect(app.link.lobby!.historyReceived).toBe(false);
    expect(app.link.lobby!.transcripts.has("a")).toBe(false);
    wait();
    expect(titles()).toEqual([]);
    state("a", "thinking", "error", "thinking", "done", "waiting_input");
    envelope(result("a", 2, false));
    wait();
    expect(titles()).toEqual(one);
  });
  const replay = { agent_id: "a", replay_id: "r" };
  it("tells when live work ends during transcript replay", () => {
    goLive([]);
    state("a", "thinking");
    on().event("history_reset", replay);
    state("a", "done", "waiting_input");
    expect(app.link.lobby!.replays.get("a")).toBe(replay.replay_id);
    wait();
    expect(titles()).toEqual(one);
  });
  it("drops a pending end when live work resumes during transcript replay", () => {
    goLive([]);
    end();
    wait(1000);
    on().event("history_reset", replay);
    state("a", "sending", "thinking");
    expect(app.link.lobby!.replays.get("a")).toBe(replay.replay_id);
    on().event("history_replay_complete", replay);
    wait();
    expect(titles()).toEqual([]);
  });
  it("ignores replayed errors and late history", () => {
    goLive([]);
    end();
    on().event("history", { agents: { a: [result("a", 1, true)] } });
    on().event("history_reset", replay);
    envelope(result("a", 2, true));
    on().event("history_replay_complete", replay);
    on().event("history_replay_envelope", { pane_agent_id: "a", envelope: result("a", 3, true) });
    wait();
    expect(titles()).toEqual(one);
  });
  it("keeps the original peer origin through an unmarked repeat", () => {
    goLive([]);
    end("a", "peer");
    state("a", "waiting_input");
    wait();
    expect(titles()).toEqual([]);
  });
  it("carries a request across several peer turns and a permission, once", () => {
    goLive([]);
    end();
    end("a", "peer");
    state("a", "thinking", "waiting_permission", "tool_running", "peer");
    state("a", "waiting_question", "thinking", "peer");
    wait();
    expect(titles()).toEqual(one);
    end("a", "peer");
    wait();
    expect(titles()).toEqual([]);
  });
  it.each(["focus", "error", "agent disconnect", "connection", "logout", "role"])(
    "clears on %s",
    async (why) => {
      goLive([]);
      end();
      if (why === "focus") its.focus(true);
      state("a", "thinking");
      its.focus(false);
      if (why === "error") {
        state("a", "error", "waiting_input");
        envelope(result("a", 1, true));
      }
      if (why === "agent disconnect") state("a", "disconnected");
      if (why === "connection") {
        on().ended();
        await vi.advanceTimersByTimeAsync(3000);
        goLive([]);
      }
      end("a", ["logout", "role"].includes(why) ? "waiting_input" : "peer");
      if (why === "logout") app.logOut();
      if (why === "role") on().joined({});
      wait();
      expect(titles()).toEqual([]);
    },
  );
  it("drops an end on disconnect, including a reconnect already waiting", async () => {
    goLive([]);
    end();
    on().ended();
    await vi.advanceTimersByTimeAsync(3000);
    goLive([wire("a", { state: "waiting_input" })]);
    wait();
    expect(titles()).toEqual([]);
  });

  it.each(["peer", "waiting_input"])(
    "uses the current choice and actual origin of a carried %s",
    (origin) => {
      goLive([]);
      end();
      end("a", origin);
      app.notifier.choose("own", "notice", false);
      app.notifier.choose("peer", "notice", true);
      wait();
      expect(titles()).toEqual(origin === "peer" ? one : []);
    },
  );
  it("consumes a focused check and a muted check without closing displayed ends", () => {
    goLive([]);
    end();
    its.focus(true);
    wait();
    its.focus(false);
    expect(titles()).toEqual([]);
    end("a", "peer");
    wait();
    expect(titles()).toEqual([]);
    end();
    wait();
    expect(titles()).toEqual(one);
    app.notifier.choose("own", "notice", false);
    parts.marks();
    end();
    wait();
    app.notifier.choose("own", "notice", true);
    wait();
    expect(shown()).toEqual([]);
  });
});

describe("sound without a worker", () => {
  const stopped = [1047, 1319, 1568];
  const other = [1319, 1568, 2093];
  let heard: ReturnType<typeof audio>;
  const played = async (ms = 0) => {
    await vi.advanceTimersByTimeAsync(ms);
    return heard.played.splice(0);
  };
  const end = (id: string, origin = "own") => {
    envelope(wire(id, { state: "thinking" }));
    envelope(wire(id, { state: "waiting_input", ext: { turn_origin: origin } }));
  };
  async function start(secure = false) {
    stop();
    its.asked.length = 0;
    Reflect.deleteProperty(navigator, "serviceWorker");
    vi.stubGlobal("isSecureContext", secure);
    heard = audio();
    localStorage.setItem("kaoiro-client-ng.sound", "on");
    app = new App();
    stop = app.start();
    await flush();
    goLive([wire("a")], { ...OPERATOR, operator_questions: "v1" });
    on().event("operator_questions_snapshot", { questions: [] });
    expect(app.notifier.state).toBe("unavailable");
    app.notifier.sound.prepare();
    if (!secure) {
      envelope(question("a", "before"));
      expect(await played()).toEqual([]);
      expect(heard.contexts).toBe(0);
    }
    heard.act();
    await flush();
    expect(heard.contexts).toBe(1);
    parts.marks();
    expect(await played()).toEqual([]);
  }

  it.each([true, false])(
    "distinguishes an address from a missing worker, secure %s",
    async (secure) => {
      await start(secure);
      envelope(question("a", "q"));
      expect(await played()).toEqual(secure ? [] : [stopped]);
      expect(its.asked).toEqual([]);
    },
  );

  it.each(["permission", "question", "later", "mark", "error", "own", "peer"] as const)(
    "checks only the sound choice for %s",
    async (row) => {
      await start();
      const emit = (n: number) => {
        const id = String(n);
        if (row === "permission") envelope(permission("a", id));
        if (row === "question") envelope(question("a", id));
        if (row === "later")
          on().event("operator_question_changed", { question: later(id), removed: [] });
        if (row === "mark")
          on().event("action_marker_changed", {
            agent_id: "a",
            markers: [{ id, reason: "x", updated_at: at(n) }],
            requests: [],
          });
        if (row === "error") envelope(result("a", n, true));
        if (row === "own" || row === "peer") end("a", row);
      };
      const n = app.notifier;
      n.choose(row, "notice", false);
      n.choose(row, "sound", true);
      emit(1);
      expect(await played(3000)).toEqual([
        row === "permission" || row === "question" ? stopped : other,
      ]);
      n.choose(row, "notice", true);
      n.choose(row, "sound", false);
      emit(2);
      expect(await played(5000)).toEqual([]);
      n.choose(row, "sound", true);
      its.focus(true);
      emit(3);
      expect(await played(3000)).toEqual([]);
      its.focus(false);
      parts.history();
      expect(await played(3000)).toEqual([]);
      expect(its.asked).toEqual([]);
    },
  );

  it("observes while off and skips the muted first wait in a look", async () => {
    await start();
    await app.notifier.sound.press();
    envelope(question("a", "old"));
    expect(await played()).toEqual([]);
    await app.notifier.sound.press();
    expect(await played()).toEqual([stopped]);
    parts.history();
    expect(await played()).toEqual([]);
    app.notifier.choose("question", "sound", false);
    parts.snapshot(question("a", "new"), permission("b", "p"));
    expect(await played()).toEqual([stopped]);
  });

  it("keeps independent clocks, consumes early waits and includes the exact boundary", async () => {
    await start();
    envelope(question("a", "1"));
    end("b");
    expect(await played()).toEqual([stopped]);
    expect(await played(1999)).toEqual([]);
    expect(await played(1)).toEqual([other]);
    envelope(question("a", "2"));
    expect(await played(999)).toEqual([]);
    envelope(question("a", "3"));
    expect(await played(1)).toEqual([]);
    envelope(question("a", "4"));
    expect(await played()).toEqual([stopped]);
    envelope(question("a", "5"));
    expect(await played(4000)).toEqual([]);
  });

  it.each(["logout", "switch", "unchanged"])("rechecks a preview after resume: %s", async (why) => {
    await start();
    const sound = app.notifier.sound;
    await sound.press();
    // Let the readiness check finish and hold the resume for playback.
    const original = AudioContext.prototype.resume;
    const resume = vi
      .spyOn(AudioContext.prototype, "resume")
      .mockImplementationOnce(original)
      .mockImplementationOnce(async function (this: AudioContext) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        await original.call(this);
      });
    const preview = sound.press();
    await flush();
    expect(resume).toHaveBeenCalledTimes(2);
    if (why === "logout") app.logOut();
    if (why === "switch") await sound.press();
    expect(await played(100)).toEqual(why === "unchanged" ? [stopped] : []);
    await preview;
  });

  it("skips playback if resume resolves while audio is suspended", async () => {
    await start();
    heard.stuck = true;
    envelope(question("a", "first"));
    expect(await played()).toEqual([]);
    heard.stuck = false;
    envelope(question("a", "next"));
    expect(await played()).toEqual([stopped]);
  });

  it("times from the first tone after resume", async () => {
    await start();
    const original = AudioContext.prototype.resume;
    const resume = vi.spyOn(AudioContext.prototype, "resume");
    resume.mockImplementationOnce(async function (this: AudioContext) {
      await new Promise((resolve) => setTimeout(resolve, 200));
      await original.call(this);
    });
    envelope(question("a", "1"));
    expect(await played(199)).toEqual([]);
    expect(await played(1)).toEqual([stopped]);
    await vi.advanceTimersByTimeAsync(2800);
    envelope(question("a", "2"));
    expect(await played(200)).toEqual([]);
    envelope(question("a", "3"));
    expect(await played()).toEqual([stopped]);
  });

  it("times turn groups at their checks and consumes a carried end once", async () => {
    await start();
    end("a");
    expect(await played(2000)).toEqual([other]);
    await vi.advanceTimersByTimeAsync(500);
    end("c");
    await vi.advanceTimersByTimeAsync(600);
    end("b");
    await vi.advanceTimersByTimeAsync(100);
    envelope(wire("c", { state: "disconnected" }));
    expect(await played(1800)).toEqual([]);
    expect(await played(1000)).toEqual([]);
    end("a");
    end("a", "peer");
    end("b", "peer");
    expect(await played(2000)).toEqual([other]);
    end("a", "peer");
    expect(await played(4000)).toEqual([]);
  });

  it.each(["logout", "role", "focus", "row", "switch"])("rechecks %s after resume", async (why) => {
    await start();
    envelope(question("a", "q"));
    if (why === "logout") app.logOut();
    if (why === "role") on().joined({});
    if (why === "focus") its.focus(true);
    if (why === "row") app.notifier.choose("question", "sound", false);
    if (why === "switch") await app.notifier.sound.press();
    expect(await played()).toEqual([]);
    expect(heard.running).toBe(0);
  });
});
