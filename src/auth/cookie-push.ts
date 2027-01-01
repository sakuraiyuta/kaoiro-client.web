import { SERVER } from "../config";
import { randomUUID } from "../protocol/uuid";
import { digestOf } from "./enrollment";
import { deletePush, pushStatus } from "./push-cookie";

type Login = { id: string; user: string; expiresAt: number };

export class CookiePush {
  login: Login | null = null;
  readonly narrowStops = true;
  onStop?: (mode: "all" | "owner") => void;
  onRefresh?: () => void;

  constructor(
    private readonly endLogin: () => void,
    private readonly loseRole: () => void,
  ) {}

  begin(user?: string) {
    this.login = { id: randomUUID(), user: user ?? "~", expiresAt: Infinity };
  }

  stop(mode: "all" | "owner") {
    if (this.login) this.onStop?.(mode);
    this.login = null;
  }

  get saved() {
    return this.login !== null;
  }
  kept() {
    return this.saved;
  }
  end() {
    this.endLogin();
  }
  async refreshForPush() {
    return this.saved;
  }

  async status(digest: string) {
    const login = this.login;
    const result = await pushStatus(SERVER, digest);
    if (login !== this.login) return;
    if (result.kind === "unauthorized") this.end();
    if (result.kind === "forbidden") this.loseRole();
    if (result.kind === "status") return result.expiresAt;
  }

  async beforeAutomatic(digest: string) {
    if (this.login?.user !== "~") return "proceed" as const;
    const expiry = await this.status(digest);
    if (expiry === undefined) return "defer" as const;
    return expiry === null ? ("clear" as const) : ("proceed" as const);
  }

  async afterOn() {
    const login = this.login;
    if (!login) return;
    localStorage.removeItem("kaoiro:push-consent:v1");
    const worker = await navigator.serviceWorker.getRegistration("/notification-worker/");
    if (
      login !== this.login ||
      !worker ||
      new URL(worker.scope).pathname !== "/notification-worker/"
    )
      return;
    const sub = await worker.pushManager.getSubscription();
    if (!sub || login !== this.login) return;
    const digest = await digestOf(sub.endpoint);
    if (login !== this.login) return;
    let failed = false;
    try {
      const result = await deletePush(SERVER, "", digest);
      if (this.login === login && result.kind === "unauthorized") this.end();
      if (this.login === login && result.kind === "forbidden") this.loseRole();
      failed = result.kind !== "ok";
    } finally {
      if (!(await sub.unsubscribe())) failed = true;
    }
    if (failed) throw Error("Dashboard removal failed");
  }
}
