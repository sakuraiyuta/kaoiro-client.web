import { describe, expect, it } from "vitest";
import { parsePanel, parsePanels } from "../src/protocol/panels";
import type { Json } from "../src/protocol/types";
import { done, example, part, partOf, rowOf, stagesOf, surfaceOf, V2 } from "./assignments";

const row = (more: Json = {}): Json => ({ ...example, text: "All of it", ...more });
const body = (surface: unknown, more: Json = {}) => parsePanel(row({ surface, ...more }))?.body;
const whole = { catalogId: null, text: "All of it" };
const notice = { catalogId: null, text: null };
const drawn = (value: Json) =>
  expect(body(surfaceOf([value]))).toMatchObject({ catalogId: V2, blocks: [value] });
const refused = (value: Json) =>
  expect(body(surfaceOf([value])), JSON.stringify(value)).toEqual(whole);
const withRow = (more: Json) => partOf({ rows: [rowOf(more)] });
const withCell = (cell: unknown) => withRow({ cells: [cell] });
const text = { component: "Text", text: "One" };
const table = {
  component: "Table",
  columns: ["a", "b"],
  rows: [["x", { mark: "plus", text: "y" }]],
};
const steps = {
  component: "Steps",
  items: [
    { state: "done", text: "x" },
    { state: "planned", text: "y", note: "z" },
  ],
};

describe("a surface of v2", () => {
  it("keeps the shared example with all its values", () => {
    expect(parsePanel(example)).toEqual({
      agentId: "desk.lead",
      reportedAt: "2026-12-30T03:00:59.987654Z",
      revision: 1,
      body: { catalogId: V2, title: "Release", blocks: [{ id: "b1", ...part }] },
    });
  });
  it("takes the parts of v1 beside exactly one Assignments, in any order", () => {
    for (const parts of [
      [partOf(), text, table, steps],
      [steps, table, text, partOf()],
      [text, text, partOf(), text],
    ])
      expect(body(surfaceOf(parts))).toMatchObject({ catalogId: V2, blocks: parts });
    for (const parts of [
      [text],
      [table, steps],
      [partOf(), partOf()],
      [partOf(), table, table],
      [partOf(), steps, steps],
      [partOf(), text, text, text, text],
      [],
    ])
      expect(body(surfaceOf(parts))).toEqual(whole);
  });
  it("is the only one that can have Assignments", () => {
    const v1 = V2.replace("v2", "v1");
    expect(body(surfaceOf([text], v1))).toMatchObject({ catalogId: v1 });
    for (const id of [v1, V2.replace("v2", "v3"), `${V2}/`, undefined])
      expect(body(surfaceOf([partOf()], id ?? null))).toEqual(whole);
  });
  it("needs exactly its own keys, at any depth", () => {
    const more = { action: "run" };
    const stage = stagesOf(1)[0]!;
    drawn(partOf());
    refused(partOf(more));
    refused(partOf({ stages: [{ ...stage, ...more }] }));
    refused(withRow(more));
    refused(withCell({ ...done, ...more }));
    refused(withCell({ state: "stopped", reason: "x", ...more }));
    for (const key of ["stages", "rows"]) refused(partOf({ [key]: undefined }));
    for (const key of ["key", "name"])
      refused(partOf({ stages: [{ ...stage, [key]: undefined }] }));
    for (const key of ["key", "title", "agent_id", "cells"]) refused(withRow({ [key]: undefined }));
    refused(partOf({ stages: [null] }));
    refused(partOf({ rows: [null] }));
  });
});

