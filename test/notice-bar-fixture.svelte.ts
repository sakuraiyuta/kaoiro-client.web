import { LOGGED_OUT, type SessionView } from "../src/auth/session";

export class NoticeLogin {
  signedIn = $state(true);
  session = $state.raw<SessionView>({
    kind: "logged_in",
    id: "one",
    user: "fixture:user",
    role: "operator",
    expiresAt: Date.now() + 172_800_000,
    kept: true,
  });

  end() {
    this.signedIn = false;
    this.session = LOGGED_OUT;
  }
}
