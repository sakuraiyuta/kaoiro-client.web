import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { App } from "../src/app.svelte";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { Orders } from "../src/orders.svelte";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import { modal } from "../src/ui/focus";
import Login from "../src/ui/Login.svelte";
import { lastAnswer, listingOf } from "../src/ui/order";
import Root from "../src/ui/Root.svelte";
import { watchSwipes, type Neighbours } from "../src/ui/swipe";
import { at, log, message, permission, question, result, wire } from "./envelope";
import { FakeApp, state, type Events } from "./fake-app.svelte";

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
    this.dispatchEvent(new Event("close"));
  };
  vi.stubGlobal("scrollTo", vi.fn());
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const ROOMS: [string, unknown] = [
  "rooms_snapshot",
  {
    rooms: [
      { id: "lobby", name: null },
      { id: "r1", name: "Zebra" },
      { id: "r2", name: "Ant" },
      { id: "r3", name: "Mole" },
    ],
    memberships: { b: "r1", a: "r1", c: "r2", d: "r3", gone: "r2", w: "lobby" },
  },
];
const snapshot = (...agents: Json[]): [string, unknown] => [
  "snapshot",
  { agents: Object.fromEntries(agents.map((agent) => [agent.agent_id, agent])) },
];
const past = (agents: Record<string, Json[]>): [string, unknown] => ["history", { agents }];
const ALL = snapshot(...["a", "b", "c", "d", "w"].map((id) => wire(id)));
const DIRECTORY: [string, unknown] = [
  "directory",
  {
    entries: {
      gone: { persona: { id: "mio", name: "Mio", sprite_set: "mio" }, display_name: "Gone" },
    },
  },
];

function open(hash: string, events: Events, answer?: (event: string) => Promise<Outcome>) {
  const request = vi.fn<(event: string, payload: Json) => Promise<Outcome>>(
    answer ?? (async () => ({ kind: "done", reply: { member_count: 1, closing_count: 0 } })),
  );
  const fake = new FakeApp(hash, events, { action_marker: "v1", matters: "v1" }, request);
  render(Root, { app: fake.app });
  return fake;
}

describe("conversation width", () => {
  it("keeps keyboard changes for the next conversation when storage refuses", async () => {
    vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1440);
    const write = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage disabled", "SecurityError");
    });
    open("#/agent/a", [ALL, ROOMS]);
    const grip = () => screen.getByRole("separator", { name: en.agent.width });
    expect(grip().getAttribute("aria-valuenow")).toBe("560");
    await fireEvent.keyDown(grip(), { key: "ArrowLeft" });
    expect(grip().getAttribute("aria-valuenow")).toBe("576");
    expect(write).toHaveBeenCalledWith("kaoiro-client-ng.conversation-width", "576");
    cleanup();
    open("#/agent/b", [ALL, ROOMS]);
    expect(grip().getAttribute("aria-valuenow")).toBe("576");
    await fireEvent.keyDown(grip(), { key: "Enter" });
    expect(grip().getAttribute("aria-valuenow")).toBe("560");
  });

  it("keeps a drag made on the second click and still resets on two short clicks", async () => {
    const width = vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1440);
    open("#/agent/a", [ALL, ROOMS]);
    const grip = screen.getByRole("separator", { name: en.agent.width });
    Object.defineProperty(grip, "setPointerCapture", { value: vi.fn() });
    const gesture = (type: string, clientX: number) => {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX });
      Object.defineProperties(event, {
        isPrimary: { value: true },
        pointerType: { value: "mouse" },
        pointerId: { value: 1 },
      });
      grip.dispatchEvent(event);
    };
    gesture("pointerdown", 880);
    gesture("pointerup", 880);
    await tick();
    gesture("pointerdown", 880);
    gesture("pointermove", 730);
    gesture("pointerup", 730);
    await tick();
    expect(grip.getAttribute("aria-valuenow")).toBe("710");
    await fireEvent.dblClick(grip);
    expect(grip.getAttribute("aria-valuenow")).toBe("710");

    for (let click = 0; click < 2; click++) {
      gesture("pointerdown", 730);
      gesture("pointerup", 730);
    }
    await fireEvent.dblClick(grip);
    expect(grip.getAttribute("aria-valuenow")).toBe("560");
    width.mockRestore();
  });

  it.each(["altKey", "ctrlKey", "shiftKey", "metaKey"])(
    "does not resize or claim a key with %s",
    async (modifier) => {
      const width = vi.spyOn(document.documentElement, "clientWidth", "get").mockReturnValue(1440);
      open("#/agent/a", [ALL, ROOMS]);
      const grip = screen.getByRole("separator", { name: en.agent.width });
      for (const key of ["ArrowLeft", "ArrowRight", "Home", "End"]) {
        const event = new KeyboardEvent("keydown", {
          key,
          [modifier]: true,
          bubbles: true,
          cancelable: true,
        });
        await fireEvent(grip, event);
        expect(event.defaultPrevented).toBe(false);
        expect(grip.getAttribute("aria-valuenow")).toBe("560");
      }
      width.mockRestore();
    },
  );
});

