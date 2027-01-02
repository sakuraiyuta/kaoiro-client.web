/** The choices and writing rules of docs/specs/desk-lead.md. */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import { member } from "../src/ui/desks";
import Root from "../src/ui/Root.svelte";
import { wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";
import { changeMedia } from "./setup";

const t = en.desk;
const event = "set_room_representative";
const members = { a: "r1", b: "r1", c: "r1", d: "r1", e: "r1", w: "lobby" };
const rooms = (lead: unknown, membership: Record<string, string> = members, extra: object = {}) =>
  [
    "rooms_snapshot",
    {
      rooms: [
        { id: "r1", name: "Team", representative_agent_id: lead },
        { id: "r2", name: "Team" },
        { id: "lobby", name: null, representative_agent_id: null },
      ],
      memberships: membership,
      ...extra,
    },
  ] as const;
const agents = [
  "snapshot",
  {
    agents: {
      a: wire("a"),
      b: wire("b"),
      c: wire("c", { display_name: "B" }),
      d: wire("d", { state: "disconnected" }),
      w: wire("w"),
    },
  },
] as const;
const directory = [
  "directory",
  { entries: { e: { persona: { id: "e", name: "E" }, display_name: "E" } } },
] as const;
const legacy = "kaoiro-client-ng.leads";
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const change = () => button(t.changeLead);
const choose = () => fireEvent.click(change());
const save = () => button(en.matters.save);
const radio = (name: string) => screen.getByRole<HTMLInputElement>("radio", { name });
const field = () => screen.queryByRole<HTMLTextAreaElement>("textbox");
const writing = (name: string) => screen.getByRole("textbox", { name: en.composer.label(name) });
const changed = () => screen.queryByText(t.changed);
const path = () => screen.queryAllByRole("link").filter((a) => a.closest(".talk") !== null);
const input = async () => {
  const text = writing("A");
  text.focus();
  await fireEvent.input(text, { target: { value: "for A" } });
  return text;
};
function open(
  events: Events = [agents, directory, rooms("a")],
  hash = "#/desk/r1",
  operator = true,
) {
  const app = new FakeApp(hash, events, {});
  app.operator = operator;
  render(Root, { app: app.app });
  return app;
}
beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  localStorage.setItem(legacy, '{"r1":"c","lobby":"w"}');
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  changeMedia();
});

it.each([undefined, "", 4, {}, []])("keeps the room but forgets the lead for %j", async (value) => {
  const app = open();
  expect(writing("A")).toBeTruthy();
  app.push(rooms(value));
  await tick();
  expect(app.link.lobby?.dropped).toBe(0);
  expect(screen.getByText(t.unknownLead)).toBeTruthy();
  expect(screen.getByText(t.addressee)).toBeTruthy();
  expect(screen.queryByRole("button", { name: t.changeLead })).toBeNull();
  expect(field()).toBeNull();
  expect(app.request).not.toHaveBeenCalled();
});

it("counts only dropped rooms and memberships", () => {
  const app = open([
    agents,
    [
      "rooms_snapshot",
      {
        rooms: [null, { id: "r1", name: "Team", representative_agent_id: false }],
        memberships: { bad: 8 },
      },
    ],
  ]);
  expect(app.link.lobby?.dropped).toBe(2);
  expect(screen.getByText(t.unknownLead)).toBeTruthy();
});

