// @vitest-environment node
import { createHash } from "node:crypto";
import {
  cpSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { build } from "vite";
import { PRODUCT_NAME } from "../src/product";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

function outputOf(result: Awaited<ReturnType<typeof build>>) {
  const built = Array.isArray(result) ? result[0] : result;
  if (!built || !("output" in built)) throw Error("Expected a production build");
  return built.output;
}

type Output = ReturnType<typeof outputOf>;
type Manifest = {
  name: string;
  short_name: string;
  start_url: string;
  scope: string;
  icons: Array<{ src: string }>;
};

function textOf(output: Output, path: string): string {
  const entry = output.find(({ fileName }) => fileName === path);
  if (!entry) throw Error(`Missing output: ${path}`);
  return entry.type === "chunk" ? entry.code : String(entry.source);
}

function scripts(output: Output) {
  return output
    .filter(({ fileName }) => fileName.endsWith(".js"))
    .map(({ fileName }) => textOf(output, fileName))
    .join("\n");
}

function modules(output: Output) {
  return output.flatMap((entry) => (entry.type === "chunk" ? entry.moduleIds : []));
}

function manifest(output: Output) {
  return JSON.parse(textOf(output, "manifest.webmanifest")) as Manifest;
}

function png(path: string) {
  const data = readFileSync(path);
  expect(data.subarray(0, 8)).toEqual(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  let offset = 8;
  const chunks = new Set<string>();
  while (offset + 12 <= data.length) {
    const length = data.readUInt32BE(offset);
    chunks.add(data.toString("ascii", offset + 4, offset + 8));
    offset += length + 12;
  }
  return {
    width: data.readUInt32BE(16),
    height: data.readUInt32BE(20),
    colorType: data[25],
    hasTransparency: chunks.has("tRNS"),
  };
}

function snapshot(dir: string) {
  return Object.fromEntries(
    readdirSync(dir, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map(({ parentPath, name }) => {
        const path = join(parentPath, name);
        return [path, createHash("sha256").update(readFileSync(path)).digest("hex")];
      }),
  );
}

const repo = fileURLToPath(new URL("../", import.meta.url));
const configFile = join(repo, "vite.config.ts");
const deviceOrigin = "https://build-target.test:8443";
let root: string | undefined;
let device: Output;
let bundle: Output;
let originalDist: ReturnType<typeof snapshot>;

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "kaoiro-build-targets-"));
  for (const name of [
    "index.html",
    "src",
    "public",
    "package.json",
    "svelte.config.js",
    "tsconfig.json",
  ]) {
    cpSync(join(repo, name), join(root, name), { recursive: true });
  }
  symlinkSync(join(repo, "node_modules"), join(root, "node_modules"), "dir");
  try {
    vi.stubEnv("KAOIRO_SERVER_ORIGIN", deviceOrigin);
    device = outputOf(await build({ root, configFile, mode: "production", logLevel: "silent" }));
    originalDist = snapshot(join(root, "dist"));

    vi.stubEnv("KAOIRO_SERVER_ORIGIN", undefined);
    bundle = outputOf(await build({ root, configFile, mode: "bundle", logLevel: "silent" }));
  } finally {
    vi.unstubAllEnvs();
  }
}, 30_000);

afterAll(() => {
  if (root) rmSync(root, { recursive: true });
});

it("keeps the device entry, policy and worker in the device build", () => {
  const html = textOf(device, "index.html").replaceAll("&#39;", "'");
  expect(html).toContain("Content-Security-Policy");
  expect(html).toContain(`<title>${PRODUCT_NAME}</title>`);
  expect(html).toContain(`connect-src ${deviceOrigin} wss://build-target.test:8443`);
  expect(html).toContain('href="/icon.svg"');
  expect(html).toContain('href="/manifest.webmanifest"');
  expect(html).toContain('href="/icons/apple-touch-icon.png"');
  expect(modules(device)).toEqual(
    expect.arrayContaining([expect.stringMatching(/\/src\/main\.ts$/)]),
  );
  expect(modules(device)).not.toContainEqual(expect.stringMatching(/\/src\/bundle\.ts$/));
  expect(textOf(device, "notifications.js")).toContain(deviceOrigin);
  expect(scripts(device)).toContain("/oauth/device");
  expect(scripts(device)).toContain("Authorization");
  expect(scripts(device)).not.toContain("/session/new");
  expect(scripts(device)).not.toContain("/session/auth-methods");
});

