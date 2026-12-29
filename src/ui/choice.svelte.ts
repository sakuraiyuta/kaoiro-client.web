import { untrack } from "svelte";
import { SvelteSet } from "svelte/reactivity";
import { i18n } from "../i18n/index.svelte";
import type { Hosts, Rooms } from "../protocol/types";
import { LOBBY, roomLabel } from "./desks";
import {
  axesOf,
  chosen,
  CLAUDE,
  missing,
  optionsOf,
  withdrawn,
  type Axis,
  type Choice,
  type Draft,
} from "./launch";

/** The lists of the server. Null is one that has not arrived. */
export interface Offers {
  hosts: Hosts | null;
  rooms: Rooms | null;
}

type Lost = Partial<Record<Choice, string | null>>;

/** The choices for one start, and what is still to be settled before it can be asked for. */
export class LaunchChoice {
  draft: Draft = $state()!;
  /** Choices that a list took away, with what was chosen. Each has to be settled again. */
  lost = $state<Lost>({});
  /** What the person chose. */
  readonly touched = new SvelteSet<Choice>();
  /** A copy has no desk and no first message, and chooses no permission by itself. */
  readonly isCopy: boolean;
  /** What it began with. */
  readonly first: Draft;
  #lists: () => Offers;
  /** The lists as they were when it was sent. */
  #held = $state.raw<Offers | null>(null);

  constructor(first: Draft, offers: () => Offers, isCopy = false) {
    this.first = first;
    this.#lists = offers;
    this.isCopy = isCopy;
    this.draft = { ...first };
  }

  #offers(): Offers {
    return this.#held ?? this.#lists();
  }

  readonly hosts = $derived.by(() => this.#offers().hosts);
  readonly #rooms = $derived.by(() => this.#offers().rooms);
  readonly options = $derived.by(() =>
    optionsOf(
      this.draft,
      this.hosts,
      this.isCopy ? [this.first.room ?? LOBBY] : (this.#rooms?.rooms ?? []).map(({ id }) => id),
    ),
  );
  readonly holes = $derived.by(() => missing(this.draft, this.options));
  readonly host = $derived.by(() =>
    this.draft.host === null ? undefined : this.hosts?.hosts.get(this.draft.host),
  );
  readonly engine = $derived.by(() =>
    this.host?.engines.find((other) => other.id === this.draft.engine),
  );
  readonly axes = $derived.by(() => (this.engine === undefined ? null : axesOf(this.engine)));
  /** Where the host can be asked for the models. */
  readonly readable = $derived.by(() =>
    this.host !== undefined && this.engine?.readable === true
      ? { host: this.host.id, engine: this.engine.id }
      : null,
  );
  /**
   * The model, or the effort of a listed model, that the present list does not have. It stays
   * chosen, since no list proves that it is gone, and nothing can be sent with it.
   */
  readonly unlisted = $derived.by((): "model" | "effort" | null => {
    if (this.engine === undefined) return null;
    const { gone } = this.holes;
    return gone.includes("model") ? "model" : gone.includes("effort") ? "effort" : null;
  });
  readonly #emptied = $derived.by(() =>
    this.holes.gone.filter((field) => field !== "model" && field !== "effort"),
  );
  /** What the lists took away. */
  readonly #gone = $derived.by(() => withdrawn(this.draft, this.#emptied, this.hosts, this.#rooms));
  /** Whether the lists leave open if a choice is still offered. */
  readonly isUnsure = $derived.by(() => this.#gone.length < this.#emptied.length);
  /** Whether everything is chosen and offered now. */
  readonly settled = $derived.by(
    () =>
      this.hosts !== null &&
      this.holes.gone.length === 0 &&
      this.holes.open.length === 0 &&
      !this.holes.network &&
      Object.keys(this.lost).length === 0,
  );
  readonly untouched = $derived.by(() => JSON.stringify(this.draft) === JSON.stringify(this.first));
  /** What is to be said in words next to the permission. */
  readonly warning = $derived.by((): "open" | "unknown" | null => {
    const { engine, mode, sandbox } = this.draft;
    if (engine === null) return null;
    if (mode === "bypassPermissions" || sandbox === "danger-full-access") return "open";
    return engine === CLAUDE || this.axisOf("sandbox").kind === "chosen" ? null : "unknown";
  });

  /** What was chosen is shown also while the host is not known to be there. */
  axisOf(name: "sandbox" | "approval"): Axis {
    return this.axes?.[name] ?? { kind: this.draft[name] === null ? "unknown" : "chosen" };
  }

  /** What was sent stays as it was read, whatever the lists say afterwards. */
  hold(isSent: boolean): void {
    this.#held = isSent ? this.#lists() : null;
  }

  /** Takes in new lists. Nothing takes the place of a choice that is gone. */
  observe(): void {
    const gone = this.#gone;
    const open = this.holes.open.filter((field) => field === "sandbox" || field === "approval");
    untrack(() => {
      if (gone.length > 0) {
        const taken = Object.fromEntries(gone.map((field) => [field, this.draft[field]]));
        this.lost = { ...this.lost, ...taken };
        Object.assign(this.draft, Object.fromEntries(gone.map((field) => [field, null])));
      }
      // A permission that can be chosen from now on has not been chosen yet. A copy says so
      // of every open field anyway.
      if (!this.isCopy && open.some((field) => !(field in this.lost))) {
        this.lost = { ...Object.fromEntries(open.map((field) => [field, null])), ...this.lost };
      }
    });
  }

  choose(field: Choice, value: string): void {
    const change = chosen(this.draft, field, value, this.hosts, this.isCopy);
    Object.assign(this.draft, change);
    this.touched.add(field);
    this.settle(Object.keys(change));
  }

  settle(fields: readonly string[]): void {
    const left = Object.entries(this.lost).filter(([name]) => !fields.includes(name));
    this.lost = Object.fromEntries(left);
  }

  /** A choice as the person reads it. */
  nameOf(field: Choice, value: string): string {
    const t = i18n.t.launch;
    if (value === "") return t.byDefault;
    if (field === "persona") return named(this.host?.personas, "id", value);
    if (field === "model") return named(this.engine?.models, "value", value);
    if (field === "mode") return t.modes[value] ?? value;
    if (field === "sandbox") return t.sandboxes[value] ?? value;
    if (field === "approval") return t.approvals[value] ?? value;
    if (field === "room") {
      const all = this.#rooms?.rooms ?? [];
      const room = all.find(({ id }) => id === value);
      return room === undefined ? value : roomLabel(room, i18n.t.desks.waitingRoom, all);
    }
    return value;
  }
}

function named<Key extends string>(
  rows: readonly ({ name: string } & Record<Key, string>)[] | undefined,
  key: Key,
  value: string,
): string {
  return rows?.find((row) => row[key] === value)?.name ?? value;
}
