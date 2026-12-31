import type { OpenTransport, PushReply } from "./connection";
import { isRecord } from "./parse";
import type { Json } from "./types";

const TOPIC = "agents:lobby";
const JOIN_REF = "1";
export const HEARTBEAT_MS = 30_000;

/**
 * One WebSocket with one channel, in version 2 of the Phoenix Channels protocol:
 * frames are `[join_ref, ref, topic, event, payload]`. It ends once and is never
 * opened again. The Phoenix client is not used, because its sockets reconnect by
 * themselves with the old ticket when a page is restored.
 */
export function channelTransport(url: string, version: string): OpenTransport {
  return (ticket, handlers) => {
    const query = new URLSearchParams({ ticket, vsn: "2.0.0" });
    const socket = new WebSocket(`${url}/websocket?${query}`);
    const replies = new Map<string, (reply: PushReply) => void>();
    let lastRef = 1;
    let heartbeat: string | null = null;
    let over = false;

    const send = (joinRef: string | null, topic: string, event: string, payload: Json): string => {
      const ref = String((lastRef += 1));
      socket.send(JSON.stringify([joinRef, ref, topic, event, payload]));
      return ref;
    };
    const finish = (): boolean => {
      if (over) return false;
      over = true;
      clearInterval(timer);
      socket.close();
      for (const settle of [...replies.values()]) settle({ kind: "timeout" });
      return true;
    };
    const end = () => {
      if (finish()) handlers.ended();
    };
    const timer = setInterval(() => {
      if (socket.readyState !== WebSocket.OPEN) return;
      // The last one was not answered: the other side is gone.
      if (heartbeat !== null) end();
      else heartbeat = send(null, "phoenix", "heartbeat", {});
    }, HEARTBEAT_MS);

    socket.onopen = () => {
      const features = ["panels.v1", "panels.v2"];
      const declaration = { name: "kaoiro-client.web", version, features };
      const join = [JOIN_REF, JOIN_REF, TOPIC, "phx_join", { client_declaration: declaration }];
      socket.send(JSON.stringify(join));
    };
    socket.onclose = end;
    socket.onerror = end;
    socket.onmessage = ({ data }) => {
      if (over) return;
      const frame = parseFrame(data);
      if (frame === null) return;
      const [joinRef, ref, topic, event, payload] = frame;
      if (event === "phx_reply") {
        const { status, response } = payload as { status?: unknown; response?: unknown };
        if ((status !== "ok" && status !== "error") || !isRecord(response)) return;
        if (topic === "phoenix") {
          if (joinRef === null && ref === heartbeat && status === "ok") heartbeat = null;
        } else if (topic !== TOPIC || joinRef !== JOIN_REF || ref === null) {
          return;
        } else if (ref !== JOIN_REF) {
          replies.get(ref)?.({ kind: status, reply: response });
        } else if (status === "ok") {
          handlers.joined(response);
        } else {
          end();
        }
      } else if (topic === TOPIC && (joinRef === null || joinRef === JOIN_REF)) {
        if (event === "phx_error" || event === "phx_close") end();
        else handlers.event(event, payload);
      }
    };

    return {
      offer: (event, data, limit) => {
        if (socket.readyState !== WebSocket.OPEN) return "gone";
        const frame = pushFrame(JOIN_REF, String(lastRef + 1), TOPIC, event, data);
        if (socket.bufferedAmount + frame.byteLength > limit) return "full";
        lastRef += 1;
        socket.send(frame);
        return "sent";
      },
      push: (event, payload, timeoutMs) =>
        new Promise((resolve) => {
          if (socket.readyState !== WebSocket.OPEN) return resolve({ kind: "timeout" });
          const ref = send(JOIN_REF, TOPIC, event, payload);
          const settle = (reply: PushReply) => {
            clearTimeout(timeout);
            replies.delete(ref);
            resolve(reply);
          };
          const timeout = setTimeout(() => settle({ kind: "timeout" }), timeoutMs);
          replies.set(ref, settle);
        }),
      close: () => void finish(),
    };
  };
}

/** A push with binary data: kind 0, four lengths, the four names, then the data. */
export function pushFrame(
  joinRef: string,
  ref: string,
  topic: string,
  event: string,
  data: Uint8Array,
): Uint8Array<ArrayBuffer> {
  const names = [joinRef, ref, topic, event].map((name) => new TextEncoder().encode(name));
  const head = [0, ...names.map((name) => name.length)];
  const parts = [...names, data];
  const frame = new Uint8Array(parts.reduce((size, part) => size + part.length, head.length));
  frame.set(head);
  let at = head.length;
  for (const part of parts) {
    frame.set(part, at);
    at += part.length;
  }
  return frame;
}

type Frame = [string | null, string | null, string, string, unknown];

function parseFrame(data: unknown): Frame | null {
  if (typeof data !== "string") return null;
  try {
    const frame: unknown = JSON.parse(data);
    if (!Array.isArray(frame) || frame.length !== 5) return null;
    if (typeof frame[2] !== "string" || typeof frame[3] !== "string") return null;
    return typeof frame[4] === "object" && frame[4] !== null ? (frame as Frame) : null;
  } catch {
    return null;
  }
}
