import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import type { Repo } from "./db/repo";
export const workspaceContext = new AsyncLocalStorage<{ repo: Repo; guestId: string }>();
