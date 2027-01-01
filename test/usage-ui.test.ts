import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/app.svelte";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import type { PushReply, TransportHandlers } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import { parsePlace } from "../src/ui/router.svelte";
import Root from "../src/ui/Root.svelte";
import { wire } from "./envelope";
import { FakeApp, type Events } from "./fake-app.svelte";
import { changeMedia, matching } from "./setup";

const { transports } = vi.hoisted(() => ({
  transports: [] as { on: TransportHandlers }[],
}));
vi.mock("../src/protocol/channel", () => ({
  channelTransport: () => (_: string, on: TransportHandlers) => {
    transports.push({ on });
    const push = () => new Promise<PushReply>(() => {});
    return { push, offer: () => "sent", close: () => {} };
  },
}));

const NARROW = "max-width: 640px";
/** A wide window that has no room for the usage lines below the head. */
const LOW = "max-height: 800px";
const NOW = new Date(2026, 11, 28, 12, 0, 0).getTime();
const MINUTE = 60_000;

/** An agent with these limits, in a state as the server sends it. */
const agent = (id: string, rate_limits?: Json, more: Json = {}) =>
  wire(id, { ext: rate_limits === undefined ? {} : { rate_limits }, ...more });

const events = (...agents: Json[]): Events => [
  [
    "rooms_snapshot",
    {
      rooms: [{ id: "lobby" }, { id: "r1", name: "Team" }],
      memberships: Object.fromEntries(agents.map((a) => [a.agent_id, "r1"])),
    },
  ],
  ["snapshot", { agents: Object.fromEntries(agents.map((a) => [a.agent_id, a])) }],
];

const nearly = (utilization: number, reset: number) => ({
  utilization,
  resets_at: (NOW + reset) / 1000,
});

function open(hash: string, agents: Json[], operator = true, phone: boolean | string = false) {
  matching.clear();
  if (phone) matching.add(phone === true ? NARROW : phone);
  const fake = new FakeApp(hash, events(...agents), {});
  fake.operator = operator;
  render(Root, {
    app: Object.assign(fake, { logOut: vi.fn(), retry: vi.fn() }).app,
  });
  return fake;
}

const goTo = (fake: FakeApp, hash: string) => {
  fake.router.place = parsePlace(hash);
  return tick();
};
const change = async (fake: FakeApp, next: Json) => {
  fake.push(["envelope", next]);
  await tick();
};
/** Opens the settings of the agent on a phone, or closes them. */
async function settings() {
  const modal = screen.queryByRole("dialog", { name: en.settings.heading("A") });
  const control = modal
    ? within(modal).getByRole("button", { name: en.agent.close })
    : screen.getByRole("button", { name: en.settings.title });
  await fireEvent.click(control);
  await later(0);
}
async function later(ms: number) {
  await vi.advanceTimersByTimeAsync(ms);
  await tick();
}

const AGENT = "#/desk/r1/agent/a";
const DESK = "#/desk/r1";
const text = (element: Element) => element.textContent!.replace(/\s+/g, " ").trim();
const seat = (name = "A") =>
  screen.getByRole("link", { name: en.agent.openTalk(name), hidden: true });
/** What the seat says below the state of its agent. */
const marks = (name = "A") => [...seat(name).querySelectorAll(".state")].slice(1).map(text);
const head = () => text(document.querySelector("dialog header p")!);
const lists = () => screen.queryAllByRole("list", { name: en.limits.title, hidden: true });
const rows = () =>
  within(lists()[0]!)
    .getAllByRole("listitem", { hidden: true })
    .map((line) =>
      [...line.children]
        .filter((part) => !part.classList.contains("bar"))
        .map(text)
        .join(" | "),
    );
const bars = () =>
  within(lists()[0]!)
    .getAllByRole("listitem", { hidden: true })
    .map((line) => line.querySelector<HTMLElement>(".bar > span")?.style.width);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(async () => {
  cleanup();
  // The clock stops when nobody reads it any more, one microtask later.
  await tick();
  matching.clear();
  vi.useRealTimers();
  Reflect.deleteProperty(document, "visibilityState");
});

