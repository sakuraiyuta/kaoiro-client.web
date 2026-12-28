import type { Room } from "../protocol/types";

/** A dialog of the controls of a page, with what it was opened for. */
export type Asked =
  | { kind: "create" }
  | { kind: "rename"; room: Room }
  | { kind: "delete"; room: Room }
  | { kind: "start"; room: string }
  | { kind: "copy"; desk: string; agentIds: readonly string[] };

/** What belongs to a page and not to the place of a button on it. */
export class PageState {
  asked = $state.raw<Asked | null>(null);

  open(asked: Asked): void {
    this.asked = asked;
  }

  close(): void {
    this.asked = null;
  }
}
