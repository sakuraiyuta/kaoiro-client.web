import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import { LaunchChoice } from "../src/ui/choice.svelte";
import { engineValues, firstDraft, keptEfforts } from "../src/ui/launch";
import Root from "../src/ui/Root.svelte";
import { wire } from "./envelope";
import { FakeApp, state, type Events } from "./fake-app.svelte";

/** "The first effort of a start" in docs/specs/dashboard-gaps.md. */
const t = en.launch;
const persona = (id: string) => ({ id, name: id, sprite_set: id });
const model = (value: string, ...efforts: string[]) => ({
  value,
  display_name: value,
  effort_levels: efforts,
});
const MODELS = [model("opus", "low", "medium", "high"), model("sonnet", "low", "high")];
const host = (id: string, models: Json[] = MODELS, muse = ["low", "high"]): Json => ({
  host_id: id,
  personas: [persona("ao"), persona("fuji")],
  cwd_allowlist: ["/work/a"],
  capabilities: ["claude-code", "codex", "muse"],
  engines: [
    { id: "claude-code", models },
    { id: "codex", models: [model("sol", "low", "high")] },
    { id: "muse", models: [model("m", ...muse)] },
  ],
});
const hosts = (...list: Json[]): [string, unknown] => [
  "hosts",
  { hosts: Object.fromEntries(list.map((one) => [one.host_id as string, one])) },
];
const events = (...list: Json[]): Events => [
  ["snapshot", { agents: { "pc.a": wire("pc.a") } }],
  ["rooms_snapshot", { rooms: [{ id: "r1", name: "Team" }], memberships: { "pc.a": "r1" } }],
  hosts(...(list.length > 0 ? list : [host("pc")])),
];

const DONE: Outcome = { kind: "done", reply: {} };
const REFUSED: Outcome = { kind: "refused", reason: "forbidden" };
const reply = (defaults: unknown): Outcome => ({ kind: "done", reply: { defaults } });
/** The requests for the kept efforts, each answered when the test says so. */
let asked: ((outcome: Outcome) => void)[];
let spawn: () => Outcome | Promise<Outcome>;
beforeEach(() => {
  asked = [];
  spawn = () => ({ kind: "done", reply: { agent_id: "pc.new", room_id: "r1" } });
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
});
afterEach(cleanup);

const settle = async () => {
  for (let i = 0; i < 12; i += 1) await tick();
};
const answer = async (outcome: Outcome, at = asked.length - 1) => {
  asked[at]!(outcome);
  await settle();
};
const kept = (defaults: unknown, at?: number) => answer(reply(defaults), at);
const dialog = () => screen.getByRole<HTMLDialogElement>("dialog", { name: t.title });
const dialogs = () => screen.queryAllByRole("dialog", { name: t.title });
const field = (label: string) => within(dialog()).getByLabelText<HTMLSelectElement>(label);
const effort = () => field(t.effort).value;
const choose = async (label: string, value: string) => {
  await fireEvent.change(field(label), { target: { value } });
  await settle();
};
const button = (name: string) => within(dialog()).getByRole<HTMLButtonElement>("button", { name });
const press = async (name: string) => {
  await fireEvent.click(button(name));
  await settle();
};
const radio = async (name: string) => {
  await fireEvent.click(within(dialog()).getByRole("radio", { name }));
  await settle();
};
const open = async () => {
  await fireEvent.click(screen.getAllByRole("button", { name: t.open })[0]!);
  await settle();
};
/** Fills a start up to the model, which is where an effort can be. */
async function fill(engine = "claude-code", name = "opus") {
  await choose(t.persona, "ao");
  await choose(t.directory, "/work/a");
  await choose(t.engine, engine);
  await choose(t.model, name);
}
function show(list: Events = events()) {
  const fake = new FakeApp("#/desk/r1", list, {});
  fake.request.mockImplementation(async (event) => {
    if (event === "launch_defaults") return new Promise<Outcome>((done) => asked.push(done));
    return event === "spawn" ? spawn() : DONE;
  });
  render(Root, { app: Object.assign(fake, { logOut: vi.fn(), retry: vi.fn() }).app });
  return fake;
}
async function start(engine?: string, name?: string, list?: Events) {
  const fake = show(list);
  await open();
  await fill(engine, name);
  return fake;
}
const sent = (fake: FakeApp, event: string) =>
  fake.request.mock.calls.filter(([name]) => name === event).map(([, payload]) => payload);
const reconnected = async (fake: FakeApp) => {
  fake.reconnected(events());
  await settle();
};

