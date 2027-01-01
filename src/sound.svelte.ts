const KEY = "kaoiro-client-ng.sound";
const LIMIT_MS = 1000;
/** The notes of an agent that is stopped (C6, E6, G6), and of everything else (E6, G6, C7). */
const STOPPED = [1046.5, 1318.5, 1568];
const OTHER = [1318.5, 1568, 2093];

/** The sound that comes with a notification. See docs/specs/notification-sound.md. */
export class Sound {
  on = $state(true);
  /** Whether the browser lets this page play. It can hold sounds back until somebody acts. */
  #canPlay = false;
  /** Runs only while it plays, so that an idle page keeps no output of the system open. */
  #audio?: AudioContext;
  #acted = new AbortController();
  #last?: OscillatorNode;
  /** Each ends the wait for one answer of the service worker. */
  #waits = new Map<() => void, boolean>();

  #epoch = 0;
  #starts = new Map<boolean, number>();

  constructor(
    private readonly storage: Storage | null,
    private readonly insecure: boolean,
  ) {
    this.on = !insecure;
    this.#read();
  }

  /** Another tab may have changed the choice. */
  onStorage({ key }: StorageEvent): void {
    if (key === KEY || key === null) this.#read();
  }

  #read(): void {
    try {
      const saved = this.storage?.getItem(KEY);
      this.on = this.insecure ? saved === "on" : saved !== "off";
    } catch {
      // Unreadable means that nothing was chosen.
    }
    if (!this.on) this.drop();
  }

  async press(preview = true): Promise<void> {
    this.on = !this.on;
    try {
      this.storage?.setItem(KEY, this.on ? "on" : "off");
    } catch {
      // The choice lasts for this page.
    }
    if (!this.on) return this.drop();
    if (!preview) return;
    const pressed = performance.now();
    const epoch = this.#epoch;
    this.open();
    await this.#free();
    if (this.on && this.#canPlay && performance.now() - pressed < LIMIT_MS)
      await this.#sound(
        STOPPED,
        this.insecure ? () => epoch === this.#epoch && this.on : undefined,
      );
  }

  /** A saved choice on HTTP still needs a local action on this page. */
  prepare() {
    if (!this.insecure || this.#audio) return this.open();
    const wait = new AbortController();
    const act = () => {
      wait.abort();
      if (this.on) this.open();
    };
    for (const type of ["click", "keydown"])
      window.addEventListener(type, act, { signal: wait.signal });
    return () => wait.abort();
  }

  /** Gets ready to play, now or as soon as somebody acts in the page. */
  open(): void {
    if (this.#audio !== undefined) return;
    try {
      this.#audio = new AudioContext();
    } catch {
      return;
    }
    for (const act of ["click", "keydown"])
      window.addEventListener(act, () => void this.#free(), this.#acted);
    void this.#free();
  }

  async #free(): Promise<void> {
    try {
      await this.#audio?.resume();
      if (this.#audio?.state !== "running" || this.#canPlay) return;
      this.#canPlay = true;
      this.#acted.abort();
      await this.#audio.suspend();
    } catch {
      // The next act tries again.
    }
  }

  /** The port for the answer that a notification was shown, if a sound could be heard now. */
  ask(stopped: boolean, completion = false): MessagePort[] {
    if (!this.on || !this.#canPlay) return [];
    const { port1, port2 } = new MessageChannel();
    const asked = performance.now();
    const end = () => {
      clearTimeout(timer);
      port1.close();
      this.#waits.delete(end);
    };
    const timer = setTimeout(end, LIMIT_MS);
    this.#waits.set(end, completion);
    port1.onmessage = () => {
      end();
      // A page that was paused can get the answer before its timer.
      if (performance.now() - asked < LIMIT_MS) void this.#sound(stopped ? STOPPED : OTHER);
    };
    return [port2];
  }

  /** What was asked for so far makes no sound any more. */
  drop(waiting = false): void {
    if (!waiting) this.#epoch++;
    for (const [end, completion] of this.#waits) if (!waiting || !completion) end();
  }

  /** HTTP has no worker to space the starts. A suppressed cue is never queued. */
  local(stopped: boolean, completion: boolean, enabled: () => boolean) {
    const epoch = this.#epoch;
    const canStart = () =>
      this.on &&
      epoch === this.#epoch &&
      !document.hasFocus() &&
      enabled() &&
      performance.now() - (this.#starts.get(completion) ?? -Infinity) >= 3000;
    if (this.insecure && this.#canPlay && canStart())
      void this.#sound(stopped ? STOPPED : OTHER, canStart, completion);
  }

  async #sound(notes: number[], canStart?: () => boolean, group?: boolean): Promise<void> {
    try {
      const audio = this.#audio!;
      await audio.resume();
      if (canStart && (!canStart() || audio.state !== "running")) {
        if (!this.#last) await audio.suspend();
        return;
      }
      for (const [at, note] of notes.entries()) {
        const start = audio.currentTime + at * 0.15;
        const level = new GainNode(audio, { gain: 0 });
        level.gain.setValueAtTime(0.2, start);
        level.gain.exponentialRampToValueAtTime(0.001, start + 0.7);
        const tone = new OscillatorNode(audio, { frequency: note });
        tone.connect(level).connect(audio.destination);
        tone.start(start);
        if (at === 0 && group !== undefined) this.#starts.set(group, performance.now());
        tone.stop(start + 0.7);
        this.#last = tone;
      }
      const last = this.#last!;
      last.onended = () => {
        if (last !== this.#last) return;
        this.#last = undefined;
        void audio.suspend().catch(() => {});
      };
    } catch {
      // A sound that fails changes nothing else.
    }
  }
}
