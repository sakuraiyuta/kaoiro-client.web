import { getContext, setContext } from "svelte";
import type { WorkspaceApp } from "../workspace-app.svelte";

const KEY = Symbol("app");

export const provideApp = (app: WorkspaceApp) => setContext(KEY, app);
export const useApp = () => getContext<WorkspaceApp>(KEY);
