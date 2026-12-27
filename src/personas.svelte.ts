import { SvelteMap } from "svelte/reactivity";
import { isRecord } from "./protocol/parse";

/**
 * The images of the personas for one login. They need the token, so they are fetched
 * and shown as blobs; `release` frees them when the login ends.
 */
export class PersonaImages {
  /** Address of an image on the server by sprite set and state. */
  #addresses = $state.raw<ReadonlyMap<string, ReadonlyMap<string, string>>>(new Map());
  /** Null while it loads and after a failure. */
  #blobs = new SvelteMap<string, string | null>();
  /** Tried again after the next `refresh`. */
  #failed = new Set<string>();
  #server: string;
  #token: () => string | null;
  #fetch: typeof fetch;
  #abort = new AbortController();

  constructor(
    server: string,
    token: () => string | null,
    fetchFn: typeof fetch = (...args) => fetch(...args),
  ) {
    this.#server = server;
    this.#token = token;
    this.#fetch = fetchFn;
  }

  /** Reads which images exist. Called for every new connection. */
  async refresh(): Promise<void> {
    const response = await this.#get("/api/personas");
    const manifest: unknown = await response?.json().catch(() => null);
    if (this.#abort.signal.aborted || !isRecord(manifest) || !isRecord(manifest.personas)) return;
    const addresses = new Map<string, ReadonlyMap<string, string>>();
    for (const [set, persona] of Object.entries(manifest.personas)) {
      if (!isRecord(persona) || !isRecord(persona.states)) continue;
      const states = new Map<string, string>();
      for (const [state, image] of Object.entries(persona.states)) {
        // Only a path of the server itself gets the token.
        if (isRecord(image) && typeof image.url === "string" && /^\/[^/\\]/.test(image.url)) {
          states.set(state, image.url);
        }
      }
      addresses.set(set, states);
    }
    for (const address of this.#failed) this.#blobs.delete(address);
    this.#failed.clear();
    this.#addresses = addresses;
  }

  /** The image as a blob address, or null while it loads or if there is none. */
  url(spriteSet: string, state: string): string | null {
    const states = this.#addresses.get(spriteSet);
    const address = states?.get(state) ?? states?.get("idle");
    return address === undefined ? null : (this.#blobs.get(address) ?? null);
  }

  /** Loads the image unless that was done or is under way. */
  load(spriteSet: string, state: string): void {
    const states = this.#addresses.get(spriteSet);
    const address = states?.get(state) ?? states?.get("idle");
    if (address === undefined || this.#blobs.has(address)) return;
    this.#blobs.set(address, null);
    void this.#blob(address).then((blob) => {
      if (this.#abort.signal.aborted) return;
      if (blob === null) this.#failed.add(address);
      else this.#blobs.set(address, URL.createObjectURL(blob));
    });
  }

  release(): void {
    this.#abort.abort();
    for (const url of this.#blobs.values()) if (url !== null) URL.revokeObjectURL(url);
    this.#blobs.clear();
    this.#addresses = new Map();
  }

  async #blob(address: string): Promise<Blob | null> {
    // The marker keeps the copy in the browser's cache apart from the dashboard's.
    const path = `${address}${address.includes("?") ? "&" : "?"}client=1`;
    const response = (await this.#get(path)) ?? (await this.#get(path, "reload"));
    const blob = await response?.blob().catch(() => null);
    return blob?.type.startsWith("image/") ? blob : null;
  }

  async #get(path: string, cache: RequestCache = "default"): Promise<Response | null> {
    const token = this.#token();
    if (token === null || this.#abort.signal.aborted) return null;
    try {
      const response = await this.#fetch(this.#server + path, {
        headers: { Authorization: `Bearer ${token}` },
        cache,
        signal: this.#abort.signal,
      });
      return response.ok ? response : null;
    } catch {
      return null;
    }
  }
}
