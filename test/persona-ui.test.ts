import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { child, wire } from "./envelope";
import { FakeApp } from "./fake-app.svelte";

const t = en.persona;
const persona = { id: "pack", name: "Known persona", sprite_set: "other-set" };
const agent = (data: unknown = persona, state = "idle") => wire("a", { persona: data, state });
const answers = {
  id: "pack",
  name: "Packed name",
  version: "1.0",
  license: "MIT",
  sprite_set: "packed-set",
  min_kaoiro_version: "0.1.0",
  states: ["idle", "__proto__"],
  personality: "First  line\nSecond line",
};
const hosts = {
  pc: {
    host_id: "pc",
    personas: [persona],
    cwd_allowlist: ["/work"],
    capabilities: ["claude-code"],
    engines: [{ id: "claude-code", models: [] }],
  },
};

beforeEach(() => {
  i18n.locale = "en";
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

function enter(envelope = agent(), hash = "#/agent/a", operator = true) {
  const fake = new FakeApp(
    hash,
    [
      ["snapshot", { agents: { a: envelope } }],
      ["hosts", { hosts }],
      ["rooms_snapshot", { rooms: [{ id: "r1", name: "Desk" }], memberships: { a: "r1" } }],
    ],
    {},
  );
  fake.operator = operator;
  render(Root, { app: fake.app });
  return fake;
}
const dialog = () => screen.getAllByRole("dialog").at(-1)!;
const opener = () => screen.getByRole("button", { name: t.of(persona.name) });
const close = () => fireEvent.click(within(dialog()).getByRole("button", { name: en.agent.close }));
const open = () => fireEvent.click(opener());
const response = (data: Json = answers) => new Response(JSON.stringify(data));

describe("persona details", () => {
  it("skips the portrait for initial focus and leaves it first in the tab order", () => {
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
      this.querySelector<HTMLButtonElement>("button:enabled")?.focus();
    };
    enter();
    const rename = within(dialog()).getByRole("button", { name: en.change.renameNamed("A") });
    expect(document.activeElement).toBe(rename);
    expect(dialog().querySelector("button:enabled")).toBe(opener());
  });

  it("uses the persona ID offline and returns focus to a disconnected agent's portrait", async () => {
    const fake = enter(agent(persona, "disconnected"));
    fake.link = { ...fake.link, phase: "waiting" };
    fake.readPersona.mockResolvedValue(response());
    const target = opener();
    await open();
    expect(fake.readPersona).toHaveBeenCalledExactlyOnceWith("pack", expect.any(AbortSignal));
    expect(await screen.findByText("packed-set")).toBeTruthy();
    expect(screen.getByText(en.states.idle + ", __proto__")).toBeTruthy();
    expect(dialog().querySelector("h2")?.textContent).toBe(persona.name);
    expect(document.activeElement).toBe(dialog().querySelector("h2"));
    await close();
    expect(document.activeElement).toBe(target);
  });

  it("keeps the loaded details through agent updates and reconnecting", async () => {
    const fake = enter();
    fake.readPersona.mockImplementation(async () => {
      // App.readPersona reads the connection's capabilities before the HTTP request.
      void fake.link.capabilities;
      return response();
    });
    await open();
    const details = await screen.findByText("packed-set");
    const signal = fake.readPersona.mock.calls[0]![1];
    const staysLoaded = async () => {
      await tick();
      expect(fake.readPersona).toHaveBeenCalledTimes(1);
      expect(screen.getByText("packed-set")).toBe(details);
      expect(screen.queryByText(t.loading)).toBeNull();
      expect(signal.aborted).toBe(false);
    };

    fake.push(["envelope", wire("other", { state: "thinking" })]);
    await staysLoaded();
    fake.link = { ...fake.link, phase: "waiting" };
    await staysLoaded();
    fake.reconnected([["snapshot", { agents: { a: agent() } }]]);
    await staysLoaded();
  });

  it("reads a different persona ID when the open details are replaced", async () => {
    const fake = enter();
    fake.readPersona
      .mockResolvedValueOnce(response())
      .mockResolvedValueOnce(response({ ...answers, id: "next", sprite_set: "next-set" }));
    await open();
    await screen.findByText("packed-set");
    const signal = fake.readPersona.mock.calls[0]![1];
    const details = dialog();

    fake.workspace.personaDetails = { ...persona, name: "Updated name" };
    await tick();
    expect(fake.readPersona).toHaveBeenCalledTimes(1);
    fake.workspace.personaDetails = { id: "next", name: "Next persona" };
    expect(await screen.findByText("next-set")).toBeTruthy();
    expect(dialog()).toBe(details);
    expect(signal.aborted).toBe(true);
    expect(fake.readPersona.mock.calls.map(([id]) => id)).toEqual(["pack", "next"]);
  });

  it("keeps the start draft and sends no start when the details close", async () => {
    const fake = enter(agent(), "#/desk/r1");
    await fireEvent.click(screen.getByRole("button", { name: en.launch.open }));
    expect(screen.queryByRole("button", { name: t.of(persona.name) })).toBeNull();
    await fireEvent.change(screen.getByLabelText(en.launch.persona), { target: { value: "pack" } });
    const form = dialog().querySelector("form")!;
    let submits = 0;
    form.addEventListener("submit", () => submits++);
    const name = screen.getByLabelText<HTMLInputElement>(en.launch.name);
    await fireEvent.input(name, { target: { value: "Unsent name" } });
    const target = opener();
    await open();
    expect(target.closest("form")).toBe(form);
    expect(dialog().closest("form")).toBeNull();
    await close();
    expect(document.activeElement).toBe(target);
    expect(name.value).toBe("Unsent name");
    expect((screen.getByLabelText(en.launch.persona) as HTMLSelectElement).value).toBe("pack");
    expect(submits).toBe(0);
    expect(fake.request.mock.calls.some(([event]) => event === "spawn")).toBe(false);
  });

  it("hides the controls from a viewer and closes and aborts when the role is lost", async () => {
    enter(agent(), "#/agent/a", false);
    expect(screen.queryByRole("button", { name: t.of(persona.name) })).toBeNull();
    cleanup();
    const fake = enter();
    fake.readPersona.mockImplementation(() => new Promise(() => {}));
    await open();
    const signal = fake.readPersona.mock.calls[0]![1];
    fake.operator = false;
    await tick();
    expect(signal.aborted).toBe(true);
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: t.of(persona.name) })).toBeNull();
    fake.operator = true;
    await tick();
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
  });

  it("keeps persona details open and focused when its task points appear and go away", async () => {
    const fake = enter();
    fake.readPersona.mockResolvedValue(response());
    fake.push(["task_snapshot", { tasks: {} }]);
    await tick();
    const picture = opener();
    await open();
    await screen.findByText("packed-set");
    const details = dialog();
    const button = within(details).getByRole("button", { name: en.agent.close });
    button.focus();

    fake.push(["envelope", child("a", "task")]);
    await tick();
    expect(opener()).toBe(picture);
    expect(dialog()).toBe(details);
    expect(document.activeElement).toBe(button);

    fake.push(["envelope", child("a", "task", { kind: "completed", status: "completed" })]);
    await tick();
    expect(opener()).toBe(picture);
    expect(dialog()).toBe(details);
    expect(document.activeElement).toBe(button);
  });

  it("leaves a placeholder persona as a plain portrait", () => {
    enter(agent(null));
    expect(within(dialog()).queryByRole("button", { name: t.of("a") })).toBeNull();
    expect(dialog().querySelector(".wall .face .initial")?.textContent).toBe("a");
    cleanup();
    enter(agent({ id: "a" }));
    expect(within(dialog()).getByRole("button", { name: t.of("a") })).toBeTruthy();
  });

  it.each([403, 503, 404])("shows the result of HTTP %d", async (status) => {
    const fake = enter();
    fake.readPersona.mockResolvedValue(new Response(null, { status }));
    await open();
    if (status === 404) {
      expect(await screen.findByText(t.missing)).toBeTruthy();
      expect(screen.queryByRole("button", { name: t.retry })).toBeNull();
    } else {
      expect((await screen.findByRole("alert")).textContent).toBe(t.failed);
      expect(screen.getByRole("button", { name: t.retry })).toBeTruthy();
    }
  });

  it.each([{ id: "other" }, { states: "idle" }, { states: [1] }, { personality: null }])(
    "rejects a broken form (%j)",
    async (change) => {
      const fake = enter();
      fake.readPersona.mockResolvedValue(response({ ...answers, ...change }));
      await open();
      expect((await screen.findByRole("alert")).textContent).toBe(t.failed);
    },
  );

  it("clears the alert while retrying and announces a fresh failure", async () => {
    const fake = enter();
    let settle!: (result: null) => void;
    fake.readPersona.mockResolvedValueOnce(null).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          settle = resolve;
        }),
    );
    await open();
    await screen.findByRole("alert");
    await fireEvent.click(screen.getByRole("button", { name: t.retry }));
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.getByText(t.loading)).toBeTruthy();
    settle(null);
    expect((await screen.findByRole("alert")).textContent).toBe(t.failed);
  });

  it("discards a pending answer when closed and reads again on reopen", async () => {
    const fake = enter();
    let arrive!: (r: Response) => void;
    fake.readPersona
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            arrive = resolve;
          }),
      )
      .mockResolvedValueOnce(response({ ...answers, description: "new" }));
    await open();
    const signal = fake.readPersona.mock.calls[0]![1];
    await close();
    expect(signal.aborted).toBe(true);
    await open();
    await screen.findByText("new");
    const old = response({ ...answers, description: "old" });
    const decode = vi.spyOn(old, "json");
    arrive(old);
    await tick();
    expect(decode).not.toHaveBeenCalled();
    expect(screen.queryByText("old")).toBeNull();
  });

  it.each([
    "javascript:alert(1)",
    "https://",
    "https://kaoiro.test/path",
    location.origin + "/path",
    "https://example.org/é",
    "https://example.org/info",
  ])(
    "uses only safe website links and renders every other value as text (%s)",
    async (homepage) => {
      const fake = enter();
      const text = "**Bold** <script>alert(1)</script> <img src=x>\n  second";
      fake.readPersona.mockResolvedValue(
        response({
          ...answers,
          homepage,
          description: text,
          author: text,
          name: text,
          sprite_set: text,
          version: text,
          license: text,
          min_kaoiro_version: text,
          states: [text],
        }),
      );
      await open();
      await screen.findByText(en.persona.personality);
      const detail = dialog();
      expect(detail.querySelector("script, img, strong")).toBeNull();
      expect(detail.textContent!.split(text).length - 1).toBe(7);
      const link = detail.querySelector("a");
      if (homepage === "https://example.org/info") {
        expect(link?.href).toBe(homepage);
        expect(link?.target).toBe("_blank");
        expect(link?.rel).toBe("noopener noreferrer");
      } else {
        expect(link).toBeNull();
        expect(detail.textContent).toContain(homepage);
      }
    },
  );

  it("shows the personality as Markdown that stays untrusted, below its heading", async () => {
    const fake = enter();
    const personality =
      "## Role\n\nOne **strong**\nline\n\n- a\n  - `b`\n\n> q\n\n|x|\n|-|\n|y|\n\n" +
      "<b>raw</b> <script>alert(1)</script> ![plan](https://x.test/x.png)\n" +
      `[bad](javascript:alert(1)) [own](https://kaoiro.test/device) [here](${location.origin}/) ` +
      "[docs](https://docs.example/ref)";
    fake.readPersona.mockResolvedValue(response({ ...answers, personality }));
    await open();
    const heading = await screen.findByText(t.personality);
    const text = heading.nextElementSibling as HTMLElement;
    expect(heading.localName).toBe("h3");
    expect(text.dir).toBe("auto");
    expect(text.querySelector("h4")?.textContent).toBe("Role");
    expect(text.querySelector("p")?.textContent).toBe("One strong\nline");
    for (const name of ["strong", "li li code", "blockquote", "td"])
      expect(text.querySelector(name), name).toBeTruthy();
    expect(text.querySelector("br, script, img, b, h1, h2, h3")).toBeNull();
    expect(text.textContent).toContain("<b>raw</b> <script>alert(1)</script> plan");
    expect([...text.querySelectorAll("a")].map((a) => [a.href, a.target, a.rel])).toEqual([
      ["https://docs.example/ref", "_blank", "noopener noreferrer"],
    ]);
  });

  it("shows a personality beyond the limit as plain text", async () => {
    const fake = enter();
    const personality = "**a**\n" + "b".repeat(100_000);
    fake.readPersona.mockResolvedValue(response({ ...answers, personality }));
    await open();
    const text = (await screen.findByText(t.personality)).nextElementSibling!;
    expect(text.querySelector("strong")).toBeNull();
    expect(text.textContent!.trim()).toBe(personality);
  });

  it("is the one dialog that is wider also on a small window", async () => {
    const fake = enter();
    fake.readPersona.mockResolvedValue(response());
    await open();
    expect(dialog().classList.contains("wide")).toBe(true);
    // A window that is read is wide, and a form for a name alone stays small.
    expect([...dialog().classList]).toContain("window");
    expect(dialog().classList.contains("compact")).toBe(false);
    await close();
    await fireEvent.click(screen.getByRole("button", { name: en.change.renameNamed("A") }));
    expect(screen.getAllByRole("dialog").length).toBe(2);
    expect(document.querySelector("dialog.wide")).toBeNull();
    expect(dialog().classList.contains("compact")).toBe(true);
  });
});
