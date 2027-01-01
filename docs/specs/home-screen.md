---
title: Add to the home screen
description: The web app manifest, its icons and the policy change that let a phone or computer install the client.
status: draft
last_updated: 2027-01-02
related_specs: [closed-notifications, notifications, connection, phone-layout]
---

# Add to the home screen

A person can add the client to the home screen of a phone, or install it on a computer, and it
then opens in a window of its own. The client that is served alone at the root of an origin has
[notifications with tabs closed](closed-notifications.md), and on iPhone and iPad being on the
home screen is their condition (iOS 16.4 or later).

**Not included:** working offline (nothing is cached and the service worker stays as it is),
and an install button or prompt of the client's own.

The server-bundled build also supports notifications with all tabs closed.
Its worker uses the server's path and scope; see
[bundled notifications](bundled-notifications.md).

## The manifest

`manifest.webmanifest` lies at the root of the build.

| Member | Value |
|--------|-------|
| `id` | `web-client` |
| `name`, `short_name` | kaoiro://agents |
| `start_url` | `index.html` |
| `scope` | `./` |
| `display` | `standalone` |
| `theme_color` | `#1c2b25`, the light `--mat-edge` of the bar |
| `background_color` | `#2f4a3f`, the light `--mat` of the desk |
| `icons` | `icons/icon-192.png` and `icons/icon-512.png` (`any`); `icons/icon-maskable-192.png` and `icons/icon-maskable-512.png` (`maskable`) |

- `start_url`, `scope` and the icons are relative to the manifest. The same file therefore works
  at the root of an origin and below a path of a kaoiro server, and the client names no path.
- Below a path the client is the build for a server (`pnpm build:bundle`), which makes every
  reference of the page relative; the build for a device serves the root of its own origin. The
  links of `index.html` are written from the root, and the bundle build rewrites them.
- A server that ships the client sends `/web` to its canonical entry `/web/index.html`, or the
  relative links of the page would resolve one level up (kaoiro issue 2212).
- `id` is resolved against the origin and holds no name of the product, so the installed app
  stays the same one if the path or the name changes later. The shared `PRODUCT_NAME` value is
  the one place of the product's name; `name` and `short_name` both use it.
- The page links the manifest and `icons/apple-touch-icon.png` (180 × 180, without
  transparency). WebKit
  [states](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) that iOS
  prefers it to the icons of the manifest. Not measured on a device, nor what iOS does with the
  transparent corners of the manifest's icons.
- The icons are the set of the kaoiro logo (kaoiro issue 2214), and the tab icon `icon.svg`
  changes to the same set.
- The two colours copy names of `base.css`. A test keeps them equal.

## Policy and hosting

The content security policy gets `manifest-src 'self'`. Without it `default-src 'none'` blocks
the manifest: the page works and cannot be installed.

- On its own origin the build writes this into the page, and the host has to add it to its header
  ([deployment](../guides/deployment.md)). A host with the old header loses only this function.
- `manifest.webmanifest` and `icons/` are served with `Cache-Control: no-cache`, the manifest as
  `application/manifest+json`.
- A kaoiro server that ships the client needs the same directive for the client's path, serves
  these files there, and takes them from the release archive (kaoiro issue 2212).

## Beside the bundled dashboard

On one origin the two install as two apps: the dashboard is known by its start address `/`, this
client by `id`. They share the login and the storage of the origin, as two tabs do. The scope of
the dashboard is the whole origin, so an installed dashboard may open a link to this client in its
own window.

The dashboard is named `kaoiro`; this client is named kaoiro://agents. Their icons distinguish
them while the dashboard keeps its present one.

## On iPhone and iPad

- iOS keeps the storage of an app on the home screen apart, so expect to log in once more in it.
- The app has no bar of a browser, so each page and window has to offer its own way back.
- Show the advice below only in a secure context when the user agent names
  an iPhone or iPad, or reports a Macintosh with more than one touch point.
  Other secure devices get only the first sentence. An insecure address
  has [its own explanation](dashboard-gaps.md#4-the-words-that-say-why).

| Use | English | Japanese |
|-----|---------|----------|
| Notifications not available | Not available in this browser. On an iPhone or iPad, add this client to the Home Screen and open it from there. | このブラウザでは使えません。iPhone と iPad では、このクライアントをホーム画面に追加してから開いてください。 |

## Differences from the bundled dashboard

| | Bundled dashboard | This client | Why |
|---|---|---|---|
| Addresses in the manifest | From `/` | Relative | It runs on its own origin or below a path |
| `id` | None | Set | One app also after a change of path, and apart from the dashboard |
| Colours | `#14141d` | The bar and the desk of this client | The window looks like the page |
| Icon for iOS | The manifest's | `apple-touch-icon` too | A full square without transparent corners |
| `viewport-fit=cover` | Set, with safe areas | Not set | Without it iOS keeps the page inside the safe area |
| Hint for iPhone and iPad | Names the dashboard | Names this page | The same hint |

## Checked

| Area | Cases | Negative control |
|------|-------|------------------|
| Manifest | The members of the table; no address starts with `/` or a scheme; each icon exists in its stated size; the iOS icon is 180 × 180 and opaque; the colours equal their names | An absolute `start_url`, a missing icon, another colour |
| Build | Both builds contain the files. The check of the bundle that follows every `src` and `href` of the page below its path covers the new links | A link that stays `/manifest.webmanifest` or `/icons/…` in the bundle build |
| Archive | The bundle contains `manifest.webmanifest` and the five PNG files in `icons/`; the allowlist accepts them alongside `icon.svg` | Remove `manifest.webmanifest` from `public/` |
| Policy | The policy of the page has `manifest-src 'self'` | Remove it |
| Chrome | The built page with the header, at the root and below a path: `Page.getAppManifest` reports no error and the icons resolve | The header without `manifest-src`: no manifest is read |
| iPhone, by hand | Add it: name and icon; no browser bar; log in; with the client alone at the root, turn notifications on and receive one; open a link of an agent and come back; each window can be closed | Not automated |

## Change

Files: `public/manifest.webmanifest`, five PNG files in `public/icons/`, `public/icon.svg`,
`index.html`, `vite.config.ts`, `tsconfig.json`, `src/i18n/en.ts`, `src/i18n/ja.ts`,
`scripts/package-bundle.mjs`, `test/build-targets.test.ts`, `test/config.test.ts` and
`test/package-bundle.test.ts`.

Documents that change with it: [deployment](../guides/deployment.md) (header, caching),
[notifications](notifications.md#the-switch) (the words),
[closed notifications](closed-notifications.md) (the manifest), [features](../features.md)
(add to the home screen),
[the security notes of connection](connection.md#security) (the manifest in the policy) and
[server bundle](server-bundle.md) (the files and the directive that a server has to give).
