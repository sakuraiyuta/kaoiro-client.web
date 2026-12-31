declare const __KAOIRO_SERVER__: string | null;
declare const __APP_VERSION__: string;

/** The device build pins a server. The server bundle uses its own origin. */
export const SERVER = __KAOIRO_SERVER__ ?? location.origin;
export const VERSION = __APP_VERSION__;
export const SOCKET_URL = `${SERVER.replace(/^http/, "ws")}/client`;

export const LEGACY_DASHBOARD = `${SERVER}/index.html`;
