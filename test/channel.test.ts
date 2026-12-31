import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { channelTransport, HEARTBEAT_MS } from "../src/protocol/channel";
import type { Transport } from "../src/protocol/connection";

class FakeSocket {
  static readonly OPEN = 1;
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: unknown[][] = [];
  onopen = () => {};
  onclose = () => {};
  onerror = () => {};
  onmessage = (_: { data: unknown }) => {};
  constructor(readonly url: string) {
    FakeSocket.all.push(this);
  }
  send(data: string): void {
    this.sent.push(JSON.parse(data) as unknown[]);
  }
  close(): void {
    this.readyState = 3;
    this.onclose();
  }
  open(): void {
    this.readyState = 1;
    this.onopen();
  }
  receive(...frame: unknown[]): void {
    this.onmessage({ data: JSON.stringify(frame) });
  }
}

const TOPIC = "agents:lobby";
const handlers = { joined: vi.fn(), event: vi.fn(), ended: vi.fn() };
let transport: Transport;
let socket: FakeSocket;

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", FakeSocket);
  FakeSocket.all = [];
  for (const handler of Object.values(handlers)) handler.mockReset();
  transport = channelTransport("wss://kaoiro.test/client", "1.2.3")("a+b/c", handlers);
  socket = FakeSocket.all[0]!;
  socket.open();
});
afterEach(() => {
  transport.close();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it("joins once with the ticket in the address and names the client", () => {
  expect(socket.url).toBe("wss://kaoiro.test/client/websocket?ticket=a%2Bb%2Fc&vsn=2.0.0");
  expect(socket.sent).toEqual([
    [
      "1",
      "1",
      TOPIC,
      "phx_join",
      {
        client_declaration: {
          name: "kaoiro-client.web",
          version: "1.2.3",
          features: ["panels.v1", "panels.v2"],
        },
      },
    ],
  ]);
  socket.receive("1", "1", TOPIC, "phx_reply", { status: "ok", response: { matters: "v1" } });
  expect(handlers.joined).toHaveBeenCalledExactlyOnceWith({ matters: "v1" });
});

it("passes the events of its channel on and leaves out everything else", () => {
  socket.receive("1", null, TOPIC, "snapshot", { agents: {} });
  socket.receive(null, null, TOPIC, "envelope", { a: 1 });
  socket.receive("9", null, TOPIC, "envelope", { old: 1 });
  socket.receive(null, null, "other", "envelope", { other: 1 });
  socket.receive("1", null, TOPIC, "envelope");
  socket.onmessage({ data: "{" });
  socket.onmessage({ data: new ArrayBuffer(1) });
  expect(handlers.event.mock.calls).toEqual([
    ["snapshot", { agents: {} }],
    ["envelope", { a: 1 }],
  ]);
});

it("matches each reply with its request", async () => {
  const first = transport.push("a", { n: 1 }, 1_000);
  const second = transport.push("b", { n: 2 }, 1_000);
  const [, one, two] = socket.sent as [unknown, unknown[], unknown[]];
  expect(one.slice(2)).toEqual([TOPIC, "a", { n: 1 }]);
  expect(one[1]).not.toBe(two[1]);
  socket.receive("1", two[1], TOPIC, "phx_reply", { status: "error", response: { reason: "x" } });
  socket.receive("1", one[1], TOPIC, "phx_reply", { status: "ok", response: {} });
  expect(await first).toEqual({ kind: "ok", reply: {} });
  expect(await second).toEqual({ kind: "error", reply: { reason: "x" } });
});

it("takes only a complete reply of its own channel", async () => {
  const wanted = transport.push("a", {}, 1_000);
  const ref = socket.sent.at(-1)![1];
  const ok = { status: "ok", response: { wrong: true } };
  for (const id of ["1", ref]) {
    socket.receive("1", id, "other", "phx_reply", ok);
    socket.receive("9", id, TOPIC, "phx_reply", ok);
    socket.receive(null, id, TOPIC, "phx_reply", ok);
    socket.receive("1", id, TOPIC, "phx_reply", { response: {} });
    socket.receive("1", id, TOPIC, "phx_reply", { status: "maybe", response: {} });
    socket.receive(null, id, "phoenix", "phx_reply", ok);
    socket.receive("1", id, TOPIC, "phx_reply", { status: "ok" });
    socket.receive("1", id, TOPIC, "phx_reply", { status: "ok", response: "x" });
  }
  expect(handlers.joined).not.toHaveBeenCalled();
  expect(handlers.ended).not.toHaveBeenCalled();
  socket.receive("1", ref, TOPIC, "phx_reply", { status: "ok", response: { right: true } });
  expect(await wanted).toEqual({ kind: "ok", reply: { right: true } });
});

it("settles open requests and leaves no timer when it ends", async () => {
  const open = [transport.push("a", {}, 60_000), transport.push("b", {}, 60_000)];
  socket.close();
  expect(await Promise.all(open)).toEqual([{ kind: "timeout" }, { kind: "timeout" }]);
  expect(vi.getTimerCount()).toBe(0);
});

it("gives up on a reply after its time, and sends nothing on a closed socket", async () => {
  const late = transport.push("a", {}, 1_000);
  await vi.advanceTimersByTimeAsync(1_000);
  expect(await late).toEqual({ kind: "timeout" });
  const { length } = socket.sent;
  socket.readyState = 2;
  expect(await transport.push("b", {}, 1_000)).toEqual({ kind: "timeout" });
  expect(socket.sent).toHaveLength(length);
});

it("ends when a heartbeat stays without an answer", async () => {
  await vi.advanceTimersByTimeAsync(HEARTBEAT_MS);
  const beat = socket.sent.at(-1)!;
  expect(beat.slice(2)).toEqual(["phoenix", "heartbeat", {}]);
  socket.receive(null, beat[1], "phoenix", "phx_reply", { status: "ok", response: {} });
  await vi.advanceTimersByTimeAsync(HEARTBEAT_MS);
  expect(handlers.ended).not.toHaveBeenCalled();
  const [, ref] = socket.sent.at(-1)!;
  socket.receive("1", ref, TOPIC, "phx_reply", { status: "ok", response: {} });
  socket.receive(null, ref, "phoenix", "phx_reply", { status: "error", response: {} });
  socket.receive("1", ref, "phoenix", "phx_reply", { status: "ok", response: {} });
  socket.receive(null, ref, "phoenix", "phx_reply", { status: "ok" });
  await vi.advanceTimersByTimeAsync(HEARTBEAT_MS);
  expect(handlers.ended).toHaveBeenCalledOnce();
  expect(socket.readyState).toBe(3);
});

it.each([
  [
    "a refused join",
    () => socket.receive("1", "1", TOPIC, "phx_reply", { status: "error", response: {} }),
  ],
  ["a crash of the channel", () => socket.receive("1", "1", TOPIC, "phx_error", {})],
  ["the end of the channel", () => socket.receive("1", "1", TOPIC, "phx_close", {})],
  ["a transport error", () => socket.onerror()],
  ["the end of the transport", () => socket.close()],
])("ends once after %s and opens nothing again", async (_, happen) => {
  happen();
  socket.onclose();
  socket.receive("1", null, TOPIC, "envelope", {});
  window.dispatchEvent(new Event("pagehide"));
  window.dispatchEvent(new Event("pageshow"));
  await vi.advanceTimersByTimeAsync(10 * HEARTBEAT_MS);
  expect(handlers.ended).toHaveBeenCalledOnce();
  expect(handlers.event).not.toHaveBeenCalled();
  expect(FakeSocket.all).toHaveLength(1);
});

it("says nothing when it is closed from this side", () => {
  transport.close();
  expect(socket.readyState).toBe(3);
  expect(handlers.ended).not.toHaveBeenCalled();
});

it("does not need the storage of the browser", () => {
  vi.spyOn(window, "sessionStorage", "get").mockImplementation(() => {
    throw new DOMException("no", "SecurityError");
  });
  expect(() => channelTransport("wss://x.test/client", "1")("t", handlers).close()).not.toThrow();
});
