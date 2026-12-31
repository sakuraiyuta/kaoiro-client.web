import { SvelteMap } from "svelte/reactivity";
import { isRecord } from "./protocol/parse";

type Get = (path: string, init: RequestInit) => Promise<Response | null>;
type Slot = { url: string } | "loading" | "failed";

function localPath(path: string): string | null {
  return /^\/[^/\\]/.test(path) ? path : null;
}

export function cookieSpritePath(path: string, origin: string): string | null {
  if (localPath(path) === null) return null;
  const url = new URL(path, origin);
  return url.origin === origin && url.pathname.startsWith("/personas/")
    ? url.pathname + url.search
    : null;
}

/**
 * The images of the personas for one login. They need a credential, so they are fetched
 * and shown as blobs; `release` frees them when the login ends.
 */
export class PersonaImages {
  /** Address of an image on the server by sprite set and state. */
  #addresses = $state.raw<ReadonlyMap<string, ReadonlyMap<string, string>>>(new Map());
  #slots = new SvelteMap<string, Slot>();
  #get: Get;
  #abort = new AbortController();
  #newest = 0;

  /** `get` reads a path of the kaoiro server with the current credential. */
  constructor(
    get: Get,
    private readonly imagePath = localPath,
  ) {
    this.#get = get;
  }

  /** Reads which images exist, and allows failed ones another try. Called for every connection. */
  async refresh(): Promise<void> {
    const turn = (this.#newest += 1);
    const { signal } = this.#abort;
    const response = await this.#get("/api/personas", { signal });
    const manifest: unknown = await response?.json().catch(() => null);
    if (signal.aborted || turn !== this.#newest) return;
    if (!isRecord(manifest) || !isRecord(manifest.personas)) return;
    const addresses = new Map<string, ReadonlyMap<string, string>>();
    for (const [set, persona] of Object.entries(manifest.personas)) {
      if (!isRecord(persona) || !isRecord(persona.states)) continue;
      const states = new Map<string, string>();
      for (const [state, image] of Object.entries(persona.states)) {
        if (isRecord(image) && typeof image.url === "string") {
          const path = this.imagePath(image.url);
          if (path !== null) states.set(state, path);
        }
      }
      addresses.set(set, states);
    }
    for (const [address, slot] of this.#slots) if (slot === "failed") this.#slots.delete(address);
    this.#addresses = addresses;
  }

  /**
   * The image of the state, else the one of `idle`, else null. While the one that is wanted
   * is still being read, the image that is `shown` stays if it is one that is held.
   */
  url(spriteSet: string, state: string, shown: string | null = null): string | null {
    const slots = this.#choices(spriteSet, state)
      .map((address) => this.#slots.get(address))
      .filter((slot) => slot !== "failed");
    const reading = slots.length > 0 && typeof slots[0] !== "object";
    const held = (slot: Slot) => typeof slot === "object" && slot.url === shown;
    if (reading && [...this.#slots.values()].some(held)) return shown;
    return slots.find((slot) => typeof slot === "object")?.url ?? null;
  }

  /** Loads the image of the state, or the one of `idle` if that does not exist or failed. */
  load(spriteSet: string, state: string): void {
    const wanted = this.#choices(spriteSet, state).find(
      (address) => this.#slots.get(address) !== "failed",
    );
    if (wanted === undefined || this.#slots.has(wanted)) return;
    this.#slots.set(wanted, "loading");
    void this.#blob(wanted).then((blob) => {
      if (this.#abort.signal.aborted) return;
      this.#slots.set(wanted, blob === null ? "failed" : { url: URL.createObjectURL(blob) });
    });
  }

  /** The browser could not draw this image. */
  broken(url: string): void {
    for (const [address, slot] of this.#slots) {
      if (typeof slot !== "object" || slot.url !== url) continue;
      URL.revokeObjectURL(url);
      this.#slots.set(address, "failed");
    }
  }

  release(): void {
    this.#abort.abort();
    for (const slot of this.#slots.values()) {
      if (typeof slot === "object") URL.revokeObjectURL(slot.url);
    }
    this.#slots.clear();
    this.#addresses = new Map();
  }

  #choices(spriteSet: string, state: string): string[] {
    const states = this.#addresses.get(spriteSet);
    return [states?.get(state), states?.get("idle")].filter((address) => address !== undefined);
  }

  async #blob(address: string): Promise<Blob | null> {
    // The marker keeps the copy in the browser's cache apart from the dashboard's.
    const path = `${address}${address.includes("?") ? "&" : "?"}client=1`;
    const { signal } = this.#abort;
    const response =
      (await this.#get(path, { signal })) ?? (await this.#get(path, { signal, cache: "reload" }));
    const blob = await response?.blob().catch(() => null);
    return blob?.type.startsWith("image/") ? blob : null;
  }
}
