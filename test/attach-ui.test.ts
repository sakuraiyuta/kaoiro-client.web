/** Attaching in the input of a conversation. docs/specs/attachments.md. */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { en } from "../src/i18n/en";
import { i18n } from "../src/i18n/index.svelte";
import { ja } from "../src/i18n/ja";
import type { Outcome } from "../src/protocol/connection";
import type { Json } from "../src/protocol/types";
import Root from "../src/ui/Root.svelte";
import { at, wire } from "./envelope";
import { FakeApp } from "./fake-app.svelte";

beforeEach(() => {
  i18n.locale = "en";
  localStorage.clear();
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
});
afterEach(cleanup);

const done: Outcome = { kind: "done", reply: {} };
const caps = (more: Json) => ({ ext: { session_capabilities: more } });
const TAKES = caps({ supports_attachments: true });

function open(agent: Json = TAKES, rows: Json[] = []) {
  return setUp("#/agent/a", [
    ["snapshot", { agents: { a: wire("a", agent) } }],
    ["history", { agents: { a: rows } }],
  ]);
}

/** The desk of a team of two that take files; the first one is chosen as the lead. */
function atDesk() {
  localStorage.setItem("kaoiro-client-ng.leads", JSON.stringify({ r1: "a" }));
  return setUp("#/desk/r1", [
    ["snapshot", { agents: { a: wire("a", TAKES), b: wire("b", TAKES) } }],
    ["rooms_snapshot", { rooms: [{ id: "r1", name: "Team" }], memberships: { a: "r1", b: "r1" } }],
    ["history", { agents: {} }],
  ]);
}

function setUp(hash: string, events: [string, unknown][]) {
  const answers: Record<string, (outcome: Outcome) => void> = {};
  const held = new Set<string>();
  const request = vi.fn((event: string, _payload: Json) => {
    return new Promise<Outcome>((answer) => {
      answers[event] = answer;
      if (!held.has(event)) answer(done);
    });
  });
  const fake = new FakeApp(hash, events, { action_marker: "v1" }, request);
  const app = Object.assign(fake, { logOut: vi.fn(), retry: vi.fn() });
  const view = render(Root, { app: app.app });
  const input = () => view.container.querySelector<HTMLInputElement>("input[type=file]")!;
  return {
    app,
    held,
    answers,
    request,
    input,
    field: () => screen.getByRole("textbox") as HTMLTextAreaElement,
    button: () => screen.getByRole("button", { name: en.attach.button }) as HTMLButtonElement,
    async choose(...files: File[]) {
      await fireEvent.click(screen.getByRole("button", { name: en.attach.button }));
      await fireEvent.change(input(), { target: { files } });
    },
    async send() {
      await fireEvent.click(screen.getByRole("button", { name: en.composer.send }));
    },
    say: () => screen.getAllByRole("status").map((node) => node.textContent?.trim()),
  };
}

const image = (name = "p.png") =>
  new File([new Uint8Array(10).fill(1)], name, { type: "image/png" });
const drag = (files: File[]) => ({ dataTransfer: { types: ["Files"], files } });
const remove = (name: string) => screen.getByRole("button", { name: en.attach.remove(name) });

describe("the button to attach", () => {
  it("is on for an agent that takes files, and the chooser asks for them", () => {
    const r = open();
    expect(r.button().disabled).toBe(false);
    expect(r.input().accept).toContain("image/png");
    expect(r.input().accept).toContain("application/pdf");
    expect(screen.queryByText(en.attach.notSaid)).toBeNull();
    expect(r.button().getAttribute("aria-describedby")).toBeNull();
  });

  it.each([
    [{}, en.attach.notSaid],
    [caps({ supports_attachments: false }), en.attach.notTaken],
  ])("is off for %j and says why near the field", (agent, why) => {
    const r = open(agent);
    expect(r.button().disabled).toBe(true);
    const line = screen.getByText(why);
    expect(r.button().getAttribute("aria-describedby")).toBe(line.id);
    expect(r.field().getAttribute("aria-describedby")).toBe(line.id);
  });
});