it("requires a named member, even for the lobby, but accepts cut lists", async () => {
  const app = open([
    agents,
    directory,
    rooms("a", { ...members, x: "r1" }, { snapshot_incomplete: true }),
  ]);
  expect(writing("A")).toBeTruthy();
  await choose();
  expect(screen.getByRole("dialog", { name: t.chooseLead("Team (r1)") })).toBeTruthy();
  expect(screen.getAllByRole("radio").map((e) => e.closest("label")!.textContent!.trim())).toEqual([
    t.noLead,
    "A (a)",
    "B (b)",
    "B (c)",
    "D (d)",
    "E (e)",
  ]);
  expect(radio("A (a)").checked).toBe(true);
  expect(radio("A (a)").autofocus).toBe(true);
  expect(screen.queryByText(t.current)).toBeNull();
  await fireEvent.click(radio("B (c)"));
  app.lead("d");
  await tick();
  expect(screen.getByText(t.current)).toBeTruthy();
  expect(
    within(screen.getByRole("dialog")).getByRole("status").textContent?.includes("D (d)"),
  ).toBeTruthy();
  expect(radio("B (c)").checked).toBe(true);
  app.push(rooms("d", { ...members, c: "r2" }));
  await tick();
  expect(radio("B (c) · " + t.unverified).disabled).toBe(true);
  expect(save().disabled).toBe(true);
  await fireEvent.click(radio(t.noLead));
  expect(save().disabled).toBe(false);
  app.push(rooms(undefined));
  await tick();
  expect(save().disabled).toBe(true);
  await fireEvent.click(button(en.matters.cancel));
  expect(app.request).not.toHaveBeenCalled();
});

it.each(["x", "w"])("shows an unverified ID %s and permits replacing it", async (id) => {
  open([agents, rooms(id, { ...members, x: "r1" })]);
  expect(screen.getByText(t.unverified)).toBeTruthy();
  expect(screen.getByText(id)).toBeTruthy();
  expect(field()).toBeNull();
  await choose();
  // "w" is in a list, so its name is known; "x" is in none.
  const row = id === "w" ? "W (w) · " + t.unverified : t.unverified + " (x)";
  expect(radio(row).disabled).toBe(true);
  expect(save().disabled).toBe(true);
  await fireEvent.click(radio("B (b)"));
  expect(save().disabled).toBe(false);
});

it("distinguishes a directory-only lead on a tile from a seat", async () => {
  const app = open([agents, directory, rooms("e"), ["status_line_snapshot", { agents: {} }]], "#/");
  expect(screen.getByRole("heading", { name: "Lead · E" })).toBeTruthy();
  expect(screen.queryByText(t.noLine)).toBeNull();
  const before = app.link.lobby!;
  expect(member({ ...before, deleted: new Set(["e"]) }, "r1", "e")).toBe(false);
  app.push(["agent_deleted", { agent_id: "e" }], directory);
  await tick();
  expect(screen.queryByRole("heading", { name: "Lead · E" })).toBeNull();
});

it.each([true, false])("changes the lobby from its controls, narrow %s", async (narrow) => {
  if (narrow) changeMedia("max-width: 640px");
  const app = open([agents, rooms("a", { ...members, w: "else" })], "#/");
  const heading = screen.getByRole("heading", { name: en.desks.waitingRoom });
  const lead = () => heading.closest("section")!.querySelector(".choice")?.textContent?.trim();
  expect(lead()).toBe(t.noLead);
  if (narrow) await fireEvent.click(button(en.desks.lobbyFold));
  await choose();
  expect(screen.getAllByRole("radio")).toHaveLength(1);
  app.lead(null, "lobby");
  app.push(rooms("a"));
  await tick();
  await fireEvent.click(radio("W (w)"));
  await fireEvent.click(save());
  expect(app.request.mock.calls).toEqual([[event, { room_id: "lobby", agent_id: "w" }]]);
  expect(lead()).toBe(t.noLead);
  app.lead("w", "lobby");
  await tick();
  expect(lead()).toBe("Lead · W (w)");
  expect(field()).toBeNull();
});

it("no role, no lead, even if sent or saved", async () => {
  const app = open();
  await choose();
  const submit = save();
  app.operator = false;
  submit.click();
  await tick();
  expect(screen.queryByRole("dialog")).toBeNull();
  expect(screen.queryByText(t.changeLead)).toBeNull();
  expect(screen.queryByText(t.lead)).toBeNull();
  expect(field()).toBeNull();
  app.router.place = { ...app.router.place, desk: null };
  await tick();
  expect(screen.queryByText(t.noLead)).toBeNull();
  expect(screen.queryByText(/Lead ·/)).toBeNull();
  expect(app.request).not.toHaveBeenCalled();
});

