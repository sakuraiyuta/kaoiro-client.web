import type { Json } from "../src/protocol/types";

/** The shared example of kaoiro: protocol/fixtures/panels-v2.json at
 * 6de87d615e33890f71b6d8ffad9bc1cb7b60b84d. */
export const example = {
  agent_id: "desk.lead",
  revision: 1,
  reported_at: "2026-12-30T03:00:59.987654Z",
  title: "Release",
  surface: {
    version: "1.0",
    createSurface: {
      surfaceId: "panel",
      catalogId: "https://github.com/sakuraiyuta/kaoiro/catalogs/panels/v2",
      components: [
        {
          id: "root",
          component: "Column",
          children: ["b1"],
        },
        {
          id: "b1",
          component: "Assignments",
          stages: [
            {
              key: "plan",
              name: "Design",
            },
            {
              key: "build",
              name: "Build",
            },
            {
              key: "check",
              name: "Check",
            },
          ],
          rows: [
            {
              key: "app",
              title: "App",
              agent_id: "desk.writer",
              cells: [
                {
                  state: "done",
                  at: "2026-12-28T01:00:00Z",
                  source: "author",
                },
                {
                  state: "active",
                  at: "2026-12-30T03:00:59Z",
                  source: "server",
                },
                null,
              ],
            },
            {
              key: "docs",
              title: "Guide",
              agent_id: null,
              cells: [
                {
                  state: "skipped",
                  reason: "No change",
                },
                {
                  state: "stopped",
                  reason: 'Waiting for "App"',
                },
                null,
              ],
            },
          ],
        },
      ],
    },
  },
  text: 'Title: "Release"\nAssignments: Work | Agent | "Design" | "Build" | "Check"\nRow 1: "App" | "desk.writer" | Done 2026-12-28 01:00 UTC (author) | In progress 2026-12-30 03:00 UTC | Not started\nRow 2: "Guide" | Unassigned | Left out "No change" | Stopped "Waiting for \\"App\\"" | Not started',
};

const { surface } = example;
export const V2 = surface.createSurface.catalogId;
/** The Assignments part of the example, without its ID. */
export const { id: _, ...part } = surface.createSurface.components[1] as Json;

export function surfaceOf(parts: readonly Json[], catalogId: unknown = V2): Json {
  const children = parts.map((_, i) => `b${i + 1}`);
  const root = { id: "root", component: "Column", children };
  const components = [root, ...parts.map((part, i) => ({ id: children[i], ...part }))];
  return { version: "1.0", createSurface: { surfaceId: "panel", catalogId, components } };
}

export const done = { state: "done", at: "2026-12-28T01:00:00Z", source: "server" };
export const stagesOf = (count: number): Json[] =>
  Array.from({ length: count }, (_, i) => ({ key: `s${i}`, name: `Stage ${i}` }));
export const rowOf = (more: Json = {}): Json => ({
  key: "r",
  title: "Work",
  agent_id: null,
  cells: [null],
  ...more,
});
/** One row of one stage, unless something else is asked for. */
export const partOf = (more: Json = {}): Json => ({
  component: "Assignments",
  stages: stagesOf(1),
  rows: [rowOf()],
  ...more,
});