describe("the order of desks and agents", () => {
  const listing = (events: Events, choice: Json = {}, operator = true) => {
    localStorage.setItem("kaoiro-client-ng.orders", JSON.stringify(choice));
    const fake = new FakeApp("", events, {});
    fake.operator = operator;
    const { desks, answers } = listingOf(fake.app, fake.link.lobby!);
    return {
      answers,
      desks: desks.map(({ room }) => room.id),
      seats: desks.find(({ room }) => room.id === "r1")!.seats.map(({ agentId }) => agentId),
      absent: desks.flatMap(({ absent }) => absent),
    };
  };
  const answered = past({
    a: [result("a", 1, false)],
    b: [result("b", 3, false), log("b", 9)],
    d: [result("d", 2, false)],
    gone: [result("gone", 5, false)],
  });

  it("puts what waits first by default, and agents by name", () => {
    const { desks, seats } = listing([snapshot(wire("b"), wire("a"), permission("d", "p")), ROOMS]);
    expect(desks).toEqual(["r3", "r1", "r2"]);
    expect(seats).toEqual(["a", "b"]);
  });

  it("orders by name", () => {
    expect(listing([ALL, ROOMS], { desks: "name" }).desks).toEqual(["r2", "r3", "r1"]);
  });

  it("orders by the latest answer, also of an agent known only by name", () => {
    const { desks, seats } = listing([ALL, ROOMS, DIRECTORY, answered], {
      desks: "answer",
      agents: "answer",
    });
    expect(desks).toEqual(["r2", "r1", "r3"]);
    expect(seats).toEqual(["b", "a"]);
  });

  it("puts those without an answer last, by name and then by id", () => {
    const twins = snapshot(
      wire("a", { display_name: "Same" }),
      wire("b", { display_name: "Same" }),
      wire("e", { display_name: "First" }),
      wire("f", { display_name: "Zoe" }),
    );
    const rooms: [string, unknown] = [
      "rooms_snapshot",
      { rooms: [{ id: "r1", name: "T" }], memberships: { a: "r1", b: "r1", e: "r1", f: "r1" } },
    ];
    const { seats } = listing([twins, rooms, past({ f: [result("f", 1, false)] })], {
      agents: "answer",
    });
    expect(seats).toEqual(["f", "e", "a", "b"]);
  });

  it("orders equal times by name", () => {
    const same = past({ a: [result("a", 1, false)], b: [result("b", 1, false)] });
    expect(listing([ALL, ROOMS, same], { agents: "answer" }).seats).toEqual(["a", "b"]);
  });

  it("takes only the end of an own turn for an answer, also a failed one", () => {
    const lobby = state([
      past({
        a: [result("a", 2, true), log("a", 5), message("b", "a", 7)],
        b: [log("b", 5)],
        c: [result("d", 4, false)],
      }),
    ]);
    expect(lastAnswer(lobby, "a")).toBe(at(2));
    expect(lastAnswer(lobby, "b")).toBeNull();
    expect(lastAnswer(lobby, "c")).toBeNull();
    expect(lastAnswer(lobby, "nobody")).toBeNull();
  });

  it("falls back to the default without transcripts, and keeps the choice", () => {
    const choice = { desks: "answer", agents: "answer" };
    for (const [events, operator] of [
      [[ALL, ROOMS], true],
      [[ALL, ROOMS, answered], false],
    ] as const) {
      const { desks, seats, answers } = listing(events, choice, operator);
      expect(answers).toBe(false);
      expect(desks).toEqual(["r1", "r2", "r3"]);
      expect(seats).toEqual(["a", "b"]);
      expect(new Orders(localStorage).desks).toBe("answer");
    }
  });

  it("takes a stored value that is not known for the default", () => {
    for (const stored of ["{", "[]", '{"desks":"created","agents":7}']) {
      localStorage.setItem("kaoiro-client-ng.orders", stored);
      const orders = new Orders(localStorage);
      expect([orders.desks, orders.agents]).toEqual(["waiting", "name"]);
    }
  });

  it("is chosen on the page, changes at once and is kept", async () => {
    const fake = open("#/", [ALL, ROOMS, answered]);
    const tiles = () =>
      screen.getAllByRole("heading", { level: 2 }).flatMap((heading) => {
        const link = heading.querySelector("a");
        return link === null ? [] : [link.textContent];
      });
    await fireEvent.change(screen.getByLabelText(en.orders.desks), { target: { value: "answer" } });
    expect(tiles()).toEqual(["Zebra", "Mole", "Ant"]);
    fake.push(["envelope", result("c", 20, false)]);
    await tick();
    expect(tiles()).toEqual(["Ant", "Zebra", "Mole"]);
    expect(new Orders(localStorage).desks).toBe("answer");
  });

  it("does not offer the latest answer before the history is there", () => {
    open("#/", [ALL, ROOMS]);
    expect(screen.queryByRole("option", { name: en.orders.answer })).toBeNull();
  });

  it("keeps the list to choose a lead by name", async () => {
    localStorage.setItem("kaoiro-client-ng.orders", '{"agents":"answer"}');
    open("#/desk/r1", [ALL, ROOMS, answered]).lead(null);
    await tick();
    await fireEvent.click(screen.getByRole("button", { name: en.desk.changeLead }));
    const options = screen.getAllByRole("radio");
    expect(options.slice(1).map((option) => (option as HTMLInputElement).value)).toEqual([
      "a",
      "b",
    ]);
  });
});

