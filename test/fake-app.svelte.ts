import type { ConnectionView } from "../src/protocol/connection";

/** An app without a server whose connection a test can change. */
export class FakeApp {
  link = $state.raw() as ConnectionView;

  constructor(parts: { link: object } & Record<string, unknown>) {
    Object.assign(this, parts);
  }
}
