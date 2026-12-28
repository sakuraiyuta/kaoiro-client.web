import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { App } from "../src/app.svelte";
import { LOGGED_OUT, type SessionView } from "../src/auth/session";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import Login from "../src/ui/Login.svelte";

beforeEach(() => (i18n.locale = "en"));
afterEach(cleanup);

describe("login", () => {
  const app = () => ({ logIn: vi.fn(), cancelLogin: vi.fn() }) as unknown as App;
  const show = (view: SessionView, target = app()) => {
    render(Login, { app: target, view });
    return target;
  };

  it("does not keep the login unless the person asks for it", async () => {
    const target = show(LOGGED_OUT);
    const start = screen.getByRole("button", { name: en.login.start });
    await fireEvent.click(start);
    expect(target.logIn).toHaveBeenLastCalledWith(false);
    await fireEvent.click(screen.getByRole("checkbox"));
    await fireEvent.click(start);
    expect(target.logIn).toHaveBeenLastCalledWith(true);
  });

  it("shows the code, the warning and a link that takes nothing along", () => {
    show({
      kind: "waiting",
      userCode: "BCD-FGH-JKL",
      link: "https://kaoiro.test/device#code=BCD-FGH-JKL",
      expiresAt: Date.now() + 600_000,
    });
    expect(screen.getByText("BCD-FGH-JKL")).toBeTruthy();
    const warning = screen.getByText(en.login.compare);
    const link = screen.getByRole("link", { name: en.login.open });
    expect(warning.compareDocumentPosition(link)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(link.getAttribute("href")).toBe("https://kaoiro.test/device#code=BCD-FGH-JKL");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("says why it ended", () => {
    show({ ...LOGGED_OUT, failure: "denied" });
    expect(screen.getByRole("alert").textContent).toBe(en.login.failures.denied);
  });

  it("says when other tabs may still be logged in", () => {
    show({ ...LOGGED_OUT, onlyHere: true });
    expect(screen.getByRole("alert").textContent).toBe(en.login.onlyHere);
  });
});

it("has a Japanese text for every state", () => {
  expect(Object.keys(ja.states)).toEqual(Object.keys(en.states));
});
