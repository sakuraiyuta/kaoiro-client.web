import type { Notifier } from "./notifier.svelte";
import type { Push } from "./push.svelte";
import { TurnEnds } from "./turn-ends";
import { Changes } from "./changes.svelte";
import { SOCKET_URL, VERSION } from "./config";
import { Launches } from "./launches.svelte";
import { Orders } from "./orders.svelte";
import { OwnCss } from "./own-css.svelte";
import { PersonaImages } from "./personas.svelte";
import { LaterQuestions } from "./questions.svelte";
import { channelTransport } from "./protocol/channel";
import {
  Connection,
  type Channel,
  type ConnectionView,
  type Outcome,
  type TicketResult,
} from "./protocol/connection";
import type { Envelope, Json } from "./protocol/types";
import { Router } from "./ui/router.svelte";
import { Workspace } from "./workspace.svelte";

const HIDDEN_LIMIT_MS = 60_000;

/** The workspace and connection shared by the two login methods. */
export abstract class WorkspaceApp {
  link = $state.raw<ConnectionView>({
    phase: "stopped",
    lobby: null,
    staleSince: null,
    capabilities: {},
  });

  abstract readonly notifier: Notifier;
  abstract readonly push: Push;
  #turns = new TurnEnds(this);
  readonly router = new Router();
  readonly orders = new Orders(storage("localStorage"));
  readonly ownCss = new OwnCss(storage("localStorage"));
  /** Everything that belongs to one login and ends with it. */
  workspace = $state.raw<Workspace | null>(null);
  changes = $state.raw<Changes | null>(null);
  launches = $state.raw<Launches | null>(null);
  questions = $state.raw<LaterQuestions | null>(null);
  /** Counts the connections that went live; answers count for one only. */
  generation = $state(0);

  protected readonly connection: Connection;
  #hiddenSince: number | null = null;

  protected constructor(open = channelTransport(SOCKET_URL, VERSION)) {
    this.connection = new Connection({
      onDemotion: () => this.demoted(),
      open,
      fetchTicket: (signal) => this.ticket(signal),
      onTicket: (result) => this.ticketAccepted(result),
      onChange: (view, live) => this.#onLink(view, live),
      onUnauthorized: () => this.unauthorized(),
    });
  }

  protected abstract ticket(signal: AbortSignal): Promise<TicketResult>;
  protected abstract read(path: string, init: RequestInit): Promise<Response | null>;
  protected abstract unauthorized(): void;

  protected demoted(): void {}
  protected ticketAccepted(_ticket: Extract<TicketResult, { kind: "ticket" }>): boolean {
    return false;
  }
  protected linkChanged(_becameLive: boolean, _revoked: boolean): void {}

  protected startWorkspaceListeners(signal: AbortSignal): void {
    this.router.start(signal, storage("sessionStorage"));
    window.addEventListener("online", () => this.connection.retryNow(), { signal });
    window.addEventListener("storage", () => this.orders.read(), { signal });
    document.addEventListener("visibilitychange", () => this.#onVisibility(), { signal });
  }

  /** Whether the server lets this person change things. It checks again in any case. */
  get operator(): boolean {
    return this.link.capabilities.action_marker === "v1";
  }

  readPersona(id: string, signal: AbortSignal): Promise<Response | null | "missing"> {
    if (!this.operator) return Promise.resolve(null);
    if (!/^[A-Za-z0-9._-]{1,256}$/.test(id) || id === "." || id === "..") {
      return Promise.resolve("missing");
    }
    return this.read(`/api/personas/${id}`, {
      cache: "no-store",
      signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
    });
  }

  request(event: string, payload: Json): Promise<Outcome> {
    return this.connection.request(event, payload);
  }

  readDeliveryPolicy(agentId: string, owns: () => boolean): Promise<boolean> {
    return this.connection.readDeliveryPolicy(agentId, owns);
  }

  /** A request that changes something; see `Connection.change`. */
  change(event: string, payload: Json): Promise<Outcome> {
    return this.connection.change(event, payload);
  }

  /** For requests that must not move to a new connection; null while none is live. */
  channel(): Channel | null {
    return this.connection.channel();
  }

  /** Reads everything again on a new connection. */
  reconnect(): void {
    this.connection.replace();
  }

  retry(): void {
    this.connection.retryNow();
  }

  protected openWorkspace(imagePath?: (path: string) => string | null): void {
    const images = new PersonaImages(async (path, init) => {
      const response = await this.read(path, init);
      return response?.ok ? response : null;
    }, imagePath);
    this.workspace = new Workspace(
      images,
      (event, payload) => this.request(event, payload),
      () => this.link,
      (event, payload) => this.change(event, payload),
      () => this.connection.channel(),
    );
    this.#renewChanges();
  }

  protected clearWorkspace(): void {
    this.workspace?.end();
    this.workspace = null;
    this.#endChanges();
  }

  #onLink(view: ConnectionView, live?: Envelope): void {
    const becameLive = view.phase === "live" && this.link.phase !== "live";
    const revoked = this.link.lobby !== null && view.lobby === null;
    const before = this.link;
    this.link = view;
    this.#turns.observe(before, live);
    if (revoked && this.changes !== null) this.#renewChanges();
    if (revoked) this.workspace?.revoke();
    this.changes?.observe();
    this.questions?.observe();
    this.workspace?.observe();
    this.launches?.observe();
    this.linkChanged(becameLive, revoked);
    if (becameLive) {
      this.generation += 1;
      void this.workspace?.images.refresh();
    }
  }

  #renewChanges(): void {
    this.#endChanges();
    const change = (event: string, payload: Json) => this.change(event, payload);
    this.changes = new Changes(change, () => this.link);
    this.launches = new Launches(change, () => this.link);
    this.questions = new LaterQuestions({
      link: () => this.link,
      channel: () => this.connection.channel(),
      reconnect: () => this.connection.replace(),
      revoke: () => this.connection.revoke(),
    });
  }

  #endChanges(): void {
    this.changes?.end();
    this.changes = null;
    this.launches?.end();
    this.launches = null;
    this.questions?.end();
    this.questions = null;
  }

  #onVisibility(): void {
    if (document.visibilityState === "hidden") {
      this.#hiddenSince = Date.now();
      return;
    }
    const hiddenFor = this.#hiddenSince === null ? 0 : Date.now() - this.#hiddenSince;
    this.#hiddenSince = null;
    if (hiddenFor >= HIDDEN_LIMIT_MS) this.connection.replace();
    else this.connection.retryNow();
  }
}

export function storage(name: "sessionStorage" | "localStorage"): Storage | null {
  try {
    return window[name];
  } catch {
    return null;
  }
}
