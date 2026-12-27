declare const __KAOIRO_SERVER__: string;
declare const __APP_VERSION__: string;

/** The origin of the kaoiro server, fixed at build time (ADR-0007). */
export const SERVER = __KAOIRO_SERVER__;
export const VERSION = __APP_VERSION__;
export const SOCKET_URL = `${SERVER.replace(/^http/, "ws")}/client`;
