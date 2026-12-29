import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import type { Outcome } from "../src/protocol/connection";
import Root from "../src/ui/Root.svelte";
import { waitingOf } from "../src/ui/waiting";
import { permission, wire } from "./envelope";
import { FakeApp, state } from "./fake-app.svelte";

const prefix = { tool: "Bash", match: "prefix", value: "npm run" };
const offer = {
  id: "23aaf6cc-9357-4115-8ab1-941962b06d59",
  scope: "session",
  allows: [prefix],
};
const ask = (pending = {}) => permission("a", "p", { remember: offer, ...pending });
const live = (pending = {}) => ["envelope", ask(pending)] as const;
const snapshot = (agent = ask()) => [["snapshot", { agents: { a: agent } }]] as const;

const t = en.cards;
const button = (name: string) => screen.getByRole<HTMLButtonElement>("button", { name });
const checkbox = () => screen.getByLabelText<HTMLInputElement>(t.remember.label);
const notice = () => screen.queryByText(t.remember.unconfirmed);
const look = () => fireEvent.click(button(en.waiting.look));

describe("reading a remember offer", () => {
  function read(pending: object = {}) {
    const [waiting] = waitingOf(state(snapshot(ask(pending))), new Set());
    if (waiting?.kind !== "card" || waiting.card.kind !== "permission") {
      throw new Error("No permission card");
    }
    return waiting.card.remember;
  }

  it("reads the example and a five-rule offer", () => {
    expect(read()).toEqual({ id: offer.id, allows: [prefix] });
    const allows = [
      prefix,
      { tool: "Bash", match: "exact", value: "npm run check" },
      { tool: "Read", match: "directory", value: "/srv/אב/גד" },
      { tool: "WebFetch", match: "domain", value: "docs.example.org" },
      { tool: "WebSearch", match: "any" },
    ];
    expect(read({ truncated: false, remember: { ...offer, allows } })?.allows).toEqual(allows);
  });

  it.each([
    null,
    [],
    {},
    { ...offer, id: "a" },
    { ...offer, id: offer.id + "x" },
    { ...offer, id: offer.id + "\n" },
    { ...offer, scope: "other" },
    { ...offer, extra: true },
    { ...offer, allows: {} },
    { ...offer, allows: [] },
    { ...offer, allows: Array(6).fill(prefix) },
    { ...offer, allows: [prefix, null] },
    ...[
      { ...prefix, extra: true },
      { ...prefix, match: "any" },
      { ...prefix, tool: "Monitor" },
      { ...prefix, value: 23 },
      { ...prefix, value: "  " },
      { ...prefix, value: "npm *" },
      { ...prefix, value: "x\t" },
      { ...prefix, value: "x\u200f" },
      { ...prefix, value: "x\u2028" },
      { ...prefix, value: "x\u2029" },
      { tool: "Read", match: "directory", value: "/" },
      { tool: "Read", match: "directory", value: "relative" },
      ...["\\", "*", "?", "{", "}", "[", "]"].map((char) => ({
        tool: "Read",
        match: "directory",
        value: `/srv/${char}/x`,
      })),
      { tool: "WebFetch", match: "domain", value: "example.org/path" },
      { tool: "WebSearch", match: "any", value: null },
      { tool: "WebSearch", match: "domain" },
    ].map((rule) => ({ ...offer, allows: [prefix, rule] })),
  ])("omits a malformed offer while keeping its permission card (%j)", (remember) => {
    expect(read({ remember })).toBeUndefined();
  });

  it.each([{ truncated: true }, { truncated: 1 }, { truncated: null }, { input: null }])(
    "omits an offer without a fully readable input (%j)",
    (pending) => {
      expect(read(pending)).toBeUndefined();
    },
  );

  it("measures code points and serialized UTF-8 bytes separately", () => {
    const wide = "x".repeat(499) + "🪻";
    const withValue = (value: string) => ({ ...offer, allows: [{ ...prefix, value }] });
    expect(read({ remember: withValue(wide) })).toBeDefined();
    expect(read({ remember: withValue(wide + "x") })).toBeUndefined();
    const byBytes = (padding: number) => ({
      ...offer,
      allows: [
        { ...prefix, value: '"' + "あ".repeat(250) + '"' },
        { ...prefix, value: "い".repeat(370) + "x".repeat(padding) },
      ],
    });
    const bytes = (value: object) => new TextEncoder().encode(JSON.stringify(value)).length;
    const padding = 2048 - bytes(byBytes(0));
    expect(bytes(byBytes(padding + 1))).toBe(2049);
    expect(read({ remember: byBytes(padding) })).toBeDefined();
    expect(read({ remember: byBytes(padding + 1) })).toBeUndefined();
  });
});

