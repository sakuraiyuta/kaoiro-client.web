// @vitest-environment node
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

const root = fileURLToPath(new URL("../", import.meta.url));
const script = join(root, "scripts/package-bundle.mjs");
const { version } = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const tag = `v${version}`;
const archiveName = `kaoiro-client.web-${version}.tar.gz`;
const noticesName = "THIRD-PARTY-NOTICES.txt";
const expectedIcons = [
  "apple-touch-icon.png",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-192.png",
  "icon-maskable-512.png",
];
let temp: string;
let target: string;

beforeEach(() => {
  temp = mkdtempSync(join(tmpdir(), "kaoiro-package-bundle-"));
  target = join(temp, "release");
});
afterEach(() => rmSync(temp, { recursive: true, force: true }));

function run(tag: string, cwd = root) {
  const env = { ...process.env };
  delete env.KAOIRO_SERVER_ORIGIN;
  return spawnSync(process.execPath, [script, tag, target], { cwd, env, encoding: "utf8" });
}

function fixture() {
  const dir = join(temp, "repo");
  mkdirSync(dir);
  for (const file of [
    "src",
    "public",
    "index.html",
    "vite.config.ts",
    "tsconfig.json",
    "svelte.config.js",
    "package.json",
    "LICENSE",
    noticesName,
  ]) {
    cpSync(join(root, file), join(dir, file), { recursive: true });
  }
  mkdirSync(join(dir, "node_modules"));
  for (const entry of readdirSync(join(root, "node_modules"))) {
    symlinkSync(join(root, "node_modules", entry), join(dir, "node_modules", entry));
  }
  execFileSync("git", ["init", "--quiet", dir]);
  execFileSync("git", [
    "-C",
    dir,
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.test",
    "-c",
    "core.hooksPath=/dev/null",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "--allow-empty",
    "--quiet",
    "-m",
    "Fixture",
  ]);
  return dir;
}

it("packages the real bundle with the checkout identity and license texts", async () => {
  const result = run(tag);
  expect(result.status, result.stderr).toBe(0);
  expect(readdirSync(target).sort()).toEqual([archiveName, archiveName + ".sha256"]);
  const archive = join(target, archiveName);
  const members = execFileSync("tar", ["-tzf", archive], { encoding: "utf8" }).trim().split("\n");
  const publicEntries = readdirSync(join(root, "public"));
  expect([...new Set(members.map((path) => path.split("/")[0]))].sort()).toEqual(
    [
      "index.html",
      "notifications.js",
      "assets",
      ...publicEntries,
      "build-info.json",
      "LICENSE",
      noticesName,
    ].sort(),
  );
  const expectedPublicFiles = [
    "manifest.webmanifest",
    ...expectedIcons.map((name) => `icons/${name}`),
  ];
  expect(members).toEqual(expect.arrayContaining(expectedPublicFiles));
  expect(members.some((path) => /^assets\/.+\.js$/.test(path))).toBe(true);
  expect(members).toContain("notifications.js");
  const listing = execFileSync("tar", ["-tvzf", archive], { encoding: "utf8" }).trim();
  for (const row of listing.split("\n")) {
    expect(row).toMatch(/^[-d][r-][w-][x-][r-]-[x-][r-]-[x-]\s+0\/0\s+/);
  }

  const member = (path: string) =>
    execFileSync("tar", ["-xOzf", archive, path], { encoding: "utf8" });
  const head = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
  expect(JSON.parse(member("build-info.json"))).toEqual({ version, revision: head });
  expect(member("LICENSE")).toBe(readFileSync(join(root, "LICENSE"), "utf8"));

  const digest = createHash("sha256").update(readFileSync(archive)).digest("hex");
  expect(readFileSync(archive + ".sha256", "utf8")).toBe(`${digest}  ${archiveName}\n`);

  // Ask Vite separately which installed packages made it into the build.
  let resultWithLicenses: Awaited<ReturnType<typeof build>>;
  vi.stubEnv("NODE_ENV", "production");
  try {
    resultWithLicenses = await build({
      root,
      mode: "bundle",
      logLevel: "silent",
      build: { write: false, license: { fileName: "licenses.json" } },
    });
  } finally {
    vi.unstubAllEnvs();
  }
  const built = Array.isArray(resultWithLicenses) ? resultWithLicenses[0] : resultWithLicenses;
  if (!built || !("output" in built)) throw new Error("Expected production bundle output");
  for (const entry of built.output) {
    if (entry.type === "chunk") expect(member(entry.fileName)).toBe(entry.code);
  }
  const licenses = built.output.find((entry) => entry.fileName === "licenses.json");
  if (licenses?.type !== "asset") throw new Error("Missing Vite license record");
  const shipped = JSON.parse(String(licenses.source)) as { name: string; version: string }[];
  expect(shipped.map(({ name }) => name)).toContain("svelte");
  const notices = member(noticesName);
  expect(notices.startsWith(readFileSync(join(root, noticesName), "utf8").trimEnd())).toBe(true);
  expect(notices).toContain("DOMPurify (c) Cure53 and other contributors.");
  expect(notices).toContain("This distribution uses DOMPurify under Apache-2.0.");
  for (const dependency of shipped) {
    expect(notices).toContain(`=== ${dependency.name}@${dependency.version} ===`);
  }
  const require = createRequire(import.meta.url);
  const vite = require.resolve("vite/package.json");
  const rolldown = createRequire(vite).resolve("rolldown/package.json");
  expect(notices).toContain(
    readFileSync(join(dirname(rolldown), "THIRD-PARTY-LICENSE"), "utf8").trimEnd(),
  );
  for (const manifest of [require.resolve("svelte/package.json"), vite, rolldown]) {
    const { name, version } = JSON.parse(readFileSync(manifest, "utf8"));
    const license = readdirSync(dirname(manifest)).find((file) =>
      /^license(?:\.md)?$/i.test(file),
    )!;
    expect(notices).toContain(`=== ${name}@${version} ===`);
    expect(notices).toContain(readFileSync(join(dirname(manifest), license), "utf8").trimEnd());
  }

  // What a worker loads is in no record of the page.
  const mermaid = dirname(createRequire(import.meta.url).resolve("mermaid/package.json"));
  const { dependencies } = JSON.parse(readFileSync(join(mermaid, "package.json"), "utf8"));
  expect(Object.keys(dependencies).length).toBeGreaterThan(30);
  for (const [name, version] of Object.entries({ mermaid: "13.0.0", ...dependencies })) {
    expect(notices).toContain(`=== ${name}@${version} ===\n--- LICENSE ---\n`);
  }
  expect(notices).toContain(readFileSync(join(mermaid, "THIRD_PARTY_NOTICES"), "utf8").trimEnd());
  expect(notices).toContain("d3-sankey is used under the\nBSD 3-Clause License:");
}, 30_000);

