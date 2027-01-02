import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import {
  axesOf,
  directories,
  engineValues,
  firstDraft,
  hostOf,
  leavesNothing,
  missing,
  optionsOf,
  permissionOf,
  requestOf,
  type Draft,
} from "../src/ui/launch";
import Root from "../src/ui/Root.svelte";
import { isChanged, learned, targetOf, type Target } from "../src/ui/target";
import { wire } from "./envelope";
import { FakeApp, state, type Events } from "./fake-app.svelte";
import { changeMedia } from "./setup";

const t = en.launch;
beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

const persona = (id: string, name: string) => ({ id, name, sprite_set: id });
const model = (value: string, ...efforts: string[]) => ({
  value,
  display_name: value.toUpperCase(),
  effort_levels: efforts,
});
const PC: Json = {
  host_id: "pc",
  personas: [persona("ao", "Ao"), persona("fuji", "Fuji")],
  cwd_allowlist: ["/work/a", "/work/b"],
  capabilities: ["claude-code", "codex", "grok", "muse", "mine", "other"],
  engines: [
    { id: "claude-code", models: [model("opus", "low", "high"), model("haiku")] },
    {
      id: "codex",
      models: [model("sol", "low", "high")],
      launch_permission_axes: { sandbox: true, approval: false },
    },
    { id: "grok", models: [], launch_permission_axes: { sandbox: false, approval: false } },
    { id: "mine", models: [model("m")], operations: { version: 1, spawn: true } },
    { id: "other", models: [], operations: { version: 2, spawn: true } },
  ],
};
const hosts = (list: Json[] = [PC], more: Json = {}): [string, unknown] => [
  "hosts",
  { hosts: Object.fromEntries(list.map((host) => [host.host_id as string, host])), ...more },
];
const agents = (rows: Record<string, Json> = {}): [string, unknown] => [
  "snapshot",
  {
    agents: { "pc.a": wire("pc.a"), "pc.off": wire("pc.off", { state: "disconnected" }), ...rows },
  },
];
const rooms = (memberships: Json = {}): [string, unknown] => [
  "rooms_snapshot",
  {
    rooms: [
      { id: "lobby", name: null },
      { id: "r1", name: "Team" },
      { id: "r2", name: "Other" },
    ],
    memberships: { "pc.a": "r1", "pc.off": "r1", "far.b": "r1", ...memberships },
  },
];
const EVENTS: Events = [
  agents({ "far.b": wire("far.b", { state: "disconnected" }) }),
  rooms(),
  hosts(),
];

const parsed = (...events: Events) => state(events).hosts!;
const pc = () => parsed(hosts()).hosts.get("pc")!;
const engine = (id: string) => pc().engines.find((one) => one.id === id)!;
const draft = (change: Partial<Draft> = {}): Draft => ({
  ...firstDraft(parsed(hosts()), "r1", () => null),
  persona: "ao",
  directory: "/work/a",
  ...engineValues(engine("claude-code")),
  ...change,
});

function open(hash = "#/desk/r1", events = EVENTS, operator = true) {
  const fake = new FakeApp(hash, events, {});
  fake.operator = operator;
  const app = Object.assign(fake, { logOut: vi.fn(), retry: vi.fn() });
  render(Root, { app: app.app });
  return app;
}
const button = (name: string | RegExp, root: HTMLElement = document.body) =>
  within(root).getByRole<HTMLButtonElement>("button", { name });
const dialog = () => screen.getAllByRole("dialog").at(-1)!;
const announced = (text: string) =>
  ["alert", "status"].flatMap((role) =>
    within(dialog())
      .queryAllByRole(role)
      .filter((node) => node.textContent === text),
  );
const reasonText = () => {
  const start = button(t.go, dialog());
  return document.getElementById(start.getAttribute("aria-describedby") ?? "")?.textContent;
};
const field = (label: string) => within(dialog()).getByLabelText<HTMLSelectElement>(label);
const choose = (label: string, value: string) =>
  fireEvent.change(field(label), { target: { value } });
const sent = (fake: FakeApp, event: string) =>
  fake.request.mock.calls.filter(([name]) => name === event).map(([, payload]) => payload);
const replies = (fake: FakeApp, outcomes: Record<string, Outcome>) =>
  fake.request.mockImplementation(async (event) => outcomes[event] ?? { kind: "done", reply: {} });
const started = (room: string | null = "r1", id = "pc.new"): Outcome => ({
  kind: "done",
  reply: { agent_id: id, ...(room === null ? {} : { room_id: room }) },
});
const settle = () => new Promise((resolve) => setTimeout(resolve));

async function fill(name = "claude-code") {
  await fireEvent.click(button(t.open));
  await choose(t.persona, "ao");
  await choose(t.directory, "/work/a");
  await choose(t.engine, name);
}
const go = async () => {
  await fireEvent.click(button(t.go, dialog()));
  await settle();
};

describe("the hosts", () => {
  it("offer what kaoiro brings, and others only if they say that they can be started", () => {
    expect(pc().engines.map(({ id }) => id)).toEqual([
      "claude-code",
      "codex",
      "grok",
      "muse",
      "mine",
    ]);
    expect(engine("codex")).toMatchObject({ sandbox: true, approval: false });
    expect(engine("muse")).toMatchObject({ sandbox: null, approval: null, models: [] });
    const twice = { ...PC, engines: [...(PC.engines as Json[]), (PC.engines as Json[])[3]!] };
    const lies = { id: "mine", models: [], launch_permission_axes: { sandbox: true } };
    const operations = { version: 1, spawn: true };
    const refuses = { id: "mine", models: [], operations: { version: 1, spawn: false } };
    const those = parsed(hosts([{ ...PC, engines: [refuses] }])).hosts.get("pc")!;
    expect(those.engines.map(({ id }) => id)).not.toContain("mine");
    expect(
      parsed(hosts([twice]))
        .hosts.get("pc")!
        .engines.map(({ id }) => id),
    ).not.toContain("mine");
    const own = parsed(hosts([{ ...PC, engines: [{ ...lies, operations }] }])).hosts.get("pc")!;
    expect(own.engines.find(({ id }) => id === "mine")).toMatchObject({ sandbox: null });
  });

  it("replace the list before, and drop what is malformed", () => {
    const lobby = state([hosts(), hosts([{ host_id: "x" }], { hosts_incomplete: true })]);
    expect([...lobby.hosts!.hosts.keys()]).toEqual(["x"]);
    expect(lobby.hosts!.incomplete).toBe(true);
    expect(state([["hosts", { hosts: { x: 1 } }]])).toMatchObject({ dropped: 1 });
    expect(state([["hosts", {}]])).toMatchObject({ dropped: 1, hosts: null });
  });
});

describe("a draft", () => {
  it("starts with what has no alternative and with the directory of the last time", () => {
    const first = (list: Json[], last: string | null = null, more = {}) =>
      firstDraft(parsed(hosts(list, more)), "r1", () => last);
    expect(first([PC])).toMatchObject({ host: "pc", persona: null, directory: null, engine: null });
    expect(first([PC], "/work/b").directory).toBe("/work/b");
    expect(first([PC], "/gone").directory).toBeNull();
    expect(first([PC, { ...PC, host_id: "x" }]).host).toBeNull();
    expect(first([PC], null, { hosts_incomplete: true }).host).toBeNull();
    const one = { ...PC, capabilities: ["codex"], cwd_allowlist: ["/one"] };
    expect(first([one])).toMatchObject({
      directory: "/one",
      engine: "codex",
      sandbox: "workspace-write",
      network: false,
    });
  });

  it("names what is gone and what is still to be chosen", () => {
    const check = (change: Partial<Draft>) => {
      const of = draft(change);
      return missing(of, optionsOf(of, parsed(hosts()), ["lobby", "r1"]));
    };
    expect(check({})).toEqual({ gone: [], open: [], network: false });
    expect(check({ persona: null, model: "opus", effort: "high" })).toEqual({
      gone: [],
      open: ["persona"],
      network: false,
    });
    expect(check({ model: "haiku", effort: "high" }).gone).toEqual(["effort"]);
    expect(check({ room: "r9" }).gone).toEqual(["room"]);
    expect(check({ engine: "codex", mode: null }).open).toEqual(["sandbox"]);
    expect(check({ mode: null }).open).toEqual(["mode"]);
  });

  it("becomes a request with everything that was shown and nothing else", () => {
    expect(requestOf(draft())).toEqual({
      host_id: "pc",
      persona: "ao",
      cwd: "/work/a",
      engine: "claude-code",
      permission_mode: "default",
      room_id: "r1",
    });
    const codex = {
      ...engineValues(engine("codex")),
      name: " Ao 2 ",
      prompt: " Go ",
      room: "lobby",
    };
    expect(requestOf(draft(codex))).toEqual({
      host_id: "pc",
      persona: "ao",
      cwd: "/work/a",
      engine: "codex",
      name: "Ao 2",
      sandbox: "workspace-write",
      network_access: false,
      initial_prompt: "Go",
    });
    const wide = requestOf(draft({ ...codex, sandbox: "read-only", network: true }));
    expect(wide).not.toHaveProperty("network_access");
    expect(requestOf(draft({ model: "opus", effort: "high" }))).toMatchObject({
      model: "opus",
      effort: "high",
    });
    expect(requestOf(draft({ ...engineValues(engine("muse")) }))).not.toHaveProperty("sandbox");
  });

  it("tells a choice, a fixed value and an unknown one apart", () => {
    expect(axesOf(engine("codex"))).toEqual({
      sandbox: { kind: "chosen" },
      approval: { kind: "fixed", value: "never" },
    });
    // Where the sandbox is fixed as well, the documented values do not apply.
    expect(axesOf({ ...engine("codex"), sandbox: false }).approval).toEqual({
      kind: "fixed",
      value: null,
    });
    expect(axesOf(engine("muse")).sandbox).toEqual({ kind: "unknown" });
    expect(axesOf({ ...engine("grok"), sandbox: true }).approval).toEqual({
      kind: "fixed",
      value: "on-request",
    });
  });
});

