/** Where this client gives up. They say nothing about what is safe or what a device can do. */
const CHARACTERS = 20_000;
const PIXELS = 4_000;
const TIME = 10_000;
const KEPT = 50;

export type Failure = "failed" | "large";
export interface Picture {
  /** Loaded. Its address is its own. */
  image: HTMLImageElement;
  /** Gives the address back. To be called once, when the image goes. */
  free: () => void;
}
interface Drawn {
  svg: string;
  width: number;
  height: number;
}
interface Job {
  key: string;
  text: string;
  dark: boolean;
  done: (result: Picture | Failure) => void;
  drop: () => void;
}

/** Draws the diagrams of one open conversation, one at a time. See docs/specs/diagrams.md. */
export class Diagrams {
  /** What became of the last texts, the oldest first. */
  #kept = new Map<string, Drawn | Failure>();
  #waiting: Job[] = [];
  #running: { key: string; stop: () => void } | null = null;

  /** `swap` carries out a change between code and picture, at or below the given element. */
  constructor(readonly swap: (at: Element, change: () => void) => void) {}

  /**
   * Tells once, and never at once, what became of a text. The function that it returns is for when
   * nobody wants to know any more.
   */
  ask(text: string, dark: boolean, done: Job["done"]): () => void {
    const key = `${dark} ${text}`;
    const known = text.length > CHARACTERS ? "large" : this.#kept.get(key);
    if (known !== undefined) return give(known, done);
    const job: Job = { key, text, dark, done, drop: () => this.#leave(job) };
    this.#waiting.push(job);
    this.#next();
    return () => job.drop();
  }

  #leave(job: Job): void {
    this.#waiting = this.#waiting.filter((other) => other !== job);
    const running = this.#running;
    if (running === null || this.#waiting.some(({ key }) => key === running.key)) return;
    running.stop();
    // When a conversation goes, those that wait go right after this one.
    queueMicrotask(() => this.#next());
  }

  #next(): void {
    const [first] = this.#waiting;
    if (this.#running !== null || first === undefined) return;
    const { key, text, dark } = first;
    const worker = new Worker(new URL("../diagram-worker.ts", import.meta.url), { type: "module" });
    let unread = () => {};
    const quit = () => {
      // An answer can be on its way already.
      worker.onmessage = worker.onerror = null;
      worker.terminate();
    };
    const stop = () => {
      clearTimeout(timer);
      quit();
      unread();
      this.#running = null;
    };
    const end = (result: Drawn | Failure) => {
      stop();
      this.#kept.set(key, result);
      if (this.#kept.size > KEPT) this.#kept.delete(this.#kept.keys().next().value!);
      const served = this.#waiting.filter((job) => job.key === key);
      this.#waiting = this.#waiting.filter((job) => job.key !== key);
      for (const job of served) job.drop = give(result, job.done);
      this.#next();
    };
    const timer = setTimeout(() => end("failed"), TIME);
    this.#running = { key, stop };
    worker.onerror = () => end("failed");
    worker.onmessage = ({ data }: MessageEvent<Drawn | null>) => {
      quit();
      const result = usable(data);
      // A picture that the browser cannot read is none.
      if (typeof result === "string") return end(result);
      unread = give(result, (read) => {
        if (typeof read === "string") return end(read);
        read.free();
        end(result);
      });
    };
    worker.postMessage({ text, dark });
  }
}

function usable(drawn: Drawn | null): Drawn | Failure {
  const sides = drawn === null ? [NaN] : [drawn.width, drawn.height];
  if (!sides.every((side) => Number.isFinite(side) && side > 0)) return "failed";
  return sides.every((side) => side <= PIXELS) ? drawn! : "large";
}

/** Hands over a failure, or a picture as soon as the browser has read it, unless it is stopped. */
function give(result: Drawn | Failure, done: Job["done"]): () => void {
  let wanted = true;
  if (typeof result === "string") {
    queueMicrotask(() => wanted && done(result));
    return () => (wanted = false);
  }
  const url = URL.createObjectURL(new Blob([result.svg], { type: "image/svg+xml" }));
  const free = () => URL.revokeObjectURL(url);
  const image = new Image(result.width, result.height);
  const settle = (read: boolean) => {
    if (!wanted) return;
    wanted = false;
    if (read) return done({ image, free });
    free();
    done("failed");
  };
  image.onload = () => settle(true);
  image.onerror = () => settle(false);
  image.src = url;
  return () => {
    if (wanted) free();
    wanted = false;
  };
}
