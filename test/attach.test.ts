/** The rule for what may be attached and the form on the wire. docs/specs/attachments.md. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  accept,
  kindOf,
  namedTakes,
  pieceData,
  QUEUE_LIMIT_BYTES,
  takesOf,
  typeOf,
} from "../src/protocol/attach";
import { channelTransport, pushFrame } from "../src/protocol/channel";
import type { Transport } from "../src/protocol/connection";
import { emptyLobby } from "../src/protocol/lobby";
import { parseEnvelope } from "../src/protocol/parse";
import type { Json, LobbyState } from "../src/protocol/types";
import { wire } from "./envelope";
import { state } from "./fake-app.svelte";

const caps = (more: Json) => ({ ext: { session_capabilities: more } });
const named = (more: Json) => namedTakes(parseEnvelope(wire("a", caps(more)))!);
const all = caps({ supports_attachments: true });
type Step = readonly [string, unknown];
const envelope = (more: Json): Step => ["envelope", wire("a", more)];
const report = (more: Json = {}) => envelope({ type: "instruction_rejected", ...more });
const request = (more: Json = {}) => envelope({ type: "permission_request", ...more });
const changed = (more: Json = {}) => envelope(more);
const snapshot = (more: Json): Step => ["snapshot", { agents: { a: wire("a", more) } }];
const taken = (...steps: Step[]) => {
  const lobby = state(steps);
  const takes = takesOf(lobby, "a");
  return takes === null ? null : [...takes].sort();
};

const ALL = ["image", "office", "pdf", "text"];

describe("the kinds of files", () => {
  it.each([
    ["image/png", "image"],
    ["image/heic", null],
    ["text/x-python", "text"],
    ["application/yaml", "text"],
    ["application/pdf", "pdf"],
    ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "office"],
    ["application/zip", null],
    ["", null],
  ])("%s is %s", (type, kind) => expect(kindOf(type)).toBe(kind));

  it.each([
    ["notes.md", "", "text/plain"],
    ["main.ts", "video/mp2t", "text/plain"],
    ["photo.jpg", "image/jpeg", "image/jpeg"],
    ["data.bin", "", ""],
    ["md", "", ""],
  ])("sends %s of type '%s' as '%s'", (name, type, sent) => {
    expect(typeOf({ name, type })).toBe(sent);
  });

  it("asks the chooser only for what is taken, text also by its endings", () => {
    expect(accept(new Set(["image"]))).toBe("image/png,image/jpeg,image/webp,image/gif");
    expect(accept(new Set(["text"]))).toContain(".md");
    expect(accept(new Set(["text"]))).not.toContain("image/");
  });
});

describe("what an agent takes", () => {
  it.each([
    [{ supports_attachments: true }, ALL],
    [{ supports_attachments: true, attachment_types: ["image"] }, ["image"]],
    [{ supports_attachments: true, attachment_types: ["image", "text", "x"] }, ["image", "text"]],
    [{ supports_attachments: true, attachment_types: [] }, []],
    [{ supports_attachments: false }, []],
    [{ supports_attachments: false, attachment_types: ["image"] }, []],
  ])("reads %j", (more, kinds) => expect([...named(more)!].sort()).toEqual(kinds));

  it.each([[{}], [{ attachment_types: ["image"] }], [{ supports_attachments: "yes" }]])(
    "takes %j as not said",
    (more) => expect(named(more)).toBeUndefined(),
  );

  it("counts what the latest report says, also without a session id", () => {
    const fresh = { ...all, session_id: null };
    expect(taken(snapshot(fresh))).toEqual(ALL);
    expect(taken(snapshot(fresh), report({ session_id: null }))).toBeNull();
  });

  it("keeps it through a refusal and a request of the same session", () => {
    expect(taken(snapshot(all), report())).toEqual(ALL);
    expect(taken(snapshot(all), report(), request())).toEqual(ALL);
    expect(taken(changed(all), report())).toEqual(ALL);
  });

  it.each([
    ["a report of the state without it", [snapshot(all), changed(), report()]],
    ["another session", [snapshot(all), report({ session_id: "s2" })]],
    ["a refusal without a session", [snapshot(all), report({ session_id: null })]],
    ["a new connection", [snapshot({ type: "instruction_rejected" })]],
    ["a latest envelope of another kind", [snapshot(all), snapshot({ type: "session_boundary" })]],
  ] satisfies [string, Step[]][])("forgets it after %s", (_, steps) => {
    expect(taken(...steps)).toBeNull();
  });

  const line = (session: string | null) => envelope({ type: "log", session_id: session });
  const cleared = (session: string): Step => [
    "history_cleared",
    { agent_id: "a", session_id: session },
  ];
  const reset = (to: string | null): Step => [
    "session_reset_completed",
    { agent_id: "a", request_id: "r", mode: "new", to_session_id: to },
  ];

  it.each([
    [
      "a refusal of another session and then one of the first",
      [snapshot(all), report({ session_id: "s2" }), report()],
    ],
    ["a line of another session while the report is the old one", [snapshot(all), line("s2")]],
    [
      "a line of another session, then a refusal of the first",
      [snapshot(all), line("s2"), report()],
    ],
    ["the history cleared for another session", [snapshot(all), cleared("s2")]],
    ["a reset that gave no session id yet", [snapshot(all), reset(null), report()]],
    ["a reset into another session", [snapshot(all), reset("s2")]],
  ] satisfies [string, Step[]][])("does not bring back an earlier one after %s", (_, steps) => {
    expect(taken(...steps)).toBeNull();
  });

  const replay: Step = ["history_reset", { agent_id: "a", replay_id: "p" }];
  const gone = changed({ state: "disconnected" });

  it.each([
    [
      "a line of another session and then one of the first",
      [snapshot(all), line("s2"), line("s1")],
    ],
    ["the history cleared back and forth", [snapshot(all), cleared("s2"), cleared("s1")]],
    ["another session and a request of the first", [snapshot(all), line("s2"), request()]],
    [
      "a reset of an agent that had no session id",
      [snapshot({ ...all, session_id: null }), reset(null)],
    ],
    [
      "a line after a replay that the agent left unfinished",
      [snapshot(all), replay, gone, changed(all), line("s2")],
    ],
    [
      "a line after a reset that ended an unfinished replay",
      [snapshot(all), replay, reset(null), changed(all), line("s2")],
    ],
  ] satisfies [string, Step[]][])("stays ended after %s", (_, steps) => {
    expect(taken(...steps)).toBeNull();
  });

  const deleted: Step = ["agent_deleted", { agent_id: "a" }];

  it.each([
    ["a report of its state", [deleted, changed(all)]],
    ["a line", [deleted, line("s1")]],
    ["a replay", [deleted, replay]],
    ["a replay and a reset", [deleted, replay, reset("s2"), changed(all)]],
  ] satisfies [string, Step[]][])("brings nothing back of a deleted agent by %s", (_, steps) => {
    const lobby = state([snapshot(all), ...steps]);
    expect([lobby.takes.has("a"), lobby.sessions.has("a"), lobby.replays.has("a")]).toEqual([
      false,
      false,
      false,
    ]);
  });

  it.each([
    ["a line of the same session", [snapshot(all), line("s1")]],
    ["a line that names no session", [snapshot(all), line(null)]],
    [
      "the replay of another session",
      [
        snapshot(all),
        ["history_reset", { agent_id: "a", replay_id: "p" }],
        line("s0"),
        ["history_replay_complete", { agent_id: "a", replay_id: "p" }],
      ],
    ],
  ] satisfies [string, Step[]][])("keeps it through %s", (_, steps) => {
    expect(taken(...steps)).toEqual(ALL);
  });

  it("takes what the report of the new session says", () => {
    const next = { ...all, session_id: "s2" };
    expect(taken(snapshot(all), line("s2"), changed(next))).toEqual(ALL);
  });

  it("follows a later report that takes less", () => {
    const fewer = caps({ supports_attachments: true, attachment_types: ["text"] });
    expect(taken(snapshot(all), changed(fewer), report())).toEqual(["text"]);
  });

  it("does not put anything into the ext of a report", () => {
    const lobby: LobbyState = state([snapshot(all), report()], emptyLobby());
    expect(lobby.agents.get("a")!.ext).toEqual({});
  });
});

describe("on the wire", () => {
  const u32 = (bytes: Uint8Array, at: number) =>
    new DataView(bytes.buffer, bytes.byteOffset).getUint32(at);
  const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

  it("puts the length, the id, the index and the bytes into a piece", () => {
    const data = pieceData("id-1", 7, new Uint8Array([9, 8, 7]));
    expect(u32(data, 0)).toBe(4);
    expect(text(data.subarray(4, 8))).toBe("id-1");
    expect(u32(data, 8)).toBe(7);
    expect([...data.subarray(12)]).toEqual([9, 8, 7]);
  });

  it("makes a push frame as the server reads it", () => {
    const frame = pushFrame("1", "12", "agents:lobby", "attach_chunk", new Uint8Array([5, 6]));
    expect([...frame.subarray(0, 5)]).toEqual([0, 1, 2, 12, 12]);
    expect(text(frame.subarray(5, 32))).toBe("112agents:lobbyattach_chunk");
    expect([...frame.subarray(32)]).toEqual([5, 6]);
  });

  describe("handing a frame to the socket", () => {
    let socket: { readyState: number; bufferedAmount: number; sent: unknown[] };
    let transport: Transport;
    beforeEach(() => {
      vi.useFakeTimers();
      vi.stubGlobal(
        "WebSocket",
        class {
          static readonly OPEN = 1;
          readyState = 1;
          bufferedAmount = 0;
          sent: unknown[] = [];
          constructor() {
            socket = this as never;
          }
          send(data: unknown): void {
            this.sent.push(data);
          }
          close(): void {}
        },
      );
      transport = channelTransport("wss://kaoiro.test/client", "1")("t", {
        joined: vi.fn(),
        event: vi.fn(),
        ended: vi.fn(),
      });
    });
    afterEach(() => {
      transport.close();
      vi.unstubAllGlobals();
      vi.useRealTimers();
    });

    const data = new Uint8Array(1000);
    const size = () => pushFrame("1", "2", "agents:lobby", "attach_chunk", data).length;

    it("counts the whole frame against the limit", () => {
      socket.bufferedAmount = QUEUE_LIMIT_BYTES - size();
      expect(transport.offer("attach_chunk", data, QUEUE_LIMIT_BYTES)).toBe("sent");
      socket.bufferedAmount = QUEUE_LIMIT_BYTES - size() + 1;
      expect(transport.offer("attach_chunk", data, QUEUE_LIMIT_BYTES)).toBe("full");
      expect(socket.sent).toHaveLength(1);
    });

    it("sends nothing over a socket that is not open", () => {
      socket.readyState = 3;
      expect(transport.offer("attach_chunk", data, QUEUE_LIMIT_BYTES)).toBe("gone");
      expect(socket.sent).toHaveLength(0);
    });
  });
});