it("writes the manifest and icons for both builds", () => {
  const css = readFileSync(join(repo, "src/ui/base.css"), "utf8");
  const themeColor = /--mat-edge:\s*(#[0-9a-f]+);/.exec(css)?.[1];
  const backgroundColor = /--mat:\s*(#[0-9a-f]+);/.exec(css)?.[1];
  expect(themeColor).toBeDefined();
  expect(backgroundColor).toBeDefined();

  const expectedIcons = [
    { src: "icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
    { src: "icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    {
      src: "icons/icon-maskable-192.png",
      sizes: "192x192",
      type: "image/png",
      purpose: "maskable",
    },
    {
      src: "icons/icon-maskable-512.png",
      sizes: "512x512",
      type: "image/png",
      purpose: "maskable",
    },
  ];
  const files = [
    ["dist", device],
    ["dist-bundle", bundle],
  ] as const;

  for (const [directory, output] of files) {
    const built = manifest(output);
    const diskManifest = JSON.parse(
      readFileSync(join(root!, directory, "manifest.webmanifest"), "utf8"),
    ) as Manifest;
    expect(diskManifest).toMatchObject({
      name: PRODUCT_NAME,
      short_name: PRODUCT_NAME,
    });
    expect(built).toMatchObject({
      id: "web-client",
      name: PRODUCT_NAME,
      short_name: PRODUCT_NAME,
      start_url: "index.html",
      scope: "./",
      display: "standalone",
      theme_color: themeColor,
      background_color: backgroundColor,
    });
    expect(built.icons).toEqual(expectedIcons);
    for (const address of [built.start_url, built.scope, ...built.icons.map((icon) => icon.src)]) {
      expect(address).not.toMatch(/^(?:\/|[a-z][a-z\d+.-]*:)/i);
    }
    for (const icon of expectedIcons) {
      const image = png(join(root!, directory, icon.src));
      const size = Number(icon.sizes.split("x")[0]);
      expect(image.width).toBe(size);
      expect(image.height).toBe(size);
    }
    const apple = png(join(root!, directory, "icons/apple-touch-icon.png"));
    expect(apple.width).toBe(180);
    expect(apple.height).toBe(180);
    expect(apple.colorType).toBe(2);
    expect(apple.hasTransparency).toBe(false);
  }
});

it("excludes device requests and includes the page worker in the server bundle", () => {
  expect(scripts(bundle)).toContain("/session/new");
  expect(scripts(bundle)).not.toContain("/oauth/device");
  expect(scripts(bundle)).not.toContain("Authorization");
  expect(scripts(bundle)).not.toContain("kaoiro-client-ng.login.");
  expect(scripts(bundle)).not.toContain("/api/push");
  expect(scripts(bundle)).toContain("serviceWorker");
  expect(scripts(bundle)).not.toContain(deviceOrigin);
  expect(bundle.map(({ fileName }) => fileName)).toContain("notifications.js");
  expect(modules(bundle)).toContainEqual(expect.stringMatching(/\/src\/bundle\.ts$/));
  expect(modules(bundle)).not.toContainEqual(expect.stringMatching(/\/src\/main\.ts$/));
});

it("resolves the bundled page assets under the canonical entry", () => {
  const html = textOf(bundle, "index.html");
  expect(html).not.toContain("Content-Security-Policy");
  expect(html).toContain(`<title>${PRODUCT_NAME}</title>`);
  expect(html).toContain('href="./icon.svg"');
  const head = /<script src="\.\/(assets\/own-css-[0-9a-f]{8}\.js)"><\/script>/.exec(html);
  expect(head?.[1]).toBeDefined();
  expect(textOf(bundle, head![1]!)).toContain("adoptedStyleSheets");
  expect(html.indexOf(head![0])).toBeLessThan(html.indexOf('<script type="module"'));
  expect(html).toMatch(/<script type="module"[^>]+src="\.\/assets\//);
  expect(html).toMatch(/<link rel="stylesheet"[^>]+href="\.\/assets\//);
  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
    const url = new URL(match[1]!, "http://server.test:4000/web/index.html");
    expect(url.origin).toBe("http://server.test:4000");
    expect(url.pathname).toMatch(/^\/web\//);
    expect(
      readFileSync(join(root!, "dist-bundle", url.pathname.slice("/web/".length))).length,
    ).toBeGreaterThan(0);
  }
});

it.each(["device", "bundle"])("loads Mermaid with a worker only in the %s build", (name) => {
  const output = name === "device" ? device : bundle;
  expect(modules(output)).not.toContainEqual(expect.stringContaining("mermaid"));
  const files = output.map(({ fileName }) => fileName);
  const worker = files.filter((file) => /^assets\/diagram-worker-[\w-]+\.js$/.test(file));
  expect(worker).toHaveLength(1);
  const page = output.map((entry) => (entry.type === "chunk" ? entry.code : "")).join("\n");
  expect(page).toContain(worker[0]!.slice("assets/".length));
  // Each kind of diagram is a file of its own, and the worker names it only when it needs it.
  const code = textOf(output, worker[0]!);
  expect(code).toMatch(/import\(/);
  expect(code.length).toBeLessThan(700_000);
  expect(files.length).toBeGreaterThan(100);
});

it("emits the service logos as local assets only for the server bundle", () => {
  const logos = [
    ["github", "svg"],
    ["google-light", "png"],
    ["google-dark", "png"],
    ["nextcloud", "svg"],
  ];
  for (const [name, extension] of logos) {
    const pattern = new RegExp(`^assets/${name}-[\\w-]+\\.${extension}$`);
    const emitted = bundle.find(({ fileName }) => pattern.test(fileName));
    expect(emitted, name).toBeDefined();
    expect(modules(device)).not.toContainEqual(expect.stringMatching(name + "\\." + extension));
    expect(device.map(({ fileName }) => fileName)).not.toContainEqual(
      expect.stringMatching(pattern),
    );
    const original = readFileSync(join(repo, "src/ui/provider-logos", `${name}.${extension}`));
    const url = new URL(emitted!.fileName, "http://server.test/web/index.html");
    expect(readFileSync(join(root!, "dist-bundle", url.pathname.slice("/web/".length)))).toEqual(
      original,
    );
  }
});

it("does not alter dist when the server bundle is built after the device build", () => {
  expect(snapshot(join(root!, "dist"))).toEqual(originalDist);
  expect(readFileSync(join(root!, "dist-bundle", "index.html"), "utf8")).toBe(
    textOf(bundle, "index.html"),
  );
});

it("rejects the server bundle when it cannot replace the device entry", async () => {
  const index = join(root!, "index.html");
  const original = readFileSync(index, "utf8");
  const changed = original.replace('src="/src/main.ts"', "src='/src/main.ts'");
  expect(changed).not.toBe(original);
  vi.stubEnv("KAOIRO_SERVER_ORIGIN", undefined);
  try {
    writeFileSync(index, changed);
    await expect(
      build({ root, configFile, mode: "bundle", logLevel: "silent", build: { write: false } }),
    ).rejects.toThrow("Could not replace the device entry for the server bundle");
  } finally {
    writeFileSync(index, original);
    vi.unstubAllEnvs();
  }
});

it("rejects a server origin supplied to the server bundle", async () => {
  vi.stubEnv("KAOIRO_SERVER_ORIGIN", deviceOrigin);
  try {
    await expect(
      build({ mode: "bundle", logLevel: "silent", build: { write: false } }),
    ).rejects.toThrow("The server bundle must not set KAOIRO_SERVER_ORIGIN");
  } finally {
    vi.unstubAllEnvs();
  }
});

it("uses the serving origin and its port for bundled HTTP and WebSocket URLs", async () => {
  vi.stubEnv("KAOIRO_SERVER_ORIGIN", undefined);
  try {
    const output = outputOf(
      await build({
        mode: "bundle",
        logLevel: "silent",
        build: {
          write: false,
          lib: { entry: "src/config.ts", formats: ["iife"], name: "config" },
        },
      }),
    );
    const code = output.find((entry) => entry.type === "chunk");
    expect(code).toBeDefined();
    for (const [origin, ws] of [
      ["http://server.test:4000", "ws://server.test:4000/client"],
      ["https://server.test:8443", "wss://server.test:8443/client"],
    ]) {
      const config: unknown = runInNewContext(`${code!.code}\nconfig`, { location: { origin } });
      expect(config).toMatchObject({ SERVER: origin, SOCKET_URL: ws });
    }
  } finally {
    vi.unstubAllEnvs();
  }
});
