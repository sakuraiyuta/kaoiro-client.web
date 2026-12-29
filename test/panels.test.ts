import { afterEach, describe, expect, it } from "vitest";
import { Connection, type TransportHandlers } from "../src/protocol/connection";
import { parsePanel, parsePanels } from "../src/protocol/panels";
import { sheetOf } from "../src/protocol/sheets";
import type { Json } from "../src/protocol/types";
import { at } from "./envelope";

// Surfaces from kaoiro protocol/fixtures/panels-v1.json at
// 4973aeed68d8a81d2652394690b23d2cdcd406c6.
const catalogId = "https://github.com/sakuraiyuta/kaoiro/catalogs/panels/v1";
const text = { component: "Text", text: "One" };
const steps = {
  component: "Steps",
  items: [
    { state: "done", text: "Plan" },
    { state: "active", text: "Test", note: "a | b" },
    { state: "planned", text: "Ship" },
  ],
};
const plus = { mark: "plus", text: "short" };
const table = {
  component: "Table",
  columns: ["Draft", "Time", "Risk"],
  rows: [
    ["A", plus, { mark: "minus", text: "high" }],
    ["B", { mark: "equal", text: "same" }, "low"],
  ],
};
function surface(...parts: Json[]) {
  const children = parts.map((_, i) => "b" + (i + 1));
  const root = { id: "root", component: "Column", children };
  const components = [root, ...parts.map((part, i) => ({ id: children[i], ...part }))];
  return { version: "1.0", createSurface: { surfaceId: "panel", catalogId, components } };
}
const small = surface(text);
const full = surface({ ...text, text: "<compare> \\ costs" }, table, steps, {
  ...text,
  text: "旧版を残す。",
});
const row = (agent_id = "a", more: Json = {}) => ({
  agent_id,
  revision: 1,
  reported_at: at(1),
  title: "Plan",
  surface: small,
  text: "first\n\nlast",
  ...more,
});
const fallback = { catalogId: null, text: row().text };
const body = (surface: unknown, more: Json = {}) =>
  parsePanel(row("a", { surface, ...more }))?.body;