it.each([true, false])("waits for the snapshot, push first %s", async (first) => {
  const app = open();
  let resolve!: (outcome: Outcome) => void;
  const promise = new Promise<Outcome>((r) => (resolve = r));
  app.request.mockReturnValueOnce(promise);
  await choose();
  await fireEvent.click(radio("B (b)"));
  await fireEvent.click(save());
  expect(save().disabled).toBe(true);
  expect(button(en.matters.cancel).disabled).toBe(true);
  expect(radio("B (b)").disabled).toBe(true);
  expect(radio("A (a)").disabled).toBe(true);
  expect(radio(t.noLead).disabled).toBe(true);
  save().disabled = false;
  await fireEvent.click(save());
  if (first) {
    app.lead("b");
    app.lead("c");
    await tick();
    expect(document.querySelector(".seats a")?.getAttribute("title")).toBe("c");
  }
  resolve({ kind: "done", reply: { room_id: "r1", representative_agent_id: "b" } });
  await tick();
  await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
  expect(document.querySelector(".seats a")?.getAttribute("title")).toBe(first ? "c" : "a");
  expect(app.request.mock.calls).toEqual([[event, { room_id: "r1", agent_id: "b" }]]);
  if (!first) {
    app.lead("b");
    await tick();
    expect(writing("B")).toBeTruthy();
  }
  expect(localStorage.getItem(legacy)).toBe('{"r1":"c","lobby":"w"}');
});

it("sends an explicit clear, keeps a refusal and locks the stale view", async () => {
  const app = open();
  await choose();
  await fireEvent.click(radio(t.noLead));
  for (const reason of ["room_mismatch", "invalid_agent_id", "unknown_room"]) {
    app.request.mockResolvedValueOnce({ kind: "refused", reason });
    await fireEvent.click(save());
    expect((await screen.findByRole("alert")).textContent).toBe(i18n.reason(reason));
    expect(radio(t.noLead).checked).toBe(true);
    expect(app.request).toHaveBeenLastCalledWith(event, { room_id: "r1", agent_id: null });
  }
  app.link = { ...app.link, phase: "waiting" };
  await tick();
  expect(save().disabled).toBe(true);
  await fireEvent.click(button(en.matters.cancel));
  expect(change().disabled).toBe(true);
});

it("distinguishes a missing desk from a room list still on the way", async () => {
  const app = open();
  await choose();
  const status = within(screen.getByRole("dialog")).getByRole("status");
  app.reconnected([agents]);
  await tick();
  expect(status.textContent).toContain(en.rooms.unknown);
  expect(save().disabled).toBe(true);
  app.push(rooms("a", {}, { rooms: [] }));
  await tick();
  expect(status.textContent).toContain(t.gone);
  expect(save().disabled).toBe(true);
});

it("only offers No lead on an empty desk and sends an explicit null", async () => {
  const app = open([rooms(null, {})]);
  expect(screen.getByText(t.noLead)).toBeTruthy();
  expect(field()).toBeNull();
  await choose();
  expect(screen.getAllByRole("radio")).toHaveLength(1);
  expect(radio(t.noLead).checked).toBe(true);
  await fireEvent.click(save());
  expect(app.request.mock.calls).toEqual([[event, { room_id: "r1", agent_id: null }]]);
});

