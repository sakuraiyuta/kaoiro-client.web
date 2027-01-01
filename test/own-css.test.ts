// A person's own CSS for this browser; see docs/specs/own-css.md.
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/app.svelte";
import { i18n } from "../src/i18n/index.svelte";
import { KEY } from "../src/own-css";
import { OwnCss } from "../src/own-css.svelte";
import Root from "../src/ui/Root.svelte";
import { FakeApp } from "./fake-app.svelte";
import { matching } from "./setup";

const OFF = "Your CSS is off for this visit and stays kept.";
const NOT_KEPT = "Nothing changed: this browser could not keep the change.";

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  matching.clear();
  document.adoptedStyleSheets = [];
  history.replaceState(null, "", "/");
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

/** The page as it is loaded now: the address and the storage are read at this moment. */
function load(session?: object) {
  const fake = new FakeApp("#/", [], {});
  if (session) Object.assign(fake, { session });
  render(Root, { app: fake.app });
  return fake;
}
const press = async (name: string) => {
  if (name === "Custom CSS") {
    const menu = screen.getByRole("button", { name: "Menu" });
    if (menu.getAttribute("aria-expanded") !== "true") await fireEvent.click(menu);
  }
  await fireEvent.click(screen.getByRole("button", { name }));
};
const field = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: /CSS for this/ });
const write = (value: string) => fireEvent.input(field(), { target: { value } });
const said = () => within(screen.getByRole("dialog")).getByRole("status").textContent.trim();
const sheets = () =>
  document.adoptedStyleSheets.map((sheet) => [...sheet.cssRules].map((r) => r.cssText).join(""));
const line = () => screen.queryByText(OFF, { exact: false });
const closed = async () => {
  await press("Close");
  await tick();
};

describe("applying", () => {
  it("applies and keeps the text, and an empty text removes it", async () => {
    load();
    await press("Custom CSS");
    await write("header { color: red }");
    await press("Apply");
    expect(said()).toBe("Applied.");
    expect(localStorage.getItem(KEY)).toBe("header { color: red }");
    expect(sheets()).toEqual(["header { color: red; }"]);
    await write("");
    await press("Apply");
    expect(said()).toBe("Removed. The page has the default look.");
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(sheets()).toEqual([]);
  });

  it("keeps the text in the field after the default look, also against another tab", async () => {
    localStorage.setItem(KEY, "a { color: red }");
    load();
    await press("Custom CSS");
    expect(field().value).toBe("a { color: red }");
    await press("Use the default look");
    expect(said()).toBe("Removed. The page has the default look.");
    expect(localStorage.getItem(KEY)).toBeNull();
    await closed();
    localStorage.setItem(KEY, "b { color: blue }");
    await press("Custom CSS");
    expect(field().value).toBe("a { color: red }");
    await press("Apply");
    expect(localStorage.getItem(KEY)).toBe("a { color: red }");
  });

  it("reads the kept text when it opens, unless something is written and not applied", async () => {
    localStorage.setItem(KEY, "one {}");
    load();
    await press("Custom CSS");
    localStorage.setItem(KEY, "two {}");
    await tick();
    expect(field().value).toBe("one {}");
    await closed();
    await press("Custom CSS");
    expect(field().value).toBe("two {}");
    await write("mine {}");
    await closed();
    localStorage.setItem(KEY, "three {}");
    await press("Custom CSS");
    expect(field().value).toBe("mine {}");
  });

  it("has nothing written left after a text was applied", async () => {
    load();
    await press("Custom CSS");
    await write("mine {}");
    await press("Apply");
    await closed();
    localStorage.setItem(KEY, "theirs {}");
    await press("Custom CSS");
    expect(field().value).toBe("theirs {}");
  });

  it("takes 100,000 characters and refuses one more, with their number", async () => {
    load();
    await press("Custom CSS");
    await write("a".repeat(100_000));
    await press("Apply");
    expect(said()).toBe("Applied.");
    await write("b".repeat(100_001));
    await press("Apply");
    expect(said()).toBe("Not applied: 100,001 characters, and the limit is 100,000.");
    expect(localStorage.getItem(KEY)).toBe("a".repeat(100_000));
    expect(document.adoptedStyleSheets).toHaveLength(1);
  });
});

describe("a press that is refused", () => {
  const before = () => {
    localStorage.setItem(KEY, "header { display: none }");
    history.replaceState(null, "", "/?own-css=off&x=1#/desk/r1");
    load();
  };
  const unchanged = () => {
    expect(localStorage.getItem(KEY)).toBe("header { display: none }");
    expect(location.search + location.hash).toBe("?own-css=off&x=1#/desk/r1");
    expect(document.adoptedStyleSheets).toEqual([]);
    expect(line()).not.toBeNull();
  };

  it("changes nothing if the browser cannot keep or remove the text", async () => {
    before();
    for (const method of ["setItem", "removeItem"] as const) {
      vi.spyOn(Storage.prototype, method).mockImplementation(() => {
        throw new DOMException("full", "QuotaExceededError");
      });
    }
    await press("Custom CSS");
    await write("p { color: red }");
    await press("Apply");
    expect(said()).toBe(NOT_KEPT);
    await write("");
    await press("Apply");
    expect(said()).toBe(NOT_KEPT);
    await press("Use the default look");
    expect(said()).toBe(NOT_KEPT);
    unchanged();
  });

  it("changes nothing in a browser without constructed style sheets", async () => {
    before();
    vi.stubGlobal(
      "CSSStyleSheet",
      class {
        constructor() {
          throw new TypeError("Illegal constructor");
        }
      },
    );
    await press("Custom CSS");
    await write("p { color: red }");
    await press("Apply");
    expect(said()).toBe("Nothing changed: this browser cannot apply custom CSS.");
    unchanged();
  });

  it("is refused where the browser gives no storage", () => {
    expect(new OwnCss(null).apply("p {}")).toBe("notKept");
    expect(new OwnCss(null).useDefault("p {}")).toBe("notKept");
  });
});