describe("the v1 surface", () => {
  it.each([small, full])("keeps all checked parts in order", (input) => {
    expect(body(input)).toEqual({
      catalogId,
      title: "Plan",
      blocks: input.createSurface.components.slice(1),
    });
  });
  const made = small.createSurface;
  const root = made.components[0]!;
  const part = made.components[1]!;
  const create = (change: Json) => ({ ...small, createSurface: { ...made, ...change } });
  const changeRoot = (change: Json) => create({ components: [{ ...root, ...change }, part] });
  const marked = (value: unknown) =>
    surface({ ...table, columns: ["a", "b"], rows: [["x", value]] });
  const step = (value: unknown) => surface({ ...steps, items: [value] });
  const item = steps.items[0]!;
  const action = { action: "approve" };
  it.each(
    [
      null,
      [],
      { ...small, version: "1.1" },
      { version: "1.0" },
      { ...small, ...action },
      create({ surfaceId: "other" }),
      create({ catalogId: catalogId + "/" }),
      create(action),
      create({ components: null }),
      create({ components: [null, part] }),
      create({
        components: [root, { ...part, id: "b1", component: "Column", children: ["root"] }],
      }),
      surface(),
      surface(text, text, text, text, text),
      changeRoot(action),
      changeRoot({ id: "b1" }),
      changeRoot({ component: "Row" }),
      changeRoot({ children: [] }),
      changeRoot({ children: ["b1", "b2"] }),
      changeRoot({ children: ["root"] }),
      create({ components: [{ ...root, children: ["b2", "b1"] }, part, { ...part, id: "b2" }] }),
      create({ components: [root, null] }),
      surface({ ...text, id: "other" }),
      surface({ ...text, component: "Button" }),
      surface({ ...text, ...action }),
      surface({ ...text, text: { path: "/" } }),
      surface(table, table),
      surface(steps, steps),
      surface({ ...steps, ...action }),
      surface({ ...table, ...action }),
      surface({ ...table, columns: ["a"], rows: [["x"]] }),
      surface({ ...table, columns: Array(7).fill("a"), rows: [Array(7).fill("x")] }),
      surface({ ...table, columns: ["a", "b", false] }),
      surface({ ...table, rows: [] }),
      surface({ ...table, rows: Array(11).fill(table.rows[0]) }),
      surface({ ...table, rows: [["a", "b"]] }),
      surface({ ...table, rows: [["a", "b", "c", "d"]] }),
      marked(null),
      marked({ text: "x" }),
      marked({ ...plus, ...action }),
      marked({ ...plus, mark: "yes" }),
      marked({ ...plus, text: 0 }),
      surface({ ...steps, items: [] }),
      surface({ ...steps, items: Array(13).fill(item) }),
      step(null),
      step({ state: "done" }),
      step({ ...item, ...action }),
      step({ ...item, state: "ready" }),
      step({ ...item, text: [] }),
      step({ ...item, note: null }),
      step({ ...item, note: "ok", ...action }),
    ].map((input) => ({ input })),
  )("uses only the fallback for invalid surface %#", ({ input }) => {
    expect(body(input)).toEqual(fallback);
  });
  it("requires own keys, even if the object has the right number", () => {
    const inherited = Object.create({ version: "1.0" });
    Object.assign(inherited, { other: 1, createSurface: made });
    expect(body(inherited)).toEqual(fallback);
  });
  it("accepts both limits, repeated text, literal markup and URLs", () => {
    for (const width of [2, 6])
      for (const count of [1, 10]) {
        const columns = Array(width).fill("<a> https://example.org");
        const rows = Array(count).fill(columns);
        const items = Array(count === 1 ? 1 : 12).fill(item);
        expect(
          body(surface(text, text, { ...table, columns, rows }, { ...steps, items })),
        ).toMatchObject({ catalogId });
      }
    expect(body(surface({ ...text, text: "" }), { title: " ".repeat(50000) })).toMatchObject({
      catalogId,
    });
  });
  it("checks each line, but allows LF in fallback text", () => {
    for (const code of [
      0, 9, 10, 11, 31, 127, 128, 159, 0x61c, 0x200e, 0x200f, 0x2028, 0x2029, 0x202a, 0x202e,
      0x2066, 0x2069,
    ]) {
      const bad = "x" + String.fromCharCode(code);
      expect(body(full, { title: bad })).toEqual(fallback);
      for (const raw of [
        surface({ ...text, text: bad }),
        surface({ ...table, columns: ["a", "b", bad] }),
        marked(bad),
        marked({ ...plus, text: bad }),
        step({ ...item, text: bad }),
        step({ ...item, note: bad }),
      ])
        expect(body(raw)).toEqual(fallback);
      expect(body(null, { text: bad })).toEqual({
        catalogId: null,
        text: code === 10 ? bad : null,
      });
      expect(body(full, { text: bad })).toMatchObject({ catalogId });
    }
    const safe = " ~\u00a0\u061b\u061d\u200d\u2010\u2027\u202f\u2065\u206a";
    expect(body(small, { title: safe })).toMatchObject({ catalogId });
  });
});

describe("a list of panels", () => {
  it("keeps the list with any safe revision and a bad surface, ignoring extra fields", () => {
    const panels = parsePanels([
      row("__proto__", { revision: Number.MIN_SAFE_INTEGER, surface: null }),
      row("constructor", { revision: Number.MAX_SAFE_INTEGER, extra: true }),
    ]);
    expect(panels?.get("__proto__")?.body).toEqual(fallback);
    expect(panels?.get("constructor")).toEqual({
      agentId: "constructor",
      reportedAt: at(1),
      revision: Number.MAX_SAFE_INTEGER,
      body: body(small),
    });
    expect(
      parsePanels([row("", { title: "", text: "", reported_at: "", revision: 0 })])?.size,
    ).toBe(1);
  });
  it("distinguishes missing, empty and unreadable, rejecting the whole broken list", () => {
    expect(parsePanels(undefined)).toBeUndefined();
    expect(parsePanels([])).toEqual(new Map());
    for (const bad of [null, {}, false, "unavailable", [row(), row()], [null]])
      expect(parsePanels(bad)).toBeNull();
    for (const key of Object.keys(row())) {
      const missing: Json = row("c");
      delete missing[key];
      expect(parsePanels([row(), row("b"), missing])).toBeNull();
      if (key !== "surface") expect(parsePanels([row("a", { [key]: null })])).toBeNull();
    }
    for (const revision of [1.1, 2 ** 53, "1"])
      expect(parsePanels([row("a", { revision })])).toBeNull();
  });
});