describe("answering from the permission card", () => {
  beforeEach(() => {
    i18n.locale = "en";
    HTMLDialogElement.prototype.showModal = function () {
      this.open = true;
    };
  });
  afterEach(cleanup);

  const done: Outcome = { kind: "done", reply: {} };
  const noReply: Outcome = { kind: "unconfirmed" };
  const refused: Outcome = { kind: "refused", reason: "forbidden" };

  function open(first: Outcome = done, viewer = false, agent = ask()) {
    const request = vi.fn(async (): Promise<Outcome> => first);
    const app = new FakeApp("#/", snapshot(agent), {}, request);
    app.operator = !viewer;
    render(Root, { app: app.app });
    return { app, request };
  }

  const choose = () => fireEvent.click(checkbox());

  it("starts unchecked when explicitly reopened, also after role loss", async () => {
    const { app } = open();
    await look();
    await choose();
    await fireEvent(screen.getByRole("dialog"), new Event("close"));
    await look();
    expect(checkbox().checked).toBe(false);
    await choose();
    app.operator = false;
    await tick();
    app.operator = true;
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
    await look();
    expect(checkbox().checked).toBe(false);
  });

  it("describes each of the five grants before selection", async () => {
    const allows = [
      { tool: "Bash", match: "exact", value: "npm run check" },
      prefix,
      { tool: "Read", match: "directory", value: "/srv/docs" },
      { tool: "WebFetch", match: "domain", value: "docs.example.org" },
      { tool: "WebSearch", match: "any" },
    ];
    open(done, false, ask({ remember: { ...offer, allows } }));
    await look();
    expect(checkbox().checked).toBe(false);
    expect(
      within(screen.getByRole("dialog"))
        .getAllByRole("listitem")
        .map((item) => item.textContent),
    ).toEqual([
      "This command: npm run check",
      "Commands that begin with npm run, whatever follows",
      "Reading anything under /srv/docs, also with commands such as cat",
      "Fetching pages on docs.example.org",
      "Every web search",
    ]);
    for (const line of [
      t.remember.agents,
      t.remember.items,
      t.remember.monitor,
      t.remember.input,
    ]) {
      expect(screen.getByText(line)).toBeTruthy();
    }
    cleanup();
    open(done, false, ask({ remember: { ...offer, allows: allows.slice(2) } }));
    await look();
    expect(screen.queryByText(t.remember.monitor)).toBeNull();
    expect(screen.queryByText(t.remember.input)).toBeNull();
  });

  it("describes the five grants in Japanese before the decision controls", async () => {
    i18n.locale = "ja";
    const exact = "  npm run check  ";
    const allows = [
      { tool: "Bash", match: "exact", value: exact },
      prefix,
      { tool: "Read", match: "directory", value: "/srv/docs" },
      { tool: "WebFetch", match: "domain", value: "docs.example.org" },
      { tool: "WebSearch", match: "any" },
    ];
    open(done, false, ask({ remember: { ...offer, allows } }));
    await fireEvent.click(screen.getByRole("button", { name: "詳細を見る" }));
    const choice = screen.getByLabelText<HTMLInputElement>("このセッションでは次から聞かない");
    expect(choice.checked).toBe(false);
    const descriptionId = choice.getAttribute("aria-describedby");
    expect(descriptionId).toBeTruthy();
    const description = document.getElementById(descriptionId!)!;
    const items = [...description.querySelectorAll("p, li")].map((item) => item.textContent);
    expect(items).toEqual([
      "このエージェントと、その補助のエージェントすべてに適用されます。",
      "以下の項目は、それぞれ単独でも許可されます。",
      "Monitor で実行する場合や、長いコマンドの一部に含まれる場合にも適用されます。",
      "コマンドに渡す入力 (ヒアドキュメントやパイプ) の内容は、プログラムであっても制限されません。",
      `このコマンド: ${exact}`,
      "npm run で始まるコマンド (後に何が続いても)",
      "/srv/docs 以下の読み取り (cat などのコマンドを含む)",
      "docs.example.org のページの取得",
      "すべての Web 検索",
    ]);
    expect(description.querySelector("code")?.textContent).toBe(exact);
    expect(
      choice.compareDocumentPosition(description) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    for (const name of ["今回だけ許可", "許可しない"]) {
      expect(
        description.compareDocumentPosition(button(name)) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    }
  });

  it("sends the remark and the offer ID in its original case", async () => {
    const id = offer.id.toUpperCase();
    const { request } = open(done, false, ask({ remember: { ...offer, id } }));
    await look();
    await fireEvent.input(screen.getByLabelText(t.remark), {
      target: { value: "  Checked the build command.  " },
    });
    await choose();
    await fireEvent.click(button(t.remember.allow));
    expect(request).toHaveBeenCalledExactlyOnceWith("permission_decision", {
      agent_id: "a",
      request_id: "p",
      allow: true,
      remember: id,
      message: "Checked the build command.",
    });
  });

  it("keeps the ordinary button treatment when the session choice is checked", async () => {
    open();
    await look();
    const appearance = (control: HTMLButtonElement) => ({
      classes: [...control.classList].sort(),
      style: control.getAttribute("style"),
    });
    const ordinary = appearance(button(t.allow));
    await choose();
    expect(appearance(button(t.remember.allow))).toEqual(ordinary);
    expect(appearance(button(t.deny))).toEqual(ordinary);
  });

  it.each([done, refused])(
    "does not warn when the relay outcome is known (%j)",
    async (outcome) => {
      open(outcome);
      await look();
      await choose();
      await fireEvent.click(button(t.remember.allow));
      if (outcome.kind === "done") await screen.findByText(t.passedOn);
      else await screen.findByRole("button", { name: t.allow });
      expect(notice()).toBeNull();
    },
  );

  it.each([true, false])("sends a checked decision without duplicating it (%s)", async (allow) => {
    const { request } = open();
    await look();
    expect(checkbox().checked).toBe(false);
    await choose();
    expect(request).not.toHaveBeenCalled();
    const action = button(allow ? t.remember.allow : t.deny);
    action.click();
    action.click();
    await screen.findByText(t.passedOn);
    expect(request).toHaveBeenCalledExactlyOnceWith("permission_decision", {
      agent_id: "a",
      request_id: "p",
      allow,
      ...(allow ? { remember: offer.id } : {}),
    });
    expect(checkbox().disabled).toBe(true);
    expect(checkbox().checked).toBe(true);
  });

  it.each([done, refused, noReply])(
    "keeps the unknown-session notice on all retry outcomes (%j)",
    async (outcome) => {
      for (const allow of [true, false]) {
        const { request, app } = open(noReply);
        await look();
        await choose();
        await fireEvent.click(button(t.remember.allow));
        await screen.findByText(t.remember.unconfirmed);
        expect(checkbox().checked).toBe(false);
        expect(button(t.allow).disabled).toBe(false);
        let settle!: (outcome: Outcome) => void;
        request.mockImplementationOnce(
          () =>
            new Promise((resolve) => {
              settle = resolve;
            }),
        );
        await fireEvent.click(button(allow ? t.allow : t.deny));
        expect(checkbox().disabled).toBe(true);
        expect(notice()).toBeTruthy();
        expect(request).toHaveBeenLastCalledWith("permission_decision", {
          agent_id: "a",
          request_id: "p",
          allow,
        });
        settle(outcome);
        await tick();
        expect(notice()).toBeTruthy();
        app.push(["envelope", wire("a")]);
        await screen.findByText(t.over);
        expect(notice()).toBeTruthy();
        cleanup();
      }
    },
  );

  it("keeps the unknown-session notice on the same request when reopened", async () => {
    const { app } = open(noReply);
    await look();
    await choose();
    await fireEvent.click(button(t.remember.allow));
    await screen.findByText(t.remember.unconfirmed);
    await fireEvent(screen.getByRole("dialog"), new Event("close"));
    app.push(["envelope", permission("a", "other")]);
    await tick();
    await look();
    expect(notice()).toBeNull();
    await fireEvent(screen.getByRole("dialog"), new Event("close"));
    app.push(live());
    await tick();
    await look();
    expect(notice()).toBeTruthy();
    expect(checkbox().checked).toBe(false);
  });

  it("does not show the session notice after a once-only decision", async () => {
    open(noReply);
    await look();
    await fireEvent.click(button(t.allow));
    await screen.findByText(t.unconfirmed);
    expect(notice()).toBeNull();
  });

  it("resets after reconnect and after a newer request comes and goes", async () => {
    const { app } = open();
    await look();
    await choose();
    app.reconnected(snapshot());
    await tick();
    expect(checkbox().checked).toBe(false);
    await choose();
    app.push(["envelope", permission("a", "other")]);
    await tick();
    expect(checkbox().disabled).toBe(true);
    app.push(live());
    await tick();
    expect(checkbox().checked).toBe(false);
  });

  it("sends the state offer ID rather than the notification ID", async () => {
    const { app, request } = open();
    app.push([
      "envelope",
      {
        ...ask(),
        type: "permission_request",
        payload: {
          request_id: "p",
          remember: { ...offer, id: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee" },
        },
      },
    ]);
    await look();
    await choose();
    await fireEvent.click(button(t.remember.allow));
    expect(request).toHaveBeenCalledExactlyOnceWith("permission_decision", {
      agent_id: "a",
      request_id: "p",
      allow: true,
      remember: offer.id,
    });
  });

  it("takes only the authoritative offer and closes stale actions", async () => {
    const { app, request } = open();
    await look();
    await choose();
    const remark = () => screen.getByLabelText<HTMLTextAreaElement>(t.remark);
    await fireEvent.input(remark(), { target: { value: "Original remark" } });
    const notification = {
      ...ask({ remember: undefined }),
      type: "permission_request",
      payload: { remember: offer, request_id: "p" },
    };
    app.push(["envelope", notification]);
    await screen.findByText(t.unknown);
    expect(button(t.remember.allow).disabled).toBe(true);
    expect(button(t.deny).disabled).toBe(true);
    expect(request).not.toHaveBeenCalled();
    await fireEvent(screen.getByRole("dialog"), new Event("close"));
    await look();
    expect(screen.queryByLabelText(t.remember.label)).toBeNull();
    expect(remark().value).toBe("");
    await fireEvent.click(button(t.allow));
    expect(request).toHaveBeenCalledExactlyOnceWith("permission_decision", {
      agent_id: "a",
      request_id: "p",
      allow: true,
    });
  });

  it("hides permission details on entry as viewer and on role loss", async () => {
    open(done, true);
    expect(screen.queryByRole("button", { name: en.waiting.look })).toBeNull();
    expect(screen.queryByText(prefix.value)).toBeNull();
    cleanup();
    const { app, request } = open();
    await look();
    await choose();
    app.operator = false;
    await tick();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByText(prefix.value)).toBeNull();
    expect(request).not.toHaveBeenCalled();
  });
});