describe("the address that opens without it", () => {
  const marked = () => {
    localStorage.setItem(KEY, "header { display: none }");
    history.replaceState({ opened: true }, "", "/?own-css=off&x=keep#/desk/r1");
    return load();
  };

  it("says that the style is off, only while a text is kept", () => {
    marked();
    expect(line()).not.toBeNull();
    cleanup();
    localStorage.clear();
    load();
    expect(line()).toBeNull();
    cleanup();
    localStorage.setItem(KEY, "p {}");
    history.replaceState(null, "", "/?own-css=on");
    load();
    expect(line()).toBeNull();
  });

  it.each([["Apply"], ["Use the default look"]])(
    "loses the mark when %s succeeds, and nothing else of the address",
    async (button) => {
      marked();
      await press("Custom CSS");
      await press(button);
      expect(location.search + location.hash).toBe("?x=keep#/desk/r1");
      expect(history.state).toEqual({ opened: true });
      expect(line()).toBeNull();
    },
  );

  it.each([
    ["?a=%20+b&own-css=off&flag", "?a=%20+b&flag"],
    // A "?" that begins a name is a part of the name.
    ["?own-css=off&?a=1&?own-css=value&x=2", "??a=1&?own-css=value&x=2"],
  ])("leaves the rest of %s in the form that it has", async (search, rest) => {
    history.replaceState(null, "", `/${search}#/`);
    load();
    await press("Custom CSS");
    await press("Apply");
    expect(location.search + location.hash).toBe(`${rest}#/`);
  });

  it.each([["Apply"], ["Use the default look"]])(
    "takes the mark also out of an older entry, when %s succeeds there",
    async (button) => {
      marked();
      history.pushState(null, "", "/?own-css=off&x=keep#/desk/r2");
      await press("Custom CSS");
      await press("Apply");
      await new Promise((resolve) => {
        addEventListener("popstate", resolve, { once: true });
        history.back();
      });
      await tick();
      expect(location.search + location.hash).toBe("?own-css=off&x=keep#/desk/r1");
      await press(button);
      expect(location.search + location.hash).toBe("?x=keep#/desk/r1");
      expect(history.state).toEqual({ opened: true });
    },
  );

  it("reads the mark once, so that going back to an older entry changes nothing", async () => {
    marked();
    await press("Custom CSS");
    await press("Apply");
    history.replaceState({}, "", "/?own-css=off#/");
    dispatchEvent(new PopStateEvent("popstate"));
    await tick();
    expect(line()).toBeNull();
    expect(document.adoptedStyleSheets).toHaveLength(1);
  });

  it("shows the address, with the words of the dialog", async () => {
    load();
    await press("Custom CSS");
    const dialog = screen.getByRole("dialog");
    expect(within(dialog).getByText(`${location.origin}/?own-css=off`)).toBeTruthy();
    expect(dialog.textContent).toContain("Files of fonts, images of other sites and @import");
  });
});

describe("the script in the head", () => {
  async function head() {
    vi.resetModules();
    await import("../src/own-css-head");
  }

  it("applies the kept text", async () => {
    localStorage.setItem(KEY, "p { color: red }");
    await head();
    expect(sheets()).toEqual(["p { color: red; }"]);
  });

  it.each([
    ["the address has the mark", () => history.replaceState(null, "", "/?own-css=off")],
    ["nothing is kept", () => localStorage.clear()],
    [
      "the browser cannot read its storage",
      () =>
        vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
          throw new DOMException("no", "SecurityError");
        }),
    ],
    [
      "there are no constructed style sheets",
      () =>
        vi.stubGlobal(
          "CSSStyleSheet",
          class {
            constructor() {
              throw new TypeError("Illegal constructor");
            }
          },
        ),
    ],
  ])("leaves the client's own look if %s", async (_, set) => {
    localStorage.setItem(KEY, "p { color: red }");
    set();
    await head();
    expect(document.adoptedStyleSheets).toEqual([]);
  });
});

describe("the button in the menu", () => {
  it("is in the menu and leaves no footer", async () => {
    load();
    expect(screen.queryByRole("contentinfo")).toBeNull();
    await fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    expect(
      within(screen.getByRole("banner")).getByRole("button", { name: "Custom CSS" }),
    ).toBeTruthy();
  });

  it("is there before the login", async () => {
    load({ kind: "logged_out", ended: false, onlyHere: false, failure: null });
    await press("Custom CSS");
    expect(screen.getByRole("dialog")).toBeTruthy();
  });

  it.each([
    ["wide", []],
    ["narrow", ["max-width: 640px"]],
  ])("returns focus to the menu in a %s window", async (_, queries) => {
    for (const query of queries) matching.add(query);
    load();
    const menu = screen.getByRole("button", { name: "Menu" });
    await fireEvent.click(menu);
    const button = screen.getByRole("button", { name: "Custom CSS" });
    button.focus();
    await fireEvent.click(button);
    await closed();
    await Promise.resolve();
    expect(menu.getAttribute("aria-expanded")).toBe("false");
    expect(document.activeElement).toBe(menu);
  });

  it("does not remove the kept text at a logout", () => {
    localStorage.setItem(KEY, "p {}");
    const app = new App();
    app.ownCss.draft = "written";
    app.logOut();
    expect(localStorage.getItem(KEY)).toBe("p {}");
    expect(app.ownCss.draft).toBe("written");
  });
});