describe("choosing files", () => {
  it("lists a chosen file with its size and a button to remove it", async () => {
    const r = open();
    await r.choose(image());
    const list = screen.getByText("p.png").closest("li")!;
    expect(within(list).getByText("10 B")).toBeTruthy();
    expect(list.querySelector("img")).not.toBeNull();
    expect(remove("p.png")).toBeTruthy();
  });

  it("names a file that is not taken and says why", async () => {
    const r = open();
    await r.choose(new File(["x"], "a.zip", { type: "application/zip" }));
    expect(screen.getByText(en.attach.unfit.kind("a.zip"))).toBeTruthy();
    expect(screen.queryByRole("listitem", { name: "a.zip" })).toBeNull();
  });

  it("adds what is pasted, and leaves pasted text to the browser", async () => {
    const r = open();
    const pasted = (files: File[]) =>
      fireEvent.paste(r.field(), { clipboardData: { files, items: [] } });
    expect(await pasted([image("clip.png")])).toBe(false);
    expect(screen.getByText("clip.png")).toBeTruthy();
    expect(await pasted([])).toBe(true);
  });

  it("adds what is dropped onto the input and ignores a drop beside it", async () => {
    const r = open();
    expect(await fireEvent.dragOver(document.body, drag([]))).toBe(false);
    expect(await fireEvent.drop(document.body, drag([image("out.png")]))).toBe(false);
    expect(screen.queryByText("out.png")).toBeNull();
    await fireEvent.drop(r.field(), drag([image("in.png")]));
    expect(screen.getByText("in.png")).toBeTruthy();
    // A dragged text is not a file.
    expect(await fireEvent.drop(r.field(), { dataTransfer: { types: ["text/plain"] } })).toBe(true);
  });

  it("moves the focus to the next remove button, else to Attach", async () => {
    const r = open();
    await r.choose(image("a.png"), image("b.png"));
    remove("a.png").focus();
    await fireEvent.click(remove("a.png"));
    expect(document.activeElement).toBe(remove("b.png"));
    await fireEvent.click(remove("b.png"));
    expect(document.activeElement).toBe(r.button());
  });
});

