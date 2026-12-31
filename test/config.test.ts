// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { contentPolicy, serverOrigin } from "../vite.config";

describe("the server address of a build", () => {
  it.each([
    undefined,
    "",
    "kaoiro.example",
    "https://kaoiro.example/",
    "https://kaoiro.example/x",
    "HTTPS://kaoiro.example",
    "https://user@kaoiro.example",
    "https://kaoiro.example; script-src *",
    "http://kaoiro.example",
    "ftp://kaoiro.example",
  ])("refuses %s", (value) => {
    expect(() => serverOrigin(value, true)).toThrow();
  });

  it("allows http only for development", () => {
    expect(serverOrigin("http://localhost:4000", false)).toBe("http://localhost:4000");
    expect(serverOrigin("https://kaoiro.example:8443", true)).toBe("https://kaoiro.example:8443");
  });
});

it("allows connections to the server only", () => {
  const policy = contentPolicy("https://kaoiro.example");
  expect(policy).toContain("default-src 'none'");
  expect(policy).toContain("manifest-src 'self'");
  expect(policy).toContain("connect-src https://kaoiro.example wss://kaoiro.example;");
  expect(policy).not.toMatch(/unsafe|\*/);
});

it("is what the guide tells the host to send, with frame-ancestors added", () => {
  const guide = readFileSync("docs/guides/deployment.md", "utf8");
  const sent = /^\| `Content-Security-Policy` +\| `([^`]+)`/m.exec(guide)?.[1];
  const built = contentPolicy("https://kaoiro.example.org");
  expect(sent).toBe(`${built}; frame-ancestors 'none'`);
});
