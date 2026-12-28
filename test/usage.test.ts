import { beforeEach, describe, expect, it } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import type { Json } from "../src/protocol/types";
import { barOf, markOf, usageOf, type UsageWindow } from "../src/ui/usage";
import { lineWords, windowName } from "../src/ui/usage-words";

const NOW = new Date(2026, 11, 28, 12, 0, 0).getTime();
const AT = new Date(2026, 11, 28, 17, 24, 0).getTime();

const read = (limits: unknown) => usageOf(limits, NOW);
const keys = (limits: unknown) => read(limits).map((window) => window.key);
/** The window of a five-hour limit with these fields. */
const five = (fields: Json) => read({ five_hour: fields })[0]!;
const week = (fields: Json) =>
  read({ seven_day: fields }).find((window) => window.key === "seven_day")!;

beforeEach(() => (i18n.locale = "en"));

describe("the windows that are shown", () => {
  it("are in the order of the table, and every other key is ignored", () => {
    const long = `seven_day_${"a".repeat(22)}`;
    const limits = Object.fromEntries(
      [
        "overage",
        "seven_day_sonnet",
        "seven_day_zeta",
        "seven_day_opus",
        long,
        "seven_day_a1",
        "seven_day_b",
        "seven_day",
        "five_hour",
        "other",
        "seven_day_",
        "seven_day_1a",
        "seven_day_Big",
        "seven_day_a-b",
        "seven_day_fable ",
        `seven_day_${"a".repeat(23)}`,
        "xseven_day_b",
      ].map((key) => [key, {}]),
    );
    expect(keys(limits)).toEqual([
      "five_hour",
      "seven_day",
      "seven_day_a1",
      long,
      "seven_day_b",
      "seven_day_zeta",
      "seven_day_opus",
      "seven_day_sonnet",
      "overage",
    ]);
  });

  it("leave out what is missing, but not the week", () => {
    for (const limits of [undefined, null, [], "x", 3, {}]) {
      expect(keys(limits), String(limits)).toEqual(["seven_day"]);
    }
    expect(keys({ five_hour: {}, overage: {} })).toEqual([
      "five_hour",
      "seven_day",
      "overage",
    ]);
  });

  it("take a window that is no JSON object as missing", () => {
    const limits = { five_hour: [], seven_day: null, overage: 3, seven_day_b: "x" };
    expect(read(limits)).toEqual([
      { key: "seven_day", state: "normal", share: null, reset: null },
    ]);
    expect(read({ seven_day: [] })).toEqual(read({}));
  });
});

describe("the share and the reset", () => {
  it.each([
    [0, 0],
    [0.8, 80],
    [1, 100],
    [1.4, 1],
    [79.4, 79],
    [79.5, 80],
    [100, 100],
    [140, 100],
    [-3, 0],
    [Number.NaN, null],
    [Number.POSITIVE_INFINITY, null],
    ["50", null],
    [undefined, null],
  ])("reads a utilization of %s as %s", (utilization, share) => {
    expect(five({ utilization }).share).toBe(share);
  });

  it.each([
    [1_000, 1_000_000],
    [1e12 - 1, (1e12 - 1) * 1000],
    [1e12, 1e12],
    [2e12, 2e12],
    [1e16, null],
    [Number.NaN, null],
    ["5", null],
  ])("reads resets_at %s as %s", (resets_at, reset) => {
    expect(five({ resets_at }).reset).toBe(reset);
  });

  it("counts the rounded share for the state", () => {
    expect(five({ utilization: 79.4 }).state).toBe("normal");
    expect(five({ utilization: 79.5 }).state).toBe("nearly");
    expect(five({ utilization: 0.8 }).state).toBe("nearly");
  });
});

describe("the state of a window", () => {
  const spent = { status: "rejected", utilization: 95 };

  it("is over only after the reset, and then before all else", () => {
    expect(five({ ...spent, resets_at: NOW - 1 }).state).toBe("over");
    expect(five({ ...spent, resets_at: NOW }).state).toBe("used");
    expect(five({ ...spent, resets_at: NOW + 1 }).state).toBe("used");
  });

  it("is used up, nearly used up, or normal", () => {
    expect(five({ status: "rejected" }).state).toBe("used");
    expect(five({ status: "rejected", utilization: 100 }).state).toBe("used");
    expect(five({ status: "allowed_warning" }).state).toBe("nearly");
    expect(five({ status: "allowed_warning", utilization: 0 }).state).toBe("nearly");
    expect(five({ utilization: 80 }).state).toBe("nearly");
    expect(five({ utilization: 79 }).state).toBe("normal");
    expect(five({ status: "allowed" }).state).toBe("normal");
  });
});

