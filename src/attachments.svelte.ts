/** Choosing files and sending them with a message. See docs/specs/attachments.md. */
import { SvelteMap } from "svelte/reactivity";
import {
  kindOf,
  MAX_FILE_BYTES,
  MAX_FILES,
  PIECE_BYTES,
  pieceData,
  QUEUE_LIMIT_BYTES,
  takesOf,
  typeOf,
  UPLOAD_LIMIT_MS,
  type Takes,
} from "./protocol/attach";
import type { Channel, ConnectionView, Outcome } from "./protocol/connection";
import type { Envelope } from "./protocol/types";
import type { SendState } from "./workspace.svelte";

/** A file chosen for the next message, with the type it is sent as. */
export interface Picked {
  key: number;
  file: File;
  type: string;
}

/**
 * Why a message with files did not reach the agent: noticed here, refused by the
 * server, or refused by the agent's computer. `name` is that of the file concerned.
 */
export interface Why {
  from: "client" | "server" | "agent";
  code: string;
  name: string | null;
}

/** Why a chosen file was not added. */
export type Unfit = "kind" | "empty" | "size" | "count";

/** A message that was cleared from the input and then not taken. */
export interface Note {
  agentId: string;
  why: Why;
  text: string;
  files: readonly Picked[];
}

/** What "passed on" took out of the input. */
interface Cleared {
  text: string;
  files: readonly Picked[];
}

interface Send {
  agentId: string;
  channel: Channel;
  ids: readonly string[];
  files: readonly Picked[];
  /** The draft as it was, and the words of it that are sent. */
  draft: string;
  text: string;
  /** What was observed when "Send" was pressed. */
  sessionId: string | null;
  resets: ReadonlySet<string>;
  /** When the time for the upload is over, in milliseconds since the epoch. */
  until: number;
  /** Null until the server relayed the message. */
  cleared: Cleared | null;
  /** The refusal of the agent's computer after the dispatch. */
  why: Why | null;
  note: number | null;
  /** No note for it: the role that it was sent in was taken back. */
  muted: boolean;
  shown: SendState | null;
  deadline: ReturnType<typeof setTimeout> | undefined;
}

/** How long to wait before looking again whether the socket has room. */
const ROOM_MS = 20;

const here = (code: string, name: string | null = null): Why => ({ from: "client", code, name });

/**
 * Whether the line is about a message with files that is not known to have been passed
 * on. Such a line is shown also when the agent or the link has gone away.
 */
export function atStake(state: SendState | undefined): boolean {
  if (state === undefined || state.kind === "passed_on") return false;
  return "why" in state || state.kind === "uploading" || state.files !== undefined;
}

export class Attachments {
  /** The files chosen for the next message, by agent. */
  readonly trays = new SvelteMap<string, readonly Picked[]>();
  readonly notes = new SvelteMap<number, Note>();
  /** Not dispatched yet. */
  #pending = new Map<string, Send>();
  /** The last dispatched one, which the agent's computer can still refuse. */
  #sent = new Map<string, Send>();
  #link: () => Pick<ConnectionView, "phase" | "lobby">;
  #open: () => Channel | null;
  #drafts: SvelteMap<string, string>;
  #sends: SvelteMap<string, SendState>;
  #gone: ReadonlySet<string>;
  #keys = 0;

  constructor(
    link: () => Pick<ConnectionView, "phase" | "lobby">,
    open: () => Channel | null,
    drafts: SvelteMap<string, string>,
    sends: SvelteMap<string, SendState>,
    gone: ReadonlySet<string>,
  ) {
    this.#link = link;
    this.#open = open;
    this.#drafts = drafts;
    this.#sends = sends;
    this.#gone = gone;
  }

