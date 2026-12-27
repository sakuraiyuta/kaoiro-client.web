import { vi } from "vitest";
import type { App } from "../src/app.svelte";
import { Changes } from "../src/changes.svelte";
import { Leads } from "../src/leads.svelte";
import type { PersonaImages } from "../src/personas.svelte";
import type { ConnectionView, Outcome } from "../src/protocol/connection";
import { applyEvent, emptyLobby } from "../src/protocol/lobby";
import type { Json, LobbyState } from "../src/protocol/types";
import { parsePlace } from "../src/ui/router.svelte";
import { Workspace } from "../src/workspace.svelte";

export type Events = readonly (readonly [string, unknown])[];

export const state = (events: Events, from: LobbyState = emptyLobby()) =>
  events.reduce((lobby, [name, body]) => applyEvent(lobby, name, body), from);

/** A stand-in for App whose connection can change while a page is open. */
export class FakeApp {
  link = $state.raw<ConnectionView>({
    phase: "live",
    lobby: null,
    staleSince: null,
    capabilities: {},
  });
  generation = $state(1);
  operator = true;
  readonly session = {
    kind: "logged_in",
    id: "1",
    user: "x:y",
    role: "",
    expiresAt: Infinity,
    kept: false,
  };
  router = $state.raw<{ place: ReturnType<typeof parsePlace>; go: () => void }>(null!);
  readonly leads = new Leads(localStorage);
  readonly request = vi.fn<(event: string, payload: Json) => Promise<Outcome>>(async () => ({
    kind: "done",
    reply: {},
  }));
  readonly reconnect = vi.fn();
  readonly changes = new Changes(
    (event, payload) => this.request(event, payload),
    () => this.reconnect(),
  );
  readonly workspace: Workspace;

  constructor(hash: string, events: Events, capabilities: Json) {
    this.router = { place: parsePlace(hash), go: vi.fn() };
    const images = { url: () => null, load: () => {}, release: () => {} } as unknown;
    this.workspace = new Workspace(images as PersonaImages, this.request);
    this.link = { phase: "live", lobby: state(events), staleSince: null, capabilities };
  }

  /** The server pushes more events. */
  push(...events: Events): void {
    this.link = { ...this.link, lobby: state(events, this.link.lobby!) };
  }

  /** A new connection: the state starts empty, as far as these events. */
  reconnected(events: Events): void {
    this.link = { ...this.link, lobby: state(events) };
    this.generation += 1;
  }

  get app(): App {
    return this as unknown as App;
  }
}