describe("small rules", () => {
  it("knows which refusals leave nothing on the server", () => {
    expect(["forbidden", "invalid value: sandbox", "unknown_host"].every(leavesNothing)).toBe(true);
    for (const reason of ["unknown_room", "policy_unknown", "room_change_unconfirmed", "new_one"]) {
      expect(leavesNothing(reason)).toBe(false);
    }
  });

  it("reads the host of an agent and its permission", () => {
    expect([hostOf("a.b.c"), hostOf("c")]).toEqual(["a.b", "c"]);
    const axes = { sandbox: "read-only", approval: "never" };
    const of = (ext: Json) =>
      permissionOf(state([agents({ x: wire("x", { ext }) })]).agents.get("x")!);
    expect(of({ permission_mode: "plan", permission: axes })).toEqual({ mode: "plan" });
    const plain = { ...axes, network: null, advisory: false };
    expect(of({ permission: axes, effective: { network_access: "no" } })).toEqual(plain);
    for (const network of [true, false]) {
      const effective = { network_access: network };
      expect(of({ permission: axes, effective })).toEqual({ ...plain, network });
    }
    const advisory = { ...axes, enforcement: "advisory" };
    expect(of({ permission: advisory })).toEqual({ ...plain, advisory: true });
    expect(of({ permission: { ...axes, enforcement: "mode" } })).toBeNull();
    expect([of({}), of({ permission: {}, effective: { network_access: true } })]).toEqual([
      null,
      null,
    ]);
  });
});

describe("the dialog", () => {
  it("explains the first missing choice and clears it when ready", async () => {
    const fake = open();
    expect(screen.queryByText(en.setupHint.off)).toBeNull();
    await fireEvent.click(button(t.open));
    const start = button(t.go, dialog());
    const reason = () => document.getElementById(start.getAttribute("aria-describedby")!);
    expect(reason()?.textContent).toBe(en.copy.missing(t.persona));
    await fireEvent.submit(dialog().querySelector("form")!);
    expect(sent(fake, "spawn")).toEqual([]);
    await choose(t.persona, "ao");
    expect(reason()?.textContent).toBe(en.copy.missing(t.directory));
    await choose(t.directory, "/work/a");
    expect(reason()?.textContent).toBe(en.copy.missing(t.engine));
    expect(start.disabled).toBe(true);
    await choose(t.engine, "claude-code");
    expect(start.disabled).toBe(false);
    expect(start.hasAttribute("aria-describedby")).toBe(false);
  });

  it("reports connection loss and an unchosen engine among two", async () => {
    const two = {
      ...PC,
      capabilities: ["claude-code", "codex"],
      engines: (PC.engines as Json[]).slice(0, 2),
    };
    const fake = open("#/desk/r1", [agents(), rooms(), hosts([two])]);
    await fireEvent.click(button(t.open));
    const start = button(t.go, dialog());
    const reason = () => document.getElementById(start.getAttribute("aria-describedby")!);
    fake.link = { ...fake.link, phase: "connecting" };
    await tick();
    expect(reason()?.textContent).toBe(i18n.reason("not_connected"));
    fake.link = { ...fake.link, phase: "live" };
    await tick();
    await choose(t.persona, "ao");
    await choose(t.directory, "/work/a");
    expect(reason()?.textContent).toBe(en.copy.missing(t.engine));
    expect(
      within(dialog())
        .getAllByRole("status")
        .filter((node) => node.textContent === en.copy.missing(t.engine)),
    ).toHaveLength(1);
  });

  it("reports no engine and puts an earlier missing field before a withdrawn model", async () => {
    const none = { ...PC, capabilities: [], engines: [] };
    const fake = open("#/desk/r1", [agents(), rooms(), hosts([none])]);
    await fireEvent.click(button(t.open));
    await choose(t.persona, "ao");
    await choose(t.directory, "/work/a");
    const start = button(t.go, dialog());
    const reason = () => document.getElementById(start.getAttribute("aria-describedby")!);
    expect(reason()?.textContent).toBe(t.noEngine);
    fake.push(hosts());
    await tick();
    await choose(t.engine, "claude-code");
    await choose(t.model, "opus");
    const less = {
      ...PC,
      personas: [persona("fuji", "Fuji")],
      engines: [{ id: "claude-code", models: [model("haiku")] }],
    };
    fake.push(hosts([less]));
    await tick();
    expect(reason()?.textContent).toBe(t.gone("ao"));
    await choose(t.persona, "fuji");
    expect(reason()?.textContent).toBe(t.unlisted("opus"));
  });

  it("reports the missing session before a withdrawn model", async () => {
    const fake = open();
    await fill();
    await choose(t.model, "opus");
    await fireEvent.click(within(dialog()).getByRole("radio", { name: en.past.older }));
    const less = { ...PC, engines: [{ id: "claude-code", models: [model("haiku")] }] };
    fake.push(hosts([less]));
    await tick();
    expect(reasonText()).toBe(en.copy.missing(en.past.list));
  });

  it("starts an agent at the desk where it was opened", async () => {
    const fake = open();
    replies(fake, { spawn: started() });
    await fireEvent.click(button(t.open));
    expect(button(t.go, dialog()).disabled).toBe(true);
    expect(within(dialog()).queryByLabelText(t.host)).toBeNull();
    await choose(t.persona, "ao");
    await choose(t.directory, "/work/a");
    expect(button(t.go, dialog()).disabled).toBe(true);
    await choose(t.engine, "claude-code");
    expect(field(t.mode).value).toBe("default");
    expect(field(t.room).value).toBe("r1");
    await choose(t.model, "opus");
    await choose(t.effort, "high");
    await go();
    expect(sent(fake, "spawn")).toEqual([
      {
        host_id: "pc",
        persona: "ao",
        cwd: "/work/a",
        engine: "claude-code",
        model: "opus",
        effort: "high",
        permission_mode: "default",
        room_id: "r1",
      },
    ]);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByText(t.notes.start("Ao"))).toBeTruthy();
    expect(screen.getByText(t.passedOn)).toBeTruthy();
    expect(directories.read("pc")).toBe("/work/a");
    fake.push(["envelope", wire("pc.new")]);
    await tick();
    expect(screen.queryByText(t.notes.start("Ao"))).toBeNull();
  });

  it("empties a choice that a new list takes away, and asks for it again", async () => {
    const fake = open();
    await fill();
    await choose(t.model, "opus");
    expect(button(t.go, dialog()).disabled).toBe(false);
    const less = { ...PC, personas: [persona("fuji", "Fuji")], cwd_allowlist: ["/work/b"] };
    fake.push(hosts([less]));
    await tick();
    expect(field(t.persona).value).toBe("");
    expect(announced(t.gone("/work/a"))).toHaveLength(1);
    expect(button(t.go, dialog()).disabled).toBe(true);
    // It does not come back by itself either.
    fake.push(hosts());
    await tick();
    expect(field(t.directory).value).toBe("");
    expect(button(t.go, dialog()).disabled).toBe(true);
    await choose(t.persona, "fuji");
    await choose(t.directory, "/work/b");
    expect(within(dialog()).queryByText(t.gone("/work/a"))).toBeNull();
    expect(button(t.go, dialog()).disabled).toBe(false);
  });

  it("keeps the choices while the lists do not tell whether they are gone", async () => {
    const [seats, desks, offers] = EVENTS;
    const cut = { hosts_incomplete: true };
    const another = { ...PC, host_id: "x" };
    const cutRooms = rooms();
    (cutRooms[1] as Json).snapshot_incomplete = true;
    (cutRooms[1] as Json).rooms = [{ id: "lobby", name: null }];
    // What arrives one after the other on a new connection, until all is known again.
    const orders: Events[] = [
      [desks!, offers!],
      [offers!, desks!],
      [hosts([another], cut), desks!, offers!],
      [desks!, hosts([], cut), offers!],
      [offers!, cutRooms, desks!],
    ];
    const fake = open();
    await fill("codex");
    await choose(t.model, "sol");
    await choose(t.effort, "high");
    await fireEvent.click(field(t.network));
    const names = [t.persona, t.directory, t.engine, t.model, t.effort, t.sandbox, t.room];
    const shown = () => names.map((label) => field(label).value);
    const all = ["ao", "/work/a", "codex", "sol", "high", "workspace-write", "r1"];
    for (const order of orders) {
      fake.reconnected([seats!]);
      await tick();
      for (const list of order) {
        expect(dialog().textContent).not.toContain("not offered any more");
        expect(button(t.go, dialog()).disabled).toBe(true);
        // Whatever is not known now stays in sight.
        expect(shown()).toEqual(all);
        expect(within(dialog()).getByLabelText<HTMLInputElement>(t.network).checked).toBe(true);
        fake.push(list);
        await tick();
      }
      expect(dialog().textContent).not.toContain("not offered any more");
      expect(shown()).toEqual(all);
      expect(button(t.go, dialog()).disabled).toBe(false);
    }
    fake.push(hosts([another], cut));
    await tick();
    expect(field(t.host).value).toBe("pc");
    expect(announced(t.hostUnsure)).toHaveLength(1);
    expect(reasonText()).toBe(t.hostUnsure);
    cleanup();
    // The mode of Claude Code and its warning as well, and what nobody could choose.
    const other = open();
    await fill();
    await choose(t.mode, "bypassPermissions");
    other.push(hosts([another], cut));
    await tick();
    expect(field(t.mode).value).toBe("bypassPermissions");
    expect(within(dialog()).getByText(t.warnOpen)).toBeTruthy();
    other.push(hosts());
    await tick();
    await choose(t.engine, "grok");
    other.push(hosts([another], cut));
    await tick();
    expect(within(dialog()).getAllByText(t.unknown)).toHaveLength(2);
    expect(within(dialog()).getByText(t.warnUnknown)).toBeTruthy();
  });

  it("shows a host that was chosen later, and what is left to the engine, all the same", async () => {
    const fake = open();
    await fireEvent.click(button(t.open));
    const two = hosts([PC, { ...PC, host_id: "x" }]);
    fake.push(two);
    await tick();
    await choose(t.host, "x");
    await choose(t.persona, "ao");
    await choose(t.directory, "/work/a");
    await choose(t.engine, "claude-code");
    await choose(t.model, "opus");
    await choose(t.model, "");
    fake.reconnected([EVENTS[0]!, EVENTS[1]!]);
    await tick();
    const now = [t.host, t.persona, t.model, t.effort, t.mode].map((label) => field(label).value);
    expect(now).toEqual(["x", "ao", "", "", "default"]);
    expect(field(t.model).selectedOptions[0]!.text).toBe(t.byDefault);
    fake.push(two);
    await tick();
    expect(button(t.go, dialog()).disabled).toBe(false);
  });

  it("empties them as soon as a list tells that they are gone", async () => {
    const [seats, desks] = EVENTS;
    const less = { ...PC, cwd_allowlist: ["/work/b"] };
    // A cut list that has the host tells about it; a full one without it as well.
    for (const [list, gone] of [
      [hosts([less], { hosts_incomplete: true }), "/work/a"],
      [hosts([{ ...PC, host_id: "x" }]), "pc"],
      [hosts([]), "pc"],
    ] as const) {
      const fake = open();
      await fill();
      fake.reconnected([seats!, desks!, list]);
      await tick();
      fake.push(hosts());
      await tick();
      expect(announced(t.gone(gone))).toHaveLength(1);
      expect(button(t.go, dialog()).disabled).toBe(true);
      cleanup();
    }
    const fake = open();
    await fill();
    const none = rooms();
    (none[1] as Json).rooms = [{ id: "lobby", name: null }];
    fake.push(none);
    await tick();
    expect(announced(t.gone("r1"))).toHaveLength(1);
  });

  it("does not choose a permission that can be chosen from now on", async () => {
    const fake = open();
    await fill("grok");
    expect(button(t.go, dialog()).disabled).toBe(false);
    const engines = [{ id: "grok", models: [], launch_permission_axes: { sandbox: true } }];
    fake.push(hosts([{ ...PC, engines }]));
    await tick();
    expect(field(t.sandbox).value).toBe("");
    expect(announced(t.changed)).toHaveLength(1);
    expect(button(t.go, dialog()).disabled).toBe(true);
    await choose(t.sandbox, "read-only");
    expect(button(t.go, dialog()).disabled).toBe(false);
  });

  it("asks to look again when a chosen permission can no longer be chosen", async () => {
    const both = { sandbox: true, approval: true };
    const mine = (axes?: Json) => {
      const row = { id: "codex", models: [], ...(axes && { launch_permission_axes: axes }) };
      return hosts([{ ...PC, engines: [row] }]);
    };
    for (const [axes, now] of [
      [{ sandbox: false, approval: false }, t.fixedUnknown],
      [undefined, t.unknown],
    ] as const) {
      const fake = open("#/desk/r1", [...EVENTS, mine(both)]);
      await fill("codex");
      await choose(t.sandbox, "read-only");
      fake.push(mine(axes));
      await tick();
      expect(announced(t.taken(t.sandboxes["read-only"]!))).toHaveLength(1);
      expect(within(dialog()).getAllByText(now)).toHaveLength(2);
      expect(button(t.go, dialog()).disabled).toBe(true);
      await fireEvent.submit(dialog().querySelector("form")!);
      expect(sent(fake, "spawn")).toEqual([]);
      const accept = () => within(dialog()).getAllByRole("button", { name: t.accept });
      await fireEvent.click(accept()[0]!);
      expect(button(t.go, dialog()).disabled).toBe(true);
      await fireEvent.click(accept()[0]!);
      await go();
      expect(sent(fake, "spawn")).toHaveLength(1);
      expect(sent(fake, "spawn")[0]).not.toHaveProperty("sandbox");
      cleanup();
    }
  });

  it("starts the network again with its first value when the sandbox changes", async () => {
    const fake = open();
    await fill("codex");
    await fireEvent.click(within(dialog()).getByLabelText(t.network));
    await choose(t.sandbox, "read-only");
    await choose(t.sandbox, "workspace-write");
    await go();
    expect(sent(fake, "spawn")[0]).toMatchObject({ network_access: false });
  });

  it("offers the only host if there was none when it opened", async () => {
    const fake = open("#/desk/r1", [...EVENTS, hosts([])]);
    await fireEvent.click(button(t.open));
    expect(within(dialog()).queryByLabelText(t.host)).toBeNull();
    fake.push(hosts());
    await tick();
    expect(field(t.host).value).toBe("");
    await choose(t.host, "pc");
    expect(field(t.host).value).toBe("pc");
    expect(field(t.persona)).toBeTruthy();
    cleanup();
    open();
    await fireEvent.click(button(t.open));
    expect(within(dialog()).queryByLabelText(t.host)).toBeNull();
  });

  it("asks with care while the choice has a warning, and only then", async () => {
    open();
    await fill();
    const careful = () => button(t.go, dialog()).classList.contains("careful");
    const level = (words: string) => within(dialog()).getByText(words).getAttribute("data-level");
    expect(careful()).toBe(false);
    await choose(t.mode, "bypassPermissions");
    expect([careful(), level(t.warnOpen)]).toEqual([true, "attention"]);
    await choose(t.engine, "grok");
    expect([careful(), level(t.warnUnknown)]).toEqual([true, "attention"]);
    await choose(t.engine, "codex");
    expect(careful()).toBe(false);
  });

  it("shows what a choice of the permission means", async () => {
    open();
    await fill();
    const shown = (text: string) => within(dialog()).queryAllByText(text).length > 0;
    expect([shown(t.warnOpen), shown(t.warnUnknown)]).toEqual([false, false]);
    await choose(t.mode, "bypassPermissions");
    expect(shown(t.warnOpen)).toBe(true);
    await choose(t.engine, "codex");
    expect([shown(t.warnOpen), shown(t.warnUnknown)]).toEqual([false, false]);
    expect(shown(t.fixed(t.approvals.never!))).toBe(true);
    expect(within(dialog()).getByLabelText(t.network)).toBeTruthy();
    await choose(t.sandbox, "danger-full-access");
    expect(shown(t.warnOpen)).toBe(true);
    expect(within(dialog()).queryByLabelText(t.network)).toBeNull();
    await choose(t.engine, "grok");
    expect([shown(t.warnUnknown), shown(t.unknown)]).toEqual([true, false]);
    expect(within(dialog()).getAllByText(t.fixedUnknown)).toHaveLength(2);
    await choose(t.engine, "muse");
    expect(shown(t.warnUnknown)).toBe(true);
    expect(within(dialog()).getAllByText(t.unknown)).toHaveLength(2);
  });

  it("stays after a refusal, and says when an entry may be left", async () => {
    const fake = open();
    await fill();
    replies(fake, { spawn: { kind: "refused", reason: "cwd_not_allowed" } });
    await go();
    const reason = en.reasons.cwd_not_allowed!;
    expect(within(dialog()).getByText(t.refused(reason))).toBeTruthy();
    expect(within(dialog()).queryByText(t.leftover)).toBeNull();
    expect(field(t.persona).value).toBe("ao");
    replies(fake, { spawn: { kind: "refused", reason: "policy_unknown" } });
    await go();
    expect(within(dialog()).getByText(t.leftover)).toBeTruthy();
    expect(screen.queryByText(t.notes.start("Ao"))).toBeNull();
  });

  it("says that the hosts are not known, missing or cut", async () => {
    const say = async (events: Events) => {
      open("#/desk/r1", [agents(), rooms(), ...events]);
      await fireEvent.click(button(t.open));
      const said = [t.hostsUnknown, t.noHosts, t.hostsCut].map((text) => announced(text).length);
      if (events.length === 0) expect(reasonText()).toBe(t.hostsUnknown);
      else if (events[0]?.[1] && !(events[0][1] as Json).hosts_incomplete)
        expect(reasonText()).toBe(t.noHosts);
      expect(button(t.go, dialog()).disabled).toBe(true);
      cleanup();
      return said;
    };
    expect(await say([])).toEqual([1, 0, 0]);
    expect(await say([hosts([])])).toEqual([0, 1, 0]);
    expect(await say([hosts([], { hosts_incomplete: true })])).toEqual([0, 0, 1]);
  });

  it("opens in the waiting room for the waiting room", async () => {
    const fake = open("#/");
    replies(fake, { spawn: started("lobby") });
    await fill();
    expect(field(t.room).value).toBe("lobby");
    await go();
    expect(sent(fake, "spawn")[0]).not.toHaveProperty("room_id");
    expect(screen.queryByText(t.placeUnknown)).toBeNull();
  });
});