/** In jsdom every element lies at 0, 0 without a size, so any other point is beside it. */
const BESIDE = { clientX: 30, clientY: 30 };

function pointer(target: Element, type: string, more: object = {}): void {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, ...BESIDE, ...more });
  Object.defineProperty(event, "isPrimary", { value: true });
  target.dispatchEvent(event);
}

async function clickBeside(dialog: Element, more: object = {}): Promise<void> {
  pointer(dialog, "pointerdown", more);
  pointer(dialog, "click", more);
  await tick();
}

const dialogs = () => screen.queryAllByRole<HTMLDialogElement>("dialog");
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

/** Whether the page keeps this Escape from the browser, which would close a dialog with it. */
function refusesEscape(target: Element = document.body, more: object = {}): boolean {
  const init = { key: "Escape", bubbles: true, cancelable: true, ...more };
  return !target.dispatchEvent(new KeyboardEvent("keydown", init));
}

describe("Escape at a dialog", () => {
  const RESETS = snapshot(
    wire("a", {
      ext: {
        session_capabilities: {
          supports_session_reset: true,
          session_reset_modes: ["new", "clear"],
        },
      },
    }),
  );

  it("does nothing while a request is under way, however often it is pressed", async () => {
    let answer!: (outcome: Outcome) => void;
    open("#/desk/r1/agent/a", [RESETS, ROOMS], () => new Promise((done) => (answer = done)));
    // It closes the conversation, and a confirmation that did not send anything yet.
    expect(refusesEscape()).toBe(false);
    await press(en.settings.title);
    await press(en.settings.newSession);
    expect(refusesEscape()).toBe(false);
    const confirm = within(dialogs().at(-1)!).getAllByRole("button").at(-1)!;
    await fireEvent.click(confirm);
    // The button that was pressed is off now, and the focus can be on the page.
    for (let i = 0; i < 4; i += 1) expect(refusesEscape()).toBe(true);
    expect(refusesEscape(confirm)).toBe(true);
    // The list of a select closes first.
    const select = dialogs().at(-1)!.appendChild(document.createElement("select"));
    expect(refusesEscape(select)).toBe(true);
    vi.spyOn(select, "matches").mockImplementation((selector) => selector === "select:open");
    expect(refusesEscape(select)).toBe(false);
    expect(refusesEscape(document.body, { key: "a" })).toBe(false);
    expect(refusesEscape(document.body, { isComposing: true })).toBe(false);
    answer({ kind: "refused", reason: "busy" });
    await vi.waitFor(() => expect(refusesEscape()).toBe(false));
  });

  it("goes by the dialog on top alone", () => {
    const [below, top] = [0, 1].map(() =>
      document.body.appendChild(document.createElement("dialog")),
    );
    const dropBelow = modal(
      () => false,
      () => true,
    )(below!);
    expect(refusesEscape()).toBe(true);
    const dropTop = modal(() => false)(top!);
    expect(refusesEscape()).toBe(false);
    dropTop();
    expect(refusesEscape()).toBe(true);
    dropBelow();
    expect(refusesEscape()).toBe(false);
    below!.remove();
    top!.remove();
  });

  it("is over with the dialog, also if the browser tells of its end later", async () => {
    open("#/desk/r1", [ALL, ROOMS], () => new Promise(() => {}));
    await press(en.roomActions.rename);
    const field = screen.getByRole("textbox", { name: en.roomActions.nameLabel });
    await fireEvent.input(field, { target: { value: "Zebras" } });
    await press(en.matters.save);
    expect(refusesEscape()).toBe(true);
    const dialog = dialogs()[0]!;
    const showModal = vi.spyOn(dialog, "showModal");
    dialog.dispatchEvent(new Event("close"));
    expect(showModal).toHaveBeenCalledOnce();
    dialog.remove();
    dialog.dispatchEvent(new Event("close"));
    expect(showModal).toHaveBeenCalledOnce();
    cleanup();
    expect(refusesEscape()).toBe(false);
  });
});

