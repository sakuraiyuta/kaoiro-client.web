import { vi } from "vitest";
import type { App } from "../src/app.svelte";
import { Changes } from "../src/changes.svelte";
import { Launches } from "../src/launches.svelte";
import { Notifier } from "../src/notifier.svelte";
import { LaterQuestions } from "../src/questions.svelte";
import { Orders } from "../src/orders.svelte";
import { OwnCss } from "../src/own-css.svelte";
import type { PersonaImages } from "../src/personas.svelte";
import type { ConnectionView, Outcome } from "../src/protocol/connection";
import { applyEvent, emptyLobby } from "../src/protocol/lobby";
import type { Json, LobbyState } from "../src/protocol/types";
import { PageState } from "../src/ui/page.svelte";
import { parsePlace, placeLink, type Place } from "../src/ui/router.svelte";
import { Workspace } from "../src/workspace.svelte";

export type Events = readonly (readonly [string, unknown])[];

export const state = (events: Events, from: LobbyState = emptyLobby()) =>
  events.reduce((lobby, [name, body]) => applyEvent(lobby, name, body), from);

const answering = () =>
  vi.fn<(event: string, payload: Json) => Promise<Outcome>>(async () => ({
    kind: "done",
    reply: {},
  }));

function routerAt(hash: string) {
  const place = parsePlace(hash);
  const link = (change: Partial<Place>) => placeLink({ ...place, ...change });
  const open = () => new PageState();
  return {
    place,
    link,
    open,
    page: new PageState(),
    talk: new PageState(),
    drawn: vi.fn(),
    replace: vi.fn(),
    closeAgent: vi.fn(),
  };
}

/** A stand-in for App whose connection can change while a page is open. */
export class FakeApp {
  #link = $state.raw<ConnectionView>({
    phase: "live",
    lobby: null,
    staleSince: null,
    capabilities: {},
  });
  generation = $state(1);
  operator = $state(true);
  readonly session = {
    kind: "logged_in",
    id: "1",
    user: "x:y",
    role: "",
    expiresAt: Infinity,
    kept: false,
  };
  router = $state(routerAt(""));
  readonly orders = new Orders(localStorage);
  readonly notifier = new Notifier(localStorage);
  readonly ownCss = new OwnCss(localStorage);
  readonly request;
  readonly readPersona = vi.fn<App["readPersona"]>(async () => new Response(null, { status: 404 }));
  /** Stands for the new connection after a change whose outcome is not known. */
  readonly reconnect = vi.fn();
  changes = $state.raw(this.#newChanges());
  launches = $state.raw(this.#newLaunches());
  questions = $state.raw(this.#newQuestions());
  readonly workspace: Workspace;

  constructor(hash: string, events: Events, capabilities: Json, request = answering()) {
    this.request = request;
    this.router = routerAt(hash);
    const images = { url: () => null, load: () => {}, release: () => {} } as unknown;
    this.workspace = new Workspace(
      images as PersonaImages,
      request,
      () => this.link,
      this.change,
      () => ({
        // A connection that is not live is not the one an upload began on.
        current: () => this.link.phase === "live",
        request: this.request,
        offer: () => "sent",
      }),
    );
    this.link = { phase: "live", lobby: state(events), staleSince: null, capabilities };
  }

  /** Bound to the connection that is live now, as `Connection.channel`. */
  channel() {
    if (this.link.phase !== "live") return null;
    const generation = this.generation;
    const current = () => this.generation === generation;
    return {
      current,
      request: (event: string, payload: Json): Promise<Outcome> =>
        current()
          ? this.request(event, payload)
          : Promise.resolve({ kind: "refused", reason: "not_connected" }),
      offer: () => "sent" as const,
    };
  }

  get link(): ConnectionView {
    return this.#link;
  }

  set link(view: ConnectionView) {
    this.#link = view;
    this.changes?.observe();
    this.questions?.observe();
    this.workspace?.observe();
    this.launches?.observe();
  }

  readonly change = async (event: string, payload: Json): Promise<Outcome> => {
    const outcome = await this.request(event, payload);
    if (outcome.kind === "unconfirmed") this.reconnect();
    return outcome;
  };

  /** The server pushes more events. */
  push(...events: Events): void {
    this.link = { ...this.link, lobby: state(events, this.link.lobby!) };
  }

  /** Publish a new room list, keeping all other desks and memberships. */
  lead(id: string | null, desk = "r1"): void {
    const current = this.link.lobby?.rooms;
    if (!current) return;
    const rooms = current.rooms.map((r) => ({
      id: r.id,
      name: r.name,
      representative_agent_id: r.id === desk ? id : r.lead,
    }));
    this.push([
      "rooms_snapshot",
      {
        rooms,
        memberships: Object.fromEntries(current.memberships),
        snapshot_incomplete: current.incomplete,
      },
    ]);
  }

  /** A new connection: the state starts empty, as far as these events. */
  reconnected(events: Events): void {
    const lobby = state(events);
    this.link = { ...this.link, phase: "connecting" };
    this.link = { ...this.link, phase: "live", lobby };
    this.generation += 1;
  }

  /** Another person logs in; the notes of the last login end. */
  nextLogin(): void {
    this.changes.end();
    this.changes = this.#newChanges();
    this.launches.end();
    this.launches = this.#newLaunches();
    this.questions.end();
    this.questions = this.#newQuestions();
  }

  #newQuestions(): LaterQuestions {
    return new LaterQuestions({
      link: () => this.link,
      channel: () => this.channel(),
      reconnect: () => this.reconnect(),
      revoke: () => {},
    });
  }

  #newLaunches(): Launches {
    return new Launches(
      (event, payload) => this.change(event, payload),
      () => this.link,
    );
  }

  #newChanges(): Changes {
    return new Changes(
      (event, payload) => this.change(event, payload),
      () => this.link,
    );
  }

  get app(): App {
    return this as unknown as App;
  }
}
