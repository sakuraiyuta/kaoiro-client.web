# Security Policy

This policy covers kaoiro-client.web, the browser client for
<span style="white-space: nowrap">kaoiro://agents</span>.

## Reporting a vulnerability

Please use [GitHub's private vulnerability reporting for the server project](https://github.com/sakuraiyuta/kaoiro/security) rather than a public issue, so a fix can land before details become public. A report with steps to reproduce is more likely to be addressed. There is no guaranteed response time.

## Scope

The server authenticates accounts, assigns the operator or viewer role, and enforces permissions. The client does not grant roles or replace server-side checks.

The current build uses the device flow from a separate origin, which the server must allow. It does not implement login with the server's session cookie. If a deployment serves the client on the same origin as the bundled dashboard, both pages share browser credentials and storage and must be treated as one trust boundary.

## Supported Versions

No releases have been published for kaoiro-client.web yet, so no released versions are currently supported.
