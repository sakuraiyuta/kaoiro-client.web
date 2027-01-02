import { tick } from "svelte";
import { PageState } from "./page.svelte";

/** What a reload comes back to, a line each: the address, `pageTop`, and the open folds. */
const KEY = "kaoiro-client-ng.place";
/** The keys of a reload are nothing that is done on the page. Ctrl or Cmd comes before the R. */
const reloads = ({ key = "", ctrlKey, metaKey }: Partial<KeyboardEvent>) =>
  /^(F5|Control|Meta|Shift)$/.test(key) || ((ctrlKey || metaKey) && /^r$/i.test(key));
const pageTop = () => document.querySelector("main")!.getBoundingClientRect().top;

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

export class Router {
  place = $state.raw<Place>(parsePlace(location.hash));
  /** What the last load left, until the page is there again or the person does something. */
  #left: string[] | null = null;
  #page = new PageState();
  #drawnAt = 0;

  start(signal: AbortSignal, store: Storage | null = null): void {
    const [load] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    const again = load?.type === "reload" || ("wasDiscarded" in document && document.wasDiscarded);
    try {
      const kept = store?.getItem(KEY)?.split("\n") ?? [];
      store?.removeItem(KEY);
      if (again && kept[1]?.trim() && isFinite(Number(kept[1]))) this.#left = kept;
    } catch {
      // Storage can refuse, as it can hold anything. This is then a load like any other.
    }
    const acted = (event: Event) => reloads(event) || (this.#left = null);
    for (const act of ["wheel", "pointerdown", "keydown"])
      addEventListener(act, acted, { signal, capture: true, passive: true });
    const leave = () => {
      const left = this.#left ?? [location.hash, pageTop(), ...this.#page.folds];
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
  }

  /** The state of a page that opens. */
  open(): PageState {
    const [hash, , ...folds] = this.#left ?? [];
    return (this.#page = new PageState(hash === location.hash ? folds : []));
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
    const { desk, agent } = this.place;
    const next = parsePlace(location.hash);
    // A link to where the person is comes here too, and nothing is to start again.
    if (next.desk !== desk || next.agent !== agent) this.place = next;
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
    location.replace(placeLink(place));
  }

  /** Back to where the conversation was opened, or to its desk. */
  closeAgent(): void {
    if (history.state?.opened === true) history.back();
    else this.replace({ desk: this.place.desk });
  }
}