describe("the counts of an Assignments part", () => {
  const rows = (count: number, cells = [null] as unknown[]) =>
    Array.from({ length: count }, (_, i) => rowOf({ key: `r${i}`, cells }));

  it("are 1 to 6 stages and 1 to 20 rows with a cell for each stage", () => {
    for (const count of [1, 6]) {
      const cells = Array(count).fill(null);
      drawn(partOf({ stages: stagesOf(count), rows: rows(1, cells) }));
    }
    refused(partOf({ stages: [], rows: rows(1, []) }));
    refused(partOf({ stages: stagesOf(7), rows: rows(1, Array(7).fill(null)) }));
    drawn(partOf({ rows: rows(20) }));
    refused(partOf({ rows: [] }));
    refused(partOf({ rows: rows(21) }));
    for (const cells of [[], [null, null], null, "x"]) refused(withRow({ cells }));
  });
  it("have no limit together: the 10,240 bytes of a panel count only when it is written", () => {
    const cells = Array(6).fill({ ...done, source: "author" });
    const row = { title: "x".repeat(96), agent_id: "a".repeat(64), cells };
    const large = partOf({
      stages: stagesOf(6),
      rows: Array.from({ length: 20 }, (_, i) => rowOf({ key: `r${i}`, ...row })),
    });
    expect(JSON.stringify(surfaceOf([large])).length).toBeGreaterThan(10_240);
    drawn(large);
  });
  it("need distinct keys and names, compared exactly and each list by itself", () => {
    const stages = (...pairs: [string, string][]) =>
      partOf({
        stages: pairs.map(([key, name]) => ({ key, name })),
        rows: rows(1, Array(pairs.length).fill(null)),
      });
    drawn(stages(["a", "Name"], ["A", "name"]));
    refused(stages(["a", "x"], ["a", "y"]));
    refused(stages(["a", "x"], ["b", "x"]));
    drawn(partOf({ rows: [rowOf({ key: "s0" }), rowOf({ key: "S0" })] }));
    refused(partOf({ rows: [rowOf(), rowOf({ title: "Other" })] }));
  });
});

