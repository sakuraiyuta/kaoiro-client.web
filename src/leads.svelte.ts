import { isRecord } from "./protocol/parse";

const KEY = "kaoiro-client-ng.leads";

/** Who leads which room. The server has no such role, so this browser remembers it. */
export class Leads {
  #storage: Storage | null;
  #byRoom = $state.raw<ReadonlyMap<string, string>>(new Map());

  constructor(storage: Storage | null) {
    this.#storage = storage;
    this.read();
  }

  /** Reads the choices again, for example after another tab changed them. */
  read(): void {
    let value: unknown = null;
    try {
      value = JSON.parse(this.#storage?.getItem(KEY) ?? "null");
    } catch {
      // Unreadable means that nothing was chosen.
    }
    const rows = isRecord(value) ? Object.entries(value) : [];
    this.#byRoom = new Map(
      rows.filter((row): row is [string, string] => typeof row[1] === "string"),
    );
  }

  of(roomId: string): string | null {
    return this.#byRoom.get(roomId) ?? null;
  }

  choose(roomId: string, agentId: string | null): void {
    const next = new Map(this.#byRoom);
    if (agentId === null) next.delete(roomId);
    else next.set(roomId, agentId);
    this.#byRoom = next;
    try {
      this.#storage?.setItem(KEY, JSON.stringify(Object.fromEntries(next)));
    } catch {
      // The choice lasts for this page.
    }
  }
}