describe("the lines of the page of an agent", () => {
  it("have a name, a bar and words, under their heading", async () => {
    const limits = {
      five_hour: { status: "rejected", utilization: 1 },
      seven_day_fable: { utilization: 40 },
      overage: {},
    };
    open(AGENT, [agent("a", limits)]);
    await tick();
    expect(rows()).toEqual([
      "5 hours | Used up · 100%",
      "7 days | No data yet",
      "7 days (Fable) | 40%",
      "Extra usage | Not known",
    ]);
    expect(bars()).toEqual(["100%", undefined, "40%", "0%"]);
  });

  it.each([
    ["a phone", NARROW],
    ["a low wide window", LOW],
  ])("are inside the settings on %s, and not in the head", async (_, media) => {
    open(AGENT, [agent("a", {})], true, media);
    await tick();
    await settings();
    const [list] = lists();
    expect(list!.closest("dialog")).toBe(
      screen.getByRole("dialog", { name: en.settings.heading("A") }),
    );
    expect(list!.closest("header")).toBeNull();
    expect(lists()).toHaveLength(1);
  });

  it("are drawn when the settings are opened, with that time", async () => {
    open(AGENT, [agent("a", { five_hour: nearly(95, 5_000) })], true, true);
    await tick();
    expect(lists()).toEqual([]);
    await later(10_000);
    await settings();
    expect(rows()[0]).toBe("5 hours | Has been reset");
  });

  it("are drawn again each time the settings are opened", async () => {
    open(AGENT, [agent("a", { five_hour: nearly(95, 15_000) })], true, true);
    await tick();
    await settings();
    expect(rows()[0]).toContain("Nearly used up · 95%");
    await settings();
    expect(lists()).toEqual([]);
    await later(20_000);
    await settings();
    expect(rows()[0]).toBe("5 hours | Has been reset");
  });

  it("are below the head on a wide page, beside each other with the context", async () => {
    open(AGENT, [agent("a", {}, { ext: { rate_limits: {}, context: { used_percentage: 85 } } })]);
    await tick();
    const list = lists()[0]!;
    const header = document.querySelector("dialog header")!;
    expect(list.closest("header")).toBeNull();
    expect(header.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // The use of the context is a line of the list, and the head does not say it again.
    expect(text(list.querySelector("li")!)).toBe(en.agent.context(85));
    expect(text(header)).not.toContain(en.agent.context(85));
  });

  it("stand beside each other in a wide window, with and without a context", async () => {
    for (const phone of [false, true]) {
      open(AGENT, [agent("a", { five_hour: { utilization: 0.4 } })], true, phone);
      if (phone) await settings();
      await tick();
      expect(lists()[0]!.classList.contains("beside"), `phone ${phone}`).toBe(!phone);
      cleanup();
    }
  });

  it("has a shorter word on the seat than on the line, in Japanese", async () => {
    i18n.locale = "ja";
    open(AGENT, [agent("a", { five_hour: { status: "rejected" } })]);
    await tick();
    const list = screen.getByRole("list", { name: ja.limits.title, hidden: true });
    expect(text(list)).toContain("5 時間 使い切りました");
    const link = screen.getByRole("link", { name: ja.agent.openTalk("A"), hidden: true });
    expect(text(link)).toContain("5 時間: 使い切り");
    expect(text(link)).not.toContain("使い切りました");
  });

  it("are written in Japanese", async () => {
    i18n.locale = "ja";
    open(AGENT, [agent("a", { five_hour: { utilization: 85 } })]);
    await tick();
    const list = screen.getByRole("list", { name: ja.limits.title, hidden: true });
    expect(text(list)).toContain("5 時間 残りわずか · 85%");
    expect(text(list)).toContain("7 日 まだ報告がありません");
  });
});

describe("who sees them", () => {
  const limits = { five_hour: { utilization: 95 } };

  describe.each([
    ["a wide page", false],
    ["a phone", true],
  ])("on %s", (_, phone) => {
    const nothing = () => {
      expect(lists()).toEqual([]);
      expect(marks()).toEqual([]);
      expect(head()).not.toContain("5 hours");
    };

    it("is an operator, not a viewer", async () => {
      open(AGENT, [agent("a", limits)], false, phone);
      await tick();
      nothing();
    });

    it("is nobody for an agent that went away, also one that had them", async () => {
      const gone = agent("a", limits, { state: "disconnected" });
      open(AGENT, [gone], true, phone);
      await tick();
      // A phone draws the lines only while the settings are open.
      if (phone) await settings();
      nothing();
      cleanup();
      const fake = open(AGENT, [agent("a", limits)], true, phone);
      await tick();
      if (phone) await settings();
      expect([marks(), lists().length]).toEqual([["5 hours: 95%"], 1]);
      await change(fake, agent("a", undefined, { state: "disconnected" }));
      nothing();
    });
  });

  it("has only the week for an agent that never reported limits", async () => {
    open(AGENT, [agent("a")]);
    await tick();
    expect(rows()).toEqual(["7 days | No data yet"]);
    expect(marks()).toEqual([]);
  });

  it("forgets the numbers with a state that has none, as a new page does", async () => {
    const fake = open(AGENT, [agent("a", limits)]);
    await tick();
    expect(marks()).toEqual(["5 hours: 95%"]);
    await change(fake, agent("a"));
    const open_ = [rows(), marks()];
    expect(open_).toEqual([["7 days | No data yet"], []]);
    cleanup();
    open(AGENT, [agent("a")]);
    await tick();
    expect([rows(), marks()]).toEqual(open_);
  });
});

describe("a low wide window", () => {
  const context = () =>
    agent("a", {}, { ext: { rate_limits: {}, context: { used_percentage: 40 } } });

  it("keeps a use of the context in sight for a viewer, who has no settings", async () => {
    open(AGENT, [context()], false, LOW);
    await tick();
    expect(lists()).toEqual([]);
    expect(text(document.querySelector("dialog header")!)).toContain(en.agent.context(40));
    expect(screen.queryByRole("button", { name: en.settings.title })).toBeNull();
  });

  it("says the usage in one place, also across the height with the settings open", async () => {
    const value = context();
    open(AGENT, [value], true, LOW);
    await tick();
    await settings();
    const places = () => [
      lists().length,
      document.body.textContent!.split(en.agent.context(40)).length - 1,
    ];
    for (const media of [[LOW], [], [LOW], []]) {
      changeMedia(...media);
      await tick();
      expect(places(), media.join()).toEqual([1, 1]);
    }
  });
});

describe("the mark", () => {
  it.each([
    ["a phone", NARROW],
    ["a low wide window", LOW],
  ])("is on the seat below the other words, and in the head of %s", async (_, media) => {
    const ext = {
      context: { used_percentage: 85 },
      rate_limits: { five_hour: { status: "rejected" } },
    };
    open(AGENT, [wire("a", { ext })], true, media);
    await tick();
    expect(marks()).toEqual([en.agent.context(85), "5 hours: used up"]);
    expect(head()).toBe(`Idle · ${en.agent.context(85)} · 5 hours: used up`);
  });

  it("is not in the head of a wide page, which has the lines", async () => {
    open(AGENT, [agent("a", { five_hour: { status: "rejected" } })]);
    await tick();
    expect(head()).toBe("Idle");
  });

  it("says nearly used up when no share is known", async () => {
    open(DESK, [agent("a", { five_hour: { status: "allowed_warning" } })]);
    await tick();
    expect(marks()).toEqual(["5 hours: nearly used up"]);
  });

  it("is on the seats of the waiting room", async () => {
    matching.clear();
    const waiting: Events = [
      ["rooms_snapshot", { rooms: [{ id: "lobby" }], memberships: { a: "lobby" } }],
      ["snapshot", { agents: { a: agent("a", { seven_day: { utilization: 90 } }) } }],
    ];
    const fake = new FakeApp("#/", waiting, {});
    render(Root, { app: fake.app });
    await tick();
    expect(marks()).toEqual(["7 days: 90%"]);
  });
});

describe("the time", () => {
  const two = {
    five_hour: nearly(95, 30_000),
    seven_day: nearly(90, 10 * MINUTE),
  };

  it("passes on the seat of a desk with no agent open, to the next window", async () => {
    open(DESK, [agent("a", two)]);
    await tick();
    expect(marks()).toEqual(["5 hours: 95%"]);
    await later(MINUTE);
    expect(marks()).toEqual(["7 days: 90%"]);
    await later(10 * MINUTE);
    expect(marks()).toEqual([]);
  });

  it("passes on a line without a new report", async () => {
    open(AGENT, [agent("a", { five_hour: nearly(95, 30_000) })]);
    await tick();
    expect(rows()[0]).toContain("Nearly used up · 95%");
    await later(MINUTE);
    expect(rows()[0]).toBe("5 hours | Has been reset");
    expect(bars()[0]).toBe("0%");
  });

  it("passes in the head of a phone with closed settings", async () => {
    open(AGENT, [agent("a", { five_hour: nearly(95, 30_000) })], true, true);
    await tick();
    expect(head()).toBe("Idle · 5 hours: 95%");
    await later(MINUTE);
    expect(head()).toBe("Idle");
  });

  it("is that of the moment for a page that is opened between two looks", async () => {
    const fake = open(DESK, [agent("a", { five_hour: nearly(95, 5_000) })]);
    await tick();
    await later(10_000);
    expect(marks()).toEqual(["5 hours: 95%"]);
    await goTo(fake, AGENT);
    expect(rows()[0]).toBe("5 hours | Has been reset");
  });

  it("is that of the moment when a state arrives between two looks", async () => {
    const limits = { five_hour: nearly(95, 5_000) };
    const fake = open(AGENT, [agent("a", limits)]);
    await tick();
    await later(10_000);
    expect(marks()).toEqual(["5 hours: 95%"]);
    await change(fake, agent("a", limits, { seq: 2 }));
    expect(marks()).toEqual([]);
    expect(rows()[0]).toBe("5 hours | Has been reset");
  });

  const hide = (state: "visible" | "hidden") => {
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => state,
    });
    document.dispatchEvent(new Event("visibilitychange"));
    return tick();
  };

  it("is that of the moment when the page is shown again", async () => {
    open(DESK, [agent("a", { five_hour: nearly(95, 5_000) })]);
    await tick();
    vi.setSystemTime(NOW + 10_000);
    await hide("hidden");
    expect(marks()).toEqual(["5 hours: 95%"]);
    await hide("visible");
    expect(marks()).toEqual([]);
  });

  it("is looked at by one clock for the whole client", async () => {
    const interval = vi.spyOn(globalThis, "setInterval");
    const agents = ["a", "b", "c"].map((id) => agent(id, two));
    const fake = open(AGENT, agents, true, true);
    await tick();
    await goTo(fake, DESK);
    // Let jsdom deliver selectionchange from focusing the desk heading.
    // Keep the clock running here so cleanup still has to stop it immediately.
    await later(0);
    await goTo(fake, AGENT);
    expect(interval.mock.calls.filter(([, ms]) => ms === MINUTE)).toHaveLength(1);
    cleanup();
    await tick();
    expect(vi.getTimerCount()).toBe(0);
    // The next one who reads it starts it again.
    await later(MINUTE);
    open(DESK, [agent("a", two)]);
    await tick();
    expect(vi.getTimerCount()).toBe(1);
    expect(marks()).toEqual(["7 days: 90%"]);
    await later(10 * MINUTE);
    expect(marks()).toEqual([]);
  });

  it("also tells that the login ends soon", async () => {
    const fake = new FakeApp("#/", events(agent("a")), {});
    Object.assign(fake.session, { expiresAt: NOW + 12 * 60 * MINUTE + 30_000 });
    render(Root, { app: fake.app });
    await tick();
    expect(screen.queryByText(en.connection.expiring)).toBeNull();
    await later(MINUTE);
    expect(screen.queryByText(en.connection.expiring)).not.toBeNull();
  });
});

