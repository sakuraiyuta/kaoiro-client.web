# kaoiro-client-ng

A next-generation web client for [kaoiro](https://github.com/sakuraiyuta/kaoiro).

The goal is a client where agents can answer with interactive UI, not only
text: question cards with choices, approval buttons, diff views, and similar.
Agents describe the UI as declarative data; the client renders it with its
own components. Agents cannot send executable code.

It is a full dashboard of its own, next to the reference dashboard bundled with
kaoiro ([ADR-0002](docs/adr/0002-separate-next-generation-dashboard.md)).

## Status

The [first release](docs/specs/first-release.md) is implemented and has not been used in
daily operation yet. The direction is recorded in
[ADR-0001](docs/adr/0001-a2ui-wire-format-own-catalog.md), and the open decisions are
listed in
[docs/open-questions/](docs/open-questions/README.md).

## Direction

Agents send UI in the [A2UI](https://a2ui.org/) 1.0 wire format, limited to a
small catalog owned by this project. The decision and its reasons are in
[ADR-0001](docs/adr/0001-a2ui-wire-format-own-catalog.md).

## Documentation

See [docs/README.md](docs/README.md).

## License

[MIT](LICENSE)
