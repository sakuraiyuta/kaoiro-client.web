import { Socket } from "phoenix";
import type { OpenTransport, PushReply } from "./connection";

/** Phoenix would reconnect and rejoin by itself; the connection owns both. */
const NEVER = () => 2 ** 31 - 1;
const JOIN_TIMEOUT_MS = 15_000;

export function phoenixTransport(url: string, version: string): OpenTransport {
  return (ticket, events, handlers) => {
    const socket = new Socket(url, {
      params: { ticket },
      reconnectAfterMs: NEVER,
      rejoinAfterMs: NEVER,
    });
    const channel = socket.channel("agents:lobby", {
      client_declaration: { name: "kaoiro-client-ng", version, features: [] },
    });
    let over = false;
    const end = () => {
      if (over) return;
      over = true;
      handlers.ended();
    };
    for (const event of events) {
      channel.on(event, (payload: unknown) => handlers.event(event, payload));
    }
    socket.onClose(end);
    socket.onError(end);
    channel.onClose(end);
    channel.onError(end);
    socket.connect();
    channel
      .join(JOIN_TIMEOUT_MS)
      .receive("ok", (reply: unknown) => handlers.joined(reply))
      .receive("error", end)
      .receive("timeout", end);
    return {
      push: (event, payload, timeoutMs) =>
        new Promise<PushReply>((resolve) => {
          channel
            .push(event, payload, timeoutMs)
            .receive("ok", (reply: unknown) => resolve({ kind: "ok", reply }))
            .receive("error", (reply: unknown) => resolve({ kind: "error", reply }))
            .receive("timeout", () => resolve({ kind: "timeout" }));
        }),
      close: () => {
        over = true;
        socket.disconnect();
      },
    };
  };
}
