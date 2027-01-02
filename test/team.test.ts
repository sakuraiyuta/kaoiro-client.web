import { describe, expect, it, vi } from "vitest";
import { Changes, movedNote, type Note } from "../src/changes.svelte";
import type { Outcome, Phase } from "../src/protocol/connection";
import { applyEvent, emptyLobby } from "../src/protocol/lobby";
import { parseEnvelope } from "../src/protocol/parse";
import type { Json, LobbyState } from "../src/protocol/types";
import { goalProblem, nameProblem, normalGoal, trimmed } from "../src/ui/limits";
import {
  currentEffort,
  effortChoices,
  modelChoices,
  resetModes,
  switchError,
} from "../src/ui/settings";
import { wire } from "./envelope";

const NOTE: Note = { kind: "room" };

describe("a change", () => {
  const create = (outcome: Outcome) => {
    const change = vi.fn(async () => outcome);
    return { changes: new Changes(change, () => ({ phase: "live", lobby: null })), change };
  };

  it.each([[{ kind: "done", reply: {} }], [{ kind: "refused", reason: "forbidden" }]] satisfies [
    Outcome,
  ][])("is sent once and leaves no note after %j", async (outcome) => {
    const { changes, change } = create(outcome);
    expect(await changes.send("create_room", { name: "x" }, NOTE)).toEqual(outcome);
    expect(change).toHaveBeenCalledExactlyOnceWith("create_room", { name: "x" });
    expect(changes.notes).toEqual([]);
  });

  it("keeps a note until it is closed when the end is unknown", async () => {
    const { changes, change } = create({ kind: "unconfirmed" });
    await changes.send("create_room", { name: "x" }, NOTE);
    expect(change).toHaveBeenCalledOnce();
    expect(changes.notes).toEqual([NOTE]);
    changes.dismiss(NOTE);
    expect(changes.notes).toEqual([]);
  });

  it("does nothing after the login ended, although the request was cut off", async () => {
    let answer: (outcome: Outcome) => void = () => {};
    const link = () => ({ phase: "live" as const, lobby: null });
    const changes = new Changes(() => new Promise((resolve) => (answer = resolve)), link);
    changes.add(NOTE);
    const sending = changes.send("delete_room", {}, NOTE);
    changes.end();
    answer({ kind: "unconfirmed" });
    await sending;
    changes.add(NOTE);
    expect(changes.notes).toEqual([]);
  });

  it("takes the numbers of a move from the reply", () => {
    expect(movedNote("a", { closed_count: 2, member_count: 1 })).toEqual({
      kind: "moved",
      agentId: "a",
      closed: 2,
      members: 1,
    });
  });
});

