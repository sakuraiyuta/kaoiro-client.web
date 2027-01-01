import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { lstat, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { build } from "vite";

const PUBLIC_ENTRIES = ["icon.svg", "manifest.webmanifest", "icons"];
const PUBLIC_ICONS = [
  "apple-touch-icon.png",
  "icon-192.png",
  "icon-512.png",
  "icon-maskable-192.png",
  "icon-maskable-512.png",
];
const BUILT_ENTRIES = ["index.html", "notifications.js", "assets", ...PUBLIC_ENTRIES];
const NOTICES = "THIRD-PARTY-NOTICES.txt";
const require = createRequire(import.meta.url);

async function requiredText(path) {
  const text = await readFile(path, "utf8");
  if (!text.trim()) throw new Error(`Empty required text: ${path}`);
  return text;
}

function packageRoot(moduleId) {
  const delimiter = "/node_modules/";
  const end = moduleId.lastIndexOf(delimiter);
  if (end < 0 || moduleId.startsWith("\0")) return undefined;
  const start = end + delimiter.length;
  const parts = moduleId.slice(start).split("/");
  const name = parts.slice(0, parts[0].startsWith("@") ? 2 : 1).join("/");
  return moduleId.slice(0, start) + name;
}

async function packageNotice(dir) {
  const { name, version } = JSON.parse(await readFile(join(dir, "package.json"), "utf8"));
  const label = `${name}@${version}`;
  const entries = await readdir(dir, { withFileTypes: true });
  const texts = entries
    .filter(
      (entry) =>
        entry.isFile() &&
        /^(?:(?:third-party-)?licen[cs]e|copying|notice|third_party_notices)/i.test(entry.name),
    )
    .map((entry) => entry.name)
    .sort();
  if (!texts.some((file) => /^(licen[cs]e|copying)/i.test(file))) {
    throw new Error(`Missing license for ${label}`);
  }
  const sections = await Promise.all(
    texts.map(
      async (file) => `--- ${file} ---\n${(await requiredText(join(dir, file))).trimEnd()}`,
    ),
  );
  return `=== ${label} ===\n${sections.join("\n\n")}`;
}

async function notices(output) {
  const vite = require.resolve("vite/package.json");
  const rolldown = createRequire(vite).resolve("rolldown/package.json");
  // The tools can emit helpers that have no module ID of their own.
  const roots = new Set([dirname(vite), dirname(rolldown)]);
  for (const file of output) {
    if (file.type !== "chunk") continue;
    for (const id of file.moduleIds) {
      const dir = packageRoot(id);
      if (dir !== undefined) roots.add(dir);
    }
  }
  const notices = (await Promise.all([...roots].map(packageNotice))).sort();
  return [(await requiredText(NOTICES)).trimEnd(), ...new Set(notices)].join("\n\n") + "\n";
}

async function checkPublicInputs() {
  const entries = await readdir("public");
  for (const name of PUBLIC_ENTRIES) {
    if (!entries.includes(name)) throw new Error(`Missing public input: ${name}`);
  }
  for (const name of entries) {
    if (!PUBLIC_ENTRIES.includes(name)) throw new Error(`Unexpected public input: ${name}`);
  }
  const icons = await readdir(join("public", "icons"));
  for (const name of PUBLIC_ICONS) {
    if (!icons.includes(name)) throw new Error(`Missing public input: icons/${name}`);
  }
  for (const name of icons) {
    if (!PUBLIC_ICONS.includes(name)) {
      throw new Error(`Unexpected public input: icons/${name}`);
    }
  }
}

async function checkBuiltInputs(stage, output) {
  const entries = await readdir(stage);
  for (const name of BUILT_ENTRIES) {
    if (!entries.includes(name)) throw new Error(`Missing built input: ${name}`);
  }
  for (const name of entries) {
    if (!BUILT_ENTRIES.includes(name)) throw new Error(`Unexpected built input: ${name}`);
  }
  if (!(await lstat(join(stage, "assets"))).isDirectory()) {
    throw new Error("Expected a built assets directory");
  }
  const icons = await readdir(join(stage, "icons"));
  for (const name of PUBLIC_ICONS) {
    if (!icons.includes(name)) throw new Error(`Missing built input: icons/${name}`);
  }
  for (const name of icons) {
    if (!PUBLIC_ICONS.includes(name)) {
      throw new Error(`Unexpected built input: icons/${name}`);
    }
  }
  for (const { fileName } of output) {
    if (!(await lstat(join(stage, fileName))).isFile()) {
      throw new Error(`Expected a built file: ${fileName}`);
    }
  }
}

async function packageBundle(tag, target) {
  const { version } = JSON.parse(await readFile("package.json", "utf8"));
  if (typeof version !== "string" || !/^\d+\.\d+\.\d+(?:[-+][\w.+-]+)?$/.test(version)) {
    throw new Error("Expected a package version usable in the archive name");
  }
  if (tag !== `v${version}`) {
    throw new Error(`Tag ${tag} does not match package version ${version}`);
  }
  const revision = execFileSync("git", ["rev-parse", "--verify", "HEAD"], {
    encoding: "utf8",
  }).trim();
  if (!/^[0-9a-f]{40}$/.test(revision)) throw new Error("Expected a 40-digit Git revision");

  const destination = resolve(target);
  const temp = await mkdtemp(join(dirname(destination), ".package-bundle-"));
  try {
    const stage = join(temp, "site");
    const artifacts = join(temp, "artifacts");
    await mkdir(artifacts);
    await checkPublicInputs();
    process.env.NODE_ENV = "production";
    // The output of the page has the files of a worker, but not which modules are in them.
    const workers = [];
    const collect = {
      name: "collect-workers",
      generateBundle: (_, bundle) => void workers.push(...Object.values(bundle)),
    };
    const result = await build({
      mode: "bundle",
      worker: { plugins: () => [collect] },
      build: { outDir: stage, emptyOutDir: true },
    });
    const output = [result].flat().flatMap(({ output }) => output);
    await checkBuiltInputs(stage, output);
    await writeFile(join(stage, NOTICES), await notices([...output, ...workers]));
    await writeFile(join(stage, "LICENSE"), await requiredText("LICENSE"));
    await writeFile(
      join(stage, "build-info.json"),
      JSON.stringify({ version, revision }, null, 2) + "\n",
    );

    const name = `kaoiro-client.web-${version}.tar.gz`;
    const archive = join(artifacts, name);
    execFileSync("tar", [
      "--owner=0",
      "--group=0",
      "--numeric-owner",
      "--mode=go-w",
      "-czf",
      archive,
      "-C",
      stage,
      ...BUILT_ENTRIES,
      "build-info.json",
      "LICENSE",
      NOTICES,
    ]);
    const digest = createHash("sha256")
      .update(await readFile(archive))
      .digest("hex");
    await writeFile(join(artifacts, name + ".sha256"), `${digest}  ${name}\n`);

    await rename(artifacts, destination);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
}

const [tag, target] = process.argv.slice(2);
if (!tag || !target || process.argv.length !== 4) {
  throw new Error("Usage: node scripts/package-bundle.mjs v<version> <output-directory>");
}
await packageBundle(tag, target);