describe("the values of an Assignments part", () => {
  const stage = (more: Json) => partOf({ stages: [{ key: "k", name: "n", ...more }] });
  const list = (rows: unknown[][]) => ({ ...table, rows });
  /** Each place of a free value, with its limit in bytes. */
  const places: [string, number, (value: unknown) => Json][] = [
    ["name of a stage", 48, (name) => surfaceOf([stage({ name })])],
    ["title of a row", 96, (title) => surfaceOf([withRow({ title })])],
    ["reason to stop", 96, (reason) => surfaceOf([withCell({ state: "stopped", reason })])],
    ["reason to leave out", 96, (reason) => surfaceOf([withCell({ state: "skipped", reason })])],
    ["text", 384, (text) => surfaceOf([partOf(), { component: "Text", text }])],
    ["heading", 96, (x) => surfaceOf([partOf(), { ...table, columns: ["a", x] }])],
    ["cell", 256, (x) => surfaceOf([partOf(), list([["a", x]])])],
    ["marked cell", 256, (x) => surfaceOf([partOf(), list([["a", { mark: "equal", text: x }]])])],
    ["step", 256, (x) => surfaceOf([partOf(), { ...steps, items: [{ state: "done", text: x }] }])],
    [
      "note",
      256,
      (note) => surfaceOf([partOf(), { ...steps, items: [{ state: "done", text: "x", note }] }]),
    ],
  ];

  it.each(places)("a %s has one line of 1 to %i bytes", (_, max, make) => {
    for (const good of ["x", " ", "x".repeat(max), "あ".repeat(Math.floor(max / 3)), "<b>&amp;"])
      expect(body(make(good))).toMatchObject({ catalogId: V2 });
    const long = "あ".repeat(Math.floor(max / 3) + 1);
    for (const bad of ["", "x".repeat(max + 1), long, "a\nb", "a\u202eb", "a\u0000", 1, null])
      expect(body(make(bad)), JSON.stringify(bad)).toEqual(whole);
  });
  it("has the same limit for the title of the panel, which v1 does not have", () => {
    const of = (title: string, parts: Json[], id?: string) =>
      body(surfaceOf(parts, id), { title }) as { catalogId: string | null };
    for (const good of ["x".repeat(96), "あ".repeat(32)])
      expect(of(good, [partOf()]).catalogId).toBe(V2);
    for (const bad of ["", "x".repeat(97), "あ".repeat(33), "a\nb"])
      expect(of(bad, [partOf()])).toEqual(whole);
    const v1 = V2.replace("v2", "v1");
    for (const title of ["", "x".repeat(97)]) expect(of(title, [text], v1).catalogId).toBe(v1);
  });
  it("takes keys and agent IDs of plain letters, to the last character", () => {
    const key = (key: unknown) => [stage({ key }), withRow({ key })];
    for (const good of ["a", "A-z_0", "__proto__", "x".repeat(32)]) key(good).forEach(drawn);
    for (const bad of ["", "x".repeat(33), "a b", "a.b", "a\n", "あ", 1, null])
      key(bad).forEach(refused);
    for (const good of [null, "a", "a.B-c_0", "__proto__", "x".repeat(256)])
      drawn(withRow({ agent_id: good }));
    for (const bad of ["", "x".repeat(257), "a b", "a/b", "a\n", "あ", 1, false])
      refused(withRow({ agent_id: bad }));
  });
  it("takes a cell only in one of its three forms", () => {
    for (const state of ["done", "active"])
      for (const source of ["server", "author"]) drawn(withCell({ ...done, state, source }));
    for (const state of ["stopped", "skipped"]) drawn(withCell({ state, reason: "x" }));
    drawn(withCell(null));
    for (const bad of [
      "done",
      [],
      {},
      { state: "done" },
      { state: "done", reason: "x" },
      { state: "planned", reason: "x" },
      { ...done, state: "stopped" },
      { ...done, state: "planned" },
      { ...done, source: "agent" },
      { ...done, source: undefined },
      { state: "done", since: done.at },
    ])
      refused(withCell(bad));
  });
  it("takes a time only if it exists in UTC, to the second", () => {
    for (const at of [
      "2026-12-30T23:59:59Z",
      "2024-02-29T00:00:00Z",
      "0001-01-01T00:00:00Z",
      "9999-12-31T23:59:59Z",
    ])
      drawn(withCell({ ...done, at }));
    for (const at of [
      "2026-02-30T00:00:00Z",
      "2026-02-29T00:00:00Z",
      "2026-13-01T00:00:00Z",
      "2026-12-30T24:00:00Z",
      "2026-12-30T23:59:60Z",
      "0000-01-01T00:00:00Z",
      "2026-12-30T00:00:00+00:00",
      "2026-12-30T00:00:00.000Z",
      "2026-12-30T00:00:00",
      "2026-12-30T00:00:00Z\n",
      " 2026-12-30T00:00:00Z",
      "2026-12-30",
      Date.parse(done.at),
      null,
    ])
      refused(withCell({ ...done, at }));
  });
});

describe("what stands for a surface that cannot be drawn", () => {
  const unknown = surfaceOf([text], V2.replace("v2", "v3"));
  const broken = [surfaceOf([table, table], V2.replace("v2", "v1")), surfaceOf([text]), unknown];

  it.each([...broken, null, {}])("is the notice if the text is empty or not safe %#", (surface) => {
    expect(body(surface, { text: "a\n\nb" })).toEqual({ catalogId: null, text: "a\n\nb" });
    for (const text of ["", "a\u202eb", "a\tb"]) expect(body(surface, { text })).toEqual(notice);
  });
  it("is not asked for while the surface can be drawn", () => {
    for (const text of ["", "a\u202eb"])
      expect(body(surfaceOf([partOf()]), { text })).toMatchObject({ catalogId: V2 });
  });
  it("leaves the panels beside it", () => {
    const bad = row({ agent_id: "b", surface: surfaceOf([partOf({ rows: [] })]) });
    const panels = parsePanels([example, bad]);
    expect(panels?.get("desk.lead")?.body.catalogId).toBe(V2);
    expect(panels?.get("b")?.body).toEqual(whole);
    expect(parsePanels([example, { ...bad, title: undefined }])).toBeNull();
  });
});
