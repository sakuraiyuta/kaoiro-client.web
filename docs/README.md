# docs

Project documentation. Each subdirectory has its own README index.

| Folder | Contents |
|--------|----------|
| [features.md](features.md) | What the client can do today, with the spec of each function |
| [guides/](guides/) | Design principles, development, deployment |
| [specs/](specs/) | Functional specs by topic |
| [site/](site/README.md) | Proposal for the website, with one sample page |
| [plans/](plans/) | Phase-by-phase implementation plans and status |
| [open-questions/](open-questions/) | Undecided items and blocking questions |
| [adr/](adr/) | Architecture Decision Records |

## Read first

1. [features.md](features.md) — what is built
2. [adr/0005-matter-desk-as-main-screen.md](adr/0005-matter-desk-as-main-screen.md)
   — why the desk is the main screen
3. [guides/design.md](guides/design.md) — the principles of the pages
4. [plans/roadmap.md](plans/roadmap.md) — what comes next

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
| [0008](adr/0008-svelte-panels.md) | Draw fixed v1 panels directly in Svelte | accepted |
| [0009](adr/0009-log-always-on-the-conversation-page.md) | Keep the log on every conversation page that agents lay out | accepted |
<!-- adr-index:end -->