describe("the mark of a seat", () => {
  const mark = (limits: Json) => markOf(read(limits))?.key ?? null;
  const warning = { status: "allowed_warning" };

  it("takes a used up window before a larger share", () => {
    expect(
      mark({
        five_hour: { utilization: 99 },
        seven_day: { status: "rejected", utilization: 10 },
      }),
    ).toBe("seven_day");
  });

  it("takes the first of two used up windows, whatever their shares", () => {
    expect(
      mark({
        five_hour: { status: "rejected", utilization: 10 },
        seven_day: { status: "rejected", utilization: 90 },
      }),
    ).toBe("five_hour");
  });

  it("takes a known share before an unknown one, and a larger before a smaller", () => {
    expect(
      mark({ five_hour: warning, seven_day: { ...warning, utilization: 0 } }),
    ).toBe("seven_day");
    expect(
      mark({ five_hour: { utilization: 81 }, seven_day: { utilization: 95 } }),
    ).toBe("seven_day");
    expect(
      mark({ five_hour: { utilization: 95 }, seven_day: { utilization: 81 } }),
    ).toBe("five_hour");
  });

  it("takes the first of the same share", () => {
    expect(
      mark({ five_hour: { utilization: 90 }, seven_day: { utilization: 90 } }),
    ).toBe("five_hour");
    expect(mark({ five_hour: warning, seven_day: warning })).toBe("five_hour");
  });

  it("can be a weekly window of one model, but not those of two named ones", () => {
    expect(mark({ seven_day_fable: { utilization: 90 } })).toBe("seven_day_fable");
    for (const key of ["seven_day_opus", "seven_day_sonnet", "overage"]) {
      expect(mark({ [key]: { status: "rejected" } }), key).toBeNull();
    }
  });

  it("is none for a window that is normal or over", () => {
    expect(mark({ five_hour: { utilization: 50 } })).toBeNull();
    expect(mark({ five_hour: { utilization: 95, resets_at: NOW - 1 } })).toBeNull();
    expect(mark({})).toBeNull();
  });
});

describe("the bar and the words of a line", () => {
  const line = (window: UsageWindow) => [barOf(window), lineWords(window)];
  const reset = `resets ${i18n.dayTime(AT)}`;
  const spent = { status: "rejected", utilization: 95 };

  it("say that a window has been reset, and nothing of the old one", () => {
    expect(line(five({ ...spent, resets_at: NOW - 1 }))).toEqual([0, "Has been reset"]);
  });

  it("say the state, the share and the reset of a used up window", () => {
    expect(line(five({ status: "rejected" }))).toEqual([0, "Used up"]);
    expect(line(five({ ...spent, resets_at: AT }))).toEqual([
      95,
      `Used up · 95 % · ${reset}`,
    ]);
  });

  it("say the state, the share and the reset of a nearly used up window", () => {
    expect(line(five({ utilization: 0.85 }))).toEqual([85, "Nearly used up · 85 %"]);
    expect(line(five({ status: "allowed_warning" }))).toEqual([0, "Nearly used up"]);
    expect(line(five({ status: "allowed_warning", resets_at: AT }))).toEqual([
      0,
      `Nearly used up · ${reset}`,
    ]);
  });

  it("say what is known of a normal window", () => {
    expect(line(five({ utilization: 40 }))).toEqual([40, "40 %"]);
    expect(line(five({ resets_at: AT }))).toEqual([0, reset]);
    expect(line(five({ utilization: 40, resets_at: AT }))).toEqual([
      40,
      `40 % · ${reset}`,
    ]);
  });

  it("tell apart a week without data, with a reset only, and at 0", () => {
    expect(line(week({}))).toEqual([null, "No data yet"]);
    expect(line(week({ resets_at: AT }))).toEqual([0, reset]);
    expect(line(week({ utilization: 0 }))).toEqual([0, "0 %"]);
  });

  it("say that another window without data is not known", () => {
    expect(line(five({}))).toEqual([0, "Not known"]);
  });

  it("writes a reset with its month, day, hour and minute", () => {
    expect(i18n.dayTime(AT)).toMatch(/^Dec 28, 05:24\sPM$/);
    i18n.locale = "ja";
    expect(i18n.dayTime(AT)).toBe("12月28日 17:24");
  });

  it("has the names of the windows in both languages", () => {
    const all = [
      "five_hour",
      "seven_day",
      "seven_day_fable",
      "seven_day_opus",
      "overage",
    ];
    expect(all.map(windowName)).toEqual([
      "5 hours",
      "7 days",
      "7 days (Fable)",
      "7 days (Opus)",
      "Extra usage",
    ]);
    i18n.locale = "ja";
    expect(all.map(windowName)).toEqual([
      "5 時間",
      "7 日",
      "7 日 (Fable)",
      "7 日 (Opus)",
      "追加分",
    ]);
    expect(lineWords(five({ status: "rejected", utilization: 1 }))).toBe(
      "使い切りました · 100%",
    );
    expect([ja.limits.title, en.limits.title]).toEqual([
      "使用量の上限 (最後の報告の時点)",
      "Limits at the last report",
    ]);
  });
});