describe("the note of a start", () => {
  it("offers the same choices again after a failure of the host", async () => {
    const fake = open();
    replies(fake, { spawn: started() });
    await fill();
    fireEvent.input(field(t.name), { target: { value: "Ao 2" } });
    await go();
    fake.push(["spawn_result", { agent_id: "pc.new", ok: false, reason: "cwd_not_found" }]);
    await tick();
    expect(screen.getByText(new RegExp(t.reports.cwd_not_found!))).toBeTruthy();
    expect(screen.getByText(t.entryStays)).toBeTruthy();
    await fireEvent.click(button(t.again));
    expect(field(t.name).value).toBe("Ao 2");
    expect(field(t.directory).value).toBe("/work/a");
    expect(button(t.go, dialog()).disabled).toBe(false);
  });

  it.each([
    ["a failure", false],
    ["a start", true],
  ])("no longer says that nothing is known beside a report of %s", async (_, ok) => {
    const fake = open();
    replies(fake, { spawn: started() });
    await fill();
    await go();
    expect(screen.getByText(t.passedOn)).toBeTruthy();
    fake.push(["spawn_result", { agent_id: "pc.new", ok, ...(ok ? {} : { reason: "error" }) }]);
    await tick();
    expect(screen.getByText(t.hostAsked)).toBeTruthy();
    expect(screen.queryByText(t.passedOn)).toBeNull();
  });

  it("says nothing about a reply that has not come beside an early report", async () => {
    const fake = open();
    let answer = (_: Outcome) => {};
    fake.request.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await fireEvent.click(button(t.restoreNamed("PC.OFF")));
    fake.push(["spawn_result", { agent_id: "pc.off", ok: false, reason: "error" }]);
    await tick();
    expect(screen.getByText(new RegExp(t.reports.error!))).toBeTruthy();
    expect(screen.getByText(t.sending)).toBeTruthy();
    expect(screen.queryByText(t.hostAsked)).toBeNull();
    answer({ kind: "done", reply: {} });
    await settle();
    expect(screen.getByText(t.hostAsked)).toBeTruthy();
    expect(screen.queryByText(t.passedOn)).toBeNull();
  });

  it("does not claim a request without an answer to have reached the host", async () => {
    const fake = open();
    replies(fake, { restore: { kind: "unconfirmed" } });
    await fireEvent.click(button(t.restoreNamed("PC.OFF")));
    await settle();
    fake.push(["spawn_result", { agent_id: "pc.off", ok: false, reason: "error" }]);
    await tick();
    expect(screen.getByText(new RegExp(t.reports.error!))).toBeTruthy();
    expect(screen.getByText(t.unconfirmed)).toBeTruthy();
    expect(screen.queryByText(t.hostAsked)).toBeNull();
  });

  it("offers no other start for a failure from before a new connection, but keeps it", async () => {
    const fake = open();
    replies(fake, { spawn: started() });
    await fill();
    await go();
    const report: [string, unknown] = [
      "spawn_result",
      { agent_id: "pc.new", ok: false, reason: "cwd_not_found" },
    ];
    const seen = () => [
      screen.queryByText(new RegExp(t.reports.cwd_not_found!)) !== null,
      screen.queryByRole("button", { name: t.again }) !== null,
      screen.queryByText(t.entryStays) !== null,
    ];
    fake.push(report);
    await tick();
    expect(seen()).toEqual([true, true, true]);
    fake.reconnected(EVENTS);
    await tick();
    expect(seen()).toEqual([true, false, false]);
    // It may have been deleted in between. Only the lists tell that its entry is there.
    fake.push(report);
    await tick();
    expect(seen()).toEqual([true, false, false]);
    const listed: [string, unknown] = [
      "directory",
      { entries: { "pc.new": { persona: persona("ao", "Ao") } } },
    ];
    fake.push(listed);
    await tick();
    expect(seen()).toEqual([true, true, true]);
    // Its entry is there, but the failure is from before.
    fake.reconnected([...EVENTS, listed]);
    await tick();
    expect(seen()).toEqual([true, false, false]);
  });

  it("counts a report and a state that came before the reply", async () => {
    const fake = open();
    let answer = (_: Outcome) => {};
    fake.request.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await fill();
    await fireEvent.click(button(t.go, dialog()));
    fake.push(["spawn_result", { agent_id: "pc.new", ok: false, reason: "error" }]);
    answer(started());
    await settle();
    expect(screen.getByText(new RegExp(t.reports.error!))).toBeTruthy();
    fake.push(["envelope", wire("pc.new")]);
    await tick();
    expect(screen.queryByText(t.notes.start("Ao"))).toBeNull();
  });

  it("says where the server put it, or that it did not say", async () => {
    const at = async (room: string | null, more: Events) => {
      const fake = open();
      replies(fake, { spawn: started(room) });
      await fill();
      await go();
      fake.push(...more);
      await tick();
      const text = document.body.textContent;
      cleanup();
      return text;
    };
    expect(await at("r2", [rooms({ "pc.new": "r2" })])).toContain(t.placed("Other"));
    expect(await at(null, [])).toContain(t.placeUnknown);
    const right = await at("r1", [rooms({ "pc.new": "r1" })]);
    expect(right).not.toContain(t.placeUnknown);
    expect(right).not.toContain(t.placed("Team"));
  });

  it("stays while the new agent is not where it was wanted, however early it connects", async () => {
    for (const [room, said] of [
      ["r2", t.placed("Other")],
      [null, t.placeUnknown],
    ] as const) {
      for (const early of [true, false]) {
        const fake = open();
        let answer = (_: Outcome) => {};
        fake.request.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
        await fill();
        await fireEvent.click(button(t.go, dialog()));
        const come: Events = [
          ...(room === null ? [] : [rooms({ "pc.new": room })]),
          ["envelope", wire("pc.new")],
        ];
        if (early) fake.push(...come);
        answer(started(room));
        await settle();
        if (!early) fake.push(...come);
        await tick();
        expect(screen.getByText(said)).toBeTruthy();
        expect(screen.getByText(t.arrived)).toBeTruthy();
        // A lost connection changes nothing about that, and it ends once the agent is there.
        fake.reconnected([...EVENTS, ...come]);
        await tick();
        expect(screen.getByText(t.arrived)).toBeTruthy();
        expect(screen.queryByText(t.lost)).toBeNull();
        fake.push(rooms({ "pc.new": "r1" }));
        await tick();
        expect(screen.queryByText(t.arrived)).toBeNull();
        cleanup();
      }
    }
  });

  it("says where the reply put it while the list does not have it", async () => {
    const fake = open();
    replies(fake, { spawn: started("r2") });
    await fill();
    fake.push(["envelope", wire("pc.new")]);
    await go();
    expect(screen.getByText(t.placedByReply("Other"))).toBeTruthy();
    expect(screen.queryByText(t.placeUnknown)).toBeNull();
  });

  it("does not say that nothing was heard of one that is connected elsewhere", async () => {
    const fake = open();
    replies(fake, { spawn: started("r2") });
    await fill();
    vi.useFakeTimers();
    await fireEvent.click(button(t.go, dialog()));
    await vi.advanceTimersByTimeAsync(0);
    fake.push(["envelope", wire("pc.new")]);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(screen.getByText(t.arrived)).toBeTruthy();
    expect(screen.queryByText(t.quiet)).toBeNull();
  });

  it("says after a minute that one that the host started is still not connected", async () => {
    const fake = open();
    replies(fake, { spawn: started() });
    await fill();
    vi.useFakeTimers();
    await fireEvent.click(button(t.go, dialog()));
    await vi.advanceTimersByTimeAsync(0);
    fake.push(["spawn_result", { agent_id: "pc.new", ok: true }]);
    await vi.advanceTimersByTimeAsync(61_000);
    expect(screen.getByText(t.quietStarted)).toBeTruthy();
    expect(screen.queryByText(t.quiet)).toBeNull();
    fake.push(["spawn_result", { agent_id: "pc.new", ok: false, reason: "error" }]);
    await tick();
    expect(screen.queryByText(t.quietStarted)).toBeNull();
  });

  it("counts an answer that names no agent as none", async () => {
    for (const reply of [{}, { agent_id: "" }, { agent_id: 1 }]) {
      const fake = open();
      replies(fake, { spawn: { kind: "done", reply } });
      await fill();
      await go();
      expect(fake.launches!.notes).toMatchObject([{ agentId: null, reply: "unconfirmed" }]);
      cleanup();
    }
  });

  it("matches a start without an answer to no agent", async () => {
    const fake = open();
    replies(fake, { spawn: { kind: "unconfirmed" } });
    await fill();
    await go();
    expect(screen.queryByRole("dialog")).toBeNull();
    fake.reconnected([agents({ "pc.x": wire("pc.x", { display_name: "Ao" }) }), rooms(), hosts()]);
    await tick();
    expect(screen.getByText(t.unconfirmedStart("Team"))).toBeTruthy();
    expect(sent(fake, "spawn")).toHaveLength(1);
    await fireEvent.click(button(en.roomActions.dismiss));
    expect(screen.queryByText(t.unconfirmedStart("Team"))).toBeNull();
  });

  it("says after a minute that nothing was heard, and that the connection was lost", async () => {
    const fake = open();
    replies(fake, { spawn: started() });
    await fill();
    vi.useFakeTimers();
    await fireEvent.click(button(t.go, dialog()));
    await vi.advanceTimersByTimeAsync(59_000);
    expect(screen.queryByText(t.quiet)).toBeNull();
    await vi.advanceTimersByTimeAsync(2_000);
    expect(screen.getByText(t.quiet)).toBeTruthy();
    expect(screen.queryByText(t.lost)).toBeNull();
    fake.reconnected([agents(), rooms(), hosts()]);
    await tick();
    expect(screen.getByText(t.lost)).toBeTruthy();
    fake.nextLogin();
    await tick();
    expect(screen.queryByText(t.notes.start("Ao"))).toBeNull();
  });
});

