import { tick } from "svelte";
import { backCloses } from "./focus";
import { PageState } from "./page.svelte";

/** What a reload comes back to, a line each: the address, `pageTop`, and the open folds. */
const KEY = "kaoiro-client-ng.place";
/** The keys of a reload are nothing that is done on the page. Ctrl or Cmd comes before the R. */
const reloads = ({ key = "", ctrlKey, metaKey }: Partial<KeyboardEvent>) =>
  /^(F5|Control|Meta|Shift)$/.test(key) || ((ctrlKey || metaKey) && /^r$/i.test(key));
const pageTop = () => document.querySelector("main")!.getBoundingClientRect().top;
/** The folds of a conversation, which go with it and not with the page under it. */
const ofTalk = (fold: string) => /^(status|running):/.test(fold);

/** Where the person is. The address keeps it, so that "back" and a reload work. */
export interface Place {
  /** The room of the open desk, or null for the list of desks. */
  desk: string | null;
  /** The agent whose conversation is open. */
  agent: string | null;
}

export function parsePlace(hash: string): Place {
  const place: Place = { desk: null, agent: null };
  const parts = hash.replace(/^#\/?/, "").split("/");
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const name = parts[i];
    const value = decode(parts[i + 1]!);
    if ((name === "desk" || name === "agent") && value !== "") place[name] = value;
  }
  return place;
}

export function placeLink(place: Partial<Place>): string {
  const { desk, agent } = place;
  return (
    "#/" +
    [desk && `desk/${encodeURIComponent(desk)}`, agent && `agent/${encodeURIComponent(agent)}`]
      .filter(Boolean)
      .join("/")
  );
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return "";
  }
}

/** A "back" that a window takes: the entry to return to, and how that window closes. */
type Trip = { key: string; close: () => void };

export class Router {
  place = $state.raw<Place>(parsePlace(location.hash));
  /** What the last load left, until the page is there again or the person does something. */
  #left: string[] | null = null;
  #page = new PageState();
  /** The folds of the conversation that is open, for as long as it is. */
  readonly talk = new PageState();
  #drawnAt = 0;
  /** Chosen for the move that is about to happen. */
  #next: Trip | null = null;
  /** The way back to the entry, while it is under way. */
  #trip: Trip | null = null;
  /** A move that was asked for during the way back; the latest wins. */
  #later: (() => unknown) | null = null;

