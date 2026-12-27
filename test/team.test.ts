import { describe, expect, it, vi } from "vitest";
import { Changes, movedNote, type Note } from "../src/changes.svelte";
import type { Outcome } from "../src/protocol/connection";
import { parseEnvelope } from "../src/protocol/parse";
import type { Json } from "../src/protocol/types";
import { goalProblem, nameProblem } from "../src/ui/limits";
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
    const request = vi.fn(async () => outcome);
    const reconnect = vi.fn();
    return { changes: new Changes(request, reconnect), request, reconnect };
  };

  it.each([[{ kind: "done", reply: {} }], [{ kind: "refused", reason: "forbidden" }]] satisfies [
    Outcome,
  ][])("is sent once and leaves no note after %j", async (outcome) => {
    const { changes, request, reconnect } = create(outcome);
    expect(await changes.send("create_room", { name: "x" }, NOTE)).toEqual(outcome);
    expect(request).toHaveBeenCalledExactlyOnceWith("create_room", { name: "x" });
    expect(changes.notes).toEqual([]);
    expect(reconnect).not.toHaveBeenCalled();
  });

  it("connects again and keeps a note until it is closed when the end is unknown", async () => {
    const { changes, request, reconnect } = create({ kind: "unconfirmed" });
    await changes.send("create_room", { name: "x" }, NOTE);
    expect(request).toHaveBeenCalledOnce();
    expect(reconnect).toHaveBeenCalledOnce();
    expect(changes.notes).toEqual([NOTE]);
    changes.dismiss(NOTE);
    expect(changes.notes).toEqual([]);
  });

  it("does nothing after the login ended, although the request was cut off", async () => {
    let answer: (outcome: Outcome) => void = () => {};
    const reconnect = vi.fn();
    const changes = new Changes(() => new Promise((resolve) => (answer = resolve)), reconnect);
    changes.add(NOTE);
    const sending = changes.send("delete_room", {}, NOTE);
    changes.end();
    answer({ kind: "unconfirmed" });
    await sending;
    changes.add(NOTE);
    expect(changes.notes).toEqual([]);
    expect(reconnect).not.toHaveBeenCalled();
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

describe("the limits of names and goals", () => {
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
  });

  it("lets a goal hold line breaks and tabs, up to 4,096 bytes", () => {
    expect(goalProblem("a\r\n\tb")).toBeNull();
    expect(goalProblem("a\u0001")).toBe("control");
    expect(goalProblem(` ${"a".repeat(4_096)} `)).toBeNull();
    expect(goalProblem("a".repeat(4_097))).toBe("long");
    expect(goalProblem("あ".repeat(1_366))).toBe("long");
    // A line break counts once, however it was typed.
    expect(goalProblem(`${"a\r\n".repeat(2_048)}`)).toBeNull();
  });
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
