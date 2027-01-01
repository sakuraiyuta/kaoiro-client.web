const KEY = "kaoiro-client-ng.notification-setup-hint";

export class SetupHint {
  done = $state<boolean | null>(null);
  #hidden = false;

  constructor(private readonly storage: Storage | null) {
    this.read();
  }

  read(): void {
    try {
      this.done = this.storage === null ? null : this.storage.getItem(KEY) === "done";
    } catch {
      this.done = null;
    }
  }

  dismiss(): void {
    this.#hidden = true;
    this.done = true;
    try {
      this.storage?.setItem(KEY, "done");
    } catch {
      // This document still remembers the dismissal.
    }
  }

  onStorage(event: StorageEvent): void {
    if (!this.#hidden && (event.key === KEY || event.key === null)) this.read();
  }
}
