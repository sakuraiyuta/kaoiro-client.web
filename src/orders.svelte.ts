import { isRecord } from "./protocol/parse";

const KEY = "kaoiro-client-ng.orders";

export const DESK_ORDERS = ["waiting", "name", "answer"] as const;
export const AGENT_ORDERS = ["name", "answer"] as const;
export type DeskOrder = (typeof DESK_ORDERS)[number];
export type AgentOrder = (typeof AGENT_ORDERS)[number];

/** In which order this browser lists desks and agents. */
export class Orders {
  #storage: Storage | null;
  desks = $state<DeskOrder>("waiting");
  agents = $state<AgentOrder>("name");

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
    const { desks, agents } = isRecord(value) ? value : {};
    this.desks = DESK_ORDERS.find((order) => order === desks) ?? "waiting";
    this.agents = AGENT_ORDERS.find((order) => order === agents) ?? "name";
  }

  choose(choice: { desks: DeskOrder } | { agents: AgentOrder }): void {
    Object.assign(this, choice);
    try {
      this.#storage?.setItem(KEY, JSON.stringify({ desks: this.desks, agents: this.agents }));
    } catch {
      // The choice lasts for this page.
    }
  }
}