describe("a click beside a dialog", () => {
  it("closes a conversation and keeps the text", async () => {
    const { router, workspace } = open("#/desk/r1/agent/a", [ALL, ROOMS]);
    workspace.write("a", "unsent");
    await clickBeside(dialogs()[0]!);
    expect(router.closeAgent).toHaveBeenCalledOnce();
    expect(workspace.drafts.get("a")).toBe("unsent");
  });

  it("does nothing while a stop has no outcome", async () => {
    let answer!: (outcome: Outcome) => void;
    const working = snapshot(wire("a", { state: "thinking" }));
    const { router, request } = open(
      "#/agent/a",
      [working, ROOMS],
      () => new Promise((done) => (answer = done)),
    );
    await press(en.agent.stop);
    const stop = screen.getByRole<HTMLButtonElement>("button", { name: en.agent.stop });
    expect(stop.disabled).toBe(true);
    stop.disabled = false;
    await fireEvent.click(stop);
    expect(request).toHaveBeenCalledOnce();
    await clickBeside(dialogs()[0]!);
    expect(router.closeAgent).not.toHaveBeenCalled();
    answer({ kind: "unconfirmed" });
    await screen.findByText(en.agent.stopped.unconfirmed);
    await clickBeside(dialogs()[0]!);
    expect(router.closeAgent).toHaveBeenCalledOnce();
  });

  it.each([
    ["from inside", { clientX: 0, clientY: 0 }, {}, "pointerdown"],
    ["that ends inside", {}, { clientX: 0, clientY: 0 }, "pointerdown"],
    ["of another button", { button: 2 }, {}, "pointerdown"],
    ["that never began", {}, {}, "nothing"],
  ])("does nothing for a press %s", async (_, down, up, type) => {
    const { router } = open("#/agent/a", [ALL, ROOMS]);
    const [dialog] = dialogs();
    if (type !== "nothing") pointer(dialog!, type, down);
    pointer(dialog!, "click", up);
    expect(router.closeAgent).not.toHaveBeenCalled();
  });

  it("does nothing after a drag or a cancelled touch", async () => {
    const { router } = open("#/agent/a", [ALL, ROOMS]);
    const [dialog] = dialogs();
    for (const [type, more] of [
      ["pointermove", { clientX: 30, clientY: 60 }],
      ["pointercancel", {}],
    ] as const) {
      pointer(dialog!, "pointerdown");
      pointer(dialog!, type, more);
      pointer(dialog!, "click");
    }
    expect(router.closeAgent).not.toHaveBeenCalled();
    pointer(dialog!, "pointerdown");
    pointer(dialog!, "pointermove", { clientX: 33, clientY: 33 });
    pointer(dialog!, "click");
    expect(router.closeAgent).toHaveBeenCalledOnce();
  });

  it("closes a lead choice only while it is unchanged", async () => {
    open("#/desk/r1", [ALL, ROOMS]).lead(null);
    await tick();
    await press(en.desk.changeLead);
    await fireEvent.click(screen.getByRole("radio", { name: "B (b)" }));
    await clickBeside(dialogs()[0]!);
    expect(dialogs()).toHaveLength(1);
    await fireEvent.click(screen.getByRole("radio", { name: en.desk.noLead }));
    await clickBeside(dialogs()[0]!);
    expect(dialogs()).toHaveLength(0);
  });

  it("closes a form only while it is as it was", async () => {
    open("#/desk/r1", [ALL, ROOMS]);
    await press(en.roomActions.rename);
    const field = screen.getByRole("textbox", { name: en.roomActions.nameLabel });
    await fireEvent.input(field, { target: { value: "Zebras" } });
    await clickBeside(dialogs()[0]!);
    expect(dialogs()).toHaveLength(1);
    await fireEvent.input(field, { target: { value: "Zebra" } });
    await clickBeside(dialogs()[0]!);
    expect(dialogs()).toHaveLength(0);
  });

  it("never closes a confirmation, nor the dialog below it", async () => {
    const { router } = open("#/desk/r1/agent/a", [
      snapshot(
        wire("a", {
          ext: {
            session_capabilities: {
              supports_session_reset: true,
              session_reset_modes: ["new", "clear"],
            },
          },
        }),
      ),
      ROOMS,
    ]);
    await press(en.settings.title);
    await press(en.settings.newSession);
    expect(dialogs()).toHaveLength(3);
    await clickBeside(dialogs()[1]!);
    await clickBeside(dialogs()[0]!);
    expect(dialogs()).toHaveLength(3);
    expect(router.closeAgent).not.toHaveBeenCalled();
    // The one on top closes between the press and the release.
    pointer(dialogs().at(-1)!, "pointerdown");
    await fireEvent.click(
      within(dialogs().at(-1)!).getByRole("button", { name: en.matters.cancel }),
    );
    expect(dialogs()).toHaveLength(2);
    pointer(dialogs()[0]!, "click");
    expect(router.closeAgent).not.toHaveBeenCalled();
  });

  describe("on a request", () => {
    const WAITS = snapshot(question("a", "q1"), permission("b", "p1"));
    const begin = async (answer?: () => Promise<Outcome>) => {
      const fake = open("#/", [WAITS, ROOMS], answer);
      await press(en.waiting.look);
      return fake;
    };
    const isOpen = async () => {
      await clickBeside(dialogs()[0]!);
      return dialogs().length === 1;
    };

    it("closes it while the agent waits, and answers nothing", async () => {
      const { request } = await begin();
      expect(await isOpen()).toBe(false);
      expect(request).not.toHaveBeenCalled();
      expect(screen.getByRole("button", { name: en.waiting.look })).toBeTruthy();
    });

    it("keeps it when the request is over, changed or the connection is lost", async () => {
      const fake = await begin();
      const { link } = fake;
      fake.push(["envelope", wire("b")]);
      expect(await isOpen()).toBe(true);
      fake.link = link;
      fake.push(["envelope", permission("b", "p1", { input: { command: "rm" } })]);
      expect(await isOpen()).toBe(true);
      fake.link = { ...link, phase: "waiting" };
      expect(await isOpen()).toBe(true);
      fake.link = link;
      expect(await isOpen()).toBe(false);
    });

    it("is judged at the release", async () => {
      const fake = await begin();
      pointer(dialogs()[0]!, "pointerdown");
      fake.push(["envelope", wire("b")]);
      await tick();
      pointer(dialogs()[0]!, "click");
      await tick();
      expect(dialogs()).toHaveLength(1);
    });

    it.each([
      ["passed on", { kind: "done", reply: {} }, true],
      ["perhaps passed on", { kind: "unconfirmed" }, true],
      ["refused", { kind: "refused", reason: "forbidden" }, false],
    ] as const)("knows an answer that was %s", async (_, outcome, stays) => {
      await begin(async () => outcome as Outcome);
      await press(en.cards.deny);
      await tick();
      expect(await isOpen()).toBe(stays);
    });
  });
});