describe("ending an agent", () => {
  const panel = "#/desk/r1/agent/pc.a";
  it("asks first, sends once and ends when the agent is gone", async () => {
    const fake = open(panel);
    await fireEvent.click(button(en.settings.title));
    await fireEvent.click(button(t.stop));
    expect(within(dialog()).getByText(t.stopKeeps)).toBeTruthy();
    expect(sent(fake, "stop")).toEqual([]);
    await fireEvent.click(button(t.stop, dialog()));
    await settle();
    expect(sent(fake, "stop")).toEqual([{ host_id: "pc", agent_id: "pc.a" }]);
    expect(screen.getAllByText(t.notes.stop("PC.A")).length).toBeGreaterThan(0);
    fake.push(["envelope", wire("pc.a", { state: "disconnected" })]);
    await tick();
    expect(screen.queryByText(t.notes.stop("PC.A"))).toBeNull();
  });

  it("sends nothing if the agent changed while it asked", async () => {
    const fake = open(panel);
    await fireEvent.click(button(en.settings.title));
    await fireEvent.click(button(t.stop));
    fake.push(rooms({ "pc.a": "r2" }));
    await tick();
    expect(screen.queryByText(t.stopKeeps)).toBeNull();
    expect(screen.getByText(t.over)).toBeTruthy();
    expect(sent(fake, "stop")).toEqual([]);
  });

  it("sends nothing for a press before the page shows that the agent changed", async () => {
    const fake = open(panel);
    await fireEvent.click(button(en.settings.title));
    await fireEvent.click(button(t.stop));
    const confirm = button(t.stop, dialog());
    fake.push(rooms({ "pc.a": "r2" }));
    confirm.click();
    await settle();
    expect(sent(fake, "stop")).toEqual([]);
  });

  it("keeps the question while the lists do not tell, and sends nothing until they do", async () => {
    const [seats, desks, offers] = EVENTS;
    const cutHosts = hosts([], { hosts_incomplete: true });
    const none: [string, unknown] = ["rooms_snapshot", { rooms: [], memberships: {} }];
    const cutRooms: [string, unknown] = [
      none[0],
      { ...(none[1] as Json), snapshot_incomplete: true },
    ];
    const cutSeats: [string, unknown] = ["snapshot", { agents: {}, snapshot_incomplete: true }];
    const orders: Events[] = [
      [seats!, desks!, offers!],
      [seats!, offers!, desks!],
      [seats!, cutHosts, desks!, offers!],
      [seats!, offers!, cutRooms, desks!],
      [cutSeats, desks!, offers!, ["envelope", wire("pc.a")]],
    ];
    const fake = open(panel);
    await fireEvent.click(button(en.settings.title));
    await fireEvent.click(button(t.stop));
    const confirm = () => button(t.stop, dialog());
    for (const [first, ...order] of orders) {
      fake.reconnected([first!]);
      for (const list of order) {
        await tick();
        expect(screen.queryByText(t.over)).toBeNull();
        // The desk is not needed for it.
        const { agents, hosts } = fake.link.lobby!;
        const known = agents.has("pc.a") && hosts?.hosts.has("pc") === true;
        expect(confirm().disabled).toBe(!known);
        fake.push(list);
      }
      await tick();
      expect(confirm().disabled).toBe(false);
    }
    await fireEvent.click(confirm());
    expect(sent(fake, "stop")).toHaveLength(1);
  });

  it("keeps the question to say that it is over, also before the desks are known", async () => {
    const fake = open(panel);
    await fireEvent.click(button(en.settings.title));
    await fireEvent.click(button(t.stop));
    fake.reconnected([
      ["snapshot", { agents: { "pc.a": wire("pc.a", { state: "disconnected" }) } }],
    ]);
    await tick();
    expect(screen.getByText(t.over)).toBeTruthy();
  });

  it("counts what was not known when it was asked from when it is", async () => {
    const [seats, desks, offers] = EVENTS;
    const fake = open("#/desk/r1/agent/pc.a", [seats!, desks!, offers!]);
    fake.reconnected([seats!, offers!]);
    await tick();
    await fireEvent.click(button(en.settings.title));
    await fireEvent.click(button(t.stop));
    fake.push(desks!);
    await tick();
    expect(button(t.stop, dialog()).disabled).toBe(false);
    fake.push(rooms({ "pc.a": "r2" }));
    await tick();
    expect(screen.queryByText(t.stopKeeps)).toBeNull();
    expect(screen.getByText(t.over)).toBeTruthy();
  });

  it("closes the question as soon as a list tells of a change", async () => {
    const [seats, desks, offers] = EVENTS;
    const names: [string, unknown] = ["directory", { entries: {} }];
    const without: [string, unknown] = ["snapshot", { agents: {} }];
    const changes: Events[] = [
      [seats!, rooms({ "pc.a": "r2" })],
      [seats!, ["rooms_snapshot", { rooms: [], memberships: {} }]],
      [seats!, desks!, hosts([])],
      [agents({ "pc.a": wire("pc.a", { state: "disconnected" }) })],
      [without, names],
    ];
    for (const change of changes) {
      const fake = open(panel);
      await fireEvent.click(button(en.settings.title));
      await fireEvent.click(button(t.stop));
      fake.reconnected(change);
      await tick();
      fake.push(seats!, desks!, offers!);
      await tick();
      expect(screen.queryByText(t.stopKeeps)).toBeNull();
      expect(sent(fake, "stop")).toEqual([]);
      cleanup();
    }
  });

  it("is offered only while the agent and its host are connected", async () => {
    open("#/desk/r1/agent/pc.off");
    await fireEvent.click(button(en.settings.title));
    expect(screen.queryByRole("button", { name: t.stop })).toBeNull();
    cleanup();
    const fake = open(panel);
    await fireEvent.click(button(en.settings.title));
    expect(button(t.stop)).toBeTruthy();
    fake.push(hosts([]));
    await tick();
    expect(screen.queryByRole("button", { name: t.stop })).toBeNull();
  });

  it("allows no second request before the answer, nor after a lost one", async () => {
    const fake = open(panel);
    replies(fake, { stop: { kind: "unconfirmed" } });
    await fireEvent.click(button(en.settings.title));
    await fireEvent.click(button(t.stop));
    await fireEvent.click(button(t.stop, dialog()));
    await settle();
    expect(button(t.stop).disabled).toBe(true);
    await fireEvent.click(screen.getAllByRole("button", { name: en.roomActions.dismiss })[0]!);
    expect(button(t.stop).disabled).toBe(false);
  });
});