it("does not close the next dialog for a reply from a previous login", async () => {
  const app = open();
  let resolve!: (outcome: Outcome) => void;
  app.request.mockReturnValueOnce(new Promise<Outcome>((r) => (resolve = r)));
  await choose();
  await fireEvent.click(save());
  app.operator = false;
  await tick();
  app.nextLogin();
  app.operator = true;
  await tick();
  await choose();
  resolve({ kind: "done", reply: { room_id: "r1", representative_agent_id: "a" } });
  await new Promise((r) => setTimeout(r));
  expect(save().disabled).toBe(false);
  expect(app.request).toHaveBeenCalledOnce();
});

it("does not send if the form leaves the page during a submit", async () => {
  const app = open();
  const text = await input();
  const form = text.closest("form")!;
  form.addEventListener("submit", () => form.remove(), { capture: true });
  expect(await fireEvent.submit(form)).toBe(false);
  expect(form.isConnected).toBe(false);
  expect(app.request).not.toHaveBeenCalled();
});

it("does not submit from an input that went away", async () => {
  const app = open();
  const text = await input();
  const form = text.closest("form")!;
  app.lead(null);
  await tick();
  expect(form.isConnected).toBe(false);
  await fireEvent.submit(form);
  expect(app.request).not.toHaveBeenCalled();
});

it.each(["B (b)", t.noLead])(
  "names the attempted choice %s without replaying it on rejoin",
  async (label) => {
    const app = open();
    await choose();
    await fireEvent.click(radio(label));
    app.request.mockResolvedValueOnce({ kind: "unconfirmed" });
    await fireEvent.click(save());
    expect(app.reconnect).toHaveBeenCalledOnce();
    app.reconnected([agents, rooms("a")]);
    await tick();
    expect(writing("A")).toBeTruthy();
    expect(screen.getByText(t.uncertain("Team (r1)", label))).toBeTruthy();
    app.lead("b");
    await tick();
    expect(writing("B")).toBeTruthy();
    expect(app.request).toHaveBeenCalledOnce();
  },
);

it("pauses across B, C and clear, and only writes after an explicit choice", async () => {
  const app = open();
  const text = await input();
  app.workspace.write("b", "for B");
  await fireEvent.compositionStart(text);
  app.lead("b");
  await tick();
  expect(changed()).toBeTruthy();
  expect(field()).toBeNull();
  expect(document.activeElement?.tagName).toBe("H1");
  expect(path().map((a) => a.textContent!.trim())).toEqual([t.draft("A")]);
  expect(path()[0]?.getAttribute("href")).toBe("#/desk/r1/agent/a");
  await fireEvent.input(text, { target: { value: "late" } });
  await fireEvent.submit(text.closest("form")!);
  expect(app.request).not.toHaveBeenCalled();
  expect(button(t.write("B"))).toBeTruthy();
  app.lead("c");
  await tick();
  expect(field()).toBeNull();
  expect(path()).toHaveLength(1);
  app.lead(null);
  await tick();
  expect(changed()).toBeTruthy();
  expect(screen.queryByText(t.write("B"))).toBeNull();
  app.lead("b");
  await tick();
  await fireEvent.click(button(t.write("B")));
  expect(field()?.value).toBe("for B");
  expect(document.activeElement).toBe(field());
  expect(app.workspace.drafts.get("a")).toBe("for A");
  expect(path()).toHaveLength(0);
  expect(changed()).toBeNull();
});

it("ignores late input when opening B directly after the change", async () => {
  const app = open();
  const text = await input();
  app.workspace.write("b", "for B");
  app.lead("b");
  await tick();
  await fireEvent.input(text, { target: { value: "late" } });
  await fireEvent.click(button(t.write("B")));
  expect(field()?.value).toBe("for B");
  expect(app.workspace.drafts.get("b")).toBe("for B");
});

it("a return to A ends the pause, even after a clear or a cut list", async () => {
  const app = open();
  await input();
  app.lead(null);
  await tick();
  expect(changed()).toBeTruthy();
  expect(document.activeElement?.tagName).toBe("H1");
  app.push(rooms(undefined));
  await tick();
  expect(changed()).toBeNull();
  app.push(rooms("b", { ...members, b: "r2" }));
  await tick();
  expect(changed()).toBeTruthy();
  expect(screen.queryByText(t.write("B"))).toBeNull();
  app.lead("a");
  await tick();
  expect(field()?.value).toBe("for A");
  app.lead("c");
  await tick();
  expect(writing("B")).toBeTruthy();
});

