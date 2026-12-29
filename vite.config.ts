import { readFileSync } from "node:fs";
import { build } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import { defineConfig, type Plugin } from "vitest/config";

const { version } = JSON.parse(readFileSync(new URL("package.json", import.meta.url), "utf8"));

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
    `connect-src ${server} ${server.replace(/^http/, "ws")}`,
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

/** One classic script, including in development and service worker tests. */
export async function notificationScript(server: string) {
  const result = await build({
    configFile: false,
    publicDir: false,
    logLevel: "silent",
    define: { __KAOIRO_SERVER__: JSON.stringify(server), __APP_VERSION__: JSON.stringify(version) },
    build: {
      write: false,
      target: "es2023",
      lib: { entry: "src/notifications.ts", formats: ["iife"], name: "notifications" },
    },
  });
  const output = Array.isArray(result)
    ? result[0]?.output
    : "output" in result
      ? result.output
      : null;
  if (output?.length !== 1 || output[0]?.type !== "chunk")
    throw Error("Expected one worker script");
  return output[0].code;
}

function notifications(server: string): Plugin {
  const fileName = "notifications.js";
  return {
    name: "notifications",
    async generateBundle() {
      this.emitFile({ type: "asset", fileName, source: await notificationScript(server) });
    },
    configureServer(dev) {
      dev.middlewares.use("/" + fileName, (_, res, next) => {
        notificationScript(server).then(
          (code) => res.writeHead(200, { "Content-Type": "text/javascript" }).end(code),
          next,
        );
      });
    },
  };
}

function policy(server: string): Plugin {
  return {
    name: "content-security-policy",
    apply: "build",
    transformIndexHtml: () => [
      {
        tag: "meta",
        attrs: { "http-equiv": "Content-Security-Policy", content: contentPolicy(server) },
        injectTo: "head-prepend",
      },
    ],
  };
}

export default defineConfig(({ command, mode }) => {
  const server =
    mode === "test"
      ? "https://kaoiro.test"
      : serverOrigin(process.env.KAOIRO_SERVER_ORIGIN, command === "build");
  return {
    plugins: [svelte(), policy(server), notifications(server)],
    define: {
      __KAOIRO_SERVER__: JSON.stringify(server),
      __APP_VERSION__: JSON.stringify(version),
    },
    resolve: mode === "test" ? { conditions: ["browser"] } : {},
    build: { target: "es2023", modulePreload: { polyfill: false }, assetsInlineLimit: 0 },
    test: {
      environment: "jsdom",
      include: ["test/**/*.test.ts"],
      setupFiles: "test/setup.ts",
      restoreMocks: true,
    },
  };
});