/** Every order is tried, which takes longer than most tests on a busy machine. */
const SLOW = { timeout: 60_000 };
describe("the order in which the reply, the report and the states arrive", SLOW, () => {
  const orders = <T>(all: readonly T[]): T[][] =>
    all.length < 2
      ? [[...all]]
      : all.flatMap((one, i) => orders(all.toSpliced(i, 1)).map((rest) => [one, ...rest]));
  const report = (agent: string): [string, unknown] => [
    "spawn_result",
    { agent_id: agent, ok: false, reason: "already_running" },
  ];
  /** The notes and their buttons after every order of these, each with the reply once. */
  async function after(ask: (fake: FakeApp) => Promise<void>, reply: Outcome, more: Events) {
    vi.useFakeTimers({ now: 0, toFake: ["Date"] });
    const seen = new Set<string>();
    for (const order of orders(["reply" as const, ...more])) {
      const fake = open();
      let answer = (_: Outcome) => {};
      fake.request.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
      await ask(fake);
      for (const event of order) {
        if (event === "reply") answer(reply);
        else fake.push(event);
        await settle();
      }
      // Other papers on the page have the same class.
      const texts = [...document.querySelectorAll(".note")].map((note) => note.textContent.trim());
      const ours = [t.notes.start("").trim(), t.notes.restore("").trim()];
      seen.add(texts.filter((text) => ours.some((head) => text.startsWith(head))).join("|"));
      cleanup();
    }
    expect(seen.size).toBe(1);
    return [...seen][0]!.replace(/\s+/g, " ");
  }
  const start = async () => {
    await fill();
    await fireEvent.click(button(t.go, dialog()));
  };
  const restore = () => fireEvent.click(button(t.restoreNamed("PC.OFF"))).then(() => {});
  const came: [string, unknown] = ["envelope", wire("pc.new")];

  it("does not matter for a new agent at another desk", async () => {
    const text = await after(start, started("r2"), [
      came,
      report("pc.new"),
      rooms({ "pc.new": "r2" }),
    ]);
    for (const part of [t.arrived, t.placed("Other"), t.reports.already_running!]) {
      expect(text).toContain(part);
    }
    // It is there, so the failure that was reported invites nobody to start another one.
    expect(text).not.toContain(t.again);
    expect(text).not.toContain(t.entryStays);
    expect(text).not.toContain(t.end);
  });

  it("does not matter for one that came, left and was put at the right desk", async () => {
    const left: [string, unknown] = ["envelope", wire("pc.new", { state: "disconnected" })];
    for (const last of [
      [left, rooms({ "pc.new": "r1" })],
      [rooms({ "pc.new": "r1" }), left],
    ]) {
      const fake = open();
      replies(fake, { spawn: started("r2") });
      await fill();
      await go();
      fake.push(rooms({ "pc.new": "r2" }), came);
      await tick();
      expect(screen.getByText(t.arrived)).toBeTruthy();
      for (const event of last) {
        fake.push(event);
        await tick();
      }
      expect(screen.queryByText(t.arrived)).toBeNull();
      cleanup();
    }
  });

  it("does not matter for a new agent at the right desk", async () => {
    expect(await after(start, started("r1"), [came, report("pc.new")])).toBe("");
  });

  it("does not matter for a restore that was refused", async () => {
    const refused = { kind: "refused", reason: "no_session" } as const;
    const text = await after(restore, refused, [report("pc.off")]);
    expect(text).toContain(t.notSent(en.reasons.no_session!));
    expect(text).toContain(t.reports.already_running!);
    expect(text).toContain(t.end);
  });

  it("does not matter for an agent that is deleted, which is the last word", async () => {
    const deleted = (agent: string): [string, unknown] => ["agent_deleted", { agent_id: agent }];
    const done = { kind: "done", reply: {} } as const;
    const refused = { kind: "refused", reason: "no_session" } as const;
    const note = (title: string, ...lines: string[]) =>
      [title, ...lines, en.roomActions.dismiss].join(" ");
    const gone = [report("pc.new"), deleted("pc.new")];
    expect(await after(start, started("r1"), gone)).toBe(note(t.notes.start("Ao"), t.deleted));
    expect(await after(start, started("r2"), gone)).toBe(note(t.notes.start("Ao"), t.deleted));
    const off = [report("pc.off"), deleted("pc.off")];
    const title = t.notes.restore("PC.OFF");
    expect(await after(restore, done, off)).toBe(note(title, t.deleted));
    const why = t.notSent(en.reasons.no_session!);
    expect(await after(restore, refused, off)).toBe(note(title, why, t.deleted));
  });

  it("does not take back a deletion for a state that comes late", async () => {
    for (const [ask, id] of [
      [start, "pc.new"],
      [restore, "pc.off"],
    ] as const) {
      const fake = open();
      replies(fake, { spawn: started("r1") });
      await ask();
      await settle();
      fake.push(["agent_deleted", { agent_id: id }], ["envelope", wire(id)]);
      await tick();
      expect(screen.getByText(t.deleted)).toBeTruthy();
      cleanup();
    }
  });

  it("offers nothing more for one that was deleted, whatever comes late", async () => {
    const names: [string, unknown] = [
      "directory",
      { entries: { "pc.a": { display_name: "A", persona: persona("ao", "Ao") } } },
    ];
    for (const state of ["idle", "disconnected"]) {
      for (const hash of ["#/desk/r1", "#/desk/r1/agent/pc.a"]) {
        const fake = open(hash);
        fake.push(["agent_deleted", { agent_id: "pc.a" }]);
        fake.push(["envelope", wire("pc.a", { state })], names);
        await tick();
        expect(screen.queryByRole("button", { name: t.stop })).toBeNull();
        expect(screen.queryByRole("button", { name: t.restoreNamed("PC.A") })).toBeNull();
        expect(screen.queryByRole("button", { name: t.restoreNamed("A") })).toBeNull();
        expect(screen.queryByRole("link", { name: /pc\.a/i })).toBeNull();
        cleanup();
      }
    }
  });

  it("ends the note of a stop when the agent is deleted, also with a cut list", async () => {
    for (const cut of [true, false]) {
      for (const early of [true, false]) {
        const events: Events = [
          ["snapshot", { agents: { "pc.a": wire("pc.a") }, snapshot_incomplete: cut }],
          rooms(),
          hosts(),
        ];
        const fake = open("#/desk/r1/agent/pc.a", events);
        let answer = (_: Outcome) => {};
        fake.request.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
        await fireEvent.click(button(en.settings.title));
        await fireEvent.click(button(t.stop));
        await fireEvent.click(button(t.stop, dialog()));
        expect(screen.getAllByText(t.notes.stop("PC.A")).length).toBeGreaterThan(0);
        const deletion: [string, unknown] = ["agent_deleted", { agent_id: "pc.a" }];
        if (early) fake.push(deletion);
        answer({ kind: "done", reply: {} });
        await settle();
        if (!early) fake.push(deletion);
        await tick();
        expect(screen.queryByText(t.notes.stop("PC.A"))).toBeNull();
        cleanup();
      }
    }
  });

  it("keeps the note of a stop that was refused when the agent is deleted", async () => {
    for (const early of [true, false]) {
      const fake = open("#/desk/r1/agent/pc.a");
      let answer = (_: Outcome) => {};
      fake.request.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
      await fireEvent.click(button(en.settings.title));
      await fireEvent.click(button(t.stop));
      await fireEvent.click(button(t.stop, dialog()));
      const deletion: [string, unknown] = ["agent_deleted", { agent_id: "pc.a" }];
      if (early) fake.push(deletion);
      answer({ kind: "refused", reason: "host_unavailable" });
      await settle();
      if (!early) fake.push(deletion);
      await tick();
      expect(screen.getAllByText(t.notes.stop("PC.A")).length).toBeGreaterThan(0);
      const why = t.notSent(i18n.reason("host_unavailable"));
      expect(screen.getAllByText(why).length).toBeGreaterThan(0);
      expect(screen.getAllByText(t.deleted).length).toBeGreaterThan(0);
      cleanup();
    }
  });

  it("keeps a deletion over a new connection, whatever that says", async () => {
    const back = wire("pc.off", { state: "idle" });
    for (const seats of [{}, { "pc.off": back }]) {
      const fake = open();
      replies(fake, { restore: { kind: "done", reply: {} } });
      await restore();
      await settle();
      fake.push(["agent_deleted", { agent_id: "pc.off" }]);
      fake.reconnected([["snapshot", { agents: seats }], rooms(), hosts(), report("pc.off")]);
      await tick();
      expect(screen.getByText(t.deleted)).toBeTruthy();
      expect(screen.queryByText(t.lost)).toBeNull();
      expect(screen.queryByText(new RegExp(t.reports.already_running!))).toBeNull();
      expect(screen.queryByRole("button", { name: t.end })).toBeNull();
      cleanup();
    }
  });

  it("keeps a refusal although the agent is there", async () => {
    const refused = { kind: "refused", reason: "not_disconnected" } as const;
    const back: [string, unknown] = ["envelope", wire("pc.off", { state: "idle" })];
    const text = await after(restore, refused, [back]);
    expect(text).toContain(t.notSent(en.reasons.not_disconnected!));
  });

  it("does not matter for a restore that was passed on", async () => {
    const done = { kind: "done", reply: {} } as const;
    expect(await after(restore, done, [report("pc.off")])).toContain(t.end);
    const back: [string, unknown] = ["envelope", wire("pc.off", { state: "idle" })];
    expect(await after(restore, done, [report("pc.off"), back])).toBe("");
  });

  it("leaves a refusal as it is when the connection is lost", async () => {
    const fake = open();
    replies(fake, { restore: { kind: "refused", reason: "no_session" } });
    await restore();
    await settle();
    fake.push(report("pc.off"));
    fake.reconnected(EVENTS);
    await tick();
    expect(screen.getByText(new RegExp(t.reports.already_running!))).toBeTruthy();
    expect(screen.queryByText(t.lost)).toBeNull();
    expect(screen.queryByRole("button", { name: t.end })).toBeNull();
  });
});