describe("the focus", () => {
  it.each(["desk", "login", "elsewhere"])("waits for a missing page heading: %s", async (next) => {
    const fake = new FakeApp("#/desk/r1/agent/a", [ALL], { matters: "v1" });
    fake.push([
      "matters_snapshot",
      {
        matters: [
          {
            id: "m1",
            room_id: "r1",
            room_name: "Zebra",
            title: "Ship",
            goal: null,
            opened_at: "2026-01-01T00:00:00Z",
            closed_at: null,
          },
        ],
      },
    ]);
    const view = render(Root, { app: fake.app });
    expect(dialogs()).toHaveLength(1);
    fake.router.place.agent = null;
    await tick();
    const secondary = document.querySelector("main h2");
    expect(secondary).toBeTruthy();
    expect(document.activeElement).not.toBe(secondary);
    await fireEvent.click(screen.getByRole("button", { name: en.menu }));
    const other = screen.getByRole("button", { name: en.ownCss.title });
    if (next === "elsewhere") other.focus();
    if (next === "login") {
      const signedOut = new FakeApp("#/", [], {});
      Object.assign(signedOut.session, { kind: "logged_out", ended: true, failure: null });
      await view.rerender({ app: signedOut.app });
    } else fake.push(ROOMS);
    await tick();
    const target =
      next === "elsewhere"
        ? other
        : document.querySelector(next === "login" ? "#login-title" : "main h1");
    expect(target).toBeTruthy();
    await vi.waitFor(() => expect(document.activeElement).toBe(target));
  });

  it("returns to the desk heading after opening a conversation by address", async () => {
    const fake = open("#/desk/r1/agent/a", [ALL, ROOMS]);
    expect(dialogs()).toHaveLength(1);
    const heading = screen.getByRole("heading", { level: 1, name: "Zebra" });
    const focus = vi.spyOn(heading, "focus");
    fake.router.place.agent = null;
    await tick();
    await vi.waitFor(() => expect(document.activeElement).toBe(heading));
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it("goes back to what opened a dialog", async () => {
    open("#/desk/r1", [ALL, ROOMS]);
    const button = screen.getByRole("button", { name: en.roomActions.rename });
    button.focus();
    await fireEvent.click(button);
    screen.getByRole("textbox", { name: en.roomActions.nameLabel }).focus();
    await press(en.matters.cancel);
    await vi.waitFor(() => expect(document.activeElement).toBe(button));
  });

  it("goes to the heading of the page if what had it is gone", async () => {
    const fake = open("#/desk/r1", [ALL, ROOMS]);
    screen.getByRole("link", { name: en.agent.openTalk("B") }).focus();
    fake.push(["agent_deleted", { agent_id: "b" }]);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: "Zebra" })),
    );
  });

  /** A browser takes the focus from a control that becomes disabled; jsdom leaves it there. */
  async function leftByTheBrowser(button: HTMLButtonElement) {
    expect(button.disabled).toBe(true);
    button.disabled = false;
    button.blur();
    button.disabled = true;
    await new Promise((done) => setTimeout(done));
    expect(document.activeElement).toBe(document.body);
  }

  const working = snapshot(wire("a", { state: "thinking" }));

  it("goes on after a pressed button that the browser left, once the button is gone", async () => {
    let answer!: (outcome: Outcome) => void;
    const fake = open("#/agent/a", [working, ROOMS], () => new Promise((done) => (answer = done)));
    const stop = screen.getByRole<HTMLButtonElement>("button", { name: en.agent.stop });
    stop.focus();
    await fireEvent.click(stop);
    await leftByTheBrowser(stop);
    // The reply can come first and enable the button again.
    answer({ kind: "done", reply: {} });
    await tick();
    fake.push(["envelope", wire("a", { state: "waiting_input" })]);
    await vi.waitFor(() => expect(document.activeElement).toBe(dialogs()[0]!.querySelector("h2")));
  });

  it("goes to the heading of the page when a pressed mark is gone", async () => {
    const marks = (...ids: string[]): [string, unknown] => [
      "action_marker_snapshot",
      {
        agents: { a: ids.map((id) => ({ id, reason: "look", updated_at: at(1) })) },
        requests: {},
      },
    ];
    const fake = new FakeApp(
      "#/",
      [ALL, ROOMS, marks("m1")],
      { action_marker: "v1", action_marker_clear: "v1" },
      vi.fn(() => new Promise<Outcome>(() => {})),
    );
    render(Root, { app: fake.app });
    const done = screen.getByRole<HTMLButtonElement>("button", { name: en.waiting.clear });
    done.focus();
    await fireEvent.click(done);
    await leftByTheBrowser(done);
    fake.push(marks());
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { level: 1, name: en.desks.title }),
      ),
    );
  });

  it("does not follow a control that the person left", async () => {
    const fake = open("#/agent/a", [working, ROOMS]);
    const stop = screen.getByRole<HTMLButtonElement>("button", { name: en.agent.stop });
    stop.focus();
    stop.blur();
    await new Promise((done) => setTimeout(done));
    fake.push(["envelope", wire("a", { state: "waiting_input" })]);
    await new Promise((done) => setTimeout(done));
    expect(screen.queryByRole("button", { name: en.agent.stop })).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it("does not follow a disabled control that the person pressed away from", async () => {
    const fake = open("#/agent/a", [working, ROOMS], () => new Promise(() => {}));
    const stop = screen.getByRole<HTMLButtonElement>("button", { name: en.agent.stop });
    stop.focus();
    await fireEvent.click(stop);
    await leftByTheBrowser(stop);
    await fireEvent.pointerDown(document.body);
    fake.push(["envelope", wire("a", { state: "waiting_input" })]);
    await new Promise((done) => setTimeout(done));
    expect(screen.queryByRole("button", { name: en.agent.stop })).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it("still follows what keeps the focus through a press elsewhere", async () => {
    const fake = open("#/desk/r1", [ALL, ROOMS]);
    screen.getByRole("link", { name: en.agent.openTalk("B") }).focus();
    // A change of the page while something has the focus spends what a test before left
    // of a closed dialog, which would lead to the heading by itself.
    document.body.append(document.createElement("i"));
    await tick();
    // As on a list of choices beside a field, the press takes no focus from it.
    await fireEvent.pointerDown(document.body);
    fake.push(["agent_deleted", { agent_id: "b" }]);
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole("heading", { level: 1, name: "Zebra" })),
    );
  });

  it("goes to the heading of the page, not of something above it", async () => {
    const fake = open("#/", [snapshot(permission("a", "p1"), question("b", "q1")), ROOMS]);
    const button = screen.getByRole("button", { name: en.waiting.look });
    button.focus();
    await fireEvent.click(button);
    fake.push(["envelope", wire("a")]);
    await tick();
    dialogs()[0]!.close();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        screen.getByRole("heading", { level: 1, name: en.desks.title }),
      ),
    );
  });

  it("goes to the heading of the dialog that is still open", async () => {
    open("#/desk/r1/agent/a", [ALL, ROOMS]);
    expect(screen.getByRole("heading", { level: 1, name: "Zebra" })).toBeTruthy();
    await press(en.settings.title);
    const settings = dialogs().at(-1)!;
    const move = within(settings).getByRole("combobox");
    move.focus();
    move.remove();
    await vi.waitFor(() =>
      expect(document.activeElement).toBe(
        within(settings).getByRole("heading", { level: 2, name: en.settings.heading("A") }),
      ),
    );
  });

  it.each([true, false])("opens at the end before resizing, history ready %s", async (ready) => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
      const box = this.querySelector("[role=log]")!;
      Object.defineProperty(box, "scrollHeight", {
        get: () => box.querySelectorAll("[data-row]").length * 100,
      });
    };
    const history = past({ a: [log("a", 1), log("a", 2)] });
    const fake = open("#/agent/a", ready ? [ALL, ROOMS, history] : [ALL, ROOMS]);
    const box = screen.getByRole("log");
    await tick();
    if (!ready) {
      expect(box.scrollTop).toBe(0);
      fake.push(history);
      await tick();
    }
    expect(box.scrollHeight).toBe(200);
    expect(box.scrollTop).toBe(200);
    box.scrollTop = 40;
    await fireEvent.scroll(box);
    fake.push(["envelope", log("a", 3)]);
    await tick();
    expect(box.scrollHeight).toBe(300);
    expect(box.scrollTop).toBe(40);
  });

  it("goes to the log if it was in the log", async () => {
    const tools = (second: number, kind: string) =>
      log("a", second, { payload: { kind, tool_name: "Bash", tool_use_id: "t", input: {} } });
    const fake = open("#/agent/a", [ALL, ROOMS, past({ a: [tools(1, "tool_use")] })]);
    await fireEvent.click(screen.getByLabelText(en.talk.tools));
    screen.getByText(en.talk.tool("Bash")).focus();
    const { activeElement } = document;
    if (activeElement === document.body) {
      // jsdom does not focus a summary by itself.
      const summary = screen.getByText(en.talk.tool("Bash"));
      summary.tabIndex = 0;
      summary.focus();
    }
    fake.push(["history_reset", { agent_id: "a" }]);
    await vi.waitFor(() => expect(document.activeElement).toBe(screen.getByRole("log")));
  });

  it("stays where it is while that is there", async () => {
    const fake = open("#/desk/r1", [ALL, ROOMS, past({})]);
    await fireEvent.change(screen.getByLabelText(en.orders.agents), {
      target: { value: "answer" },
    });
    const seat = screen.getByRole("link", { name: en.agent.openTalk("B") });
    seat.focus();
    fake.push(["envelope", result("b", 9, false)]);
    await tick();
    fake.push(["envelope", result("a", 10, false)]);
    await tick();
    expect(document.activeElement).toBe(seat);
  });
});

