// The version of the agent software; see docs/specs/agent-software-version.md.
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { wire } from "./envelope";
import { FakeApp, state, type Events } from "./fake-app.svelte";

type Event = Events[number];
const SHA = "1160603" + "1a290a47b60bcc7c894b785db3f836b21";
const build = (more: Json = {}): Json => ({
  build_version: "2026.12.31.1",
  build_revision: SHA,
  build_branch: "main",
  build_dirty: false,
  build_channel: "release",
  ...more,
});
const list = (builds: Json, more: Json = {}): Event => ["wrapper_build_info", { builds, ...more }];
const change = (more: Json): Event => ["wrapper_build_info", { agent_id: "pc.a", ...more }];
const agents: Event = ["snapshot", { agents: { "pc.a": wire("pc.a"), "pc.b": wire("pc.b") } }];
const FULL = en.settings.software("v2026.12.31.1 / main / 1160603");

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

async function open(...events: Events) {
  const fake = new FakeApp("#/agent/pc.a", [agents, ...events], { action_marker: "v1" });
  render(Root, { app: Object.assign(fake, { logOut: vi.fn(), retry: vi.fn() }).app });
  await fireEvent.click(screen.getByRole("button", { name: en.settings.title }));
  return fake;
}
const line = () => screen.queryByText(/^Agent software:/)?.textContent ?? null;

describe("the line", () => {
  it.each<[string, Json, string | null]>([
    ["all parts", {}, "v2026.12.31.1 / main / 1160603"],
    ["no branch", { build_branch: undefined }, "v2026.12.31.1 / 1160603"],
    ["a branch that is no text", { build_branch: 7 }, "v2026.12.31.1 / 1160603"],
    ["no version", { build_version: "untagged" }, "untagged / main / 1160603"],
    ["an unknown version", { build_version: "unknown" }, "main / 1160603"],
    ["an unknown revision", { build_revision: "unknown" }, "v2026.12.31.1 / main"],
    [
      "nothing known",
      { build_version: "unknown", build_revision: "unknown", build_branch: "unknown" },
      null,
    ],
  ])("has the parts that are known: %s", async (_what, more, words) => {
    await open(list({ "pc.a": build(more) }));
    expect(line()).toBe(words && en.settings.software(words));
  });

  it("is not there, and nothing is said, for an agent that no list names", async () => {
    await open(list({ "pc.b": build() }, { build_info_incomplete: true }));
    expect(line()).toBeNull();
  });

  it("follows the changes, and goes with the agent and with the role", async () => {
    const fake = await open(list({ "pc.a": build() }));
    expect(line()).toBe(FULL);
    fake.push(change(build({ build_version: "2027.01.01.1" })));
    await tick();
    expect(line()).toContain("v2027.01.01.1");
    fake.push(change({ cleared: true }));
    await tick();
    expect(line()).toBeNull();
    fake.push(change(build()));
    await tick();
    expect(line()).toBe(FULL);
    fake.operator = false;
    await tick();
    expect(line()).toBeNull();
  });
});

describe("what is kept", () => {
  it("drops and counts a broken entry, and keeps what was known", () => {
    const whole = state([list({ "pc.a": build(), "pc.b": { build_version: "1" } })]);
    expect([[...whole.builds.keys()], whole.dropped]).toEqual([["pc.a"], 1]);
    const broken = state([change({ build_version: 1, build_revision: SHA })], whole);
    expect([broken.builds.get("pc.a")?.version, broken.dropped]).toEqual(["2026.12.31.1", 2]);
  });

  it("is only what the last list of the connection has", () => {
    const next = state([list({ "pc.a": build() }), list({ "pc.b": build() })]);
    expect([...next.builds.keys()]).toEqual(["pc.b"]);
  });
});
