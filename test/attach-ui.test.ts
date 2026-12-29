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
  return setUp("#/desk/r1", [
    ["snapshot", { agents: { a: wire("a", TAKES), b: wire("b", TAKES) } }],
    [
      "rooms_snapshot",
      {
        rooms: [{ id: "r1", name: "Team", representative_agent_id: "a" }],
        memberships: { a: "r1", b: "r1" },
      },
    ],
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
    // A message that was not taken is a fault.
    expect(note.querySelector('[data-level="fault"]')!.textContent).toContain(en.attach.note);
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
async function pick(r: ReturnType<typeof setUp>, id: string) {
  r.app.lead(id || null);
  await tick();
}
const sendButton = () =>
  screen.getByRole("button", { name: en.composer.send }) as HTMLButtonElement;
const instructions = (r: ReturnType<typeof setUp>) =>
  r.request.mock.calls.filter(([event]) => event === "instruction");
/** The list of the directory, with a persona for each. */
const directory = (...ids: string[]) =>
  [
    "directory",
    {
      entries: Object.fromEntries(
        ids.map((id) => [
          id,
          { persona: { id: "mio", name: "Mio" }, display_name: id.toUpperCase() },
        ]),
      ),
    },
  ] as const;
const team = [
  "rooms_snapshot",
  {
    rooms: [{ id: "r1", name: "Team", representative_agent_id: "a" }],
    memberships: { a: "r1", b: "r1" },
  },
] as const;
/** A new connection whose lists name `a` in the directory only. */
const namedOnly = (r: ReturnType<typeof setUp>, more: Json = {}) =>
  r.app.reconnected([
    ["snapshot", { agents: { b: wire("b", TAKES) }, ...more }],
    directory("a", "b"),
    team,
    ["history", { agents: {} }],
  ]);
const noInput = () => {
  expect(screen.queryByRole("textbox")).toBeNull();
  expect(screen.queryByRole("button", { name: en.attach.button })).toBeNull();
  expect(screen.queryByRole("button", { name: en.composer.send })).toBeNull();
};
/** Sends the files of the tray and has the agent refuse them: a note is left. */
async function refusedSend(r: ReturnType<typeof setUp>, name: string) {
  await r.choose(image(name));
  const before = instructions(r).length;
  await r.send();
  await vi.waitFor(() => expect(instructions(r)).toHaveLength(before + 1));
  await tick();
  const [, payload] = instructions(r).at(-1) as unknown as [string, Json];
  r.app.push([
    "envelope",
    wire("a", {
      type: "instruction_rejected",
      payload: { attachment_ids: payload.attachment_ids, reason: "timeout" },
    }),
  ]);
  await tick();
}

describe("at a desk", () => {
  it("keeps a chosen file with the lead it was chosen for", async () => {
    const r = atDesk();
    await r.choose(image());
    await pick(r, "b");
    expect(screen.queryByText("p.png")).toBeNull();
    expect(sendButton().disabled).toBe(true);
    await fireEvent.input(r.field(), { target: { value: "hi" } });
    await r.send();
    expect(instructions(r)).toEqual([["instruction", { agent_id: "b", text: "hi" }]]);
    await pick(r, "a");
    expect(screen.getByText("p.png")).toBeTruthy();
  });

  it("gives the files of the chooser to the lead it was opened for", async () => {
    const r = atDesk();
    await fireEvent.click(r.button());
    await pick(r, "b");
    await fireEvent.change(r.input(), { target: { files: [image()] } });
    expect(screen.queryByText("p.png")).toBeNull();
    await pick(r, "a");
    expect(screen.getByText("p.png")).toBeTruthy();
  });

  it("gives the files to a former lead that moved to another desk meanwhile", async () => {
    const r = atDesk();
    await fireEvent.click(r.button());
    await pick(r, "b");
    const rooms = [
      { id: "r1", name: "Team", representative_agent_id: "b" },
      { id: "r2", name: "Other" },
    ];
    r.app.push(["rooms_snapshot", { rooms, memberships: { a: "r2", b: "r1" } }]);
    await tick();
    await fireEvent.change(r.input(), { target: { files: [image("moved.png")] } });
    const { trays } = r.app.workspace.attachments;
    expect(trays.get("a")?.map(({ file }) => file.name)).toEqual(["moved.png"]);
    expect(trays.has("b")).toBe(false);
    expect(screen.queryByText("moved.png")).toBeNull();
    expect(instructions(r)).toHaveLength(0);
  });

  it("loses a choice for a former lead that disconnects meanwhile", async () => {
    const r = atDesk();
    await fireEvent.click(r.button());
    await pick(r, "b");
    r.app.push(gone("a"));
    await tick();
    await fireEvent.change(r.input(), { target: { files: [image()] } });
    expect(r.app.workspace.attachments.trays.size).toBe(0);
  });

  it.each([
    ["is disconnected", (r: ReturnType<typeof setUp>) => r.app.push(gone("a"))],
    ["is only named by the directory", (r: ReturnType<typeof setUp>) => namedOnly(r)],
    [
      "has no confirmed membership",
      (r: ReturnType<typeof setUp>) => {
        namedOnly(r);
        r.app.push([
          "rooms_snapshot",
          { ...team[1], memberships: { b: "r1" }, snapshot_incomplete: true },
        ]);
      },
    ],
  ])("links to the conversation of a lead that %s and holds files", async (_, leave) => {
    const r = atDesk();
    const link = () => screen.queryByRole("link", { name: en.attach.held("A") });
    await r.choose(image());
    expect(link()).toBeNull();
    leave(r);
    await tick();
    expect(link()!.getAttribute("href")).toBe("#/desk/r1/agent/a");
    noInput();
    expect(screen.queryByText("p.png")).toBeNull();
    // Nothing of files any more: no link.
    r.app.workspace.attachments.trays.delete("a");
    await tick();
    expect(link()).toBeNull();
  });

  it("has no link to a lead that was deleted, also on a new connection", async () => {
    const r = atDesk();
    await r.choose(image());
    r.app.push(gone("a"), ["agent_deleted", { agent_id: "a" }]);
    await tick();
    const link = () => screen.queryByRole("link", { name: en.attach.held("A") });
    expect(link()).toBeNull();
    r.app.reconnected([["snapshot", { agents: {} }], team, ["history", { agents: {} }]]);
    await tick();
    expect(screen.queryByRole("link", { name: en.attach.held("a") })).toBeNull();
  });

  it("has no link to a lead that is away with nothing of files", async () => {
    const r = atDesk();
    r.app.push(gone("a"));
    await tick();
    expect(screen.queryByRole("link", { name: en.attach.held("A") })).toBeNull();
    noInput();
  });

  it("drops the choice if the input goes away while the chooser is open", async () => {
    const r = atDesk();
    await fireEvent.click(r.button());
    const chooser = r.input();
    await pick(r, "");
    await fireEvent.change(chooser, { target: { files: [image()] } });
    await pick(r, "b");
    expect(screen.queryByText("p.png")).toBeNull();
    await pick(r, "a");
    expect(screen.queryByText("p.png")).toBeNull();
  });

  it("sends once, to the lead it was sent to, when the lead changes meanwhile", async () => {
    const r = atDesk();
    await r.choose(image());
    r.held.add("attach_close");
    await r.send();
    await vi.waitFor(() => expect(r.answers.attach_close).toBeTruthy());
    await pick(r, "b");
    r.answers.attach_close!(done);
    await vi.waitFor(() => expect(instructions(r)).toHaveLength(1));
    expect(instructions(r)[0]![1]).toMatchObject({ agent_id: "a" });
    expect(r.say()).not.toContain(en.attach.passedOn(1));
    await pick(r, "a");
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

  it("shows the line and the list to be read in the conversation", async () => {
    const r = open();
    await underWay(r, "attach_close");
    r.app.push(gone("a"));
    r.answers.attach_close!(done);
    await tick();
    expect(screen.getByText(en.reasons.agent_unavailable!)).toBeTruthy();
    expect(r.say()).toContain(away("disconnected"));
    expect(screen.getByText("p.png")).toBeTruthy();
    noInput();
    expect(screen.queryByRole("button", { name: en.attach.remove("p.png") })).toBeNull();
    expect(screen.queryByText(en.attach.notSaid)).toBeNull();
    expect(instructions(r)).toHaveLength(0);
    // A dropped file would replace the page, with all it holds.
    expect(await fireEvent.dragOver(document.body, drag([]))).toBe(false);
    expect(await fireEvent.drop(document.body, drag([image("y.png")]))).toBe(false);
    expect(await fireEvent.drop(document.body, { dataTransfer: { types: [] } })).toBe(true);
    expect(screen.queryByText("y.png")).toBeNull();
    // Back again, all of it is in the input.
    r.app.push(["envelope", wire("a", TAKES)]);
    await tick();
    expect(remove("p.png")).toBeTruthy();
  });

  it.each([
    ["is reported as disconnected", (r: ReturnType<typeof setUp>) => r.app.push(gone("a"))],
    ["is only named by the directory", (r: ReturnType<typeof setUp>) => namedOnly(r)],
  ])("has no input for an agent that %s", async (_, leave) => {
    const r = open();
    await refusedSend(r, "p.png");
    await r.choose(image("next.png"));
    await fireEvent.input(r.field(), { target: { value: "hi" } });
    await fireEvent.click(r.button());
    const chooser = r.input();
    leave(r);
    await tick();
    noInput();
    await fireEvent.change(chooser, { target: { files: [image("late.png")] } });
    expect(screen.queryByText("late.png")).toBeNull();
    const note = screen.getByRole("region", { name: en.attach.note });
    expect(within(note).queryByRole("button", { name: en.attach.putBack })).toBeNull();
    expect(screen.getByText("next.png")).toBeTruthy();
    expect(instructions(r)).toHaveLength(1);
    expect(r.app.workspace.drafts.get("a")).toBe("hi");
    expect(r.app.workspace.canSend("a")).toBe(false);
  });

  it("does not show a line about files that were passed on to be read", async () => {
    const r = open();
    await r.choose(image());
    await r.send();
    await vi.waitFor(() => expect(r.say()).toContain(en.attach.passedOn(1)));
    await r.choose(image("next.png"));
    r.app.push(gone("a"));
    await tick();
    expect(screen.getByText("next.png")).toBeTruthy();
    expect(r.say()).not.toContain(en.attach.passedOn(1));
  });

  it("shows nothing of files for an agent that is away with none", async () => {
    const r = open();
    r.app.push(gone("a"));
    await tick();
    noInput();
    expect(await fireEvent.drop(document.body, drag([image()]))).toBe(true);
  });

  it("keeps the input for an agent that a cut list leaves out", async () => {
    const r = open();
    await r.choose(image());
    namedOnly(r, { snapshot_incomplete: true });
    await tick();
    // What it takes is unknown without a report of its state: files wait.
    expect(sendButton().disabled).toBe(true);
    await fireEvent.click(remove("p.png"));
    await fireEvent.input(r.field(), { target: { value: "hi" } });
    await r.send();
    expect(instructions(r)).toEqual([["instruction", { agent_id: "a", text: "hi" }]]);
  });

  it("moves the focus from a closed note to the next one, then to the close button", async () => {
    const r = open();
    await refusedSend(r, "p.png");
    await refusedSend(r, "q.png");
    r.app.push(gone("a"));
    await tick();
    const closers = () => [...document.querySelectorAll<HTMLButtonElement>("[data-close]")];
    const [first, second] = closers();
    first!.focus();
    await fireEvent.click(first!);
    expect(document.activeElement).toBe(second);
    await fireEvent.click(second!);
    expect(closers()).toHaveLength(0);
    const closer = screen.getByRole("dialog").querySelector("header form button");
    expect(document.activeElement).toBe(closer);
  });

  it("moves the focus to the close button when nothing is left to read", async () => {
    const r = open();
    await refusedSend(r, "p.png");
    // Writing ends the line, so that the note is all there is.
    await fireEvent.input(r.field(), { target: { value: "again" } });
    r.app.push(gone("a"));
    await tick();
    const note = screen.getByRole("region", { name: en.attach.note });
    const closer = screen.getByRole("dialog").querySelector("header form button");
    await fireEvent.click(within(note).getByRole("button", { name: en.attach.close }));
    expect(screen.queryByRole("region", { name: en.attach.note })).toBeNull();
    expect(document.activeElement).toBe(closer);
  });

  it("takes everything of the files away with a deleted agent", async () => {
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
    await r.choose(image("next.png"));
    r.app.push(["agent_deleted", { agent_id: "a" }]);
    await tick();
    expect(screen.queryByRole("region", { name: en.attach.note })).toBeNull();
    expect(screen.queryByText("next.png")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(instructions(r)).toHaveLength(1);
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
    const said = screen.getByText(en.talk.rejected(en.attach.agent.mime_denied!));
    expect(said.getAttribute("data-level")).toBe("fault");
  });
});

it("has Japanese words for every reason", () => {
  expect(Object.keys(ja.attach.agent)).toEqual(Object.keys(en.attach.agent));
  expect(Object.keys(ja.attach.here)).toEqual(Object.keys(en.attach.here));
});

/** docs/specs/attachments.md, "The line about a send". */
describe("the line about a send", () => {
  type Set = ReturnType<typeof setUp>;
  const line = () =>
    screen
      .getByRole("textbox")
      .closest("form")!
      .querySelector(".status > [role=status]")!
      .textContent!.trim();
  const lost = (r: Set) => (r.app.link = { ...r.app.link, phase: "waiting" });
  const reset = (r: Set) =>
    r.app.push(["session_reset_started", { agent_id: "a", request_id: "r1", mode: "new" }]);
  const refused: Outcome = { kind: "refused", reason: "agent_unavailable" };
  const words = {
    refused: () => en.composer.refused(i18n.reason("agent_unavailable")),
    unconfirmed: () => en.composer.unconfirmed,
    sending: () => en.composer.sending,
  };

  /** Sends a text alone and holds the answer. */
  async function pending(r: Set = open()) {
    r.held.add("instruction");
    await fireEvent.input(r.field(), { target: { value: "look" } });
    await r.send();
    return r;
  }
  async function answer(r: Set, outcome: Outcome) {
    r.answers.instruction!(outcome);
    await tick();
    await tick();
  }

  it.each([
    ["a lost link", lost],
    ["a reset", reset],
  ])("keeps a refusal in front of %s", async (_, change) => {
    const r = await pending();
    await answer(r, refused);
    change(r);
    await tick();
    expect(line()).toBe(words.refused());
  });

  // A connection that ends answers what is open with "unconfirmed".
  it("keeps no answer in front of a lost link", async () => {
    const r = await pending();
    lost(r);
    await answer(r, { kind: "unconfirmed" });
    expect(line()).toBe(words.unconfirmed());
  });

  it("keeps no answer in front of a reset", async () => {
    const r = await pending();
    await answer(r, { kind: "unconfirmed" });
    reset(r);
    await tick();
    expect(line()).toBe(words.unconfirmed());
  });

  it("keeps Sending in front of a reset", async () => {
    const r = await pending();
    reset(r);
    await tick();
    expect(line()).toBe(words.sending());
  });

  // Control: as before this change.
  it.each([
    ["a lost link", lost],
    ["a reset", reset],
  ])("keeps a message that was not taken in front of %s", async (_, change) => {
    const r = open();
    await refusedSend(r, "p.png");
    const words = en.attach.refused(en.attach.agent.timeout!);
    expect(line()).toBe(words);
    change(r);
    await tick();
    expect(line()).toBe(words);
  });

  // Control: what was passed on gives way.
  it.each([
    ["a lost link", lost, () => en.composer.offline],
    ["a reset", reset, () => i18n.t.settings.resetting],
  ])("gives way to %s once passed on", async (_, change, instead) => {
    const r = await pending();
    await answer(r, done);
    change(r);
    await tick();
    expect(line()).toBe(instead());
  });

  it.each(["refused", "unconfirmed", "sending"] as const)(
    "is read in the conversation of an agent that went away: %s",
    async (kind) => {
      const r = await pending();
      if (kind === "refused") await answer(r, refused);
      r.app.push(gone("a"));
      await tick();
      if (kind === "unconfirmed") await answer(r, { kind: "unconfirmed" });
      noInput();
      expect(r.say()).toContain(words[kind]());
    },
  );

  // Control.
  it("is not kept for an agent that went away once passed on", async () => {
    const r = await pending();
    await answer(r, done);
    r.app.push(gone("a"));
    await tick();
    noInput();
    expect(r.say()).not.toContain(en.composer.passed_on);
  });

  const link = () => screen.queryByRole("link", { name: en.attach.held("A") });

  it.each(["refused", "unconfirmed", "sending"] as const)(
    "has the desk link to a lead that is away: %s",
    async (kind) => {
      const r = await pending(atDesk());
      if (kind !== "sending") await answer(r, kind === "refused" ? refused : { kind });
      expect(link()).toBeNull();
      r.app.push(gone("a"));
      await tick();
      expect(link()).toBeTruthy();
    },
  );

  // Control.
  it("has no desk link for a text that was passed on", async () => {
    const r = await pending(atDesk());
    await answer(r, done);
    r.app.push(gone("a"));
    await tick();
    expect(link()).toBeNull();
  });

  it("keeps blanks typed over the words while they were on their way", async () => {
    const r = await pending();
    await fireEvent.input(r.field(), { target: { value: "    look" } });
    await answer(r, done);
    expect(r.field().value).toBe("    look");
  });

  // Control.
  it("takes words with blanks around them out of an unchanged field", async () => {
    const r = open();
    r.held.add("instruction");
    await fireEvent.input(r.field(), { target: { value: "  look " } });
    await r.send();
    await answer(r, done);
    expect(r.field().value).toBe("");
  });

  // Control.
  it("takes the words out of the field once passed on", async () => {
    const r = await pending();
    await answer(r, done);
    expect(r.field().value).toBe("");
  });
});

it.each(["another lead", "a disconnect"])("links once for files alone on %s", async (what) => {
  const r = atDesk();
  r.button().focus();
  await r.choose(image());
  if (what === "another lead") await pick(r, "b");
  else r.app.push(gone("a"));
  await tick();
  expect(document.querySelectorAll(".talk a")).toHaveLength(1);
  expect(screen.getByRole("link", { name: en.desk.draft("A") }).getAttribute("href")).toBe(
    "#/desk/r1/agent/a",
  );
  expect(screen.queryByText(en.desk.changed) !== null).toBe(what === "another lead");
  noInput();
});

it("keeps only A's link when the disconnected B also has a file", async () => {
  const r = atDesk();
  await pick(r, "b");
  await r.choose(image("for-b.png"));
  await pick(r, "a");
  await r.choose(image("for-a.png"));
  r.field().focus();
  r.app.push(gone("b"));
  await pick(r, "b");
  await tick();
  expect(document.querySelectorAll(".talk a")).toHaveLength(1);
  expect(screen.getByText(en.desk.draft("A"))).toBeTruthy();
  expect(r.app.workspace.attachments.trays.get("b")?.[0]?.file.name).toBe("for-b.png");
});

it("returns a chooser to A during a pause for B", async () => {
  const r = atDesk();
  r.button().focus();
  await fireEvent.click(r.button());
  const chooser = r.input();
  await pick(r, "b");
  noInput();
  await fireEvent.change(chooser, { target: { files: [image()] } });
  expect(r.app.workspace.attachments.trays.get("a")?.[0]?.file.name).toBe("p.png");
  expect(r.app.workspace.attachments.trays.has("b")).toBe(false);
  expect(screen.getByText(en.desk.draft("A"))).toBeTruthy();
});