  start(signal: AbortSignal, store: Storage | null = null): void {
    const [load] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    const again = load?.type === "reload" || ("wasDiscarded" in document && document.wasDiscarded);
    try {
      const kept = store?.getItem(KEY)?.split("\n") ?? [];
      store?.removeItem(KEY);
      if (again && kept[1]?.trim() && isFinite(Number(kept[1]))) {
        this.#left = kept;
        if (kept[0] === location.hash)
          for (const fold of kept.slice(2).filter(ofTalk)) this.talk.folds.add(fold);
      }
    } catch {
      // Storage can refuse, as it can hold anything. This is then a load like any other.
    }
    const acted = (event: Event) => reloads(event) || (this.#left = null);
    for (const act of ["wheel", "pointerdown", "keydown"])
      addEventListener(act, acted, { signal, capture: true, passive: true });
    const leave = () => {
      const open = [...this.#page.folds, ...this.talk.folds];
      const left = this.#left ?? [location.hash, pageTop(), ...open];
      try {
        store?.setItem(KEY, left.join("\n"));
      } catch {
        // The next load starts at the top.
      }
    };
    // Firefox ends the connection, and with it the reports, before `pagehide`.
    let asked = false;
    addEventListener("beforeunload", () => ((asked = true), leave()), { signal });
    addEventListener("pagehide", () => asked || leave(), { signal });
    // Chrome tells a tab that it puts away nothing later than this.
    if ("wasDiscarded" in document) addEventListener("visibilitychange", leave, { signal });
    if (history.state == null) history.replaceState({}, "");
    // The browser puts a page back to its scrolled place after this event and before
    // `hashchange`. The page has to be the new one by then.
    addEventListener("popstate", () => this.#moved(), { signal });
    // A way back that is still under way ends with the router.
    signal.addEventListener("abort", () => (this.#trip = this.#later = null));
    // Told before the move, while its entry is current: what is on top is chosen here.
    window.navigation?.addEventListener(
      "navigate",
      ({ navigationType, destination, info }) => {
        const from = window.navigation!.currentEntry!;
        const back = navigationType === "traverse" && destination.index < from.index;
        const close = back && info !== "own" ? backCloses() : null;
        this.#next = close && { key: from.key, close };
      },
      { signal },
    );
  }

  /** The state of a page that opens. */
  open(): PageState {
    const [hash, , ...folds] = this.#left ?? [];
    const own = hash === location.hash ? folds.filter((fold) => !ofTalk(fold)) : [];
    return (this.#page = new PageState(own));
  }

  /** The state of the page that is open, for what lies over it. */
  get page(): PageState {
    return this.#page;
  }

  /** The page is drawn, and `whole` once none of its reports is awaited. */
  drawn(whole: boolean): void {
    this.#drawnAt ||= performance.now();
    if (!whole || this.#left === null) return;
    // The course of the lead is measured once it is drawn, and can then get another form.
    void tick().then(() => {
      const [hash, top] = this.#left ?? [];
      this.#left = null;
      if (hash === location.hash && performance.now() - this.#drawnAt < 5_000)
        scrollBy(0, pageTop() - Number(top));
    });
  }

  #moved(): void {
    const next = this.#next;
    this.#next = null;
    // Whatever moves ends a way back that is under way.
    if (this.#trip) return this.#end(this.#trip);
    if (!next) return this.#show();
    // The page stays, and the history returns to it.
    this.#trip = next;
    const end = () => this.#end(next);
    void window.navigation!.traverseTo(next.key).committed!.then(end, end);
  }

  /** The window closes only at its own entry. Then the move that waited is made. */
  #end(trip: Trip): void {
    if (this.#trip !== trip) return;
    this.#trip = null;
    if (window.navigation!.currentEntry!.key === trip.key) trip.close();
    this.#show();
    const later = this.#later;
    this.#later = null;
    later?.();
  }

  /** Keeps a move until the way back ends. It is not made from another place than now. */
  #waits(move: () => void): boolean {
    if (!this.#trip) return false;
    const { desk, agent } = this.place;
    this.#later = () => this.place.desk === desk && this.place.agent === agent && move();
    return true;
  }

  #show(): void {
    const { desk, agent } = this.place;
    const next = parsePlace(location.hash);
    // A link to where the person is comes here too, and nothing is to start again.
    if (next.desk !== desk || next.agent !== agent) this.place = next;
    // Also if its folds were never drawn, as after a reload that is left at once.
    if (next.agent !== agent) this.talk.folds.clear();
    // An entry that has a state was visited before. A new one remembers whether the page
    // that a conversation was opened from is right before it.
    if (history.state != null) return;
    const opened = agent === null && this.place.agent !== null && this.place.desk === desk;
    history.replaceState(opened ? { opened } : {}, "");
  }

  /** The address of a change of place that leaves the rest as it is. */
  link(change: Partial<Place>): string {
    return placeLink({ ...this.place, ...change });
  }

  /** Goes somewhere without a new entry in the history. */
  replace(place: Partial<Place>): void {
    if (this.#waits(() => this.replace(place))) return;
    location.replace(placeLink(place));
  }

  /** Back to where the conversation was opened, or to its desk. */
  closeAgent(): void {
    if (this.#waits(() => this.closeAgent())) return;
    if (history.state?.opened !== true) this.replace({ desk: this.place.desk });
    else if (!window.navigation) history.back();
    else void window.navigation.back({ info: "own" }).committed!.catch(() => {});
  }
}
