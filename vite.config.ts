import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build, type CSSOptions, type ViteDevServer } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, type Plugin } from "vitest/config";
import { PRODUCT_NAME } from "./src/product.ts";

const { version } = JSON.parse(readFileSync(new URL("package.json", import.meta.url), "utf8"));
const cookiePush = fileURLToPath(new URL("./src/auth/push-cookie.ts", import.meta.url));
const pushAlias = [{ find: /^\.\.?(?:\/\.\.)*\/auth\/push$/, replacement: cookiePush }];

/** Refuses a server address that the policy or the login could not use. */
export function serverOrigin(value: string | undefined, build: boolean): string {
  if (value === undefined || value === "") {
    throw new Error("Set KAOIRO_SERVER_ORIGIN, for example https://kaoiro.example.org");
  }
  const url = URL.canParse(value) ? new URL(value) : null;
  if (url === null || url.origin !== value || !["https:", "http:"].includes(url.protocol)) {
    throw new Error(`KAOIRO_SERVER_ORIGIN has to be an origin without a path: ${value}`);
  }
  if (build && url.protocol !== "https:" && url.hostname !== "localhost") {
    throw new Error("KAOIRO_SERVER_ORIGIN has to use https in a build, except for localhost");
  }
  return url.origin;
}

export function contentPolicy(server: string): string {
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' blob:",
    "manifest-src 'self'",
    `connect-src ${server} ${server.replace(/^http/, "ws")}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

/** One classic script, for where a module would come too late or not at all. */
async function classicScript(entry: string, define: Record<string, string> = {}, bundled = false) {
  const result = await build({
    configFile: false,
    publicDir: false,
    logLevel: "silent",
    define,
    resolve: { alias: bundled ? pushAlias : [] },
    build: {
      write: false,
      target: "es2023",
      lib: { entry, formats: ["iife"], name: "script" },
    },
  });
  const output = Array.isArray(result)
    ? result[0]?.output
    : "output" in result
      ? result.output
      : null;
  if (output?.length !== 1 || output[0]?.type !== "chunk") throw Error("Expected one script");
  return output[0].code;
}

/** Including in development and service worker tests. */
export const notificationScript = (server: string | null) =>
  classicScript(
    "src/notifications.ts",
    {
      __KAOIRO_SERVER__: JSON.stringify(server),
      __APP_VERSION__: JSON.stringify(version),
      __BUNDLED__: JSON.stringify(server === null),
    },
    server === null,
  );

/** The development server makes the script when it is asked for. */
function serve(dev: ViteDevServer, path: string, script: () => Promise<string>): void {
  dev.middlewares.use(path, (_, res, next) => {
    script().then(
      (code) => res.writeHead(200, { "Content-Type": "text/javascript" }).end(code),
      next,
    );
  });
}

function notifications(server: string | null): Plugin {
  const fileName = "notifications.js";
  return {
    name: "notifications",
    async generateBundle() {
      this.emitFile({ type: "asset", fileName, source: await notificationScript(server) });
    },
    configureServer(dev) {
      serve(dev, "/" + fileName, () => notificationScript(server));
    },
  };
}

function appManifest(): Plugin {
  const appNamePlaceholder = JSON.stringify("__APP_NAME__");
  const source = () => {
    const template = readFileSync(new URL("public/manifest.webmanifest", import.meta.url), "utf8");
    if (template.split(appNamePlaceholder).length !== 3)
      throw Error("Expected two app-name placeholders in the manifest");
    return template.replaceAll(appNamePlaceholder, JSON.stringify(PRODUCT_NAME));
  };
  return {
    name: "app-manifest",
    configureServer(dev) {
      dev.middlewares.use("/manifest.webmanifest", (req, res, next) => {
        if (req.method !== "GET" && req.method !== "HEAD") return next();
        try {
          const manifest = source();
          res.writeHead(200, {
            "Cache-Control": "no-cache",
            "Content-Type": "application/manifest+json",
          });
          res.end(req.method === "HEAD" ? undefined : manifest);
        } catch (error) {
          next(error);
        }
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "manifest.webmanifest", source: source() });
    },
  };
}

/**
 * The policy of the page in a build, and right after it the script that applies a person's own
 * CSS. That one is read before the client.
 */
function head(server: string | null): Plugin {
  const script = () => classicScript("src/own-css-head.ts");
  let src = "/own-css.js";
  return {
    name: "page-head",
    configureServer(dev) {
      serve(dev, src, script);
    },
    async generateBundle() {
      const source = await script();
      const hash = createHash("sha256").update(source).digest("hex").slice(0, 8);
      const fileName = `assets/own-css-${hash}.js`;
      src = `${server === null ? "./" : "/"}${fileName}`;
      this.emitFile({ type: "asset", fileName, source });
    },
    transformIndexHtml: {
      order: "post",
      handler(html, { server: dev }) {
        const injectTo = "head-prepend" as const;
        const own = { tag: "script", attrs: { src }, injectTo };
        const namedHtml = html.replaceAll("%APP_NAME%", PRODUCT_NAME);
        if (dev || server === null) return { html: namedHtml, tags: [own] };
        const policy = {
          "http-equiv": "Content-Security-Policy",
          content: contentPolicy(server),
        };
        return { html: namedHtml, tags: [{ tag: "meta", attrs: policy, injectTo }, own] };
      },
    },
  };
}

const bundleEntry: Plugin = {
  name: "bundle-entry",
  transformIndexHtml: {
    order: "pre",
    handler(html) {
      const bundled = html.replace('src="/src/main.ts"', 'src="/src/bundle.ts"');
      if (bundled === html)
        throw new Error("Could not replace the device entry for the server bundle");
      return bundled;
    },
  },
};

/** All the CSS of the client is in one cascade layer, so that a person's own CSS wins. */
const clientLayer: NonNullable<Extract<CSSOptions["postcss"], object>["plugins"]>[number] = {
  postcssPlugin: "client-layer",
  OnceExit(root, { AtRule }) {
    const layer = new AtRule({ name: "layer", params: "client" });
    layer.append(root.nodes);
    root.append(layer);
  },
};

export default defineConfig(({ command, mode }) => {
  const bundled = mode === "bundle";
  if (bundled && process.env.KAOIRO_SERVER_ORIGIN) {
    throw new Error("The server bundle must not set KAOIRO_SERVER_ORIGIN");
  }
  const server = bundled
    ? null
    : mode === "test"
      ? "https://kaoiro.test"
      : serverOrigin(process.env.KAOIRO_SERVER_ORIGIN, command === "build");
  return {
    base: bundled ? "./" : "/",
    plugins: [
      svelte(),
      head(server),
      appManifest(),
      ...(bundled ? [bundleEntry] : []),
      notifications(server),
    ],
    css: { postcss: { plugins: [clientLayer] } },
    define: {
      __KAOIRO_SERVER__: JSON.stringify(server),
      __APP_VERSION__: JSON.stringify(version),
    },
    resolve: {
      ...(mode === "test" ? { conditions: ["browser"] } : {}),
      alias: bundled ? pushAlias : [],
    },
    // As modules, so that a diagram loads only its own kind.
    worker: { format: "es" },
    build: {
      outDir: bundled ? "dist-bundle" : "dist",
      target: "es2023",
      modulePreload: { polyfill: false },
      assetsInlineLimit: 0,
    },
    test: {
      environment: "jsdom",
      include: ["test/**/*.test.ts"],
      setupFiles: "test/setup.ts",
      restoreMocks: true,
    },
  };
});
