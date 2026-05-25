/**
 * opencode-model-memory
 *
 * OpenCode TUI plugin — automatically remembers the last selected model
 * for each agent/mode and restores it when you come back.
 *
 * How it works:
 *  1. Listens to `session.next.model.switched`  → saves model-per-agent to KV store
 *  2. Listens to `session.next.agent.switched`   → tracks current agent
 *  3. Listens to `message.updated` (user msg)   → backup save when a message is sent
 *  4. On plugin start                           → reads KV store & writes per-agent
 *     models into opencode.json so next launch uses them as defaults.
 */

import type { TuiPlugin, TuiPluginApi } from "@opencode-ai/plugin/tui";

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

const KV_KEY = "agentModelMap";
const TOAST_DURATION = 3_000; // ms

/* ------------------------------------------------------------------ */
/*  Plugin entry                                                       */
/* ------------------------------------------------------------------ */

const plugin: TuiPlugin = async (api: TuiPluginApi) => {
  // ---- track current agent -----------------------------------------
  let currentAgent: string | null = null;

  // ---- restore saved models on startup ------------------------------
  await restoreModels(api);

  // ---- subscribe: model switched ------------------------------------
  const unsubModel = api.event.on(
    "session.next.model.switched" as any,
    (event: any) => {
      const { id: modelID, providerID } = event.properties;
      if (!currentAgent || !modelID || !providerID) return;
      saveModel(api, currentAgent, `${providerID}/${modelID}`);
    },
  );

  // ---- subscribe: agent switched ------------------------------------
  const unsubAgent = api.event.on(
    "session.next.agent.switched" as any,
    (event: any) => {
      currentAgent = event.properties.agent ?? null;
    },
  );

  // ---- subscribe: user message sent (backup) ------------------------
  const unsubMsg = api.event.on("message.updated" as any, (event: any) => {
    const msg = event.properties.info;
    if (!msg || msg.role !== "user") return;
    const agent = msg.agent;
    const m = msg.model;
    if (!agent || !m?.providerID || !m?.modelID) return;
    saveModel(api, agent, `${m.providerID}/${m.modelID}`);
  });

  // ---- cleanup on dispose -------------------------------------------
  api.lifecycle.onDispose(() => {
    unsubModel();
    unsubAgent();
    unsubMsg();
  });
};

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

/**
 * Persist a single agent→model mapping to the KV store,
 * then update the config file so it survives a restart of OpenCode.
 */
async function saveModel(
  api: TuiPluginApi,
  agent: string,
  model: string,
): Promise<void> {
  try {
    const map = api.kv.get<Record<string, string>>(KV_KEY, {});
    if (map[agent] === model) return; // already known
    map[agent] = model;
    api.kv.set(KV_KEY, map);

    // Also write into runtime config for cross-session persistence
    await updateAgentConfig(api, agent, model);
  } catch (err) {
    console.error(`[model-memory] saveModel failed:`, err);
  }
}

/**
 * Read current config, merge the agent→model mapping, write back.
 */
async function updateAgentConfig(
  api: TuiPluginApi,
  agent: string,
  model: string,
): Promise<void> {
  try {
    const res = await api.client.config.get();
    const current = res.data;
    if (!current) return;
    const agents = { ...(current.agent ?? {}) };
    const existing = agents[agent];
    if (existing?.model === model) return;
    agents[agent] = { ...(existing ?? {}), model };
    await api.client.config.update({
      config: { ...current, agent: agents } as any,
    });
  } catch (err) {
    // Fail silently — config write is best-effort
    console.debug(`[model-memory] config update skipped:`, err);
  }
}

/**
 * On first load: read the KV store and inject all known agent→model
 * mappings into the config so they become defaults.
 */
async function restoreModels(api: TuiPluginApi): Promise<void> {
  const map = api.kv.get<Record<string, string>>(KV_KEY, {});
  const entries = Object.entries(map);
  if (entries.length === 0) return;

  try {
    const res = await api.client.config.get();
    const current = res.data;
    if (!current) return;
    const agents = { ...(current.agent ?? {}) };
    let changed = false;

    for (const [agent, model] of entries) {
      const existing = agents[agent];
      if (existing?.model === model) continue;
      agents[agent] = { ...(existing ?? {}), model };
      changed = true;
    }

    if (!changed) return;

    await api.client.config.update({
      config: { ...current, agent: agents } as any,
    });

    // Give the user a gentle heads-up
    api.ui.toast({
      message: `已恢复 ${entries.length} 个 Agent 的上次模型选择`,
      variant: "info",
      duration: TOAST_DURATION,
    });
  } catch (err) {
    console.debug(`[model-memory] restore skipped:`, err);
  }
}

/* ------------------------------------------------------------------ */
/*  Exports                                                            */
/* ------------------------------------------------------------------ */

export default plugin;
export { plugin as tui };