it("asks when the dialog opens and on each new connection, and no start waits", async () => {
  const fake = show();
  expect(sent(fake, "launch_defaults")).toEqual([]);
  await open();
  expect(sent(fake, "launch_defaults")).toEqual([{}]);
  await fill();
  fake.push(hosts(host("pc")));
  await settle();
  await answer({ kind: "refused", reason: "unhandled_event" });
  expect(sent(fake, "launch_defaults")).toHaveLength(1);
  await reconnected(fake);
  expect(sent(fake, "launch_defaults")).toHaveLength(2);
  expect(fake.reconnect).not.toHaveBeenCalled();
  await press(t.go);
  expect(sent(fake, "spawn")).toHaveLength(1);
  expect(sent(fake, "spawn")[0]).not.toHaveProperty("effort");
});

describe("the first value of Effort", () => {
  it("keeps only the texts of the map", () => {
    expect([...keptEfforts(reply({ ao: "high", fuji: 3 }))]).toEqual([["ao", "high"]]);
  });

  it.each([
    ["the kept value that the model lists", reply({ ao: "high" }), "high"],
    ["a value that the model does not list", reply({ ao: "max" }), ""],
    ["nothing kept for the persona", reply({ fuji: "high" }), ""],
    ["a value that is no text", reply({ ao: 3 }), ""],
    ["a list in place of the map", reply(["high"]), ""],
    ["a null map", reply(null), ""],
    ["an empty reply", DONE, ""],
    ["a refusal", REFUSED, ""],
    ["no reply", { kind: "unconfirmed" } as Outcome, ""],
  ])("is the one shown and sent for %s", async (_, outcome, expected) => {
    const fake = await start();
    await answer(outcome);
    expect(effort()).toBe(expected);
    await press(t.go);
    expect(sent(fake, "spawn")[0]!.effort).toBe(expected || undefined);
  });

  it("is taken from what arrived before the model was chosen", async () => {
    show();
    await open();
    await kept({ ao: "medium" });
    await fill();
    expect(effort()).toBe("medium");
  });

  it("drops a pick when the persona, model, engine or host changes", async () => {
    show(events(host("pc"), host("pd")));
    await open();
    await choose(t.host, "pc");
    await fill();
    await kept({ ao: "high", fuji: "medium" });
    expect(effort()).toBe("high");
    // What is chosen after "low" was picked, and the effort that takes its place.
    const steps: [string, string, string][] = [
      [t.persona, "fuji", "medium"],
      [t.model, "sonnet", ""],
      [t.model, "opus", "medium"],
      [t.persona, "ao", "high"],
    ];
    for (const [label, value, expected] of steps) {
      await choose(t.effort, "low");
      await choose(label, value);
      expect([label, value, effort()]).toEqual([label, value, expected]);
    }
    await choose(t.effort, "low");
    await choose(t.engine, "codex");
    await choose(t.model, "sol");
    expect(effort()).toBe("high");
    await choose(t.effort, "low");
    await choose(t.host, "pd");
    await fill();
    expect(effort()).toBe("high");
  });

  it("can arrive with a later list of models, and stays in sight when it goes again", async () => {
    const plain = host("pc", [model("opus", "low")]);
    const fake = await start("claude-code", "opus", events(plain));
    await kept({ ao: "medium" });
    expect(effort()).toBe("");
    for (const list of [host("pc", [model("opus", "low", "medium")]), plain]) {
      fake.push(hosts(list));
      await settle();
      expect(effort()).toBe("medium");
    }
    expect(button(t.go).disabled).toBe(true);
    expect(dialog().textContent).toContain(t.unlisted("medium"));
  });
});