describe("restoring an agent", () => {
  const named = t.restoreNamed("PC.OFF");
  it("keeps focus below the conversation until an unconfirmed restore is dismissed", async () => {
    const fake = open("#/desk/r1/agent/pc.off");
    let release!: (outcome: Outcome) => void;
    fake.request.mockReturnValueOnce(new Promise((resolve) => (release = resolve)));
    const restore = button(t.restore);
    restore.focus();
    await fireEvent.click(restore);
    fake.push(hosts([]));
    await tick();
    expect(button(t.restore)).toBe(restore);
    release({ kind: "unconfirmed" });
    await settle();
    expect(button(t.restore)).toBe(restore);
    expect(document.activeElement).toBe(restore);
    expect(restore.disabled).toBe(false);
    expect(restore.getAttribute("aria-disabled")).toBe("true");
    fake.push(hosts());
    await tick();
    await fireEvent.click(restore);
    expect(sent(fake, "restore")).toEqual([{ agent_id: "pc.off" }]);
    fake.launches.dismiss(fake.launches.notes[0]!);
    await tick();
    expect(restore.getAttribute("aria-disabled")).toBe("false");
  });

  it("is offered on the desk and in the conversation while the host is there", async () => {
    const fake = open("#/desk/r1/agent/pc.off");
    expect(within(dialog()).getByText(t.restoreHint).hidden).toBe(false);
    expect(button(t.restoreNamed("FAR.B")).title).toBe(t.noHost);
    await fireEvent.click(button(t.restore));
    await settle();
    expect(sent(fake, "restore")).toEqual([{ agent_id: "pc.off" }]);
    fake.push(["envelope", wire("pc.off", { state: "idle" })]);
    await tick();
    expect(screen.queryByText(t.notes.restore("PC.OFF"))).toBeNull();
    fake.push(
      ["envelope", wire("pc.off", { state: "disconnected" })],
      hosts([], { hosts_incomplete: true }),
    );
    await tick();
    expect(button(t.restoreNamed("FAR.B")).title).toBe(t.hostUnknown);
  });

  it("keeps Restore focusable but inert without its host and still asks before Delete", async () => {
    const fake = open("#/desk/r1", [agents(), rooms()]);
    const restore = button(named);
    restore.focus();
    for (const [event, hint] of [
      [null, t.hostUnknown],
      [hosts(), t.restoreHint],
      [hosts([]), t.noHost],
      [hosts([], { hosts_incomplete: true }), t.hostUnknown],
    ] as const) {
      if (event) fake.push(event);
      await tick();
      expect(document.activeElement).toBe(restore);
      expect(restore.disabled).toBe(false);
      expect(restore.title).toBe(hint);
      const description = document.getElementById(restore.getAttribute("aria-describedby")!)!;
      expect(description.textContent).toBe(hint);
      expect(description.hidden).toBe(true);
      expect(restore.getAttribute("aria-disabled")).toBe(String(hint !== t.restoreHint));
      if (hint !== t.restoreHint) {
        await fireEvent.click(restore);
        await fireEvent.click(button(en.change.removeNamed("PC.OFF")));
        expect(dialog().textContent).toContain("pc.off");
        await fireEvent.click(button(en.matters.cancel, dialog()));
        await settle();
      }
    }
    fake.push(hosts([PC], { hosts_incomplete: true }));
    await tick();
    expect(sent(fake, "restore")).toEqual([]);
    expect(sent(fake, "delete_agent")).toEqual([]);
    fake.request.mockResolvedValue({ kind: "unconfirmed" });
    await fireEvent.click(restore);
    await settle();
    expect(restore.getAttribute("aria-disabled")).toBe("true");
    await fireEvent.click(restore);
    expect(sent(fake, "restore")).toEqual([{ agent_id: "pc.off" }]);
  });

  it("is not offered for an agent that a cut list may have left out", () => {
    const entries = { "pc.gone": { persona: persona("g", "G"), display_name: "Gone" } };
    const events = (cut: boolean): Events => [
      ["snapshot", { agents: { "pc.a": wire("pc.a") }, snapshot_incomplete: cut }],
      rooms({ "pc.gone": "r1" }),
      ["directory", { entries }],
      hosts(),
    ];
    open("#/desk/r1", events(true));
    expect(screen.queryByRole("button", { name: t.restoreNamed("Gone") })).toBeNull();
    cleanup();
    open("#/desk/r1", events(false));
    expect(button(t.restoreNamed("Gone"))).toBeTruthy();
  });

  it("offers to end the process only if the host says that there is one", async () => {
    const fake = open();
    const report = (reason: string): [string, unknown] => [
      "spawn_result",
      { agent_id: "pc.off", ok: false, reason },
    ];
    // Told before the request, so it says nothing about it.
    fake.push(report("already_running"));
    await fireEvent.click(button(named));
    await settle();
    expect(screen.queryByRole("button", { name: t.end })).toBeNull();
    fake.push(report("session_not_found"));
    await tick();
    expect(screen.queryByRole("button", { name: t.end })).toBeNull();
    fake.push(report("already_running"));
    await tick();
    await fireEvent.click(button(t.end));
    expect(within(dialog()).getByText(t.endNote)).toBeTruthy();
    await fireEvent.click(button(t.end, dialog()));
    await settle();
    expect(sent(fake, "stop")).toEqual([{ host_id: "pc", agent_id: "pc.off" }]);
    expect(screen.queryByText(t.notes.restore("PC.OFF"))).toBeNull();
    // Still not connected says nothing, neither now nor on a later connection.
    fake.push(["envelope", wire("pc.off", { state: "disconnected" })]);
    fake.reconnected(EVENTS);
    await tick();
    expect(screen.getByText(t.endPassedOn)).toBeTruthy();
    expect(button(named).disabled).toBe(false);
    fake.push(["envelope", wire("pc.off", { state: "idle" })]);
    await tick();
    expect(screen.queryByText(t.endPassedOn)).toBeNull();
  });

  /** Restoring said that there is a process, and the question about ending it is open. */
  async function asked() {
    const fake = open();
    await fireEvent.click(button(named));
    await settle();
    fake.push(["spawn_result", { agent_id: "pc.off", ok: false, reason: "already_running" }]);
    await tick();
    await fireEvent.click(button(t.end));
    return fake;
  }

  it("ends nothing for an agent that was deleted while it asked", async () => {
    const fake = await asked();
    fake.push(["agent_deleted", { agent_id: "pc.off" }]);
    await tick();
    expect(screen.queryByText(t.endNote)).toBeNull();
    expect(screen.getByText(t.deleted)).toBeTruthy();
    expect(screen.getByText(t.notes.restore("PC.OFF"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.end })).toBeNull();
    expect(sent(fake, "stop")).toEqual([]);
  });

  it("offers nothing for a report of an earlier connection, but keeps it", async () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 0, 1, 10), toFake: ["Date"] });
    const fake = await asked();
    const told = (hour: number) =>
      t.reported(i18n.time(Date.UTC(2026, 0, 1, hour)), t.reports.already_running!);
    vi.setSystemTime(Date.UTC(2026, 0, 1, 12));
    fake.reconnected(EVENTS);
    await tick();
    expect(screen.getByText(told(10))).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.end })).toBeNull();
    fake.push(["spawn_result", { agent_id: "pc.off", ok: false, reason: "already_running" }]);
    await tick();
    expect(screen.getByText(told(12))).toBeTruthy();
    expect(button(t.end)).toBeTruthy();
    fake.reconnected(EVENTS);
    await tick();
    expect(screen.queryByRole("button", { name: t.end })).toBeNull();
  });

  it("offers to end nothing before the lists tell that the agent is there", async () => {
    const fake = open();
    await fireEvent.click(button(named));
    await settle();
    fake.reconnected([
      ["snapshot", { agents: {} }],
      rooms(),
      hosts(),
      ["spawn_result", { agent_id: "pc.off", ok: false, reason: "already_running" }],
    ]);
    await tick();
    expect(screen.queryByRole("button", { name: t.end })).toBeNull();
    fake.push(["directory", { entries: { "pc.off": { persona: persona("ao", "Ao") } } }]);
    await tick();
    expect(button(t.end)).toBeTruthy();
  });

  it("keeps a report that came before the reply, also if that never comes", async () => {
    const fake = open();
    let answer = (_: Outcome) => {};
    fake.request.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await fireEvent.click(button(named));
    fake.push(["envelope", wire("pc.off", { state: "disconnected" })]);
    fake.push(["spawn_result", { agent_id: "pc.off", ok: false, reason: "already_running" }]);
    await tick();
    const told = () => screen.queryByText(new RegExp(t.reports.already_running!)) !== null;
    expect(told()).toBe(true);
    expect(screen.getByText(t.sending)).toBeTruthy();
    expect(button(t.end).disabled).toBe(true);
    fake.link = { ...fake.link, phase: "connecting", lobby: null };
    answer({ kind: "unconfirmed" });
    await settle();
    fake.reconnected(EVENTS);
    await tick();
    expect(told()).toBe(true);
    expect(screen.getByText(t.unconfirmed)).toBeTruthy();
    expect(screen.queryByRole("button", { name: t.end })).toBeNull();
  });

  it("does not end before the reply, even if the agent is there already", async () => {
    const fake = open();
    let answer = (_: Outcome) => {};
    fake.request.mockImplementation(() => new Promise((resolve) => (answer = resolve)));
    await fireEvent.click(button(named));
    fake.push(["envelope", wire("pc.off", { state: "idle" })]);
    await tick();
    expect(screen.getByText(t.sending)).toBeTruthy();
    answer({ kind: "done", reply: {} });
    await settle();
    expect(screen.queryByText(t.notes.restore("PC.OFF"))).toBeNull();
  });

  it("says why it was refused", async () => {
    const fake = open();
    replies(fake, { restore: { kind: "refused", reason: "no_session" } });
    await fireEvent.click(button(named));
    await settle();
    expect(screen.getByText(t.notSent(en.reasons.no_session!))).toBeTruthy();
    expect(button(named).disabled).toBe(false);
  });
});