describe("a session reset that was asked for here", () => {
  const create = () => {
    let answer: (outcome: Outcome) => void = () => {};
    const change = vi.fn(() => new Promise<Outcome>((resolve) => (answer = resolve)));
    let link: { phase: Phase; lobby: LobbyState } = { phase: "live", lobby: emptyLobby() };
    const changes = new Changes(change, () => link);
    const push = (event: string, id: string, more: Json = {}) => {
      const body = { agent_id: "a", mode: "new", request_id: id, origin: "operator", ...more };
      link = { ...link, lobby: applyEvent(link.lobby, `session_reset_${event}`, body) };
      changes.observe();
    };
    const lose = () => {
      link = { ...link, phase: "waiting" };
      changes.observe();
    };
    const again = () => (link = { phase: "live", lobby: emptyLobby() });
    const accept = async () => {
      const sending = changes.reset("a", "new");
      answer({ kind: "done", reply: {} });
      await sending;
    };
    const own = () => changes.resets.get("a");
    return { changes, change, push, lose, again, accept, own, answer: (o: Outcome) => answer(o) };
  };
  const LOST = [{ kind: "reset", agentId: "a" }];

  it("waits for the end of a run that may be it", async () => {
    const { push, accept, own, changes } = create();
    push("started", "r0");
    push("failed", "r0", { reason: "timeout" });
    await accept();
    push("completed", "x1", { origin: undefined });
    push("started", "x2", { origin: "director" });
    push("completed", "x2");
    push("started", "x3", { mode: "clear" });
    push("completed", "x3", { mode: "clear" });
    push("started", "r1");
    expect(own()).toMatchObject({ state: "accepted" });
    push("completed", "r1");
    expect(own()).toMatchObject({ state: "ended" });
    expect(changes.notes).toEqual([]);
  });

  it.each([
    ["was over", ["started", "completed"], []],
    ["had begun", [], ["completed"]],
  ])("does not count a run that %s before the server accepted", async (_, during, after) => {
    const { changes, push, own, answer } = create();
    if (after.length > 0) push("started", "r1");
    const sending = changes.reset("a", "new");
    for (const event of during) push(event, "r1");
    answer({ kind: "done", reply: {} });
    await sending;
    for (const event of after) push(event, "r1");
    expect(own()).toMatchObject({ state: "accepted" });
  });

  it.each([[[]], [["started"]]])(
    "leaves a note when the connection is lost before the end, after %j",
    async (events) => {
      const { changes, push, lose, again, accept, own } = create();
      await accept();
      for (const event of events) push(event, "r1");
      lose();
      expect(changes.notes).toEqual(LOST);
      expect(own()).toBeUndefined();
      again();
      push("started", "r2");
      push("completed", "r2");
      expect(changes.notes).toEqual(LOST);
      expect(own()).toBeUndefined();
    },
  );

  it("leaves no note when a run that may be it ended before the loss", async () => {
    const { changes, push, lose, accept, own } = create();
    await accept();
    push("started", "r1");
    push("failed", "r1", { reason: "timeout" });
    lose();
    expect(own()).toMatchObject({ state: "ended" });
    expect(changes.notes).toEqual([]);
    changes.forgetReset("a");
    expect(own()).toBeUndefined();
    expect(changes.lastEnds.get("a")).toEqual({ id: "r1", failure: "timeout" });
    changes.end();
    expect(changes.lastEnds.size).toBe(0);
  });

  it("is sent once while it runs, and is not forgotten before its end", async () => {
    const { changes, change, accept, own } = create();
    void changes.reset("a", "new");
    await changes.reset("a", "clear");
    expect(change).toHaveBeenCalledOnce();
    await accept();
    changes.forgetReset("a");
    expect(own()).toBeDefined();
  });

  it("says why it was refused, and keeps a note of an unknown outcome", async () => {
    const { changes, own, answer } = create();
    const refused = changes.reset("a", "new");
    answer({ kind: "refused", reason: "agent_busy" });
    await refused;
    expect(own()).toMatchObject({ state: "refused", reason: "agent_busy" });
    const unknown = changes.reset("a", "new");
    answer({ kind: "unconfirmed" });
    await unknown;
    expect(own()).toBeUndefined();
    expect(changes.notes).toEqual([{ kind: "setting", agentId: "a", setting: "session" }]);
  });
});

describe("the limits of names and goals", () => {
  it("takes a name of invisible characters alone as invisible, and keeps a joiner in a visible one", () => {
    expect(nameProblem("\u200b")).toBe("invisible");
    expect(nameProblem(" \u200b\u200d ")).toBe("invisible");
    expect(nameProblem("\u200d")).toBe("invisible");
    expect(nameProblem("\ufe0f")).toBe("invisible");
    // Letters that show nothing, and the blank braille cell.
    expect(nameProblem("\u3164")).toBe("invisible");
    expect(nameProblem("\uffa0")).toBe("invisible");
    expect(nameProblem("\u115f\u1160")).toBe("invisible");
    expect(nameProblem("\u2800")).toBe("invisible");
    // An empty name is blank, not invisible.
    expect(nameProblem("")).toBe("blank");
    // A joiner between visible characters stays part of the name.
    expect(nameProblem("👨\u200d👩")).toBeNull();
    expect(nameProblem("a\u200db")).toBeNull();
  });

  it("counts a name in characters and bytes, without the spaces around it", () => {
    expect(nameProblem("   ")).toBe("blank");
    expect(nameProblem(` ${"a".repeat(64)} `)).toBeNull();
    expect(nameProblem("a".repeat(65))).toBe("long");
    // Five code points, one character.
    expect(nameProblem("👨‍👩‍👧".repeat(14))).toBeNull();
    expect(nameProblem("あ".repeat(64))).toBeNull();
    expect(nameProblem("𠮷".repeat(64))).toBeNull();
    expect(nameProblem("e\u0301".repeat(64))).toBeNull();
    expect(nameProblem("👨‍👩‍👧".repeat(15))).toBe("long");
    expect(nameProblem("a\nb")).toBe("control");
    expect(nameProblem("a\u007fb")).toBe("control");
    expect(nameProblem("a\u0085b")).toBeNull();
  });

  it("lets a goal hold line breaks and tabs, up to 4,096 bytes", () => {
    expect(goalProblem("a\r\n\tb")).toBeNull();
    expect(goalProblem("a\u0001")).toBe("control");
    // The server looks for these before it trims, and does not count C1 among them.
    for (const edge of ["\v", "\f", "a\v", "\fa"]) expect(goalProblem(edge)).toBe("control");
    for (const fine of ["", " \n\t ", "a\u0085b"]) expect(goalProblem(fine)).toBeNull();
    expect(goalProblem(` ${"a".repeat(4_096)} `)).toBeNull();
    expect(goalProblem("a".repeat(4_097))).toBe("long");
    expect(goalProblem("あ".repeat(1_366))).toBe("long");
    // A line break counts once, however it was typed.
    expect(goalProblem(`${"a\r\n".repeat(2_048)}`)).toBeNull();
  });
});

