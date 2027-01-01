// The list of the clients of the server; see docs/specs/connected-clients.md.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";

const t = en.clients;
const REFRESH = en.agentConversations.refresh;
const AGENTS: Events = [["snapshot", { agents: { a: wire("a") } }]];
const READ = ["list_clients", {}];
const client = (name: string, features: unknown[] = [], version: unknown = "1.0") => ({
  self: false,
  declaration: { name, version, features },
});
const OWN = { self: true, declaration: null };
const done = (clients: unknown): Outcome => ({ kind: "done", reply: { clients } });

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

function server(capabilities: Json = { client_list: "v1" }) {
  const app = new FakeApp("", AGENTS, capabilities);
  const waits: ((outcome: Outcome) => void)[] = [];
  app.request.mockImplementation(() => new Promise((resolve) => waits.push(resolve)));
  render(Root, { app: app.app });
  return {
    app,
    calls: app.request.mock.calls,
    async answer(index: number, outcome: Outcome): Promise<void> {
      waits[index]!(outcome);
      await Promise.resolve();
      await tick();
    },
  };
}
const opener = () => document.querySelector<HTMLButtonElement>('button[data-control="clients"]');
const dialog = () => screen.queryByRole("dialog", { name: t.title });
const open = async () => {
  const menu = screen.getByRole("button", { name: en.menu });
  if (menu.getAttribute("aria-expanded") !== "true") await fireEvent.click(menu);
  await fireEvent.click(opener()!);
};
const button = (name: string) => within(dialog()!).getByRole<HTMLButtonElement>("button", { name });
const rows = () =>
  within(dialog()!)
    .queryAllByRole("listitem")
    .map((row) => row.textContent!.replace(/\s+/g, " ").trim());
const status = () => within(dialog()!).getByRole("status").textContent!.trim();

it("is offered only by the capability, and reads nothing before a press", async () => {
  const s = server({ action_marker: "v1" });
  expect(opener()).toBeNull();
  s.app.link = { ...s.app.link, capabilities: { client_list: "v2" } };
  await tick();
  expect(opener()).toBeNull();
  s.app.link = { ...s.app.link, capabilities: { client_list: "v1" } };
  await tick();
  expect(opener()).not.toBeNull();
  expect(s.calls).toEqual([]);
});

it("shows every row in the order of the server, equal ones too", async () => {
  const s = server();
  await open();
  expect(status()).toBe(t.loading);
  const same = client("dash", ["panels.v1", "panels.v2", "x.v3"]);
  await s.answer(0, done([OWN, same, same, client("nvim"), { self: false, declaration: null }]));
  const drawn = "dash 1.0 Panels, Work tables, x.v3";
  const unnamed = t.unnamed;
  expect(rows()).toEqual([`${t.own} ${unnamed}`, drawn, drawn, `nvim 1.0 ${t.noFeature}`, unnamed]);
  expect(status()).toBe("5 clients");
  expect(dialog()!.textContent).toContain(t.note(i18n.time(Date.now())));
  expect(s.calls).toEqual([READ]);
});

it("counts only the latest read, and keeps the rows while it waits", async () => {
  const s = server();
  await open();
  await fireEvent.click(button(REFRESH));
  await s.answer(1, done([OWN, client("new")]));
  await s.answer(0, done([OWN, client("old")]));
  expect(rows()[1]).toContain("new");
  await fireEvent.click(button(REFRESH));
  expect(rows()).toHaveLength(2);
  expect(status()).toBe("");
  await s.answer(2, done([OWN]));
  expect(rows()).toHaveLength(1);
  expect(status()).toBe("1 client");
  expect(s.calls).toEqual([READ, READ, READ]);
});

it("drops the rows with the connection and reads once on the next one", async () => {
  const s = server();
  await open();
  await s.answer(0, done([OWN]));
  await fireEvent.click(button(REFRESH));
  s.app.link = { ...s.app.link, phase: "waiting" };
  await tick();
  expect(opener()).not.toBeNull();
  await s.answer(1, done([OWN, client("old")]));
  expect(status()).toBe(en.connection.waiting);
  expect(rows()).toEqual([]);
  expect(button(REFRESH).disabled).toBe(true);
  s.app.reconnected(AGENTS);
  await tick();
  expect(status()).toBe(t.loading);
  await s.answer(2, done([OWN, client("new")]));
  expect(rows()[1]).toContain("new");
  expect(s.calls).toEqual([READ, READ, READ]);
});

it("closes with the capability and does not open again by itself", async () => {
  const s = server();
  await open();
  const { capabilities } = s.app.link;
  s.app.link = { ...s.app.link, capabilities: {} };
  await tick();
  expect([dialog(), opener()]).toEqual([null, null]);
  await s.answer(0, done([OWN]));
  s.app.link = { ...s.app.link, capabilities };
  await tick();
  expect(dialog()).toBeNull();
  await open();
  expect(status()).toBe(t.loading);
  await fireEvent.click(button(en.agent.close));
  expect(dialog()).toBeNull();
  await s.answer(1, done([OWN]));
  await open();
  expect(rows()).toEqual([]);
});

it.each([
  ["no reply", { kind: "unconfirmed" }, t.failed],
  ["another refusal", { kind: "refused", reason: "forbidden" }, t.failed],
  ["no list", { kind: "refused", reason: "clients_unavailable" }, t.unavailable],
  ["no array", done({}), t.failed],
  ["no own row", done([client("a")]), t.failed],
  ["two own rows", done([OWN, OWN]), t.failed],
  ["a row that is none", done([OWN, null]), t.failed],
  ["no word whose it is", done([OWN, { declaration: null }]), t.failed],
  ["no declaration", done([OWN, { self: false }]), t.failed],
  ["a number as the name", done([OWN, client(1 as unknown as string)]), t.failed],
  ["a number as the version", done([OWN, client("a", [], 1)]), t.failed],
  ["a number as a feature", done([OWN, client("a", [1])]), t.failed],
  ["no features", done([OWN, { self: false, declaration: { name: "a", version: "1" } }]), t.failed],
] as [string, Outcome, string][])("fails as a whole for %s", async (_what, outcome, words) => {
  const s = server();
  await open();
  await s.answer(0, done([OWN]));
  await fireEvent.click(button(REFRESH));
  await s.answer(1, outcome);
  expect(status()).toBe(words);
  expect(rows()).toEqual([]);
  expect(s.app.reconnect).not.toHaveBeenCalled();
  await fireEvent.click(button(REFRESH));
  await s.answer(2, done([OWN]));
  expect(status()).toBe("1 client");
});
