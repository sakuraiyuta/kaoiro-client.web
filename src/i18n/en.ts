export const en = {
  appName: "kaoiro",
  login: {
    title: "Log in",
    intro: "You approve this client in the kaoiro dashboard.",
    start: "Get a code",
    keep: "Stay logged in on this browser",
    keepNote: "Without this, the login ends when you close the tab.",
    requesting: "Asking for a code…",
    compare: "Approve only if the page shows the same code.",
    open: "Open the approval page",
    left: (minutes: number) =>
      minutes === 1 ? "Valid for 1 more minute" : `Valid for ${minutes} more minutes`,
    cancel: "Cancel",
    ended: "Your login has ended. Please log in again.",
    onlyHere:
      "This tab is logged out. The browser refused to save that, so the logout of the other tabs is not certain. Close them and clear the site data of this client.",
    failures: {
      unavailable: "This server does not offer the login for this client right now.",
      denied: "The login was denied.",
      expired: "The code has expired.",
      invalid: "The server no longer knows this code.",
      network:
        "No answer from the server. It is not reachable, or it does not list this page as a trusted origin.",
    },
  },
  connection: {
    connecting: "Connecting…",
    waiting: "Not connected. Trying again shortly.",
    stale: (time: string) => `Showing the state of ${time}.`,
    retry: "Try now",
    expiring: "The login ends soon. You will have to approve it again.",
  },
  account: { logOut: "Log out", logOutBrowser: "Log out in all tabs of this browser" },
  rooms: {
    lobby: "Lobby",
    unknown: "The list of rooms has not arrived.",
    unknownRoom: "Room not known",
    empty: "Nobody is here.",
    incomplete: "Not everything fitted into the server's message. Some agents are missing.",
  },
  states: {
    idle: "Idle",
    sending: "Sending",
    thinking: "Thinking",
    tool_running: "Using a tool",
    waiting_permission: "Waiting for a permission",
    waiting_question: "Waiting for an answer",
    waiting_input: "Ready",
    done: "Done",
    error: "Error",
    disconnected: "Not connected",
  } as Record<string, string>,
  language: "Language",
};

export type Messages = typeof en;