it("trims as the server does", () => {
  expect(trimmed(" \t\n\u0085\u3000a b\u2028 ")).toBe("a b");
  expect(trimmed("\ufeff a \ufeff")).toBe("\ufeff a \ufeff");
  expect(trimmed(" \n ")).toBe("");
  expect(normalGoal("\ufeffgoal\r\n")).toBe("\ufeffgoal");
});

describe("what an agent says about its settings", () => {
  const agent = (ext: Json) => parseEnvelope(wire("a", { ext }))!;
  const capable = {
    session_capabilities: {
      supports_model_switch: true,
      supports_effort_switch: true,
      supports_session_reset: true,
      session_reset_modes: ["clear", "new", "other"],
    },
    models: [
      { value: "one", display_name: "One", resolved_model: "full", effort_levels: ["low", "max"] },
      { value: "two", display_name: "Two", resolved_model: "full", effort_levels: ["low", "high"] },
      { value: "", display_name: "Default", effort_levels: ["high", 1, ""] },
      { value: "three", display_name: "Three" },
      { value: "broken" },
    ],
  };

  it("offers nothing that the session does not say it can", () => {
    const silent = agent({ ...capable, session_capabilities: {} });
    expect(modelChoices(silent)).toEqual([]);
    expect(effortChoices(silent)).toEqual([]);
    expect(resetModes(silent)).toEqual([]);
    expect(resetModes(agent(capable))).toEqual(["new", "clear"]);
    expect(resetModes(agent({ session_capabilities: { supports_session_reset: true } }))).toEqual(
      [],
    );
    const denied = { supports_session_reset: false, session_reset_modes: ["new"] };
    expect(resetModes(agent({ session_capabilities: denied }))).toEqual([]);
  });

  it("lists the models by their value and name", () => {
    expect(modelChoices(agent(capable)).map(({ value }) => value)).toEqual([
      "one",
      "two",
      "",
      "three",
    ]);
  });

  it("offers the efforts of the model in use, or of the one asked for", () => {
    const of = (ext: Json) => effortChoices(agent({ ...capable, ...ext }));
    expect(of({ model: "one" })).toEqual(["low", "max"]);
    // Two names resolve to this one: only what both offer.
    expect(of({ model: "full" })).toEqual(["low"]);
    expect(of({ model: "one", pending_model: "two" })).toEqual(["low", "high"]);
    expect(of({ model: "three" })).toEqual([]);
    expect(of({ model: "unheard-of" })).toEqual([]);
    const lone = { value: "default", display_name: "D", effort_levels: ["low"] };
    expect(of({ model: "default", models: [lone] })).toEqual([]);
    expect(of({ model: undefined, models: [lone] })).toEqual([]);
    const more = { value: "x", display_name: "X" };
    expect(of({ model: undefined, models: [lone, more] })).toEqual(["low"]);
  });

  it("takes each value and level once, so that no list can break the page", () => {
    const row = { value: "one", display_name: "One", effort_levels: ["low", "low"] };
    const twice = agent({ ...capable, model: "one", models: [row, row] });
    expect(modelChoices(twice)).toHaveLength(1);
    expect(effortChoices(twice)).toEqual(["low"]);
  });

  it("reads the effort that is in force", () => {
    expect(currentEffort(agent({ effort: "low", effective: { effort: "high" } }))).toBe("high");
    expect(currentEffort(agent({ effort: "low" }))).toBe("low");
    expect(currentEffort(agent({}))).toBeNull();
  });

  it("takes a failed change only if it says what failed", () => {
    const full = { kind: "model", requested: "x", reason: "r", rolled_back_to: "y" };
    expect(switchError(agent({ switch_error: full }))).toEqual({
      setting: "model",
      requested: "x",
      reason: "r",
      rolledBackTo: "y",
    });
    expect(
      switchError(agent({ switch_error: { kind: "other", requested: "x", reason: "r" } })),
    ).toBeNull();
    expect(switchError(agent({ switch_error: { kind: "model", requested: "x" } }))).toBeNull();
  });
});
