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

  start(signal: AbortSignal): void {
    if (history.state == null) history.replaceState({}, "");
    // The browser puts a page back to its scrolled place after this event and before
    // `hashchange`. The page has to be the new one by then.
    addEventListener("popstate", () => this.#moved(), { signal });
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