it.each(["disconnected", "rejoining"])("does not announce a new lead while %s", async (what) => {
  const app = open();
  await input();
  if (what === "disconnected") app.push(["envelope", wire("a", { state: "disconnected" })]);
  else app.reconnected([agents]);
  await tick();
  expect(changed()).toBeNull();
  expect(field()).toBeNull();
  if (what === "disconnected") {
    expect(screen.getByText(t.leadAway("A"))).toBeTruthy();
    expect(screen.getByText(t.addressee)).toBeTruthy();
    expect(path()).toHaveLength(1);
    expect(path()[0]?.textContent?.trim()).toBe(t.draft("A"));
  }
  app.push(agents, rooms("a"));
  await tick();
  expect(changed()).toBeNull();
  expect(field()?.value).toBe("for A");
  app.lead("b");
  await tick();
  expect(writing("B")).toBeTruthy();
});

it.each([
  [
    "directory only",
    [
      ["directory", { entries: { a: { persona: { id: "a", name: "A" }, display_name: "A" } } }],
      rooms("a"),
    ],
  ],
  ["cut membership", [agents, rooms("a", { b: "r1" }, { snapshot_incomplete: true })]],
  ["missing lead field", [agents, rooms(undefined)]],
] as const)("leaves no empty paper when a focused empty input goes away: %s", async (_, events) => {
  const app = open();
  writing("A").focus();
  app.reconnected(events);
  await tick();
  expect(screen.getByText(t.addressee)).toBeTruthy();
  expect(document.querySelector(".talk")).toBeNull();
  app.lead(null);
  await tick();
  expect(changed()).toBeTruthy();
});

it("keeps a link for the draft alone when the lead field disappears", async () => {
  const app = open();
  await input();
  app.push(rooms(undefined));
  await tick();
  expect(changed()).toBeNull();
  expect(path().map((a) => a.getAttribute("href"))).toEqual(["#/desk/r1/agent/a"]);
});

it("keeps the pause through a new connection, but not another desk", async () => {
  const app = open();
  await input();
  app.reconnected([agents]);
  await tick();
  app.push(rooms("b"));
  await tick();
  expect(changed()).toBeTruthy();
  expect(path()).toHaveLength(1);
  expect(field()).toBeNull();
  app.router.place = { ...app.router.place, desk: "r2" };
  await tick();
  app.router.place = { ...app.router.place, desk: "r1" };
  await tick();
  expect(writing("B")).toBeTruthy();
});

it("a new role forgets a pause", async () => {
  const app = open();
  await input();
  app.lead("b");
  await tick();
  expect(field()).toBeNull();
  app.operator = false;
  await tick();
  app.operator = true;
  await tick();
  expect(writing("B")).toBeTruthy();
  expect(changed()).toBeNull();
});

it("a result alone gives A a link, deletion takes it away", async () => {
  const app = open();
  app.workspace.sends.set("a", { kind: "unconfirmed" });
  writing("A").focus();
  app.lead("b");
  await tick();
  expect(path()).toHaveLength(1);
  app.push(["agent_deleted", { agent_id: "a" }]);
  await tick();
  expect(path()).toHaveLength(0);
  expect(field()).toBeNull();
});

it("keeps focus away from the composer for a pointer click that did not focus the button", async () => {
  const app = open();
  await input();
  await choose();
  expect(document.activeElement?.closest("form")).toBeNull();
  app.lead("d");
  await tick();
  await fireEvent.click(button(en.matters.cancel));
  await tick();
  expect(document.activeElement).toBe(change());
});
