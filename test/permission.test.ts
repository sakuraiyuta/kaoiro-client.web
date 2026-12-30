import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { flushSync, tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import {
  abilitiesOf,
  NOTHING,
  reportOf,
  requestFor,
  shownFields,
  type Wanted,
} from "../src/ui/permission";
import Root from "../src/ui/Root.svelte";
import { wire } from "./envelope";
import { FakeApp, state, type Events } from "./fake-app.svelte";

const t = en.permission;
const l = en.launch;
beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

const AXES = { supports_permission_switch: true };
const MODE = { supports_permission_mode_switch: true };
const row = (ext: Json, more: Json = {}): Events[number] => [
  "envelope",
  wire("pc.a", { ext, ...more }),
];
const agentOf = (ext: Json) =>
  state([["snapshot", { agents: { "pc.a": wire("pc.a", { ext }) } }]]).agents.get("pc.a")!;
const able = (capabilities: unknown, more: Json = {}) =>
  abilitiesOf(agentOf({ session_capabilities: capabilities, ...more }));
const limited = (axes: unknown, more: Json = {}) =>
  able({ ...AXES, permission_switch_axes: axes }, more);
/** The values of a field; one that cannot be chosen has a mark in front. */
const offered = (abilities: ReturnType<typeof abilitiesOf>, field: keyof Wanted) =>
  abilities?.fields[field]?.map(({ value, no }) =>
    no === null ? value : `${no === "limit" ? "-" : "!"}${value}`,
  );
const ALL_SANDBOXES = ["read-only", "workspace-write", "danger-full-access"];

describe("what an agent says that can be changed", () => {
  it("is not known without its abilities, and nothing without the right ones", () => {
    expect([abilitiesOf(agentOf({})), able(null), able("x")]).toEqual([null, null, null]);
    for (const one of [{}, { supports_permission_switch: "true" }]) {
      expect(able(one)?.fields).toEqual({});
    }
  });

  it("is a mode only if nothing names another enforcement", () => {
    const isMode = (more: Json) => able({ ...MODE, ...AXES }, more)!.isMode;
    expect(isMode({})).toBe(true);
    expect(isMode({ permission: { enforcement: "mode" } })).toBe(true);
    expect(isMode({ permission: { sandbox: "read-only" } })).toBe(true);
    expect(isMode({ permission: { enforcement: "os" } })).toBe(false);
    expect(isMode({ permission_control: { constraints: { enforcement: "os" } } })).toBe(false);
    expect(offered(able(MODE), "mode")).toHaveLength(6);
    expect(able({ supports_permission_mode_switch: 1 })?.fields).toEqual({});
  });

  it("is the sandbox and the network without limits, and no approval", () => {
    const abilities = able(AXES);
    expect(offered(abilities, "sandbox")).toEqual(ALL_SANDBOXES);
    expect(offered(abilities, "network")).toEqual(["on", "off"]);
    expect(offered(abilities, "approval")).toBeUndefined();
  });

  it("is each axis with a well-formed limit", () => {
    expect(offered(limited({ sandbox: { max: "read-only" } }), "sandbox")).toEqual([
      "read-only",
      "-workspace-write",
      "-danger-full-access",
    ]);
    expect(offered(limited({ network_access: { max: false } }), "network")).toEqual(["-on", "off"]);
    expect(offered(limited({ approval: { max: "on-request" } }), "approval")).toEqual([
      "untrusted",
      "on-request",
      "-local",
      "-never",
    ]);
    const values = ["untrusted", "never"];
    expect(offered(limited({ approval: { max: "never", values } }), "approval")).toEqual(values);
    for (const axes of [
      null,
      [],
      {},
      { sandbox: null, network_access: null, approval: null },
      { sandbox: {}, network_access: { max: "true" }, approval: { max: "on-failure" } },
      { sandbox: { max: "full" }, approval: { max: "never", values: [] } },
      { approval: { max: "never", values: null } },
      { approval: { max: "never", values: ["untrusted"] } },
      { approval: { max: "never", values: ["never", "never"] } },
      { approval: { max: "never", values: ["never", "on-failure"] } },
      { approval: { values: ["never"] } },
    ]) {
      const { fields } = limited(axes)!;
      expect([fields.sandbox, fields.network, fields.approval]).toEqual([
        undefined,
        undefined,
        undefined,
      ]);
    }
  });

  it("is not the middle level without the network for Grok", () => {
    expect(offered(able(AXES, { engine: "grok" }), "network")).toEqual(["on", "!off"]);
    const none = limited({ network_access: { max: false } }, { engine: "grok" });
    expect(offered(none, "network")).toEqual(["-on", "!off"]);
  });
});

describe("the request", () => {
  const ask = (abilities: ReturnType<typeof abilitiesOf>, wanted: Partial<Wanted>) =>
    requestFor(abilities!, { ...NOTHING, ...wanted });

  it("has what was chosen, once every field that is shown is", () => {
    const all = limited({
      sandbox: { max: "danger-full-access" },
      network_access: { max: true },
      approval: { max: "never" },
    });
    const [approval, sandbox] = ["never", "workspace-write"];
    expect(ask(able(MODE), { mode: "plan" })).toEqual({ mode: "plan" });
    expect(ask(able(AXES), { sandbox: "read-only" })).toEqual({ sandbox: "read-only" });
    expect(ask(able(AXES), { sandbox: "read-only", network: "on" })).toEqual({
      sandbox: "read-only",
    });
    expect(ask(able(AXES), { sandbox })).toBeNull();
    expect(ask(able(AXES), { sandbox, network: "on" })).toEqual({ sandbox, network_access: true });
    expect(ask(able(AXES), { sandbox, network: "off" })).toEqual({
      sandbox,
      network_access: false,
    });
    expect(ask(all, { sandbox: "read-only" })).toBeNull();
    expect(ask(all, { approval })).toBeNull();
    expect(ask(all, { sandbox: "read-only", approval })).toEqual({
      sandbox: "read-only",
      approval,
    });
  });

  it("leaves out what cannot be changed", () => {
    const sandboxOnly = limited({ sandbox: { max: "workspace-write" } });
    expect(ask(sandboxOnly, { sandbox: "workspace-write", network: "on" })).toEqual({
      sandbox: "workspace-write",
    });
    const approvalOnly = limited({ approval: { max: "never" }, network_access: { max: true } });
    expect(shownFields(approvalOnly!, { ...NOTHING, sandbox: "workspace-write" })).toEqual([
      "approval",
    ]);
    expect(ask(approvalOnly, { approval: "never" })).toEqual({ approval: "never" });
    expect(ask(limited({ network_access: { max: true } }), { network: "on" })).toBeNull();
    expect(ask(able({}), {})).toBeNull();
  });

  it("does not take what is above a limit, not offered, or not together", () => {
    expect(
      ask(limited({ sandbox: { max: "read-only" } }), { sandbox: "danger-full-access" }),
    ).toBeNull();
    const values = ["untrusted", "never"];
    const some = limited({ approval: { max: "never", values } });
    expect(ask(some, { approval: "on-request" })).toBeNull();
    const grok = able(AXES, { engine: "grok" });
    const sandbox = "workspace-write";
    expect(ask(grok, { sandbox, network: "off" })).toBeNull();
    expect(ask(grok, { sandbox, network: "on" })).toEqual({ sandbox, network_access: true });
  });
});

const observed = (sandbox: string, network_access: boolean, approval = "never"): Json => ({
  revision: 1,
  permission: { sandbox, approval, enforcement: "os" },
  network_access,
});
const control = (
  status: string,
  sandbox: string,
  more: Json = {},
): Json & {
  permission_control: Json;
} => ({
  permission_control: {
    revision: 2,
    requested: { sandbox, network_access: true },
    constraints: { approval: "never", enforcement: "os" },
    status,
    ...more,
  },
});

describe("the report", () => {
  it("keeps what was asked for and what is in force apart, and takes nothing old", () => {
    expect(reportOf(agentOf({ permission: { sandbox: "read-only" } }))).toBeNull();
    const waiting = control("pending", "danger-full-access", {
      effective: observed("read-only", false),
      last_effective: observed("workspace-write", true),
    });
    expect(reportOf(agentOf(waiting))).toEqual({
      setting: {
        requested: {
          sandbox: "danger-full-access",
          approval: null,
          network: null,
          advisory: false,
        },
        status: "pending",
        reason: null,
      },
      inForce: { sandbox: "read-only", approval: "never", network: false, advisory: false },
    });
    const old = { last_effective: observed("read-only", false), reason: "policy_mismatch" };
    expect(reportOf(agentOf(control("unknown", "workspace-write", old)))).toEqual({
      setting: {
        requested: { sandbox: "workspace-write", approval: null, network: true, advisory: false },
        status: "unknown",
        reason: "policy_mismatch",
      },
      inForce: null,
    });
    expect(reportOf(agentOf({ permission_control: { status: 1, effective: {} } }))).toEqual({
      setting: {
        requested: { sandbox: null, approval: null, network: null, advisory: false },
        status: "",
        reason: null,
      },
      inForce: null,
    });
  });
});

const CODEX = { session_capabilities: AXES, engine: "codex" };
const CLAUDE = { session_capabilities: MODE, engine: "claude-code", permission_mode: "plan" };
const ROOMS: Events[number] = [
  "rooms_snapshot",
  { rooms: [{ id: "lobby", name: null }], memberships: { "pc.a": "lobby" } },
];
const settle = () => new Promise((resolve) => setTimeout(resolve));
const DONE: Outcome = { kind: "done", reply: {} };

// Wire rows from protocol/fixtures/permission-recovery.json at kaoiro fc71b06c.
const recoveryRows = {
  codex: {
    kind: "permission_recovery",
    engine: "codex",
  },
  codexAxes: {
    kind: "permission_recovery",
    engine: "codex",
    switch_axes: {
      sandbox: {
        max: "danger-full-access",
      },
      network_access: {
        max: true,
      },
      approval: {
        max: "never",
        values: ["untrusted", "on-request", "never"],
      },
    },
  },
  codexApproval: {
    kind: "permission_recovery",
    engine: "codex",
    switch_axes: {
      approval: {
        max: "local",
      },
    },
  },
  grok: {
    kind: "permission_recovery",
    engine: "grok",
    gate: {
      reason: "observation_unavailable",
      revision: 3,
    },
  },
  grokAtLimit: {
    kind: "permission_recovery",
    engine: "grok",
    gate: {
      reason: "awaiting_server_next",
      revision: 3,
      step: "next_over_ceiling",
    },
  },
};

describe("the section", () => {
  function open(ext: Json, operator = true, hash = "#/agent/pc.a", events: Events = [ROOMS]) {
    const fake = new FakeApp(hash, events, {});
    fake.operator = operator;
    fake.push(["snapshot", { agents: { "pc.a": wire("pc.a", { ext }) } }]);
    render(Root, { app: Object.assign(fake, { logOut: vi.fn(), retry: vi.fn() }).app });
    if (operator && hash.includes("/agent/")) show();
    return fake;
  }
  const modal = () => document.querySelector<HTMLDialogElement>("dialog[open] dialog[open]");
  const show = () => {
    if (!modal()) flushSync(() => screen.getByRole("button", { name: en.settings.title }).click());
  };
  const section = () => within(screen.getByRole("region", { name: l.permission, hidden: true }));
  const text = () => modal()?.textContent.replace(/\s+/g, " ") ?? "";
  const field = (name: string) =>
    section().getByRole<HTMLSelectElement>("combobox", { name, hidden: true });
  const has = (name: string) => section().queryByRole("combobox", { name, hidden: true }) !== null;
  const choose = async (name: string, value: string) => {
    const element = field(name);
    const at = [...element.options].findIndex((option) => option.value === value);
    element.selectedIndex = at;
    await fireEvent.change(element);
  };
  const go = () =>
    within(modal()!).getByRole<HTMLButtonElement>("button", { name: en.settings.apply });
  const sent = (fake: FakeApp) => fake.request.mock.calls;

  it("begins empty, whatever was reported, and sends what was chosen once", async () => {
    const more = control("applied", "read-only", { effective: observed("read-only", false) });
    const fake = open({ ...CODEX, ...more });
    expect([field(l.sandbox).selectedIndex, go().disabled]).toEqual([0, true]);
    expect(has(l.networkField)).toBe(false);
    await choose(l.sandbox, "workspace-write");
    expect([field(l.networkField).selectedIndex, go().disabled]).toEqual([0, true]);
    await choose(l.networkField, "off");
    // Reports go on while the person chooses.
    fake.push(row({ ...CODEX, ...control("applied", "danger-full-access") }));
    await tick();
    expect(field(l.sandbox).value).toBe("workspace-write");
    await fireEvent.click(go());
    await settle();
    expect(sent(fake)).toEqual([
      ["set_permission", { agent_id: "pc.a", sandbox: "workspace-write", network_access: false }],
    ]);
    expect(modal()).toBeNull();
    show();
    expect([field(l.sandbox).selectedIndex, go().disabled]).toEqual([0, true]);
  });

  it("asks for a mode, and never says that it was taken", async () => {
    const fake = open(CLAUDE);
    expect(text()).toContain(t.lastMode(l.modes.plan!));
    expect(text()).toContain(t.modeNotTold);
    expect(text()).not.toContain("In force");
    const isEmpty = () => field(l.mode).selectedIndex === 0;
    expect([isEmpty(), go().disabled]).toEqual([true, true]);
    fake.push(row({ ...CLAUDE, permission_mode: "plan" }, { seq: 2 }));
    await tick();
    expect(isEmpty()).toBe(true);
    await choose(l.mode, "bypassPermissions");
    expect(text()).toContain(l.warnOpen);
    expect(text()).toContain(t.onlyIfAllowed);
    await fireEvent.click(go());
    await settle();
    expect(sent(fake)).toEqual([
      ["set_permission_mode", { agent_id: "pc.a", mode: "bypassPermissions" }],
    ]);
    expect(modal()).toBeNull();
    show();
    expect(text()).toContain(t.lastMode(l.modes.plan!));
    expect(isEmpty()).toBe(true);
    fake.push(row({ ...CLAUDE, permission_mode: "bypassPermissions" }));
    await tick();
    expect(text()).toContain(t.lastMode(l.modes.bypassPermissions!));
    expect(text()).toContain(t.modeNotTold);
    expect(isEmpty()).toBe(true);
    expect(text()).not.toContain(t.askedMode(l.modes.bypassPermissions!));
  });

  it("shows the last report line by line", async () => {
    const fake = open(CODEX);
    expect(text()).toContain(t.inForce(t.notKnown));
    fake.push(row({ ...CODEX, permission: { sandbox: "read-only", approval: "never" } }));
    await tick();
    const reads = l.sandboxes["read-only"]!;
    const never = l.approvals.never!;
    expect(text()).toContain(t.inForce(`${reads} · ${never}`));
    expect(text()).not.toContain("Setting last reported");
    // What an older report says beside a control is not in force.
    const old = { permission: { sandbox: "read-only", approval: "never" } };
    fake.push(row({ ...CODEX, ...old, ...control("pending", "danger-full-access") }));
    await tick();
    expect(text()).toContain(`${t.inForce(t.notKnown)} `);
    const effective = observed("read-only", false);
    const inForce = `${reads} · ${l.networkOff} · ${never}`;
    const wanted = `${l.sandboxes["workspace-write"]} · ${l.networkOn}`;
    for (const [status, more, said, force] of [
      ["pending", { effective }, t.states.pending!, inForce],
      ["applying", { last_effective: effective }, t.states.applying!, t.notKnown],
      ["applied", { effective }, t.states.applied!, inForce],
      ["pending", { effective }, t.states.pending!, inForce],
      [
        "failed",
        { effective, reason: "policy_mismatch" },
        `${t.states.failed} (${t.reasons.policy_mismatch})`,
        inForce,
      ],
      [
        "failed",
        { reason: "other", rolled_back_to: { sandbox: "danger-full-access" } },
        `${t.states.failed} (other)`,
        t.notKnown,
      ],
      ["unknown", { reason: "lost" }, `${t.states.unknown} (lost)`, t.notKnown],
      ["else", {}, "else", t.notKnown],
    ] as [string, Json, string, string][]) {
      fake.push(row({ ...CODEX, ...control(status, "workspace-write", more) }));
      await tick();
      expect(text()).toContain(t.setting(wanted, said));
      expect(text()).toContain(`${t.inForce(force)} `);
      expect(text()).toContain(`${t.canBeBehind} ${t.canAsk}`);
      // Only an option may name it: what was gone back to is not shown.
      const lines = screen
        .getByRole("region", { name: l.permission, hidden: true })
        .querySelectorAll("p");
      const words = [...lines].map((line) => line.textContent).join(" ");
      expect(words).not.toContain(l.sandboxes["danger-full-access"]);
      expect(field(l.sandbox).selectedIndex).toBe(0);
    }
  });

  it("says of values that nothing enforces that this is so", async () => {
    const reads = l.sandboxes["read-only"]!;
    const own = { sandbox: "read-only", approval: "on-request" };
    const asks = l.approvals["on-request"]!;
    const fake = open({ ...CODEX, permission: { ...own, enforcement: "advisory" } });
    expect(text()).toContain(t.inForce(`${reads} · ${asks} · ${l.advisory}`));
    // The setting and what is in force each say it for themselves.
    const by = (setting: string, inForce: string) =>
      control("pending", "danger-full-access", {
        constraints: { approval: "never", enforcement: setting },
        effective: { permission: { ...own, enforcement: inForce }, network_access: false },
      });
    const lines = async (setting: string, inForce: string) => {
      fake.push(row({ ...CODEX, ...by(setting, inForce) }));
      await tick();
      const full = l.sandboxes["danger-full-access"]!;
      return [
        text().includes(t.setting(`${full} · ${l.advisory}`, t.states.pending!)),
        text().includes(t.inForce(`${reads} · ${l.networkOff} · ${asks} · ${l.advisory}`)),
      ];
    };
    expect(await lines("advisory", "advisory")).toEqual([true, true]);
    expect(await lines("advisory", "os")).toEqual([true, false]);
    expect(await lines("os", "advisory")).toEqual([false, true]);
    expect(await lines("os", "os")).toEqual([false, false]);
    expect(text()).not.toContain(l.advisory);
  });

  it("lets no report change what is chosen or sent", async () => {
    const fake = open(CODEX);
    const effective = observed("read-only", false);
    const numbered = (revision: number, ...of: Parameters<typeof control>) => {
      const ext = control(...of);
      return row({
        ...CODEX,
        permission_control: { ...ext.permission_control, revision },
      });
    };
    const reports = [
      numbered(3, "pending", "danger-full-access", { effective }),
      numbered(3, "applying", "danger-full-access"),
      numbered(3, "applied", "danger-full-access", { effective }),
      // The same one again, as after a new start of the agent, and a lower one.
      numbered(3, "pending", "danger-full-access"),
      numbered(1, "failed", "read-only", { reason: "policy_mismatch" }),
    ];
    for (const report of reports) {
      fake.push(report);
      await tick();
      expect([field(l.sandbox).selectedIndex, go().disabled]).toEqual([0, true]);
    }
    expect(text()).toContain(`${l.sandboxes["read-only"]} – ${t.states.failed}`);
    await choose(l.sandbox, "workspace-write");
    await choose(l.networkField, "off");
    for (const report of reports) {
      fake.push(report);
      await tick();
      expect(field(l.sandbox).value).toBe("workspace-write");
      expect(field(l.networkField).value).toBe("off");
    }
    await fireEvent.click(go());
    // Somebody else asks for something before the reply, and the agent reports after it.
    fake.push(numbered(5, "pending", "danger-full-access"));
    await settle();
    fake.push(numbered(4, "pending", "workspace-write"));
    await tick();
    expect(modal()).toBeNull();
    show();
    expect(field(l.sandbox).selectedIndex).toBe(0);
    expect(sent(fake)).toEqual([
      ["set_permission", { agent_id: "pc.a", sandbox: "workspace-write", network_access: false }],
    ]);
  });

  it("names what cannot be changed here", async () => {
    const axes = { sandbox: { max: "workspace-write" } };
    const limits = { session_capabilities: { ...AXES, permission_switch_axes: axes } };
    const more = control("applied", "read-only", { effective: observed("read-only", false) });
    const fake = open({ ...limits, ...more });
    expect(text()).toContain(t.fixedAt(l.approval, l.approvals.never!));
    expect(text()).toContain(t.fixedAt(l.networkField, l.networkOff));
    expect(text()).not.toContain(t.networkNotKnown);
    await choose(l.sandbox, "workspace-write");
    expect(has(l.networkField)).toBe(false);
    expect(text()).toContain(t.networkNotKnown);
    const full = [...field(l.sandbox).options].at(-1)!;
    expect(full.disabled).toBe(true);
    expect(full.textContent).toContain(t.overLimit);
    fake.push(row({ session_capabilities: {} }));
    await tick();
    expect(text()).toContain(t.nothing);
    expect(text()).not.toContain(t.canAsk);
    expect(text()).not.toContain(t.networkNotKnown);
    expect(text()).toContain(t.fixed(l.sandbox));
    expect(section().getAllByRole("button", { hidden: true })).toEqual([
      section().getByRole("button", { name: "About the permission" }),
    ]);
  });

  it("names a network that can be changed only with the sandbox, which cannot", () => {
    const axes = { network_access: { max: true }, approval: { max: "never" } };
    open({ session_capabilities: { ...AXES, permission_switch_axes: axes } });
    expect(text()).toContain(t.fixed(l.networkField));
    expect(text()).not.toContain(t.fixed(l.approval));
    expect([has(l.networkField), has(l.approval)]).toEqual([false, true]);
  });

  it("is there also if nothing else can be set", () => {
    const fake = new FakeApp("#/agent/pc.a", [], {});
    fake.push(["snapshot", { agents: { "pc.a": wire("pc.a", { ext: CODEX }) } }]);
    render(Root, { app: Object.assign(fake, { logOut: vi.fn(), retry: vi.fn() }).app });
    show();
    expect(has(l.sandbox)).toBe(true);
  });

  it("says why Grok does not take the middle level without the network", async () => {
    open({ ...CODEX, engine: "grok" });
    await choose(l.sandbox, "workspace-write");
    const off = [...field(l.networkField).options].at(-1)!;
    expect(off.disabled).toBe(true);
    expect(off.textContent).toContain(t.needsNetwork);
    await choose(l.networkField, "on");
    expect(go().disabled).toBe(false);
    expect(text()).not.toContain(t.networkNotKnown);
  });

  it("names the mode of an agent whose mode cannot be changed here", () => {
    open({ ...CLAUDE, session_capabilities: {} });
    const plans = l.modes.plan!;
    for (const said of [t.lastMode(plans), t.fixedAt(l.mode, plans), t.nothing]) {
      expect(text()).toContain(said);
    }
    for (const other of [t.modeNotTold, l.sandbox, "In force"]) expect(text()).not.toContain(other);
  });

  it("asks with care while the client warns about the choice, and only then", async () => {
    open(CODEX);
    const careful = () => go().classList.contains("careful");
    const warning = () => section().queryByText(l.warnOpen)?.getAttribute("data-level");
    await choose(l.sandbox, "read-only");
    expect([careful(), warning()]).toEqual([false, undefined]);
    await choose(l.sandbox, "danger-full-access");
    expect([careful(), warning()]).toEqual([true, "attention"]);
    await choose(l.sandbox, "read-only");
    expect(careful()).toBe(false);
  });

  it("warns in words at the widest level only", async () => {
    const fake = open(CODEX);
    await choose(l.sandbox, "read-only");
    expect(text()).not.toContain(l.warnOpen);
    await choose(l.sandbox, "danger-full-access");
    expect(text()).toContain(l.warnOpen);
    expect(text()).not.toContain(t.onlyIfAllowed);
    // Without its field there is nothing to warn about, but only the agent can take that away.
    fake.push(row({}, { type: "instruction_rejected" }));
    await tick();
    expect(text()).toContain(l.warnOpen);
    fake.push(row({ session_capabilities: {} }));
    await tick();
    expect(text()).not.toContain(l.warnOpen);
  });

  it("keeps what was chosen while the agent names no abilities, and sends nothing", async () => {
    const fake = open(CODEX);
    await choose(l.sandbox, "read-only");
    expect(go().disabled).toBe(false);
    fake.push(row({}, { type: "instruction_rejected" }));
    await tick();
    expect([field(l.sandbox).value, go().disabled]).toEqual(["read-only", true]);
    expect(text()).toContain(t.waitsForAbilities);
    fake.push(row(CODEX));
    await tick();
    expect([field(l.sandbox).value, go().disabled]).toEqual(["read-only", false]);
    // The list was cut, so nothing says that it went away.
    fake.push(["snapshot", { agents: {}, snapshot_incomplete: true }]);
    await tick();
    expect([field(l.sandbox).value, go().disabled]).toEqual(["read-only", true]);
    fake.push(row(CODEX, { state: "disconnected" }));
    await tick();
    expect(go().disabled).toBe(true);
    fake.push(row(CODEX));
    await tick();
    expect(field(l.sandbox).value).toBe("read-only");
  });

  it("stays as it was typed after a refusal, and leaves a note without a reply", async () => {
    const fake = open(CODEX);
    fake.request.mockResolvedValue({ kind: "refused", reason: "exceeds_launch_ceiling" });
    await choose(l.sandbox, "read-only");
    await fireEvent.click(go());
    await settle();
    expect(text()).toContain(en.reasons.exceeds_launch_ceiling!);
    expect([field(l.sandbox).value, go().disabled]).toEqual(["read-only", false]);
    fake.request.mockResolvedValue({ kind: "unconfirmed" });
    await fireEvent.click(go());
    await settle();
    // What was said about the one before is over.
    expect(text()).not.toContain(en.reasons.exceeds_launch_ceiling!);
    expect(screen.getAllByText(t.uncertain("PC.A")).length).toBeGreaterThan(0);
    expect(text()).not.toContain(t.accepted);
    expect(field(l.sandbox).selectedIndex).toBe(0);
    fake.push(["agent_deleted", { agent_id: "pc.a", version: "0" }]);
    await tick();
    expect(screen.queryByText(t.uncertain("PC.A"))).toBeNull();
  });

  it("shares one outstanding send after the conversation is reopened", async () => {
    let give: (outcome: Outcome) => void = () => {};
    const fake = open(CODEX);
    fake.request.mockImplementationOnce(() => new Promise((resolve) => (give = resolve)));
    await choose(l.sandbox, "read-only");
    await fireEvent.click(go());
    cleanup();
    render(Root, { app: fake.app });
    show();
    expect(go().disabled).toBe(true);
    expect(field(l.sandbox).matches(":disabled")).toBe(true);
    expect(text()).toContain(t.sending);
    expect(fake.changes.rename("pc.a", "Eve")).not.toBeNull();
    const note = { kind: "setting", agentId: "pc.b", setting: "permission" } as const;
    expect(fake.changes.once("permission", "x", { agent_id: "pc.b" }, note)).not.toBeNull();
    give(DONE);
    await settle();
    expect(text()).not.toContain(t.sending);
    expect(text()).not.toContain(t.accepted);
    expect(field(l.sandbox).selectedIndex).toBe(0);
  });

  it("keeps the mode in the latest refused or unconfirmed outcome", async () => {
    const fake = open(CLAUDE);
    const asked = t.askedMode(l.modes.bypassPermissions!);
    fake.request.mockResolvedValueOnce({ kind: "unconfirmed" });
    await choose(l.mode, "bypassPermissions");
    await fireEvent.click(go());
    await settle();
    expect(text()).toContain(asked);
    expect(text()).toContain(en.launch.unconfirmed);
    expect(field(l.mode).selectedIndex).toBe(0);
    fake.request.mockResolvedValueOnce({ kind: "refused", reason: "agent_unavailable" });
    await choose(l.mode, "acceptEdits");
    await fireEvent.click(go());
    await settle();
    expect(text()).toContain(t.askedMode(l.modes.acceptEdits!));
    expect(text()).toContain(t.lastMode(l.modes.plan!));
    expect(text()).toContain(en.reasons.agent_unavailable!);
    expect(text()).not.toContain(asked);
    expect(field(l.mode).value).toBe("acceptEdits");
  });

  it("sends nothing without a connection, and is not there for a viewer", async () => {
    const fake = open(CODEX);
    await choose(l.sandbox, "read-only");
    fake.link = { ...fake.link, phase: "waiting" };
    await tick();
    expect(go().disabled).toBe(true);
    cleanup();
    open(CODEX, false);
    expect(screen.queryByRole("region", { name: l.permission, hidden: true })).toBeNull();
  });

  function recovery(wireRow: Json = recoveryRows.codex): Events[number] {
    return ["action_marker_changed", { agent_id: "pc.a", requests: [wireRow] }];
  }

  const noRecovery: Events[number] = ["action_marker_changed", { agent_id: "pc.a", requests: [] }];
  const stopped = (
    requested: Json = { sandbox: "workspace-write", network_access: false },
    more: Json = {},
  ) => ({
    ...CODEX,
    ...control("failed", "read-only", { reason: "policy_mismatch", requested, ...more }),
  });
  const reapply = () =>
    section().queryByRole<HTMLButtonElement>("button", {
      name: t.reapply,
      hidden: true,
    });

  it("sends the requested pair, even when the submitted and effective settings were wider", async () => {
    const fake = open(
      stopped(undefined, {
        submitted: { revision: 2, requested: { sandbox: "workspace-write", network_access: true } },
        effective: observed("danger-full-access", true),
      }),
    );
    fake.push(recovery());
    await tick();
    await fireEvent.click(reapply()!);
    expect(sent(fake)).toEqual([
      ["set_permission", { agent_id: "pc.a", sandbox: "workspace-write", network_access: false }],
    ]);
    const values = section().getByText(/^Values to reapply:/);
    expect(values.textContent).toContain(l.networkOff);
  });

  it("requires a recovery row and never fills a missing patch field", async () => {
    const fake = open(stopped());
    expect(reapply()).toBeNull();
    fake.push(recovery(), row(stopped({ sandbox: "workspace-write" })));
    await tick();
    expect(reapply()).toBeNull();
    expect(text()).toContain(t.valuesMissing);
    expect(has(l.sandbox)).toBe(true);
    expect(sent(fake)).toEqual([]);
    fake.push(row(stopped()));
    await tick();
    expect(reapply()).not.toBeNull();
    fake.push(noRecovery);
    await tick();
    expect(reapply()).toBeNull();
  });

  it("does not let a viewer open or send a permission recovery", async () => {
    const fake = open(stopped(), false);
    fake.push(recovery());
    await tick();
    expect(screen.queryByRole("link", { name: t.openSettings, hidden: true })).toBeNull();
    const button = screen.queryByRole("button", { name: t.reapply, hidden: true });
    button?.click();
    expect(button).toBeNull();
    expect(sent(fake)).toEqual([]);
  });

  it("sends only approval for an approval-only launch, and names only that value", async () => {
    const requested = { sandbox: "read-only", network_access: false, approval: "on-request" };
    const fake = open({
      ...stopped(requested),
      session_capabilities: {
        ...AXES,
        permission_switch_axes: recoveryRows.codexApproval.switch_axes,
      },
    });
    fake.push(recovery(recoveryRows.codexApproval));
    await tick();
    const values = section().getByText(/^Values to reapply:/);
    expect(values.textContent).toBe(t.valuesToReapply(l.approvals["on-request"]!));
    await fireEvent.click(reapply()!);
    expect(sent(fake)).toEqual([["set_permission", { agent_id: "pc.a", approval: "on-request" }]]);
  });

  it("names unrestricted access and sends the stored false with all axes available", async () => {
    const fake = open({
      ...stopped({ sandbox: "danger-full-access", network_access: false, approval: "never" }),
      session_capabilities: { ...AXES, permission_switch_axes: recoveryRows.codexAxes.switch_axes },
    });
    fake.push(recovery(recoveryRows.codexAxes));
    await tick();
    expect(section().getByText(/^Values to reapply:/).textContent).toBe(
      t.valuesToReapply(l.sandboxes["danger-full-access"]!),
    );
    expect(reapply()?.classList.contains("careful")).toBe(true);
    await fireEvent.click(reapply()!);
    expect(sent(fake)).toEqual([
      [
        "set_permission",
        { agent_id: "pc.a", sandbox: "danger-full-access", network_access: false },
      ],
    ]);
  });

  it("can use a Codex row's switch axes after an empty report without supplying values", async () => {
    const fake = open({});
    fake.push(recovery(recoveryRows.codexApproval));
    await tick();
    expect(text()).toContain(t.valuesMissing);
    expect(reapply()).toBeNull();
    expect(has(l.sandbox)).toBe(false);
    const approval = [...field(l.approval).options];
    expect(approval.find(({ value }) => value === "never")?.disabled).toBe(true);
    await choose(l.approval, "on-request");
    expect(go().disabled).toBe(false);
  });

  it("uses the Grok row's gate after an empty report and still requires network", async () => {
    const fake = open({});
    fake.push(recovery(recoveryRows.grok));
    await tick();
    expect(text()).toContain(t.recoveryReasons.observation_unavailable);
    expect(reapply()).toBeNull();
    await choose(l.sandbox, "workspace-write");
    const off = [...field(l.networkField).options].find(({ value }) => value === "off");
    expect(off?.disabled).toBe(true);
    fake.push(recovery(recoveryRows.grokAtLimit));
    await tick();
    expect(text()).toContain(t.recoveryReasons.awaiting_server_next);
    expect(text()).toContain(t.chooseWithinLimits);
  });

  it("requires the state report to say its Grok gate is blocked and when", async () => {
    const { gate } = recoveryRows.grokAtLimit;
    const rich = { engine: "grok", session_capabilities: AXES };
    const fake = open({ ...rich, permission_gate: gate });
    fake.push(recovery(recoveryRows.grokAtLimit));
    await tick();
    expect(text()).not.toContain(t.chooseWithinLimits);
    fake.push(
      row({
        ...rich,
        permission_gate: { ...gate, status: "blocked", since: "2026-12-16T00:00:00Z" },
      }),
    );
    await tick();
    expect(text()).toContain(t.chooseWithinLimits);
  });

  it("blocks End and its replacements while Reapply is pending", async () => {
    const fake = open(stopped());
    const host = { host_id: "pc", personas: [], cwd_allowlist: ["/w"], engines: [] };
    fake.push(recovery(), ["hosts", { hosts: { pc: host } }]);
    await tick();
    let give: (outcome: Outcome) => void = () => {};
    fake.request.mockImplementationOnce(() => new Promise((resolve) => (give = resolve)));
    await fireEvent.click(reapply()!);
    const blocked = (name: string) => {
      const control = within(modal()!).getByRole("button", { name });
      expect(control.matches(":disabled")).toBe(true);
      control.click();
    };
    blocked(en.launch.stop);
    fake.push(row({}, { state: "disconnected" }));
    await tick();
    blocked(en.launch.restoreNamed("PC.A"));
    blocked(en.change.removeNamed("PC.A"));
    await tick();
    expect(screen.getAllByRole("dialog")).toHaveLength(2);
    expect(sent(fake).map(([event]) => event)).toEqual(["set_permission"]);
    give(DONE);
    await settle();
  });

  it("shares one pending send and keeps the resend guidance beside the acceptance", async () => {
    let give: (outcome: Outcome) => void = () => {};
    const fake = open(stopped());
    fake.push(recovery());
    await tick();
    await choose(l.sandbox, "read-only");
    fake.request.mockImplementationOnce(() => new Promise((resolve) => (give = resolve)));
    const button = reapply()!;
    button.click();
    button.click();
    go().click();
    expect(sent(fake)).toHaveLength(1);
    give({ kind: "done", reply: { revision: 3 } });
    await settle();
    expect(reapply()).toBeNull();
    fake.push(noRecovery);
    await tick();
    expect(text()).toContain(t.sendAgain);
    expect(text()).toContain(t.accepted);
    expect(field(l.sandbox).value).toBe("read-only");
  });

  it("uses the newest offer at the press and keeps a newer block through a late acceptance", async () => {
    let give: (outcome: Outcome) => void = () => {};
    const fake = open(stopped());
    fake.push(recovery());
    await tick();
    fake.push(row(stopped({ sandbox: "read-only", network_access: false }, { revision: 3 })));
    await tick();
    fake.request.mockImplementationOnce(() => new Promise((resolve) => (give = resolve)));
    await fireEvent.click(reapply()!);
    expect(sent(fake)).toEqual([
      ["set_permission", { agent_id: "pc.a", sandbox: "read-only", network_access: false }],
    ]);
    fake.push(row(stopped(undefined, { revision: 5 })));
    give({ kind: "done", reply: { revision: 4 } });
    await settle();
    expect(reapply()).not.toBeNull();
    expect(reapply()?.disabled).toBe(false);
  });

  it("keeps the draft and omits the old reply when the first session begins", async () => {
    let give: (outcome: Outcome) => void = () => {};
    const fake = open(CODEX);
    fake.push(row(CODEX, { session_id: null }));
    await tick();
    expect(fake.link.lobby!.sessions.get("pc.a") ?? null).toBeNull();
    fake.request.mockImplementationOnce(() => new Promise((resolve) => (give = resolve)));
    await choose(l.sandbox, "read-only");
    await fireEvent.click(go());
    fake.push(row(CODEX, { session_id: "first-session" }));
    await tick();
    expect(fake.link.lobby!.sessions.get("pc.a")).toBe("first-session");
    give({ kind: "done", reply: { revision: 3 } });
    await settle();
    expect(modal()).not.toBeNull();
    expect(field(l.sandbox).value).toBe("read-only");
    expect(text()).not.toContain(t.accepted);
  });

  it("does not record a recovery revision from an earlier connection or session", async () => {
    let give: (outcome: Outcome) => void = () => {};
    const fake = open(stopped());
    fake.push(recovery());
    await tick();
    for (const replacement of ["connection", "session"]) {
      fake.request.mockImplementationOnce(() => new Promise((resolve) => (give = resolve)));
      await fireEvent.click(reapply()!);
      if (replacement === "connection") {
        fake.reconnected([ROOMS, row(stopped(undefined, { revision: 5 })), recovery()]);
      } else {
        fake.push(row(stopped(undefined, { revision: 5 }), { session_id: "s2" }));
      }
      give({ kind: "done", reply: { revision: 30 } });
      await settle();
      expect(reapply()?.disabled).toBe(false);
      expect(text()).not.toContain(t.accepted);
    }
  });

  it("keeps a disabled reapply button and reason while a tool request, reset or reconnect waits", async () => {
    const fake = open(stopped());
    fake.push(recovery());
    await tick();
    const values = section().getByText(/^Values to reapply:/).textContent;
    fake.push(row({ ...stopped(), pending_permission: { request_id: "p1", tool_name: "tool" } }));
    await tick();
    expect(reapply()?.disabled).toBe(true);
    expect(text()).toContain(t.toolFirst);
    expect(text()).toContain(values);

    fake.link = { ...fake.link, phase: "waiting" };
    await tick();
    expect(reapply()?.disabled).toBe(true);
    expect(text()).toContain(en.connection.waiting);
    expect(text()).toContain(values);

    fake.reconnected([
      ROOMS,
      row(stopped()),
      recovery(),
      [
        "session_reset_started",
        {
          agent_id: "pc.a",
          request_id: "reset",
          mode: "new",
        },
      ],
    ]);
    await tick();
    expect(reapply()?.disabled).toBe(true);
    expect(text()).toContain(en.settings.resetting);
    expect(text()).toContain(values);
    await fireEvent.click(reapply()!);
    expect(sent(fake)).toEqual([]);
  });

  it("can reapply during a held instruction before a tool has asked for permission", async () => {
    const fake = open(stopped());
    fake.push(recovery(), row(stopped(), { state: "waiting_permission" }));
    await tick();
    expect(reapply()?.disabled).toBe(false);
    await fireEvent.click(reapply()!);
    expect(sent(fake)).toEqual([
      ["set_permission", { agent_id: "pc.a", sandbox: "workspace-write", network_access: false }],
    ]);
  });

  it("does not offer recovery on a rollback, unresolved value, or non-block status", async () => {
    const fake = open(stopped());
    fake.push(recovery());
    for (const props of [
      { status: "failed", reason: "other" },
      { status: "unknown", reason: "" },
      { status: "applying" },
      { status: "applied" },
      { rolled_back_to: null },
      { revision: -1 },
      { requested: { sandbox: "elsewhere", network_access: true } },
    ]) {
      fake.push(row(stopped(undefined, props)));
      await tick();
      expect(reapply()).toBeNull();
    }
    for (const reason of [
      "observation_unavailable",
      "policy_mismatch",
      "approval_policy_mismatch",
    ]) {
      fake.push(row(stopped(undefined, { reason })));
      await tick();
      expect(reapply()).not.toBeNull();
    }
    fake.push(row(stopped(undefined, { status: "unknown", reason: "observation_unavailable" })));
    await tick();
    expect(reapply()).not.toBeNull();
  });

  it("does not substitute row capabilities for a key that is present but invalid", async () => {
    const ext = stopped();
    const fake = open({ ...ext, session_capabilities: null });
    fake.push(recovery());
    await tick();
    expect(reapply()).toBeNull();
    expect(has(l.sandbox)).toBe(false);
    fake.push(row({ permission_control: ext.permission_control }));
    await tick();
    expect(reapply()).not.toBeNull();
    expect(has(l.sandbox)).toBe(true);
  });

  it("shows a refusal and uses the ordinary reconnect note on an unconfirmed reapply", async () => {
    const fake = open(stopped());
    fake.push(recovery());
    await tick();
    fake.request.mockResolvedValueOnce({ kind: "refused", reason: "exceeds_launch_ceiling" });
    await fireEvent.click(reapply()!);
    await settle();
    expect(text()).toContain(en.reasons.exceeds_launch_ceiling);
    expect(reapply()?.disabled).toBe(false);
    fake.request.mockResolvedValueOnce({ kind: "unconfirmed" });
    await fireEvent.click(reapply()!);
    await settle();
    expect(fake.reconnect).toHaveBeenCalledTimes(1);
    expect(sent(fake)).toHaveLength(2);
    expect(screen.queryAllByText(t.uncertain("PC.A")).length).toBeGreaterThan(0);
    expect(text()).not.toContain(t.accepted);
  });

  it("sends the in-force values to replace a different pending permission", async () => {
    const effective = observed("read-only", false);
    const fake = open({ ...CODEX, ...control("pending", "danger-full-access", { effective }) });
    await choose(l.sandbox, "read-only");
    expect(go().disabled).toBe(false);
    await fireEvent.click(go());
    await settle();
    expect(sent(fake)).toEqual([["set_permission", { agent_id: "pc.a", sandbox: "read-only" }]]);
    expect(modal()).toBeNull();
  });

  it("keeps resend advice after Apply only when permission was sent during a block", async () => {
    for (const blocked of [false, true]) {
      let give: (outcome: Outcome) => void = () => {};
      const fake = open(blocked ? stopped() : CODEX);
      if (blocked) fake.push(recovery());
      await tick();
      fake.request.mockImplementationOnce(() => new Promise((resolve) => (give = resolve)));
      await choose(l.sandbox, "read-only");
      await fireEvent.click(go());
      fake.push(noRecovery);
      give(DONE);
      await settle();
      if (blocked) {
        expect(text()).toContain(t.sendAgain);
        expect(text()).toContain(t.accepted);
      } else expect(modal()).toBeNull();
      cleanup();
    }
  });

  it("does not offer the earlier revision when reopening after Apply", async () => {
    const fake = open(stopped());
    fake.push(recovery());
    await tick();
    expect(reapply()).not.toBeNull();
    await choose(l.sandbox, "read-only");
    fake.request.mockResolvedValueOnce({ kind: "done", reply: { revision: 3 } });
    await fireEvent.click(go());
    await settle();
    await fireEvent.click(within(modal()!).getByRole("button", { name: en.agent.close }));
    show();
    expect(reapply()).toBeNull();
    fake.push(row(stopped(), { session_id: "new-session" }));
    await tick();
    expect(reapply()).not.toBeNull();
  });

  it("holds the modal open until Reapply returns, then forgets its result on close", async () => {
    let give: (outcome: Outcome) => void = () => {};
    const fake = open(stopped());
    fake.push(recovery());
    await tick();
    const close = () => within(modal()!).getByRole("button", { name: en.agent.close });
    fake.request.mockImplementationOnce(() => new Promise((resolve) => (give = resolve)));
    await fireEvent.click(reapply()!);
    expect(close().matches(":disabled")).toBe(true);
    await fireEvent.click(close());
    await expect(fireEvent(modal()!, new Event("cancel", { cancelable: true }))).resolves.toBe(
      false,
    );
    expect(modal()).not.toBeNull();
    give({ kind: "done", reply: { revision: 3 } });
    await settle();
    expect(text()).toContain(t.accepted);
    await fireEvent.click(close());
    expect(modal()).toBeNull();
    show();
    expect(text()).not.toContain(t.accepted);
    expect(reapply()).toBeNull();
  });

  it("offers a new reapply at the accepted revision and after reconnect", async () => {
    const fake = open(stopped());
    fake.push(recovery());
    await tick();
    fake.request.mockResolvedValueOnce({ kind: "done", reply: { revision: 3 } });
    await fireEvent.click(reapply()!);
    await settle();
    expect(reapply()).toBeNull();
    fake.push(row(stopped(undefined, { revision: 3 })));
    await tick();
    expect(reapply()?.disabled).toBe(false);
    fake.reconnected([ROOMS, row(stopped()), recovery()]);
    await tick();
    expect(reapply()?.disabled).toBe(false);
  });

  it("holds only the reapply button while a tool asks, not an ordinary change", async () => {
    const fake = open(stopped());
    const asks = { pending_permission: { request_id: "p1", tool_name: "tool" } };
    fake.push(recovery(), row({ ...stopped(), ...asks }));
    await tick();
    expect(reapply()?.disabled).toBe(true);
    await choose(l.sandbox, "read-only");
    expect(go().disabled).toBe(false);
    await fireEvent.click(go());
    expect(sent(fake)).toHaveLength(1);
  });

  it("gives no advice to send again beside a refusal once the block is gone", async () => {
    const fake = open(stopped());
    fake.push(recovery());
    await tick();
    fake.request.mockResolvedValueOnce({ kind: "refused", reason: "forbidden" });
    await fireEvent.click(reapply()!);
    await settle();
    fake.push(noRecovery);
    await tick();
    expect(text()).toContain(en.reasons.forbidden);
    expect(text()).not.toContain(t.sendAgain);
  });

  it("names the approval reviewer setting when Codex reports an approval mismatch", async () => {
    const fake = open(stopped(undefined, { reason: "approval_policy_mismatch" }));
    fake.push(recovery());
    await tick();
    expect(text()).toContain(t.checkReviewer);
  });

  const desk: Events[number] = [
    "rooms_snapshot",
    { rooms: [{ id: "team", name: "Team" }], memberships: { "pc.a": "team" } },
  ];

  it.each(["#/", "#/desk/team"])(
    "opens the settings and focuses the heading from %s",
    async (hash) => {
      const scrolled = vi.fn();
      HTMLElement.prototype.scrollIntoView = scrolled;
      const fake = open(stopped(), true, hash, [desk]);
      fake.push(recovery());
      await tick();
      const link = screen.getByRole("link", { name: t.openSettings });
      expect(link.getAttribute("href")).toContain("/agent/pc.a");
      await fireEvent.click(link);
      expect(fake.workspace.permissionFocus).toBe("pc.a");
      fake.router.place = { ...fake.router.place, agent: "pc.a" };
      await tick();
      await settle();
      const heading = section().getByRole("heading", { name: l.permission });
      expect(heading.closest("dialog")).toBe(modal());
      expect(document.activeElement).toBe(heading);
      // From the top, so that the button to reapply is in sight as well.
      expect(scrolled.mock.contexts).toEqual([heading]);
      expect(scrolled).toHaveBeenCalledWith({ block: "start" });
      delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
    },
  );

  it("reapplies for the blocked agent without resuming a paused desk input", async () => {
    const fake = open(stopped(), true, "#/desk/team", [desk]);
    fake.push(
      ["envelope", wire("b")],
      [
        "rooms_snapshot",
        { rooms: [{ id: "team", name: "Team" }], memberships: { "pc.a": "team", b: "team" } },
      ],
      recovery(),
    );
    fake.lead("pc.a", "team");
    await tick();
    const input = screen.getByRole("textbox", { name: en.composer.label("PC.A") });
    input.focus();
    await fireEvent.input(input, { target: { value: "for A" } });
    fake.lead("b", "team");
    await tick();
    expect(document.activeElement?.tagName).toBe("H1");

    expect(screen.getByRole("button", { name: en.desk.write("B") })).toBeTruthy();
    await fireEvent.click(screen.getByRole("link", { name: t.openSettings }));
    fake.router.place = { ...fake.router.place, agent: "pc.a" };
    await tick();
    await settle();
    expect(document.activeElement).toBe(section().getByRole("heading", { name: l.permission }));
    expect(fake.workspace.permissionFocus).toBeNull();
    expect(document.querySelector<HTMLFormElement>(".talk form")?.hidden).toBe(true);
    await fireEvent.click(reapply()!);
    expect(sent(fake)).toEqual([
      ["set_permission", { agent_id: "pc.a", sandbox: "workspace-write", network_access: false }],
    ]);
    fake.router.place = { ...fake.router.place, agent: null };
    await tick();
    expect(screen.getByRole("button", { name: en.desk.write("B") })).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(fake.workspace.drafts.get("pc.a")).toBe("for A");
  });

  it("drops the focus target when the agent disconnects before its settings open", async () => {
    const fake = open(stopped(), true, "#/");
    fake.push(recovery());
    await tick();
    await fireEvent.click(screen.getByRole("link", { name: t.openSettings }));
    fake.push(noRecovery, row({}, { state: "disconnected" }));
    fake.router.place = { ...fake.router.place, agent: "pc.a" };
    await tick();
    expect(fake.workspace.permissionFocus).toBeNull();
    fake.push(row(CODEX));
    await tick();
    expect(modal()).toBeNull();
  });
});
