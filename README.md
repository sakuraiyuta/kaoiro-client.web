# kaoiro-client-ng

A next-generation web client for [kaoiro](https://github.com/sakuraiyuta/kaoiro).

The goal is a client where agents can answer with interactive UI, not only
text: question cards with choices, approval buttons, diff views, and similar.
Agents describe the UI as declarative data; the client renders it with its
own components. Agents cannot send executable code.

## Status

Bootstrap only. There is no specification and no code yet. The direction is
recorded in [ADR-0001](docs/adr/0001-a2ui-wire-format-own-catalog.md), and the
decisions needed before a first spec are listed in
[docs/open-questions/](docs/open-questions/README.md).

## Direction

- Wire format: [A2UI](https://a2ui.org/) 1.0 (`createSurface`,
  `updateComponents`, `updateDataModel`, `deleteSurface`, `action`, and the
  function call messages).
- Component catalog: owned by this project and kept small. Agents can place
  only components and functions the catalog registers.
- Upstream dependency is kept replaceable: the project pins the A2UI 1.0
  schema and can keep working on it if upstream development stops.

## Documentation

See [docs/README.md](docs/README.md).

## License

[MIT](LICENSE)
