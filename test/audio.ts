import { vi } from "vitest";

/** Stands for the Web Audio of a browser, which jsdom lacks. */
export function audio(allowed = true) {
  const waiting: (() => void)[] = [];
  const its = {
    allowed,
    /** The notes of each sound that was played. */
    played: [] as number[][],
    contexts: 0,
    /** The ports on which an answer is waited for. */
    ports: 0,
    running: 0,
    /** The request to go on ends, and the audio does not run. */
    stuck: false,
    fails: undefined as "make" | "resume" | "start" | undefined,
    /** A person acts in the page. */
    act(): void {
      its.allowed = true;
      window.dispatchEvent(new Event("click"));
    },
  };
  let notes: number[] = [];
  const tones: { onended?: () => void }[] = [];
  class Audio {
    currentTime = 0;
    destination = {};
    constructor() {
      if (its.fails === "make") throw new Error("no output");
      its.contexts += 1;
    }
    async resume() {
      if (its.fails === "resume") throw new Error("no output");
      if (!its.allowed) await new Promise<void>((go) => waiting.push(go));
      else for (const go of waiting.splice(0)) go();
      if (!its.stuck) its.running = 1;
    }
    get state() {
      return its.running === 1 ? "running" : "suspended";
    }
    async suspend() {
      its.running = 0;
    }
  }
  class Gain {
    gain = { setValueAtTime: () => {}, exponentialRampToValueAtTime: () => {} };
    connect = () => {};
  }
  class Tone {
    onended?: () => void;
    constructor(
      _: unknown,
      readonly options: { frequency: number },
    ) {}
    connect = (next: unknown) => next;
    start() {
      if (its.fails === "start") throw new Error("no output");
      if (notes.length === 0) queueMicrotask(() => its.played.push(notes.splice(0)));
      notes.push(Math.round(this.options.frequency));
      tones.push(this);
    }
    stop() {}
  }
  vi.stubGlobal("AudioContext", Audio);
  vi.stubGlobal("GainNode", Gain);
  vi.stubGlobal("OscillatorNode", Tone);
  // The real one answers later than the fake timers of a test.
  vi.stubGlobal(
    "MessageChannel",
    class {
      constructor() {
        its.ports += 1;
      }
      port1 = {
        onmessage: undefined as ((event: object) => void) | undefined,
        closed: false,
        close() {
          if (!this.closed) its.ports -= 1;
          this.closed = true;
        },
      };
      port2 = {
        postMessage: (data: unknown) => {
          if (!this.port1.closed) this.port1.onmessage?.({ data });
        },
      };
    },
  );
  return Object.assign(its, { end: () => tones.splice(0).forEach((tone) => tone.onended?.()) });
}