it("refuses a tag that does not match the package version", () => {
  const result = run(tag + "-mismatch");
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("does not match package version");
  expect(readdirSync(temp)).toEqual([]);
});

it("refuses a shipped dependency with no license", () => {
  const dir = fixture();
  const dep = join(dir, "node_modules/fixture-unlicensed");
  mkdirSync(dep);
  writeFileSync(
    join(dep, "package.json"),
    JSON.stringify({
      name: "fixture-unlicensed",
      version: "1.0.0",
      type: "module",
      main: "index.js",
    }),
  );
  writeFileSync(join(dep, "index.js"), "globalThis.fixtureUnlicensed = true;\n");
  const entry = join(dir, "src/bundle.ts");
  writeFileSync(entry, 'import "fixture-unlicensed";\n' + readFileSync(entry, "utf8"));
  const result = run(tag, dir);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("Missing license for fixture-unlicensed@1.0.0");
  expect(readdirSync(temp)).toEqual(["repo"]);
}, 30_000);

it.each([
  ["missing", "Missing public input: icon.svg"],
  ["unexpected", "Unexpected public input: assets"],
  ["unexpected icon", "Unexpected public input: icons/extra.png"],
])(
  "refuses a build with a %s public file",
  (kind, message) => {
    const dir = fixture();
    if (kind === "missing") rmSync(join(dir, "public/icon.svg"));
    else if (kind === "unexpected") {
      mkdirSync(join(dir, "public/assets"));
      writeFileSync(join(dir, "public/assets/extra.txt"), "fixture");
    } else {
      writeFileSync(join(dir, "public/icons/extra.png"), "fixture");
    }
    const result = run(tag, dir);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(message);
    expect(readdirSync(temp)).toEqual(["repo"]);
  },
  30_000,
);

it("refuses a missing public manifest before building", () => {
  const dir = fixture();
  rmSync(join(dir, "public/manifest.webmanifest"));
  const result = run(tag, dir);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("Missing public input: manifest.webmanifest");
  expect(readdirSync(temp)).toEqual(["repo"]);
});

it("refuses a missing public icon before building", () => {
  const dir = fixture();
  rmSync(join(dir, "public/icons/icon-maskable-512.png"));
  const result = run(tag, dir);
  expect(result.status).toBe(1);
  expect(result.stderr).toContain("Missing public input: icons/icon-maskable-512.png");
  expect(readdirSync(temp)).toEqual(["repo"]);
});