describe("a viewer", () => {
  it("sees none of it", () => {
    const events: Events = [
      ...EVENTS,
      rooms({ "pc.gone": "r1" }),
      ["directory", { entries: { "pc.gone": { persona: persona("g", "G") } } }],
    ];
    for (const hash of ["#/", "#/desk/r1", "#/desk/r1/agent/pc.off", "#/desk/r1/agent/pc.a"]) {
      open(hash, events, false);
      expect(screen.queryAllByRole("link", { name: "G" })).toHaveLength(hash === "#/" ? 0 : 1);
      for (const name of [t.open, t.stop, t.restore, /^Restore/]) {
        expect(screen.queryByRole("button", { name })).toBeNull();
      }
      expect(document.body.textContent).not.toContain(t.noHost);
      expect(document.body.textContent).not.toContain(t.reportsNone);
      cleanup();
    }
  });
});

it("shows no notes while the person is not an operator", async () => {
  const fake = open();
  await fireEvent.click(button(t.restoreNamed("PC.OFF")));
  await settle();
  expect(screen.getByText(t.notes.restore("PC.OFF"))).toBeTruthy();
  fake.operator = false;
  await tick();
  expect(screen.queryByText(t.notes.restore("PC.OFF"))).toBeNull();
});

describe("the facts of an agent", () => {
  it("shows a pending requested setting only until an observed report arrives", async () => {
    const fake = open("#/desk/r1/agent/pc.a");
    const requested = { sandbox: "workspace-write", network_access: false, approval: "never" };
    const pending = { requested, status: "pending" };
    const setting = en.permission.setting(
      `${t.sandboxes["workspace-write"]} · ${t.networkOff} · ${t.approvals.never}`,
      en.permission.states.pending!,
    );
    const push = async (ext: Json, state = "idle") => {
      fake.push(["envelope", wire("pc.a", { state, ext })]);
      await tick();
    };
    await push({ permission_control: pending });
    expect(screen.getByText(setting)).toBeTruthy();
    expect(screen.queryByText(t.reportsNone)).toBeNull();

    // A saved observation is not a current report.
    await push({
      permission_control: {
        ...pending,
        effective: { permission: { sandbox: 1 } },
        last_effective: { permission: { sandbox: "read-only" } },
      },
    });
    expect(screen.getByText(setting)).toBeTruthy();

    const observed = { sandbox: "read-only", approval: "never" };
    const line = `${t.permission}: ${t.sandboxes["read-only"]} · ${t.networkOff} · ${t.approvals.never}`;
    for (const ext of [
      {
        permission: { sandbox: "danger-full-access" },
        permission_control: {
          ...pending,
          effective: { permission: observed, network_access: false },
        },
      },
      { permission_control: pending, permission: observed, effective: { network_access: false } },
    ]) {
      await push(ext);
      expect(screen.getByText(line)).toBeTruthy();
      expect(screen.queryByText(setting)).toBeNull();
    }

    await push({
      permission_control: {
        ...pending,
        effective: { permission: { ...observed, enforcement: "mode" } },
      },
    });
    expect(screen.getByText(setting)).toBeTruthy();

    await push({ permission_control: pending }, "disconnected");
    expect(screen.queryByText(setting)).toBeNull();
  });

  it("omits empty or invalid requests and settings that are not pending", async () => {
    const fake = open("#/desk/r1/agent/pc.a");
    for (const control of [
      { status: "failed", requested: { sandbox: "read-only" } },
      { status: "unknown", requested: { sandbox: "read-only" } },
      { status: "applying", requested: { sandbox: "read-only" } },
      { status: "pending", requested: {} },
      { status: "pending", requested: "invalid" },
      {
        status: "pending",
        requested: { sandbox: 1, approval: false },
        constraints: { enforcement: "advisory" },
      },
    ]) {
      fake.push(["envelope", wire("pc.a", { ext: { permission_control: control } })]);
      await tick();
      expect(screen.getByText(t.reportsNone)).toBeTruthy();
      expect(document.body.textContent).not.toContain("Setting last reported:");
    }
    fake.push([
      "envelope",
      wire("pc.a", {
        ext: { permission_control: { status: "pending", requested: { approval: "never" } } },
      }),
    ]);
    await tick();
    expect(
      screen.getByText(en.permission.setting(t.approvals.never!, en.permission.states.pending!)),
    ).toBeTruthy();
    fake.push([
      "envelope",
      wire("pc.a", {
        ext: {
          permission_control: {
            status: "pending",
            requested: { sandbox: "workspace-write", network_access: false },
          },
        },
      }),
    ]);
    await tick();
    expect(
      screen.getByText(
        en.permission.setting(
          `${t.sandboxes["workspace-write"]} · ${t.networkOff}`,
          en.permission.states.pending!,
        ),
      ),
    ).toBeTruthy();
  });

  it("does not show the pending setting to a viewer", () => {
    const pending = { status: "pending", requested: { sandbox: "read-only" } };
    open(
      "#/desk/r1/agent/pc.a",
      [
        agents({
          "pc.a": wire("pc.a", {
            ext: { permission_control: pending },
          }),
        }),
        rooms(),
        hosts(),
      ],
      false,
    );
    expect(document.body.textContent).not.toContain("Setting last reported:");
    expect(screen.queryByText(t.reportsNone)).toBeNull();
  });

  it("shows the pending setting once in narrow Settings", async () => {
    changeMedia("max-width: 640px");
    try {
      const pending = {
        status: "pending",
        requested: { sandbox: "workspace-write", network_access: false, approval: "never" },
      };
      open("#/desk/r1/agent/pc.a", [
        agents({ "pc.a": wire("pc.a", { ext: { permission_control: pending } }) }),
        rooms(),
        hosts(),
      ]);
      await fireEvent.click(button(en.settings.title));
      const setting = en.permission.setting(
        `${t.sandboxes["workspace-write"]} · ${t.networkOff} · ${t.approvals.never}`,
        en.permission.states.pending!,
      );
      expect(screen.getAllByText(setting)).toHaveLength(1);
      expect(screen.queryByText(t.reportsNone)).toBeNull();
    } finally {
      changeMedia();
    }
  });

  it("tell the permission that it reports while it is connected", async () => {
    const fake = open("#/desk/r1/agent/pc.a");
    expect(screen.getByText(t.reportsNone)).toBeTruthy();
    fake.push(["envelope", wire("pc.a", { ext: { permission_mode: "plan" } })]);
    await tick();
    expect(screen.getByText(`${t.permission}: ${t.modes.plan}`)).toBeTruthy();
    fake.push([
      "envelope",
      wire("pc.a", { state: "disconnected", ext: { permission_mode: "plan" } }),
    ]);
    await tick();
    expect(screen.queryByText(`${t.permission}: ${t.modes.plan}`)).toBeNull();
  });

  it("tell the network, and a sandbox that nothing enforces", async () => {
    const fake = open("#/desk/r1/agent/pc.a");
    const sandbox = "workspace-write";
    const line = async (enforcement: string, effective?: Json) => {
      const ext = { permission: { sandbox, approval: "never", enforcement }, effective };
      fake.push(["envelope", wire("pc.a", { ext })]);
      await tick();
      return screen.getByText(new RegExp(`^${t.permission}: `)).textContent;
    };
    const parts = (...more: string[]) =>
      `${t.permission}: ${[t.sandboxes[sandbox], ...more].join(" · ")}`;
    const never = t.approvals.never!;
    expect(await line("os", { network_access: true })).toBe(parts(t.networkOn, never));
    expect(await line("os", { network_access: false })).toBe(parts(t.networkOff, never));
    expect(await line("advisory")).toBe(parts(t.networkUnknown, never, t.advisory));
  });
});

