import { loadConfig, type RunMode } from "@/config/env";
import { createProvider } from "@/infrastructure/llm/create-provider";
import { getAppDatabase } from "./app-database";
import type { PipelineDeps } from "./process-email";

/*
 * Everything the running app needs to process emails: the database, the provider
 * chosen by the configuration (LLM or Replay mode) and the model. Pages and Server
 * Actions get it from here, so they never touch infrastructure directly.
 */

export type AppContext = PipelineDeps & { mode: RunMode };

export function getAppContext(): AppContext {
  const config = loadConfig();
  return { db: getAppDatabase(), provider: createProvider(config), model: config.model, mode: config.mode };
}
