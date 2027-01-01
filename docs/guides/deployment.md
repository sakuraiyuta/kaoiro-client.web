---
title: Deployment
description: What the kaoiro server needs, how to build and serve the client, what its users should know, and what to do about a lost device.
status: accepted
last_updated: 2027-01-01
---

# Deployment

This guide covers the separate-origin device build in
[ADR-0007](../adr/0007-own-origin-device-login.md) and the distribution
procedure for the [same-origin server bundle](../specs/server-bundle.md).

## The kaoiro server

- It is reached over https and runs as a single backend.
- It has an OAuth provider, and it serves its own dashboard. The login of this
  client is approved there.
- `KAOIRO_TRUSTED_WEB_ORIGINS` contains the exact origin of this client, for example
  `https://desk.example.org`. A change needs a restart of the server.

If the origin is missing, the login says that there was no answer. The browser hides
the reason; its console names CORS.

For [notifications with tabs closed](../specs/closed-notifications.md), use a
server that accepts Web Push from separate trusted web clients. Set
`KAOIRO_PUSH_VAPID_KEY_PATH` to a dedicated P-256 private key file on the server
and `KAOIRO_PUSH_CONTACT` to a public HTTPS or mailto contact. Persist
`KAOIRO_PUSH_SUBSCRIPTIONS_PATH` with the other private stores. Follow the
[server instructions](https://github.com/sakuraiyuta/kaoiro/blob/e150079fc15832358f4587f71cc4ad464ac41f5f/docs/reference/configuration/server.md#web-push)
for first use and backups. The exact client origin above must also be the
origin of the worker. Check the response headers of `/notifications.js`
separately, including permission to connect to the server in `connect-src`.

## Build

```sh
KAOIRO_SERVER_ORIGIN=https://kaoiro.example.org pnpm build
```

`dist/` contains static files. A build belongs to one kaoiro server: its address is
in the script and in the content security policy of the page.

## Host

Serve `dist/` from an origin that hosts nothing else, over https, with these headers
on every response:

| Header | Value |
|--------|-------|
| `Content-Security-Policy` | `default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' blob:; manifest-src 'self'; connect-src https://kaoiro.example.org wss://kaoiro.example.org; base-uri 'none'; form-action 'none'; frame-ancestors 'none'` |
| `Cross-Origin-Opener-Policy` | `same-origin` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), display-capture=(), payment=(), usb=(), serial=(), hid=(), midi=()` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `no-referrer` |
| `Strict-Transport-Security` | `max-age=31536000` |

The policy is the one the build wrote into the page, followed by
`frame-ancestors 'none'`: copy it from the `meta` element of `dist/index.html`, where
each `'` is written `&#39;`. The browser applies both, so a header that allows less
than the page needs breaks the client. With a new build, compare them again.
An existing host must add `manifest-src 'self'` to its CSP header; until it does,
only home-screen installation is blocked.

[Diagrams](../specs/diagrams.md) are drawn in a web worker from `assets/`. A worker has the
policy of its own response, so the headers must be on the scripts too. If you add
`worker-src`, it has to allow `'self'`.

Files under `assets/` have their hash in the name and can be cached for a year.
Revalidate `index.html` on every visit (`Cache-Control: no-cache`). `notifications.js` is
the service worker for the [notifications](../specs/notifications.md); serve it from the
origin root as JavaScript with `Cache-Control: no-cache`.
The [manifest and icons](../specs/home-screen.md) must also be revalidated on every
visit. Serve the manifest as `application/manifest+json`.

## Distribute the server bundle

From a clean checkout with the frozen dependencies installed and GNU tar
available, produce a local test archive by supplying the package version
with a `v` prefix.
For example, with package version `0.1.0`:

```sh
node scripts/package-bundle.mjs v0.1.0 ./release-bundle
```

The output directory must be empty or new, with an existing parent. This
command only creates the local archive and its checksum. See the
[server contract](../specs/server-bundle.md#what-a-server-that-ships-this-client-provides)
for the archive layout and the versioned URL to pin. Its `THIRD-PARTY-NOTICES.txt`
has the license of every package in the page and in its workers. The bundle includes
`/web/notifications.js` for page and closed-tab notifications. Configure Web Push
on the server for closed-tab notifications, as described above.

On publication day, configure the version-tag ruleset and immutable
releases with the operator's approval. The operator tags the reviewed
commit with `v<version>` matching its `package.json` and pushes that tag.
The release workflow verifies that checkout and builds the archive. The upload job attaches the
two files to an unpublished release using
[`gh release create --draft --verify-tag`](https://cli.github.com/manual/gh_release_create).
The upload job checks that the tag on GitHub still points to the run's
commit, then records that commit in the draft notes. If a rerun leaves
duplicate drafts, the operator removes the extras before publication.

Before publishing, download both assets from the draft. Compare the bytes
to the successful workflow artifact and then verify the digest and build
identity. For example, from their download directory for `v0.1.0`:

```sh
archive=kaoiro-client.web-0.1.0.tar.gz
sha256sum -c "$archive.sha256"
tar -xOzf "$archive" build-info.json
```

The version and revision must match the reviewed tag and commit. Publish
the draft manually after that check and record the archive SHA-256 for
the independent server image pin.

## Rules for the person

The login cannot tell a genuine entry page from a copy of it, so these are for
everybody who uses the client:

- Open the client from a bookmark, not from a link that somebody sent or that stands
  in a text.
- Approve a login only if you started it yourself just now, and only if both pages
  show the same code.
- On a device that others can open, do not choose to stay logged in.
  Notifications can show names on a locked screen. Turn them off in this
  client before sharing the device. If removal is uncertain, clear this
  site's data in the browser settings.

A look-alike page can ask for a code of its own and lead to the genuine approval
page. This login method cannot prevent that: the approval page does not show which
origin asked, and the name of the client is self-declared.

## A lost device

Logging out removes only the copy in one browser. A token of the device flow lasts
three days after it was issued or last refreshed, and never longer than thirty days
after the first token of that login was issued; whoever holds a copy can refresh it
within that. The server cannot revoke one token. If a device is lost, or a token may
have been copied, the operator of the server can:

1. [Refuse every device token issued so far](https://github.com/sakuraiyuta/kaoiro/blob/c62a6f8d31691d9213b64bcf9fd66f54433ca7db/docs/operations/network-and-login.md#refusing-every-device-token-issued-so-far).
   Every login made with the device flow, by this client, another web client or a
   native client, has to be approved again. Logins to the bundled dashboard stay.
2. Or remove the person from the server's allowlist, which stops their logins at the
   next request on every device. No token is destroyed by this: if the person is added
   again, a token works again if it is still within both limits and was not refused as
   in 1.

Afterwards, look at what was done with the login, such as agents started or settings
changed.