describe("what the lists tell about an agent", () => {
  const seat = agents({});
  const names = (entries: Json = {}, more: Json = {}): [string, unknown] => [
    "directory",
    { entries, ...more },
  ];
  const told = (...events: Events) => targetOf(state(events), "pc.z");
  const entry = { "pc.z": { display_name: "Z", persona: persona("ao", "Ao") } };

  it("is yes, no or not known, for each of them", () => {
    const cut = { snapshot_incomplete: true };
    const none = { exists: null, isConnected: false, host: null, room: null, name: null };
    expect(told(seat)).toEqual(none);
    expect(told(["snapshot", { agents: {}, ...cut }])).toEqual({ ...none, isConnected: null });
    expect(told(seat, names()).exists).toBe(false);
    expect(told(seat, names({}, { directory_incomplete: true })).exists).toBeNull();
    expect(told(["snapshot", { agents: {}, ...cut }], names()).exists).toBeNull();
    expect(told(seat, names(entry, { directory_incomplete: true })).exists).toBe(true);
    expect(told(seat, ["agent_deleted", { agent_id: "pc.z" }]).exists).toBe(false);
    expect(told(agents({ "pc.z": wire("pc.z") }))).toMatchObject({
      exists: true,
      isConnected: true,
    });
    expect(told(hosts()).host).toBe(true);
    expect(told(hosts([])).host).toBe(false);
    expect(told(hosts([], { hosts_incomplete: true })).host).toBeNull();
    expect(told(hosts([PC], { hosts_incomplete: true })).host).toBe(true);
    const of = (memberships: Json, more: Json = {}): [string, unknown] => [
      "rooms_snapshot",
      { rooms: [], memberships, ...more },
    ];
    expect(told(of({ "pc.z": "r1" }, cut)).room).toBe("r1");
    expect(told(of({}, cut)).room).toBeNull();
    // Without a place an agent is in the waiting room.
    expect(told(of({})).room).toBe("lobby");
    // The name is the one that was given, which only the directory has for sure.
    expect(told(agents({ "pc.z": wire("pc.z") })).name).toBeNull();
    expect(told(names(entry)).name).toBe("Z");
  });

  it("is a change only between two known facts", () => {
    const facts = { exists: true, isConnected: true, host: true, room: "r1", name: "Z" };
    const others = { exists: false, isConnected: false, host: false, room: "r2", name: "Y" };
    expect(isChanged(facts, facts)).toBe(false);
    const all = ["exists", "isConnected", "host", "room", "name"] as const;
    for (const name of all) {
      const unknown: Target = { ...facts, [name]: null };
      const other: Target = { ...facts, [name]: others[name] };
      expect(isChanged(facts, unknown, all)).toBe(false);
      expect(isChanged(unknown, facts, all)).toBe(false);
      expect(isChanged(facts, other, all)).toBe(true);
      // Ending an agent does not depend on its name.
      expect(isChanged(facts, other)).toBe(name !== "name");
      expect(isChanged(facts, other, [])).toBe(false);
      // What was not known at first counts from when it is.
      expect(isChanged(learned(unknown, facts), other, all)).toBe(true);
      expect(learned(facts, other)).toEqual(facts);
    }
  });
});

describe("nobody at a desk", () => {
  const { nobody, nobodyYet, nobodyKnown } = en.desks;
  const words = [nobody, nobodyYet, nobodyKnown];
  const said = () => words.filter((word) => screen.queryAllByText(word).length > 0);
  const none: [string, unknown] = ["snapshot", { agents: {} }];
  const at = (memberships: Json, more: Json = {}): [string, unknown] => [
    "rooms_snapshot",
    {
      rooms: [
        { id: "lobby", name: null },
        { id: "r1", name: "Team" },
      ],
      memberships,
      ...more,
    },
  ];
  const names = (...ids: string[]): [string, unknown] => [
    "directory",
    {
      entries: Object.fromEntries(
        ids.map((id) => [id, { display_name: id, persona: persona("ao", "Ao") }]),
      ),
    },
  ];

  it.each(["#/desk/r1", "#/"])(
    "is said only if the list of the desks knows it, at %s",
    async (hash) => {
      // Somebody in the waiting room, so that only the desk decides.
      const fake = open(hash, [none, at({ far: "r1", x: "lobby" })]);
      expect(said()).toEqual([nobodyYet]);
      fake.push(names("far", "x"));
      await tick();
      expect(said()).toEqual([]);
      fake.push(["agent_deleted", { agent_id: "far" }]);
      await tick();
      expect(said()).toEqual([nobody]);
      fake.push(at({ x: "lobby" }, { snapshot_incomplete: true }));
      await tick();
      expect(said()).toEqual([nobodyKnown]);
    },
  );

  it("is said of the waiting room in the same way", async () => {
    const fake = open("#/", [none, at({ far: "r1", x: "lobby" }), names("far")]);
    expect(said()).toEqual([nobodyYet]);
    fake.push(names("far", "x"));
    await tick();
    expect(said()).toEqual([]);
    fake.push(["agent_deleted", { agent_id: "x" }], at({ far: "r1" }));
    await tick();
    expect(said()).toEqual([nobody]);
  });
});

describe("an agent started while the page is open", () => {
  const directory = (...ids: string[]): [string, unknown] => [
    "directory",
    {
      entries: Object.fromEntries(
        ids.map((id) => [id, { display_name: id, persona: persona("ao", "Ao") }]),
      ),
    },
  ];
  const arrives: [string, unknown] = ["envelope", wire("pc.new")];
  const known = ["pc.a", "pc.off", "far.b"];

  it.each([
    ["in the waiting room, without a new list", [], en.desks.waitingRoom],
    ["at a desk, of which the server sends a list first", [rooms({ "pc.new": "r2" })], "Other"],
  ] as const)("is %s", async (_, list, desk) => {
    const fake = open("#/", [...EVENTS, directory(...known)]);
    fake.push(...list, directory(...known, "pc.new"), arrives);
    await tick();
    expect(screen.queryByText(en.rooms.unknownRoom)).toBeNull();
    cleanup();
    fake.router = new FakeApp("#/agent/pc.new", [], {}).router;
    render(Root, { app: fake.app });
    await fireEvent.click(button(en.settings.title));
    const settings = within(dialog());
    expect(settings.getByText(en.settings.inRoom(desk))).toBeTruthy();
    const offered = [...field(en.settings.moveTo).options].map(({ text }) => text);
    expect(offered).not.toContain(desk);
    expect(offered).toHaveLength(3);
  });

  it("waits with the name of the waiting room, if that has one", async () => {
    const [name, body] = rooms();
    const [, ...others] = (body as { rooms: Json[] }).rooms;
    const hall = { ...(body as Json), rooms: [{ id: "lobby", name: "Hall" }, ...others] };
    const fake = open("#/", [agents(), [name, hall], hosts(), directory(...known, "pc.new")]);
    const pending_permission = { request_id: "p", tool_name: "Bash", input: {}, ts: "2027-01-01" };
    fake.push([
      "envelope",
      wire("pc.new", { state: "waiting_permission", ext: { pending_permission } }),
    ]);
    await tick();
    const waits = document.querySelector<HTMLElement>("div.waits")!;
    expect(within(waits).getByText(/Hall/)).toBeTruthy();
  });

  it("stays at an unknown desk for a viewer, who gets no directory", async () => {
    const fake = open("#/", EVENTS, false);
    expect(screen.queryByText(en.rooms.unknownRoom)).toBeNull();
    fake.push(arrives);
    await tick();
    expect(screen.getByText(en.rooms.unknownRoom)).toBeTruthy();
  });
});
