import { SvelteSet } from "svelte/reactivity";
import type { Room } from "../protocol/types";

/** A dialog of the controls of a page, with what it was opened for. */
export type Asked =
  | { kind: "lead"; room: Room }
  | { kind: "create" }
  | { kind: "conversations" }
  | { kind: "reports" }
  | { kind: "rename"; room: Room }
  | { kind: "delete"; room: Room }
  | { kind: "start"; room: string }
  | { kind: "restore"; rows: { id: string; room: Room; name: string }[] }
  | { kind: "copy"; desk: string; agentIds: readonly string[] };

/** What belongs to a page and not to the place of a button on it. */
export class PageState {
  asked = $state.raw<Asked | null>(null);
  /** The folds that are open. A page begins with all of them closed, but for a reload. */
  readonly folds: SvelteSet<string>;

  constructor(folds: readonly string[] = []) {
    this.folds = new SvelteSet(folds);
  }

  isOpen(fold: string): boolean {
    return this.folds.has(fold);
  }

  flip(fold: string): void {
    if (!this.folds.delete(fold)) this.folds.add(fold);
  }

  open(asked: Asked): void {
    this.asked = asked;
  }

  close(): void {
    this.asked = null;
  }
}
