// @vitest-environment node
// Which windows are wide and which compact: docs/specs/look.md#windows-over-the-page. The kinds
// on the pages are checked where the windows are opened.
import { readdirSync, readFileSync } from "node:fs";
import { parse } from "svelte/compiler";
import { expect, it } from "vitest";

const ui = new URL("../src/ui/", import.meta.url);

interface Node {
  type: string;
  name?: string;
  attributes?: { type: string; name: string; start: number; end: number }[];
}

/** Every `<Dialog>` and `<dialog>` of the components, with what decides its kind. */
function windows(): string[] {
  const found: string[] = [];
  for (const file of readdirSync(ui, { encoding: "utf8", recursive: true })
    .filter((name) => name.endsWith(".svelte"))
    .sort()) {
    const source = readFileSync(new URL(file, ui), "utf8");
    const walk = (value: unknown): void => {
      if (Array.isArray(value)) return value.forEach(walk);
      if (typeof value !== "object" || value === null) return;
      const { type, name, attributes = [] } = value as Node;
      const text = (wanted: string) => {
        const at = attributes.find((one) => one.type === "Attribute" && one.name === wanted);
        return at === undefined ? undefined : source.slice(at.start, at.end);
      };
      if (type === "Component" && name === "Dialog") {
        found.push(`${file}: ${text("compact") ?? text("band") ?? "wide"}`);
      }
      if (type === "RegularElement" && name === "dialog") {
        // Whole names: a class that only ends in "window" gets none of the sizes.
        const marked = (text("class") ?? "").split(/[^\w-]+/).includes("window");
        found.push(`${file}: <dialog>${marked ? " window" : ""}`);
      }
      Object.values(value).forEach(walk);
    };
    walk(parse(source, { modern: true }).fragment);
  }
  return found;
}

it("lists every window with its kind, and no other", () => {
  expect(windows()).toEqual([
    "AgentConversations.svelte: wide",
    'AgentConversations.svelte: band="careful"',
    // The conversation is no window.
    "AgentPanel.svelte: <dialog>",
    "AgentSettings.svelte: wide",
    "AllReports.svelte: wide",
    "CardDialog.svelte: <dialog> window",
    'ClearEarlierLogs.svelte: band="gone"',
    "ClientsDialog.svelte: wide",
    'CloseMatter.svelte: band="careful"',
    "ContinueSession.svelte: wide",
    'ContinueSession.svelte: band="halt"',
    "ConversationRequests.svelte: wide",
    "CookieRoot.svelte: compact",
    "CopyDialog.svelte: wide",
    'DeleteDialog.svelte: band="gone"',
    "Dialog.svelte: <dialog> window",
    'EndAgent.svelte: band="halt"',
    "LeadDialog.svelte: wide",
    "NoticeItems.svelte: wide",
    "OwnCssDialog.svelte: wide",
    "PersonaDetails.svelte: wide",
    'PreviewConfirm.svelte: band={deletes ? "gone" : null}',
    "PushDialog.svelte: wide",
    "QuestionDialog.svelte: <dialog> window",
    'ResetDialog.svelte: band="gone"',
    'ResetSession.svelte: band="gone"',
    'RestartAgent.svelte: band="halt"',
    "RestoreDialog.svelte: wide",
    "SessionEvents.svelte: wide",
    "StartDialog.svelte: wide",
    "StatusHistory.svelte: wide",
    'StatusQuestion.svelte: band="gone"',
    "TitleForm.svelte: compact={goal === null}",
    "UsersDialog.svelte: wide",
  ]);
});