describe("from desk to desk", () => {
  it("links to the neighbours in the order of the list", () => {
    localStorage.setItem("kaoiro-client-ng.orders", '{"desks":"name"}');
    open("#/desk/r3", [ALL, ROOMS]);
    const beside = within(screen.getByRole("group", { name: en.desks.beside }));
    expect(beside.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual([
      "#/desk/r2",
      "#/desk/r1",
    ]);
    cleanup();
    open("#/desk/r2", [ALL, ROOMS]);
    expect(
      within(screen.getByRole("group", { name: en.desks.beside })).getAllByRole("link"),
    ).toHaveLength(1);
  });

  it("replaces the desk, unless the person asks for a new window", async () => {
    const { router } = open("#/desk/r1", [ALL, ROOMS]);
    const link = screen.getByRole("link", { name: "Ant ›" });
    await fireEvent.click(link, { ctrlKey: true });
    expect(router.replace).not.toHaveBeenCalled();
    await fireEvent.click(link);
    expect(router.replace).toHaveBeenCalledExactlyOnceWith({ desk: "r2" });
  });

  it("offers to rename a desk once, next to its name", () => {
    open("#/desk/r1", [ALL, ROOMS]);
    const button = screen.getByRole("button", { name: en.roomActions.rename });
    const seat = screen.getByRole("link", { name: en.agent.openTalk("A") });
    expect(button.compareDocumentPosition(seat) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const remove = screen.getByRole("button", { name: en.roomActions.remove });
    expect(remove.compareDocumentPosition(seat) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
  });

  describe("by a swipe", () => {
    let abort: AbortController;
    let to: Neighbours;
    const go = vi.fn<(desk: string) => void>();
    beforeEach(() => {
      document.body.innerHTML = `<main><p id="plain">text</p><a id="link" href="#">x</a>
        <div id="wide" style="overflow-x: auto"><b id="inner">x</b></div></main>`;
      abort = new AbortController();
      to = { before: "left", after: "right" };
      go.mockReset();
      watchSwipes(() => to, go, abort.signal);
    });
    afterEach(() => {
      abort.abort();
      document.body.innerHTML = "";
    });

    const touch = (type: string, ms: number, points: [number, number][], id = "plain") => {
      const event = new Event(type, { bubbles: true });
      const list = points.map(([clientX, clientY]) => ({ clientX, clientY }));
      const ended = type === "touchend";
      Object.defineProperties(event, {
        timeStamp: { value: ms },
        touches: { value: ended ? [] : list },
        changedTouches: { value: list },
      });
      document.getElementById(id)!.dispatchEvent(event);
    };
    const swipe = (from: number, end: number, { dy = 0, ms = 200, id = "plain" } = {}) => {
      touch("touchstart", 1_000, [[from, 300]], id);
      touch("touchend", 1_000 + ms, [[end, 300 + dy]], id);
    };

    it("goes to the neighbour", () => {
      swipe(400, 336);
      swipe(400, 464);
      expect(go.mock.calls).toEqual([["right"], ["left"]]);
    });

    it.each([
      ["short", () => swipe(400, 337)],
      ["steep", () => swipe(400, 300, { dy: 51 })],
      ["slow", () => swipe(400, 300, { ms: 801 })],
      ["from the left edge", () => swipe(24, 200)],
      ["from the right edge", () => swipe(innerWidth - 24, 300)],
      ["on a link", () => swipe(400, 300, { id: "link" })],
    ])("ignores one that is %s", (_, act) => {
      act();
      expect(go).not.toHaveBeenCalled();
    });

    it("accepts one that is just long, flat and fast enough", () => {
      swipe(400, 300, { dy: 50, ms: 800 });
      swipe(25, 200);
      swipe(innerWidth - 25, 300);
      expect(go).toHaveBeenCalledTimes(3);
    });

    it("ignores one on something that scrolls sideways", () => {
      const wide = document.getElementById("wide")!;
      swipe(400, 300, { id: "inner" });
      expect(go).toHaveBeenCalledOnce();
      Object.defineProperty(wide, "scrollWidth", { value: 900 });
      swipe(400, 300, { id: "inner" });
      expect(go).toHaveBeenCalledOnce();
    });

    it("ignores two fingers and a cancelled touch", () => {
      touch("touchstart", 0, [[400, 300]]);
      touch("touchstart", 10, [
        [400, 300],
        [200, 300],
      ]);
      touch("touchend", 100, [[300, 300]]);
      touch("touchstart", 200, [[400, 300]]);
      touch("touchcancel", 210, [[380, 300]]);
      touch("touchend", 300, [[300, 300]]);
      expect(go).not.toHaveBeenCalled();
    });

    it("ignores one with a dialog, a selection or a zoomed page", () => {
      const dialog = document.createElement("dialog");
      dialog.open = true;
      document.body.append(dialog);
      swipe(400, 300);
      dialog.remove();
      getSelection()!.selectAllChildren(document.getElementById("plain")!);
      swipe(400, 300);
      getSelection()!.removeAllRanges();
      vi.stubGlobal("visualViewport", { scale: 1.5 });
      swipe(400, 300);
      expect(go).not.toHaveBeenCalled();
      vi.stubGlobal("visualViewport", { scale: 1 });
      swipe(400, 300);
      expect(go).toHaveBeenCalledOnce();
    });

    it("goes to the neighbour from the start of the touch, or nowhere", () => {
      touch("touchstart", 0, [[400, 300]]);
      to = { before: null, after: "other" };
      touch("touchend", 100, [[300, 300]]);
      expect(go).toHaveBeenCalledExactlyOnceWith("right");
      swipe(400, 500);
      expect(go).toHaveBeenCalledOnce();
    });
  });
});

it("counts the minutes of a login code from its arrival", async () => {
  vi.useFakeTimers({ now: 1_000_000 });
  const app = {} as App;
  const { rerender } = render(Login, { app, view: { kind: "requesting" } });
  vi.setSystemTime(1_004_900);
  const expiresAt = 1_004_900 + 600_000;
  await rerender({ view: { kind: "waiting", userCode: "A", link: "https://x.test", expiresAt } });
  expect(screen.getByText(en.login.left(10))).toBeTruthy();
});