describe("an answer that comes later", () => {
  it("changes Effort before a pick and not after one", async () => {
    const fake = await start();
    for (const [outcome, expected] of [
      [reply({ ao: "high" }), "high"],
      [reply({ ao: "medium" }), "medium"],
      [REFUSED, ""],
    ] as const) {
      await answer(outcome);
      expect(effort()).toBe(expected);
      await reconnected(fake);
    }
    for (const picked of ["low", ""]) {
      await choose(t.effort, picked);
      await reconnected(fake);
      await kept({ ao: "high" });
      expect(effort()).toBe(picked);
    }
    await press(t.go);
    expect(sent(fake, "spawn")[0]).not.toHaveProperty("effort");
  });

  it("leaves what was sent, and the reason of a refusal", async () => {
    let refuse = () => {};
    spawn = () =>
      new Promise<Outcome>((done) => {
        refuse = () => done({ kind: "refused", reason: "cwd_not_allowed" });
      });
    const fake = await start();
    await press(t.go);
    await kept({ ao: "high" });
    expect(effort()).toBe("");
    refuse();
    await settle();
    await reconnected(fake);
    await kept({ ao: "high" });
    expect(effort()).toBe("");
    const words = t.refused(en.reasons.cwd_not_allowed!);
    expect(within(dialog()).getByRole("alert").textContent).toContain(words);
    await choose(t.persona, "fuji");
    await choose(t.persona, "ao");
    expect(effort()).toBe("high");
  });

  it("leaves a start that is made once more", async () => {
    const fake = await start();
    await press(t.go);
    fake.push(["spawn_result", { agent_id: "pc.new", ok: false, reason: "cwd_not_found" }]);
    await settle();
    await fireEvent.click(screen.getByRole("button", { name: t.again }));
    await settle();
    await kept({ ao: "high" });
    expect(effort()).toBe("");
    await press(t.go);
    expect(sent(fake, "spawn")[1]).not.toHaveProperty("effort");
  });

  it("does nothing if it is of an old connection behind a new one", async () => {
    const fake = await start();
    await reconnected(fake);
    await kept({ ao: "medium" }, 1);
    await kept({ ao: "high" }, 0);
    expect(effort()).toBe("medium");
  });

  it("does nothing to a dialog that was opened after it was asked", async () => {
    show();
    await open();
    await press(en.matters.cancel);
    await open();
    await fill();
    await kept({ ao: "high" }, 0);
    expect(effort()).toBe("");
    await kept({ ao: "medium" }, 1);
    expect(effort()).toBe("medium");
  });

  it("ends with the dialog when the role is lost", async () => {
    const fake = await start();
    fake.operator = false;
    await settle();
    await kept({ ao: "high" });
    await reconnected(fake);
    expect(dialogs()).toEqual([]);
    expect(sent(fake, "launch_defaults")).toHaveLength(1);
    expect(sent(fake, "spawn")).toEqual([]);
  });
});

describe("a press beside the dialog", () => {
  /** In jsdom every element lies at 0, 0 without a size, so any other point is beside it. */
  const beside = async () => {
    for (const type of ["pointerdown", "click"]) {
      const at = { bubbles: true, cancelable: true, clientX: 30, clientY: 30 };
      const event = new MouseEvent(type, at);
      Object.defineProperty(event, "isPrimary", { value: true });
      dialog().dispatchEvent(event);
    }
    await settle();
  };
  const values = () => [...dialog().querySelectorAll("select")].map(({ value }) => value);

  it("closes a fresh dialog that an answer arrived in", async () => {
    show();
    await open();
    const before = values();
    await kept({ ao: "high", fuji: "high" });
    expect(values()).toEqual(before);
    await beside();
    expect(dialogs()).toEqual([]);
  });

  it("leaves a dialog open in which something was chosen and a value applied", async () => {
    await start();
    await kept({ ao: "high" });
    expect(effort()).toBe("high");
    await beside();
    expect(dialogs()).toHaveLength(1);
  });
});

it("holds back no resumed Muse session by an effort that is out of sight", async () => {
  const fake = await start("muse", "m");
  await kept({ ao: "high" });
  expect(effort()).toBe("high");
  const pickPast = async () => {
    await radio(en.past.older);
    const report = { host_id: "pc", cwd: "/work/a", engine: "muse" };
    fake.push(["runner_sessions", { ...report, sessions: [{ session_id: "past" }] }]);
    await settle();
    await radio("past");
  };
  await pickPast();
  fake.push(hosts(host("pc", MODELS, ["low"])));
  await settle();
  expect(within(dialog()).queryByLabelText(t.effort)).toBeNull();
  expect(button(t.go).disabled).toBe(false);
  // A new session shows the value again, and it cannot be sent.
  await radio(en.past.newMode);
  expect(effort()).toBe("high");
  expect(button(t.go).disabled).toBe(true);
  await pickPast();
  await press(t.go);
  expect(sent(fake, "spawn")[0]).toMatchObject({ resume_session_id: "past" });
  expect(sent(fake, "spawn")[0]).not.toHaveProperty("effort");
});

it("keeps the effort of a copied agent when its persona changes", () => {
  const lists = state(events()).hosts!;
  const first = {
    ...firstDraft(lists, "r1", () => null),
    persona: "ao",
    ...engineValues(lists.hosts.get("pc")!.engines[0]),
    model: "opus",
    effort: "low",
  };
  const choice = new LaunchChoice(first, () => ({ hosts: lists, rooms: null }), true);
  choice.choose("persona", "fuji");
  expect(choice.draft.effort).toBe("low");
});
