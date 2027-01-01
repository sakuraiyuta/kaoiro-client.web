import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Notifier } from "../src/notifier.svelte";
import { audio } from "./audio";
import { browser, noBrowser } from "./browser";

const SOUND = "kaoiro-client-ng.sound";
const SWITCH = "kaoiro-client-ng.notifications";
const STOPPED = [1047, 1319, 1568];
const OTHER = [1319, 1568, 2093];
const notice = { tag: "q1", title: "Mio: question", body: "1 waiting for you" };
let its: ReturnType<typeof browser>;
let heard: ReturnType<typeof audio>;
let abort: AbortController;
beforeEach(() => {
  vi.useFakeTimers();
  localStorage.clear();
  its = browser();
  heard = audio();
  abort = new AbortController();
});
afterEach(() => {
  abort.abort();
  vi.restoreAllMocks();
  vi.useRealTimers();
  noBrowser();
});
const flush = () => vi.advanceTimersByTimeAsync(0);

async function page(): Promise<Notifier> {
  const notifier = new Notifier(localStorage);
  notifier.start(abort.signal);
  await flush();
  if (notifier.state !== "on") await notifier.press();
  expect(notifier.state).toBe("on");
  // The switch does this as soon as it is there.
  if (notifier.sound.on) notifier.sound.open();
  await flush();
  its.focus(false);
  return notifier;
}
/** The service worker says that it showed the last one it was asked for. */
async function answer(of = its.ports.at(-1)!): Promise<number[][]> {
  for (const port of of) port.postMessage(null);
  await flush();
  return heard.played.splice(0);
}
function elsewhere(notifier: Notifier, key: string, choice: string): void {
  localStorage.setItem(key, choice);
  notifier.onStorage(new StorageEvent("storage", { key }));
}

