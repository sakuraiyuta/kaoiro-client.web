/** Where this client gives up. They say nothing about what is safe or what a device can do. */
const CHARACTERS = 20_000;
const PIXELS = 4_000;
const TIME = 10_000;
const KEPT = 50;
/** An image in a drawing can need far more memory than its size says. The others are never there. */
const UNWANTED = /<(image|script|foreignObject)\b/i;

export type Failure = "failed" | "large";
/** One that the browser has read, for all blocks with the same text and colours. */
export interface Picture {
  url: string;
  width: number;
  height: number;
  /** Keeps the address until what it returns is called. The last one gives it back. */
  hold: () => () => void;
}
type Drawn = { svg: string; width: number; height: number };
type Done = (result: Picture | Failure) => void;
/** What is the last of a block on the page now. */
type End = () => Element;
type Job = { key: string; text: string; dark: boolean; end: End; done: Done };

/** Draws the diagrams of one open conversation, one at a time. See docs/specs/diagrams.md. */
export class Diagrams {
  /** What became of the last texts, the oldest first, and how to let go of it. */
  #kept = new Map<string, { result: Picture | Failure; free: () => void }>();
  #waiting = new Set<Job>();
  #running: { key: string; stop: () => void } | null = null;

  /** `swap` carries out a change between code and picture in all of these blocks at once. */
  constructor(readonly swap: (ends: readonly End[], change: () => void) => void) {}

  /** Tells once, in a swap, what became of a text, unless the function it returns is called. */
  ask(text: string, dark: boolean, end: End, done: Done): () => void {
    const key = text.length > CHARACTERS ? "large" : `${dark} ${text}`;
    const job: Job = { key, text, dark, end, done };
    this.#waiting.add(job);
    // What comes or goes at the same time does so before.
    queueMicrotask(this.#next);
    return () => {
      if (this.#waiting.delete(job)) queueMicrotask(this.#next);
    };
  }

  /** For when the conversation goes, and its blocks with it. */
  close = (): void => {
    for (const { free } of this.#kept.values()) free();
    this.#kept.clear();
  };

  #next = (): void => {
    const told: [Job, Picture | Failure][] = [];
    for (const job of this.#waiting) {
      const known = job.key === "large" ? job.key : this.#kept.get(job.key)?.result;
      if (known === undefined) continue;
      this.#waiting.delete(job);
      told.push([job, known]);
    }
    const ends = told.map(([{ end }]) => end);
    if (told.length > 0) this.swap(ends, () => told.forEach(([{ done }, known]) => done(known)));
    const all = [...this.#waiting];
    const running = this.#running;
    if (running !== null && !all.some(({ key }) => key === running.key)) running.stop();
    const last = all.at(-1);
    if (this.#running === null && last !== undefined) this.#draw(last);
  };

  #draw({ key, text, dark }: Job): void {
    let quit = () => {};
    const stop = () => {
      clearTimeout(timer);
      quit();
      this.#running = null;
    };
    const end: Done = (result) => {
      const free = typeof result === "string" ? () => {} : result.hold();
      stop();
      this.#kept.set(key, { result, free });
      if (this.#kept.size > KEPT) {
        const [oldest, { free }] = this.#kept.entries().next().value!;
        this.#kept.delete(oldest);
        free();
      }
      queueMicrotask(this.#next);
    };
    const timer = setTimeout(() => end("failed"), TIME);
    this.#running = { key, stop };
    try {
      // The build finds the script of a worker only where it is written in this form.
      const worker = new Worker(new URL("../diagram-worker.ts", import.meta.url), {
        type: "module",
      });
      quit = () => {
        // An answer can be on its way already.
        worker.onmessage = worker.onerror = null;
        worker.terminate();
      };
      worker.onerror = () => end("failed");
      worker.onmessage = ({ data }: MessageEvent<Drawn | null>) => {
        quit();
        const drawn = usable(data);
        if (typeof drawn === "string") end(drawn);
        else quit = read(drawn, end);
      };
      worker.postMessage({ text, dark });
    } catch {
      end("failed");
    }
  }
}

export function usable(drawn: Drawn | null): Drawn | Failure {
  const sides = drawn === null || UNWANTED.test(drawn.svg) ? [NaN] : [drawn.width, drawn.height];
  if (!sides.every((side) => Number.isFinite(side) && side > 0)) return "failed";
  return sides.every((side) => side <= PIXELS) ? drawn! : "large";
}

/** Has the browser read a picture, and holds it until what it returns is called. */
function read({ svg, width, height }: Drawn, done: Done): () => void {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  let holders = 0;
  const hold = () => {
    holders += 1;
    return () => {
      holders -= 1;
      if (holders === 0) URL.revokeObjectURL(url);
    };
  };
  const image = new Image();
  const free = hold();
  image.onload = () => done({ url, width, height, hold });
  image.onerror = () => done("failed");
  image.src = url;
  return () => {
    image.onload = image.onerror = null;
    free();
  };
}