describe("sending", () => {
  async function uploading() {
    const r = open();
    await r.choose(image());
    r.held.add("attach_close");
    await r.send();
    await vi.waitFor(() => expect(r.answers.attach_close).toBeTruthy());
    await tick();
    return r;
  }

  it("says which file goes, with Cancel, and locks the list", async () => {
    const r = await uploading();
    expect(r.say()).toContain(en.attach.sending(1, 1));
    expect(screen.getByRole("button", { name: en.attach.cancel })).toBeTruthy();
    expect((remove("p.png") as HTMLButtonElement).disabled).toBe(true);
    expect(r.button().disabled).toBe(true);
    expect(
      (screen.getByRole("button", { name: en.composer.send }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect(r.field().disabled).toBe(false);
  });

  it("says after Cancel that the instruction was not sent, and keeps the focus", async () => {
    const r = await uploading();
    const cancel = screen.getByRole("button", { name: en.attach.cancel });
    cancel.focus();
    await fireEvent.click(cancel);
    await vi.waitFor(() => expect(document.activeElement).toBe(r.field()));
    expect(r.say()).toContain(en.attach.notSent(en.attach.here.cancelled!));
    r.answers.attach_close!(done);
    await tick();
    expect(r.request).not.toHaveBeenCalledWith("instruction", expect.anything());
    expect(screen.getByText("p.png")).toBeTruthy();
  });

  it("is ended by Stop of the agent", async () => {
    const r = await uploading();
    r.app.push(["envelope", wire("a", { state: "thinking", ...TAKES })]);
    await tick();
    await fireEvent.click(screen.getByRole("button", { name: en.agent.stop }));
    await vi.waitFor(() => expect(r.say()).toContain(en.attach.notSent(en.attach.here.stopped!)));
    expect(r.request).not.toHaveBeenCalledWith("instruction", expect.anything());
  });

  it("says that the files were passed on", async () => {
    const r = open();
    await r.choose(image());
    await r.send();
    await vi.waitFor(() => expect(r.say()).toContain(en.attach.passedOn(1)));
    expect(screen.queryByText("p.png")).toBeNull();
  });

  it("offers what was cleared in a note when the message is not taken", async () => {
    const r = open();
    await fireEvent.input(r.field(), { target: { value: "look" } });
    await r.choose(image());
    await r.send();
    await vi.waitFor(() => expect(r.say()).toContain(en.attach.passedOn(1)));
    const ids = (
      r.request.mock.calls.find(([event]) => event === "instruction") as unknown[]
    )[1] as Json;
    r.app.push([
      "envelope",
      wire("a", {
        type: "instruction_rejected",
        payload: { attachment_ids: ids.attachment_ids, reason: "total_request_over" },
      }),
    ]);
    await tick();
    const why = en.attach.agent.total_request_over!;
    expect(r.say()).toContain(en.attach.refused(why));
    const note = screen.getByRole("region", { name: en.attach.note });
    expect(within(note).getByText("look")).toBeTruthy();
    const putBack = within(note).getByRole("button", { name: en.attach.putBack });
    putBack.focus();
    await fireEvent.click(putBack);
    expect(document.activeElement).toBe(r.field());
    expect(r.field().value).toBe("look");
    expect(remove("p.png")).toBeTruthy();
    expect(screen.queryByRole("region", { name: en.attach.note })).toBeNull();
  });
});

const gone = (id: string) => ["envelope", wire(id, { state: "disconnected", ext: {} })] as const;
const pick = (id: string) =>
  fireEvent.change(screen.getByLabelText(en.desk.chooseLead), { target: { value: id } });
const sendButton = () =>
  screen.getByRole("button", { name: en.composer.send }) as HTMLButtonElement;
const instructions = (r: ReturnType<typeof setUp>) =>
  r.request.mock.calls.filter(([event]) => event === "instruction");

describe("at a desk", () => {
  it("keeps a chosen file with the lead it was chosen for", async () => {
    const r = atDesk();
    await r.choose(image());
    await pick("b");
    expect(screen.queryByText("p.png")).toBeNull();
    expect(sendButton().disabled).toBe(true);
    await fireEvent.input(r.field(), { target: { value: "hi" } });
    await r.send();
    expect(instructions(r)).toEqual([["instruction", { agent_id: "b", text: "hi" }]]);
    await pick("a");
    expect(screen.getByText("p.png")).toBeTruthy();
  });

  it("gives the files of the chooser to the lead it was opened for", async () => {
    const r = atDesk();
    await fireEvent.click(r.button());
    await pick("b");
    await fireEvent.change(r.input(), { target: { files: [image()] } });
    expect(screen.queryByText("p.png")).toBeNull();
    await pick("a");
    expect(screen.getByText("p.png")).toBeTruthy();
  });

  it("drops the choice if the input goes away while the chooser is open", async () => {
    const r = atDesk();
    await fireEvent.click(r.button());
    const chooser = r.input();
    await pick("");
    await fireEvent.change(chooser, { target: { files: [image()] } });
    await pick("b");
    expect(screen.queryByText("p.png")).toBeNull();
    await pick("a");
    expect(screen.queryByText("p.png")).toBeNull();
  });

  it("sends once, to the lead it was sent to, when the lead changes meanwhile", async () => {
    const r = atDesk();
    await r.choose(image());
    r.held.add("attach_close");
    await r.send();
    await vi.waitFor(() => expect(r.answers.attach_close).toBeTruthy());
    await pick("b");
    r.answers.attach_close!(done);
    await vi.waitFor(() => expect(instructions(r)).toHaveLength(1));
    expect(instructions(r)[0]![1]).toMatchObject({ agent_id: "a" });
    expect(r.say()).not.toContain(en.attach.passedOn(1));
    await pick("a");
    expect(r.say()).toContain(en.attach.passedOn(1));
  });
});

describe("when the agent or the link goes away", () => {
  async function underWay(r: ReturnType<typeof setUp>, event: string) {
    await r.choose(image());
    r.held.add(event);
    await r.send();
    await vi.waitFor(() => expect(r.answers[event]).toBeTruthy());
  }
  const away = (name: string) => en.attach.notSent(en.attach.here[name]!);

  it.each([
    ["in the conversation", () => open(), en.reasons.agent_unavailable!],
    ["at the desk", atDesk, en.desk.leadAway("A")],
  ])("keeps the line and the list %s", async (_, at, sentence) => {
    const r = at();
    await underWay(r, "attach_close");
    r.app.push(gone("a"));
    r.answers.attach_close!(done);
    await tick();
    expect(screen.getByText(sentence)).toBeTruthy();
    expect(r.say()).toContain(away("disconnected"));
    expect(screen.getByText("p.png")).toBeTruthy();
    expect(r.button().disabled).toBe(true);
    expect(sendButton().disabled).toBe(true);
    expect(screen.queryByText(en.attach.notSaid)).toBeNull();
    expect(instructions(r)).toHaveLength(0);
    // Nothing more can be attached meanwhile.
    expect(await fireEvent.paste(r.field(), { clipboardData: { files: [image("x.png")] } })).toBe(
      true,
    );
    await fireEvent.drop(r.field(), drag([image("y.png")]));
    expect(screen.queryByText("x.png")).toBeNull();
    expect(screen.queryByText("y.png")).toBeNull();
    expect(screen.queryByText(en.attach.unfit.kind("y.png"))).toBeNull();
  });

  it("offers no Attach while away, also if the last report still names what is taken", async () => {
    const r = open();
    await r.choose(image());
    r.app.push(["envelope", wire("a", { state: "disconnected", ...TAKES })]);
    await tick();
    expect(r.button().disabled).toBe(true);
    await fireEvent.drop(r.field(), drag([image("y.png")]));
    expect(screen.queryByText("y.png")).toBeNull();
  });

  it("shows no input for an agent that is away with nothing of files", () => {
    const r = open();
    r.app.push(gone("a"));
    return tick().then(() => expect(screen.queryByRole("textbox")).toBeNull());
  });

  it("offers nothing for an agent that was deleted", async () => {
    const r = open();
    await r.choose(image());
    await r.send();
    await vi.waitFor(() => expect(r.say()).toContain(en.attach.passedOn(1)));
    const [, payload] = instructions(r)[0] as unknown as [string, Json];
    r.app.push([
      "envelope",
      wire("a", {
        type: "instruction_rejected",
        payload: { attachment_ids: payload.attachment_ids, reason: "timeout" },
      }),
    ]);
    r.app.push(["agent_deleted", { agent_id: "a" }]);
    await tick();
    const note = screen.getByRole("region", { name: en.attach.note });
    expect(within(note).queryByRole("button", { name: en.attach.putBack })).toBeNull();
    expect(within(note).getByRole("button", { name: en.attach.close })).toBeTruthy();
    expect(r.button().disabled).toBe(true);
  });

  it("keeps a note of refused files", async () => {
    const r = open();
    await r.choose(image());
    await r.send();
    await vi.waitFor(() => expect(r.say()).toContain(en.attach.passedOn(1)));
    const [, payload] = instructions(r)[0] as unknown as [string, Json];
    r.app.push([
      "envelope",
      wire("a", {
        type: "instruction_rejected",
        payload: { attachment_ids: payload.attachment_ids, reason: "timeout" },
      }),
    ]);
    // Writing again ends the line under the input, not the note.
    await fireEvent.input(r.field(), { target: { value: "again" } });
    r.app.push(gone("a"));
    await tick();
    expect(screen.getByRole("region", { name: en.attach.note })).toBeTruthy();
  });

  it.each([
    [
      "the link is lost",
      (r: ReturnType<typeof setUp>) => (r.app.link = { ...r.app.link, phase: "waiting" }),
    ],
    [
      "a reset runs",
      (r: ReturnType<typeof setUp>) =>
        r.app.push(["session_reset_started", { agent_id: "a", request_id: "r", mode: "new" }]),
    ],
  ])("still says that a message may have arrived when %s", async (_, happen) => {
    const r = open();
    await underWay(r, "instruction");
    happen(r);
    r.answers.instruction!({ kind: "unconfirmed" });
    await vi.waitFor(() => expect(r.say()).toContain(en.composer.unconfirmed));
    expect(r.say()).not.toContain(en.composer.offline);
  });

  it("says that nothing was sent when the link is lost before the dispatch", async () => {
    const r = open();
    await underWay(r, "attach_close");
    r.app.link = { ...r.app.link, phase: "waiting" };
    await vi.waitFor(() => expect(r.say()).toContain(away("connection")));
    expect(r.say()).not.toContain(en.composer.offline);
  });
});

describe("the conversation", () => {
  const sent = (text: string) =>
    wire("a", { type: "log", ts: at(1), payload: { kind: "user", text } });

  it("names a message of files without text", () => {
    open(TAKES, [sent("")]);
    expect(screen.getByText(en.talk.filesOnly)).toBeTruthy();
  });

  it("does not say so of a message with text", () => {
    open(TAKES, [sent("hello")]);
    expect(screen.queryByText(en.talk.filesOnly)).toBeNull();
  });

  it("gives the reason of a refusal in words", () => {
    open(TAKES, [
      wire("a", {
        type: "instruction_rejected",
        ts: at(2),
        payload: { reason: "mime_denied" },
      }),
    ]);
    expect(screen.getByText(en.talk.rejected(en.attach.agent.mime_denied!))).toBeTruthy();
  });
});

it("has Japanese words for every reason", () => {
  expect(Object.keys(ja.attach.agent)).toEqual(Object.keys(en.attach.agent));
  expect(Object.keys(ja.attach.here)).toEqual(Object.keys(en.attach.here));
});
