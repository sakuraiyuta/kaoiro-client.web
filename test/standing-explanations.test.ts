import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { createRawSnippet, mount, tick, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import Dialog from "../src/ui/Dialog.svelte";
import Explanation, { explanationWords } from "../src/ui/Explanation.svelte";
import { watchFocus } from "../src/ui/focus";
import Root from "../src/ui/Root.svelte";
import { FakeApp } from "./fake-app.svelte";
import { changeMedia } from "./setup";

describe("standing explanations", () => {
  it("pairs each mark with only its own preceding subject, even in one parent", async () => {
    const parent = document.createElement("section");
    const status = document.createElement("h2");
    const counts = document.createElement("p");
    parent.append(status);
    const first = mount(Explanation, {
      target: parent,
      props: { keys: ["desk.ownWords"], subject: "status" },
    });
    parent.append(counts);
    const second = mount(Explanation, {
      target: parent,
      props: { keys: ["roomActions.countsNote"], subject: "counts" },
    });
    const edge = (node: HTMLElement) => node.style.getPropertyValue("--explanation-edge");
    try {
      await tick();
      const [statusMark, countsMark] = [...parent.querySelectorAll("button")];
      expect(edge(statusMark!)).toBeTruthy();
      expect(edge(countsMark!)).toBeTruthy();
      expect(edge(statusMark!)).not.toBe(edge(countsMark!));
      expect(edge(status)).toBe(edge(statusMark!));
      expect(edge(counts)).toBe(edge(countsMark!));
    } finally {
      await unmount(first);
      await unmount(second);
    }
    expect(edge(status)).toBe("");
    expect(edge(counts)).toBe("");
  });

  it("puts exactly all the keys from the approved table behind a mark in both languages", () => {
    const expected = [
      "copy.note",
      "deliverySetting.help",
      "desk.ownWords",
      "launch.permissionNote",
      "notices.soundNote",
      "permission.canAsk",
      "permission.canBeBehind",
      "permission.modeNotTold",
      "reports.unchecked",
      "roomActions.countsNote",
      "sessionEvents.note",
      "talk.delivery.note",
    ];
    for (const locale of [en, ja]) {
      const notes = explanationWords(locale);
      expect(Object.keys(notes).sort()).toEqual(expected);
      expect(Object.values(notes).every((note) => note.trim().length > 0)).toBe(true);
    }
  });
});

describe("help dismissal and focus", () => {
  const openNote = "[data-explanation][data-open]";
  const substitute = (selector: string) => selector.replace(":popover-open", "[data-open]");

  beforeEach(() => {
    i18n.locale = "en";
    // jsdom has no popover top layer or light dismissal.
    const find = document.querySelector.bind(document);
    vi.spyOn(document, "querySelector").mockImplementation((selector) =>
      find(substitute(selector)),
    );
    const { matches, querySelector } = Element.prototype;
    vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, selector) {
      return matches.call(this, substitute(selector));
    });
    vi.spyOn(Element.prototype, "querySelector").mockImplementation(function (
      this: Element,
      selector,
    ) {
      return querySelector.call(this, substitute(selector));
    });
    Object.assign(HTMLElement.prototype, {
      showPopover(this: HTMLElement) {
        this.setAttribute("data-open", "");
      },
      hidePopover(this: HTMLElement) {
        this.removeAttribute("data-open");
      },
    });
    Object.assign(HTMLDialogElement.prototype, {
      showModal(this: HTMLDialogElement) {
        this.open = true;
      },
      close(this: HTMLDialogElement) {
        this.open = false;
      },
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
    Reflect.deleteProperty(HTMLElement.prototype, "showPopover");
    Reflect.deleteProperty(HTMLElement.prototype, "hidePopover");
    Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
    Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
    changeMedia();
  });

  function helpIn(target: HTMLElement) {
    target.appendChild(document.createElement("h3")).textContent = "Status";
    render(Explanation, { target, props: { keys: ["desk.ownWords"], subject: "status" } });
    const button = target.querySelector<HTMLButtonElement>(".explanation-mark")!;
    const note = target.querySelector<HTMLElement>("[data-explanation]")!;
    return { button, note };
  }

  function dialog() {
    const children = createRawSnippet(() => ({ render: () => "<section></section>" }));
    render(Dialog, {
      title: "Settings",
      light: true,
      closeAtHeading: true,
      children,
      onclose: () => {},
    });
    const modal = screen.getByRole("dialog") as HTMLDialogElement;
    return { modal, ...helpIn(modal.querySelector("section")!) };
  }

  const key = (target: HTMLElement, key: string, init?: KeyboardEventInit) =>
    target.dispatchEvent(
      new KeyboardEvent("keydown", {
        key,
        bubbles: true,
        cancelable: true,
        ...init,
      }),
    );

  it("dismisses only help on Escape and its repeats, then lets the dialog handle Escape", () => {
    const watcher = new AbortController();
    watchFocus(watcher.signal);
    try {
      const { modal, button, note } = dialog();
      button.focus();
      note.showPopover();
      expect(key(button, "Escape", { isComposing: true })).toBe(true);
      expect(note.matches(openNote)).toBe(true);
      expect(key(button, "Escape")).toBe(false);
      expect(note.matches(openNote)).toBe(false);
      expect(key(button, "Escape", { repeat: true })).toBe(false);
      expect(modal.open).toBe(true);
      expect(document.activeElement).toBe(button);
      expect(key(button, "Escape")).toBe(true);
    } finally {
      watcher.abort();
    }
  });

  it("holds the dialog open for the outside press that dismisses help", () => {
    const { modal, note } = dialog();
    const point = { clientX: 1, clientY: 1, bubbles: true, button: 0 };
    const press = () =>
      modal.dispatchEvent(new PointerEvent("pointerdown", { ...point, isPrimary: true }));
    const release = () => modal.dispatchEvent(new MouseEvent("click", point));
    note.showPopover();
    press();
    note.hidePopover(); // The browser dismisses help after pointerdown and before click.
    release();
    expect(modal.open).toBe(true);
    press();
    release();
    expect(modal.open).toBe(false);
  });

  it("gives Escape to help before the compact bar menu", async () => {
    changeMedia("max-width: 640px");
    render(Root, { app: new FakeApp("#/", [], {}).app });
    const menu = screen.getByRole("button", { name: en.menu });
    await fireEvent.click(menu);
    menu.focus();
    const { note } = helpIn(document.querySelector("main")!);
    note.showPopover();
    expect(key(menu, "Escape")).toBe(false);
    await tick();
    expect(note.matches(openNote)).toBe(false);
    expect(menu.getAttribute("aria-expanded")).toBe("true");
    expect(key(menu, "Escape")).toBe(true);
    await tick();
    expect(menu.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens on Tab focus and closes when focus moves, including by script", async () => {
    const watcher = new AbortController();
    watchFocus(watcher.signal);
    try {
      const { modal, button, note } = dialog();
      const close = modal.querySelector<HTMLButtonElement>("button")!;
      button.focus();
      expect(note.matches(openNote)).toBe(false);
      close.focus();
      key(close, "Tab");
      button.focus();
      expect(note.matches(openNote)).toBe(true);
      await new Promise((resolve) => setTimeout(resolve));
      close.focus();
      expect(note.matches(openNote)).toBe(false);
    } finally {
      watcher.abort();
    }
  });

  it("closes on blur after keyboard activation", () => {
    const { modal, button, note } = dialog();
    button.focus();
    if (button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })))
      note.showPopover();
    expect(note.matches(openNote)).toBe(true);
    modal.querySelector("button")!.focus();
    expect(note.matches(openNote)).toBe(false);
  });

  it("keeps hovered help open on click, clearing any pending close", async () => {
    vi.useFakeTimers();
    const { button, note } = dialog();
    await fireEvent.pointerEnter(button, { pointerType: "mouse" });
    expect(note.matches(openNote)).toBe(true);
    await fireEvent.pointerLeave(button, { pointerType: "mouse" });
    const click = () =>
      button.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, detail: 1 }));
    expect(click()).toBe(false);
    vi.advanceTimersByTime(250);
    expect(note.matches(openNote)).toBe(true);
    expect(click()).toBe(true);
  });

  it("ignores the mouse entering at the same point when help is dismissed", async () => {
    const { button, note } = dialog();
    const mouse = { pointerType: "mouse", clientX: 12, clientY: 24 };
    await fireEvent.pointerEnter(button, mouse);
    expect(note.matches(openNote)).toBe(true);
    note.hidePopover();
    // The departing popover exposes the mark's target under the stationary mouse.
    await fireEvent.pointerLeave(note, mouse);
    await fireEvent.pointerEnter(button, mouse);
    expect(note.matches(openNote)).toBe(false);
    await fireEvent.pointerEnter(button, { ...mouse, clientY: 23 });
    expect(note.matches(openNote)).toBe(true);
  });

  it("opens help when scrolling brings the mark back under a stationary mouse", async () => {
    vi.useFakeTimers();
    const { button, note } = dialog();
    const mouse = { pointerType: "mouse", clientX: 12, clientY: 24 };
    await fireEvent.pointerEnter(button, mouse);
    expect(note.matches(openNote)).toBe(true);
    await fireEvent.pointerLeave(button, mouse);
    vi.advanceTimersByTime(251);
    expect(note.matches(openNote)).toBe(false);
    await fireEvent.pointerEnter(button, mouse);
    expect(note.matches(openNote)).toBe(true);
  });

  it("keeps help open on entry after duplicate pointer leaves", async () => {
    vi.useFakeTimers();
    const { button, note } = dialog();
    const mouse = { pointerType: "mouse" };
    await fireEvent.pointerEnter(button, mouse);
    expect(note.matches(openNote)).toBe(true);
    await fireEvent.pointerLeave(button, mouse);
    await fireEvent.pointerLeave(button, mouse);
    await fireEvent.pointerEnter(note, mouse);
    vi.advanceTimersByTime(251);
    expect(note.matches(openNote)).toBe(true);
  });
});