  takes(agentId: string): Takes | null {
    return takesOf(this.#link().lobby, agentId);
  }

  /** Whether the input has something about files to show, also while the agent is away. */
  holds(agentId: string): boolean {
    if (this.trays.has(agentId) || atStake(this.#sends.get(agentId))) return true;
    return [...this.notes.values()].some((note) => note.agentId === agentId);
  }

  /** Whether the agent is known to take all of these files now. */
  allowed(agentId: string, files: readonly Picked[]): boolean {
    const takes = this.takes(agentId);
    return files.every(({ type }) => {
      const kind = kindOf(type);
      return kind !== null && takes?.has(kind) === true;
    });
  }

  /**
   * Adds what fits, and says what did not. Nothing changes while files are sent. While it
   * is not known what the agent takes, the choice is kept and "Send" waits.
   */
  add(agentId: string, files: readonly File[]): { name: string; unfit: Unfit }[] {
    if (this.#gone.has(agentId) || this.#pending.has(agentId)) return [];
    const takes = this.takes(agentId);
    const tray = [...(this.trays.get(agentId) ?? [])];
    const left: { name: string; unfit: Unfit }[] = [];
    for (const file of files) {
      const type = typeOf(file);
      const kind = kindOf(type);
      let unfit: Unfit | null = null;
      if (kind === null || (takes !== null && !takes.has(kind))) unfit = "kind";
      else if (file.size === 0) unfit = "empty";
      else if (file.size > MAX_FILE_BYTES) unfit = "size";
      else if (tray.length >= MAX_FILES) unfit = "count";
      if (unfit === null) tray.push({ key: (this.#keys += 1), file, type });
      else left.push({ name: file.name, unfit });
    }
    this.#put(agentId, tray);
    return left;
  }

  remove(agentId: string, key: number): void {
    if (this.#pending.has(agentId)) return;
    const tray = this.trays.get(agentId) ?? [];
    this.#put(
      agentId,
      tray.filter((picked) => picked.key !== key),
    );
  }

  /** Stops a message that is not dispatched yet. A dispatched one cannot be called back. */
  cancel(agentId: string, code: "cancelled" | "stopped"): void {
    const send = this.#pending.get(agentId);
    if (send !== undefined) this.#abandon(send, here(code));
  }

  /** Sends the files of the tray, then the message that names them. */
  async send(agentId: string): Promise<void> {
    const channel = this.#open();
    const lobby = this.#link().lobby;
    const files = this.trays.get(agentId) ?? [];
    const draft = this.#drafts.get(agentId) ?? "";
    if (channel === null) return;
    const send: Send = {
      agentId,
      channel,
      files,
      ids: files.map(() => crypto.randomUUID()),
      draft,
      text: draft.trim(),
      sessionId: lobby?.sessions.get(agentId) ?? null,
      resets: new Set(lobby?.resetRuns.get(agentId)?.map(({ id }) => id)),
      until: Date.now() + UPLOAD_LIMIT_MS,
      cleared: null,
      why: null,
      note: null,
      muted: false,
      shown: null,
      deadline: undefined,
    };
    send.deadline = setTimeout(() => this.#abandon(send, here("slow")), UPLOAD_LIMIT_MS);
    this.#pending.set(agentId, send);
    await this.#upload(send);
    // Looked at once more right before the dispatch, the time included.
    if (!this.#goesOn(send)) return;
    // The dispatch: from here on nothing calls the message back.
    clearTimeout(send.deadline);
    this.#pending.delete(agentId);
    this.#sent.set(agentId, send);
    this.#show(send, { kind: "sending", files: files.length });
    const instruction = { agent_id: agentId, text: send.text, attachment_ids: send.ids };
    this.#settle(send, await channel.request("instruction", instruction));
  }

  /**
   * Looks at the state after each change of it. A change that ends a send ends it, also
   * if the former state comes back.
   */
  observe(): void {
    const all = [...this.#pending.values(), ...this.#sent.values()];
    for (const send of all) this.#match(send);
    for (const send of [...this.#pending.values()]) this.#watch(send);
  }

  /** Puts what fits of a note back into the input. It sends nothing. */
  putBack(key: number): void {
    const note = this.notes.get(key);
    if (note === undefined || this.#pending.has(note.agentId)) return;
    const { agentId } = note;
    const tray = [...(this.trays.get(agentId) ?? [])];
    const rest: Picked[] = [];
    for (const picked of note.files) {
      if (tray.length < MAX_FILES && this.allowed(agentId, [picked])) tray.push(picked);
      else rest.push(picked);
    }
    this.#put(agentId, tray);
    let { text } = note;
    if (text !== "" && !this.#drafts.has(agentId)) {
      this.#drafts.set(agentId, text);
      text = "";
    }
    if (rest.length === 0 && text === "") this.notes.delete(key);
    else this.notes.set(key, { ...note, files: rest, text });
  }

  close(key: number): void {
    this.notes.delete(key);
  }

  /** The agent was deleted. A send that is not dispatched stops, without a word. */
  forget(agentId: string): void {
    clearTimeout(this.#pending.get(agentId)?.deadline);
    for (const held of [this.#pending, this.#sent, this.trays]) held.delete(agentId);
    for (const [key, note] of this.notes) {
      if (note.agentId === agentId) this.notes.delete(key);
    }
  }

  /** The role was taken back: like the other notes of that role, these end. */
  revoke(): void {
    for (const send of this.#sent.values()) send.muted = true;
    this.notes.clear();
  }

  end(): void {
    for (const send of this.#pending.values()) clearTimeout(send.deadline);
    for (const held of [this.#pending, this.#sent, this.trays, this.notes]) held.clear();
  }

  #put(agentId: string, tray: readonly Picked[]): void {
    if (tray.length === 0) this.trays.delete(agentId);
    else this.trays.set(agentId, tray);
  }

  #show(send: Send, state: SendState): void {
    send.shown = state;
    this.#sends.set(send.agentId, state);
  }

  /** Ends a send before its dispatch: the instruction is not sent. */
  #abandon(send: Send, why: Why): void {
    clearTimeout(send.deadline);
    this.#pending.delete(send.agentId);
    this.#show(send, { kind: "not_sent", why });
  }

  async #upload(send: Send): Promise<void> {
    const total = send.files.reduce((sum, { file }) => sum + file.size, 0);
    let sent = 0;
    for (const [index, { file, type }] of send.files.entries()) {
      const id = send.ids[index]!;
      const progress = () =>
        this.#show(send, {
          kind: "uploading",
          file: index + 1,
          of: send.files.length,
          sent,
          total,
        });
      progress();
      const chunks = Math.ceil(file.size / PIECE_BYTES);
      const named = { agent_id: send.agentId, upload_id: id };
      const opening = { ...named, filename: file.name, mime: type, size: file.size, chunks };
      if (!this.#answered(send, await send.channel.request("attach_open", opening))) return;
      for (let piece = 0; piece < chunks; piece += 1) {
        const from = piece * PIECE_BYTES;
        const bytes = await read(file, from, Math.min(from + PIECE_BYTES, file.size));
        if (!this.#goesOn(send)) return;
        if (bytes === null) return this.#abandon(send, here("unreadable", file.name));
        if (!(await this.#hand(send, pieceData(id, piece, bytes)))) return;
        sent += bytes.length;
        progress();
      }
      if (!this.#answered(send, await send.channel.request("attach_close", named))) return;
    }
  }

  /** Hands one piece to the socket once there is room for it. */
  async #hand(send: Send, data: Uint8Array): Promise<boolean> {
    for (;;) {
      const offered = send.channel.offer("attach_chunk", data, QUEUE_LIMIT_BYTES);
      if (offered === "sent") return true;
      if (offered === "gone") {
        this.#abandon(send, here("connection"));
        return false;
      }
      await new Promise((resolve) => setTimeout(resolve, ROOM_MS));
      if (!this.#goesOn(send)) return false;
    }
  }

  /**
   * Whether the send is still pending, after looking at the state and the time again.
   * Asked at each point where the upload goes on after waiting.
   */
  #goesOn(send: Send): boolean {
    if (this.#pending.get(send.agentId) === send) this.#watch(send);
    return this.#pending.get(send.agentId) === send;
  }

  /** Whether the upload goes on after this answer to one of its requests. */
  #answered(send: Send, outcome: Outcome): boolean {
    if (!this.#goesOn(send)) return false;
    if (outcome.kind === "done") return true;
    const why: Why =
      outcome.kind === "refused"
        ? { from: "server", code: outcome.reason, name: null }
        : here("no_answer");
    this.#abandon(send, why);
    return false;
  }

  #watch(send: Send): void {
    const { lobby } = this.#link();
    const agent = lobby?.agents.get(send.agentId);
    const reset = lobby?.resetRuns.get(send.agentId)?.some(({ id }) => !send.resets.has(id));
    let code: string | null = null;
    if (!send.channel.current()) code = "connection";
    else if (agent === undefined || agent.state === "disconnected") code = "disconnected";
    else if (reset === true) code = "reset";
    else if ((lobby?.sessions.get(send.agentId) ?? null) !== send.sessionId) code = "session";
    else if (!this.allowed(send.agentId, send.files)) code = "kind";
    // By the clock too: a page that slept runs the timer late.
    else if (Date.now() >= send.until) code = "slow";
    if (code !== null) this.#abandon(send, here(code));
  }

  /** Takes the latest envelope of the agent if it refuses this send. */
  #match(send: Send): void {
    const latest = this.#link().lobby?.agents.get(send.agentId);
    const why = latest === undefined ? null : refusalOf(latest, send);
    if (why === null) return;
    if (this.#pending.get(send.agentId) === send) return this.#abandon(send, why);
    // The reason of a file says more than that of the whole message.
    if (send.why !== null && (send.why.name !== null || why.name === null)) return;
    send.why = why;
    this.#tell(send, { kind: "not_taken", why });
    this.#keep(send, why);
  }

  /** Shows the state, unless the line under the input is about a later message. */
  #tell(send: Send, state: SendState): void {
    const now = this.#sends.get(send.agentId);
    if (now !== undefined && now !== send.shown) return;
    this.#show(send, state);
  }

  /** Keeps what was cleared from the input, until the person closes the note. */
  #keep(send: Send, why: Why): void {
    const { agentId, cleared } = send;
    if (cleared === null || send.muted) return;
    if (send.note !== null) {
      const note = this.notes.get(send.note);
      if (note !== undefined) this.notes.set(send.note, { ...note, why });
      return;
    }
    // The person may have taken all of it out before the server answered.
    if (cleared.files.length === 0 && cleared.text === "") return;
    send.note = this.#keys += 1;
    this.notes.set(send.note, { agentId, why, ...cleared });
  }

  #settle(send: Send, outcome: Outcome): void {
    const { agentId } = send;
    // Nothing of a send that has ended. A refusal that belongs to it counts more.
    if (this.#sent.get(agentId) !== send || send.why !== null) return;
    const files = send.files.length;
    if (outcome.kind === "done") {
      const dispatched = new Set(send.files.map(({ key }) => key));
      const tray = this.trays.get(agentId) ?? [];
      this.#put(
        agentId,
        tray.filter(({ key }) => !dispatched.has(key)),
      );
      // What was not sent stays, so blanks alone do. Any edit since "Send" counts.
      const same = send.text !== "" && (this.#drafts.get(agentId) ?? "") === send.draft;
      if (same) this.#drafts.delete(agentId);
      const removed = tray.filter(({ key }) => dispatched.has(key));
      send.cleared = { files: removed, text: same ? send.draft : "" };
      this.#show(send, { kind: "passed_on", files });
    } else if (outcome.kind === "refused") {
      this.#sent.delete(agentId);
      this.#show(send, { kind: "refused", reason: outcome.reason, files });
    } else this.#show(send, { kind: "unconfirmed", files });
  }
}

/** Null if the envelope does not refuse exactly this send or one of its files. */
function refusalOf({ type, payload }: Envelope, { ids, files }: Send): Why | null {
  const code = typeof payload.reason === "string" ? payload.reason : "unknown_error";
  if (type === "attach_rejected") {
    const at = ids.indexOf(payload.upload_id as string);
    return at < 0 ? null : { from: "agent", code, name: files[at]!.file.name };
  }
  if (type !== "instruction_rejected") return null;
  const named = payload.attachment_ids;
  const exact =
    Array.isArray(named) && named.length === ids.length && ids.every((id) => named.includes(id));
  return exact ? { from: "agent", code, name: null } : null;
}

/** Null if the file cannot be read any more, for example because it changed. */
async function read(file: Blob, from: number, to: number): Promise<Uint8Array | null> {
  try {
    const bytes = new Uint8Array(await file.slice(from, to).arrayBuffer());
    return bytes.length === to - from ? bytes : null;
  } catch {
    return null;
  }
}