describe("the client as it is started", () => {
  const LOGIN = "kaoiro-client-ng.login.1";
  let stop: () => void;
  beforeEach(() => {
    transports.length = 0;
    sessionStorage.clear();
    vi.stubGlobal("fetch", async () => new Response(JSON.stringify({ ticket: "t" })));
    localStorage.setItem(
      LOGIN,
      JSON.stringify({
        id: "1",
        token: "t",
        role: "operator",
        user: "x:y",
        approvedAt: NOW,
        receivedAt: NOW,
        expiresAt: NOW + 86_400_000,
      }),
    );
  });
  afterEach(() => {
    stop();
    vi.unstubAllGlobals();
    location.hash = "";
  });

  it("shows the limits of the state it received, and follows the clock", async () => {
    location.hash = DESK;
    const app = new App();
    stop = app.start();
    await later(0);
    const on = transports.at(-1)!.on;
    on.joined({ action_marker: "v1", matters: "v1" });
    for (const [name, body] of events(agent("a", { five_hour: nearly(95, 30_000) }))) {
      on.event(name, body);
    }
    await later(1_000);
    render(Root, { app });
    await later(0);
    expect(marks()).toEqual(["5 hours: 95%"]);
    await later(MINUTE);
    expect(marks()).toEqual([]);
  });
});