describe("panels on the live connection", () => {
  const all = { matters: "v1", state_sheet: "v1", panels: "v1" };
  const here = { room_id: "r", target: "m" };
  const report = { ...row(), display_name: "A", reached: "first", course: [] };
  const update = { ...here, removed: [], row: row("a", { title: "new", revision: 2 }) };
  let connection: Connection;
  let on: TransportHandlers;
  let reads: Json[];
  const lobby = () => connection.view.lobby!;
  const sheet = (room = "r") => sheetOf(lobby(), room);
  const ready = (room = "r") => {
    const current = sheet(room);
    if (current.kind !== "ready") throw Error(current.kind);
    return current;
  };
  const change = (payload: unknown) => on.event("panel_changed", payload);
  const request = (room = "r") => reads.findLast((p) => p.room_id === room)?.request_id;
  const give = (panels: unknown, more: Json = {}) =>
    on.event("state_sheet_snapshot", {
      ...here,
      request_id: request(),
      rows: [report],
      panels,
      ...more,
    });
  const rooms = (ids = ["r"]) =>
    on.event("rooms_snapshot", { rooms: ids.map((id) => ({ id, name: id })), memberships: {} });
  const matters = (id: string | null = "m", title = "Name") =>
    on.event("matters_snapshot", {
      matters:
        id === null
          ? []
          : [
              {
                id,
                title,
                room_id: "r",
                room_name: null,
                opened_at: at(1),
                closed_at: null,
                goal: null,
              },
            ],
    });
  async function join(capabilities: Json = all, early = false) {
    reads = [];
    connection = new Connection({
      fetchTicket: async () => ({ kind: "ticket", ticket: "t" }),
      open: (_, handlers) => {
        on = handlers;
        return {
          push: async (name, payload) => {
            if (name === "read_state_sheet") reads.push(payload);
            return { kind: "ok", reply: {} };
          },
          offer: () => "sent",
          close: () => {},
        };
      },
      onChange: () => {},
      onUnauthorized: () => {},
    });
    connection.start();
    await Promise.resolve();
    await Promise.resolve();
    if (!early) on.joined(capabilities);
    rooms();
    matters();
    on.event("snapshot", { agents: {} });
    if (early) {
      give([row()], { request_id: "early" });
      change(update);
      on.joined(capabilities);
    }
  }
  afterEach(() => connection.stop());

  it.each([{}, { ...all, matters: undefined }, { ...all, state_sheet: "v2" }])(
    "never reads without sheets %j",
    async (caps) => {
      await join(caps, true);
      give([row()], { request_id: "late" });
      change(update);
      expect(reads).toEqual([]);
      expect(lobby().sheets.rooms.size).toBe(0);
    },
  );
  it.each([undefined, "v2"])(
    "ignores snapshots and target changes with panels %s",
    async (panels) => {
      await join({ ...all, panels }, true);
      give([row()]);
      change({ ...update, target: "elsewhere" });
      change({ ...here, unavailable: true });
      expect(ready().panels).toBeUndefined();
      expect(ready().rows[0]?.reached).toBe("first");
      expect(reads).toHaveLength(2);
    },
  );
  it("keeps reports and panels independently, by author and room, in delivery order", async () => {
    await join(all, true);
    change(update);
    expect(sheet().kind).toBe("unconfirmed");
    give([row("l")], {
      room_id: "lobby",
      target: "none:room:lobby",
      request_id: request("lobby"),
      rows: [],
    });
    give([row("a", { revision: 8 }), row("b"), row("__proto__")]);
    const first = ready();
    change({ ...update, removed: ["b", "a"] });
    expect([...ready().panels!.keys()]).toEqual(["__proto__", "a"]);
    expect(ready().panels!.get("a")).toMatchObject({ revision: 2, body: { title: "new" } });
    expect(first.panels!.size).toBe(3);
    change({ ...update, row: row("__proto__") });
    expect([...ready().panels!.keys()]).toEqual(["a", "__proto__"]);
    expect(ready().rows).toBe(first.rows);
    const saved = ready().panels;
    on.event("state_sheet_changed", {
      ...here,
      removed: [],
      row: { ...report, reached: "updated" },
    });
    expect(ready().panels).toBe(saved);
    expect(ready().rows[0]!.reached).toBe("updated");
    change({ ...update, row: row("a", { surface: null }) });
    expect(ready().panels!.get("a")?.body).toEqual(fallback);
    expect(ready("lobby").panels!.has("l")).toBe(true);
    on.event("agent_deleted", { agent_id: "a" });
    expect(ready().panels!.has("a")).toBe(true);
    expect(lobby().dropped).toBe(0);
  });
  it("accepts a change after an empty baseline but ignores malformed changes", async () => {
    await join();
    give([]);
    const before = ready();
    for (const value of [
      null,
      {},
      { ...update, room_id: 2 },
      { ...update, room_id: "missing" },
      { ...update, unavailable: false, target: null, row: {} },
      { ...update, target: 2 },
      { ...update, removed: null },
      { ...update, removed: [1] },
      { ...update, target: "different", row: {} },
      { ...here, unavailable: false },
    ])
      change(value);
    expect(ready()).toBe(before);
    expect(lobby().dropped).toBe(0);
    change(update);
    expect(ready().panels!.size).toBe(1);
    change({ ...here, unavailable: true });
    change(update);
    expect(ready().panels).toBeNull();
    expect(ready().rows).toHaveLength(1);
    on.event("state_sheet_reset", {});
    expect(sheet().kind).toBe("unconfirmed");
    give([row()], { rows: [{}] });
    expect(ready().panels!.size).toBe(1);
    expect(lobby().dropped).toBe(1);
  });
  it.each(
    [undefined, "unavailable", [row(), row("b"), { ...row("c"), title: undefined }]].map(
      (panels) => ({ panels }),
    ),
  )("needs a new baseline after %j", async ({ panels }) => {
    await join();
    give(panels);
    change(update);
    expect(ready().panels).toBe(panels === undefined ? undefined : null);
    expect(ready().rows).toHaveLength(1);
    expect(lobby().dropped).toBe(0);
    change({ ...update, target: "other" });
    expect(sheet().kind).toBe("unconfirmed");
  });
  it.each([update, { unavailable: true }])(
    "asks again just for a different target %j",
    async (payload) => {
      await join();
      const old = request();
      give([row()]);
      change({ ...here, ...payload, target: "other" });
      expect(sheet()).toEqual({ kind: "unconfirmed" });
      expect(reads.map((r) => r.room_id)).toEqual(["lobby", "r", "r"]);
      give([row()], { request_id: old });
      expect(sheet().kind).toBe("unconfirmed");
      give([]);
      expect(ready().panels).toEqual(new Map());
      on.event("state_sheet_snapshot", { ...here, unavailable: true });
      expect(sheet()).toEqual({ kind: "unavailable" });
    },
  );
  it("drops both on a new matter or loss of a room, connection or role", async () => {
    await join();
    give([row()]);
    const first = ready();
    matters("m", "Renamed");
    expect(ready()).toBe(first);
    matters(null);
    const gap = request();
    expect(sheet().kind).toBe("unconfirmed");
    matters("n");
    give([row()], { target: "n" });
    matters(null);
    give([row()], { target: "none:room:r", request_id: gap });
    expect(sheet().kind).toBe("unconfirmed");
    give([row()], { target: "none:closed:n" });
    expect(ready().panels!.size).toBe(1);
    rooms([]);
    expect(sheet().kind).toBe("unconfirmed");
    rooms();
    give([row()], { target: "none:closed:n" });
    expect(ready().panels!.size).toBe(1);
    const old = on;
    old.ended();
    expect(lobby().sheets.rooms.size).toBe(0);
    connection.retryNow();
    await Promise.resolve();
    await Promise.resolve();
    on.joined({});
    rooms();
    on.event("snapshot", { agents: {} });
    old.event("panel_changed", update);
    expect(lobby().sheets.rooms.size).toBe(0);
    connection.stop();
    expect(connection.view.lobby).toBeNull();
  });
});
