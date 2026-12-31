// @vitest-environment node
import { readFileSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it, vi } from "vitest";
import { randomUUID } from "../src/protocol/uuid";

it("returns the native UUID where the browser provides one", () => {
  const known = "01234567-89ab-4cde-8f01-23456789abcd";
  const native = vi.spyOn(crypto, "randomUUID").mockReturnValue(known);
  expect(randomUUID()).toBe(known);
  expect(native).toHaveBeenCalledOnce();
});

it.each([
  [
    "ascending",
    Array.from({ length: 16 }, (_, index) => index),
    "00010203-0405-4607-8809-0a0b0c0d0e0f",
  ],
  ["all bits set", Array<number>(16).fill(0xff), "ffffffff-ffff-4fff-bfff-ffffffffffff"],
])("produces a version 4 UUID with %s bytes without the native method", (_, bytes, expected) => {
  const fill = vi.fn((buffer: Uint8Array) => {
    buffer.set(bytes);
    return buffer;
  });
  vi.stubGlobal("crypto", { getRandomValues: fill });
  try {
    expect(randomUUID()).toBe(expected);
    expect(fill).toHaveBeenCalledWith(expect.any(Uint8Array));
  } finally {
    vi.unstubAllGlobals();
  }
});

it("keeps direct crypto.randomUUID use in the UUID helper and the device worker", () => {
  const src = fileURLToPath(new URL("../src/", import.meta.url));
  const direct = readdirSync(src, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(ts|js|svelte)$/.test(entry.name))
    .map(({ parentPath, name }) => join(parentPath, name))
    .filter((path) => /\bcrypto\s*\??\.\s*randomUUID\b/.test(readFileSync(path, "utf8")))
    .map((path) => relative(src, path).replaceAll("\\", "/"))
    .sort();
  expect(direct).toEqual(["auth/enrollment.ts", "protocol/uuid.ts"]);
});