describe("the sound of a notification", () => {
  it("is that of its kind, and comes with the answer only", async () => {
    const notifier = await page();
    notifier.tell(notice, true);
    await vi.advanceTimersByTimeAsync(500);
    expect(heard.played).toEqual([]);
    expect(await answer()).toEqual([STOPPED]);
    notifier.tell(notice);
    expect(await answer()).toEqual([OTHER]);
    expect(await answer()).toEqual([]);
  });

  it.each([
    [999, [STOPPED]],
    [1_000, []],
    [1_001, []],
  ])("comes only if the answer does within a second: %i", async (ms, played) => {
    const notifier = await page();
    notifier.tell(notice, true);
    await vi.advanceTimersByTimeAsync(ms);
    expect(await answer()).toEqual(played);
  });

  it("is waited for until the second is over, or the answer comes", async () => {
    const notifier = await page();
    notifier.tell(notice);
    await vi.advanceTimersByTimeAsync(999);
    expect(heard.ports).toBe(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(heard.ports).toBe(0);
    notifier.tell(notice);
    await answer();
    expect(heard.ports).toBe(0);
  });

  it("does not come late in a page that was paused before its timer", async () => {
    const notifier = await page();
    const asked = performance.now();
    notifier.tell(notice, true);
    vi.spyOn(performance, "now").mockReturnValue(asked + 1_000);
    expect(await answer()).toEqual([]);
  });

  it("comes also for the first of two that are asked for at once", async () => {
    const notifier = await page();
    notifier.tell(notice, true);
    notifier.tell({ ...notice, tag: "m1" });
    expect(await answer(its.ports[0])).toEqual([STOPPED]);
    expect(await answer(its.ports[1])).toEqual([OTHER]);
  });

  it("keeps the output of the system only while it plays", async () => {
    const notifier = await page();
    expect(heard.running).toBe(0);
    notifier.tell(notice);
    await answer();
    expect(heard.running).toBe(1);
    heard.end();
    await flush();
    expect(heard.running).toBe(0);
    notifier.tell(notice);
    expect(await answer()).toEqual([OTHER]);
  });

  type Case = [string, (notifier: Notifier) => unknown, (notifier: Notifier) => unknown];
  const ENDS: Case[] = [
    ["the notifications are turned off", (n) => n.press(), (n) => n.press()],
    [
      "another tab turns them off",
      (n) => elsewhere(n, SWITCH, "off"),
      (n) => elsewhere(n, SWITCH, "on"),
    ],
    [
      "another tab turns the sound off",
      (n) => elsewhere(n, SOUND, "off"),
      (n) => elsewhere(n, SOUND, "on"),
    ],
    ["the page gets the focus", () => its.focus(true), () => its.focus(false)],
    ["its notification is closed", (n) => n.closeOwn(), () => {}],
    ["the login ends", (n) => n.closeAll(), () => {}],
    ["the browser forbids them", () => its.change("denied"), () => its.change("granted")],
  ];
  it.each(ENDS)("is dropped when %s, also if that is undone", async (_, end, undo) => {
    const notifier = await page();
    notifier.tell(notice, true);
    await end(notifier);
    await undo(notifier);
    await flush();
    expect(await answer(its.ports[0])).toEqual([]);
    its.focus(false);
    notifier.tell(notice);
    expect(await answer()).toEqual([OTHER]);
  });

  it("is dropped when it is turned off here, and only the trial comes after that", async () => {
    const notifier = await page();
    notifier.tell(notice);
    await notifier.sound.press();
    expect(await answer()).toEqual([]);
    notifier.tell(notice);
    expect(its.ports.at(-1)).toEqual([]);
    await notifier.sound.press();
    expect(await answer(its.ports[0])).toEqual([STOPPED]);
  });
});

describe("the switch of the sound", () => {
  it("is on at first, keeps the choice and follows another tab", async () => {
    const notifier = await page();
    expect(notifier.sound.on).toBe(true);
    await notifier.sound.press();
    expect([notifier.sound.on, localStorage.getItem(SOUND)]).toEqual([false, "off"]);
    expect(new Notifier(localStorage).sound.on).toBe(false);
    elsewhere(notifier, SOUND, "on");
    expect(notifier.sound.on).toBe(true);
    localStorage.clear();
    notifier.onStorage(new StorageEvent("storage", { key: null }));
    expect(notifier.sound.on).toBe(true);
  });

  it("plays once when a person turns it on, also with the focus, and at nothing else", async () => {
    const notifier = await page();
    its.focus(true);
    elsewhere(notifier, SOUND, "off");
    elsewhere(notifier, SOUND, "on");
    await notifier.press();
    await notifier.press();
    notifier.sound.open();
    await flush();
    expect(heard.played).toEqual([]);
    await notifier.sound.press();
    await flush();
    expect(heard.played).toEqual([]);
    await notifier.sound.press();
    await flush();
    expect(heard.played).toEqual([STOPPED]);
    expect(heard.contexts).toBe(1);
  });

  it("lasts for the page without a storage", async () => {
    const notifier = new Notifier(null);
    await notifier.sound.press();
    expect(notifier.sound.on).toBe(false);
  });
});

describe("a browser that holds sounds back", () => {
  beforeEach(() => void (heard.allowed = false));

  it("is not asked for a sound until somebody acts, and nothing is played later", async () => {
    const notifier = await page();
    notifier.tell(notice, true);
    expect(its.ports).toEqual([[]]);
    expect(its.asked.at(-1)).toMatchObject({ type: "show" });
    heard.act();
    await flush();
    expect(heard.played).toEqual([]);
    notifier.tell(notice, true);
    expect(await answer()).toEqual([STOPPED]);
  });

  it("is tried again at the next act if the audio does not run after the first", async () => {
    const notifier = await page();
    heard.stuck = true;
    heard.act();
    await flush();
    notifier.tell(notice, true);
    expect(its.ports).toEqual([[]]);
    heard.stuck = false;
    heard.act();
    await flush();
    notifier.tell(notice, true);
    expect(await answer()).toEqual([STOPPED]);
  });

  it("does not play the trial if it is turned off while that waits", async () => {
    const notifier = await page();
    await notifier.sound.press();
    void notifier.sound.press();
    await notifier.sound.press();
    heard.act();
    await flush();
    expect([notifier.sound.on, heard.played]).toEqual([false, []]);
  });

  it("does not play the trial at a later act", async () => {
    const notifier = await page();
    await notifier.sound.press();
    void notifier.sound.press();
    await vi.advanceTimersByTimeAsync(1_000);
    heard.act();
    await flush();
    expect(heard.played).toEqual([]);
  });
});

describe("a sound that fails", () => {
  it.each(["make", "resume", "start"] as const)("changes nothing else: %s", async (part) => {
    if (part !== "start") heard.fails = part;
    const notifier = await page();
    heard.fails = part;
    notifier.tell(notice, true);
    expect(await answer()).toEqual([]);
    notifier.tell(notice, true);
    notifier.closeOwn();
    expect(its.asked.slice(-3).map(({ type }) => type)).toEqual(["show", "show", "close"]);
    await notifier.sound.press();
    await notifier.sound.press();
    expect([notifier.state, notifier.sound.on, heard.played]).toEqual(["on", true, []]);
  });

  it("changes nothing where the browser has no sound", async () => {
    vi.stubGlobal("AudioContext", undefined);
    const notifier = await page();
    notifier.tell(notice);
    expect(its.ports).toEqual([[]]);
  });
});
