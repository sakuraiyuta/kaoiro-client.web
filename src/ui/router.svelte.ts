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
    addEventListener("hashchange", () => (this.place = parsePlace(location.hash)), { signal });
  }

  /** The address of a change of place that leaves the rest as it is. */
  link(change: Partial<Place>): string {
    return placeLink({ ...this.place, ...change });
  }

  go(place: Partial<Place>): void {
    location.hash = placeLink(place);
  }
}
