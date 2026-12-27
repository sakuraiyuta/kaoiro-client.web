# docs

Project documentation. Each subdirectory has its own README index.

| Folder | Contents |
|--------|----------|
| [specs/](specs/) | Functional specs by topic |
| [plans/](plans/) | Phase-by-phase implementation plans and status |
| [open-questions/](open-questions/) | Undecided items and blocking questions |
| [adr/](adr/) | Architecture Decision Records |

## Read first

1. [adr/0001-a2ui-wire-format-own-catalog.md](adr/0001-a2ui-wire-format-own-catalog.md)
   — why A2UI and an own catalog
2. [adr/0002-separate-next-generation-dashboard.md](adr/0002-separate-next-generation-dashboard.md)
   — relationship to the bundled dashboard
3. [specs/desk.md](specs/desk.md) — the main screen
4. [plans/roadmap.md](plans/roadmap.md) — what comes first
5. [open-questions/README.md](open-questions/README.md) — decisions needed
   before the first spec

## ADR index

<!-- adr-index:start -->
| # | Title | Status |
|---|-------|--------|
| [0001](adr/0001-a2ui-wire-format-own-catalog.md) | Use the A2UI 1.0 wire format with a kaoiro-owned catalog | accepted |
| [0002](adr/0002-separate-next-generation-dashboard.md) | Build a separate next-generation dashboard next to the bundled reference dashboard | accepted |
| [0003](adr/0003-two-kinds-of-question-cards.md) | Treat waiting and non-waiting questions as two kinds of card | accepted |
| [0004](adr/0004-self-contained-question-cards.md) | Keep everything about a question on one card and answer a counter-question with a revision | accepted |
| [0005](adr/0005-matter-desk-as-main-screen.md) | Make the desk of a matter the main screen | accepted |
| [0006](adr/0006-svelte-5.md) | Build the client with Svelte 5 and the official A2UI web components | accepted |
| [0007](adr/0007-own-origin-device-login.md) | Serve the client from its own origin and log in with the device flow | accepted |
<!-- adr-index:end -->
