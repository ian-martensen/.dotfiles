import type { ExtensionAPI, ExtensionContext } from "@earendil-works/pi-coding-agent";

const PLAN_TOOLS = new Set(["read", "grep", "find", "ls"]);
const STATE_ENTRY = "agent-mode-state";

type AgentMode = "plan" | "build";

interface PersistedState {
  mode: AgentMode;
  buildTools?: string[];
  knownTools?: string[];
}

export default function agentModes(pi: ExtensionAPI): void {
  let mode: AgentMode = "build";
  let buildTools: string[] = [];

  pi.registerFlag("plan", {
    description: "Start in read-only plan mode",
    type: "boolean",
    default: false,
  });

  function planTools(): string[] {
    const available = new Set(pi.getAllTools().map((tool) => tool.name));
    return [...PLAN_TOOLS].filter((name) => available.has(name));
  }

  function updateStatus(ctx: ExtensionContext): void {
    const label = mode === "plan" ? "PLAN (read-only)" : "BUILD";
    const color = mode === "plan" ? "warning" : "success";
    ctx.ui.setStatus("agent-mode", ctx.ui.theme.fg(color, label));
  }

  function persist(): void {
    pi.appendEntry(STATE_ENTRY, {
      mode,
      buildTools,
      knownTools: pi.getAllTools().map((tool) => tool.name),
    } satisfies PersistedState);
  }

  function setMode(nextMode: AgentMode, ctx: ExtensionContext, notify = true): void {
    if (nextMode === "plan") {
      if (mode === "build") {
        buildTools = pi.getActiveTools();
      }
      mode = "plan";
      pi.setActiveTools(planTools());
    } else {
      mode = "build";
      pi.setActiveTools(buildTools.length > 0 ? buildTools : pi.getActiveTools());
    }

    updateStatus(ctx);
    persist();

    if (notify) {
      ctx.ui.notify(
        mode === "plan"
          ? "Plan mode enabled. Only read, grep, find, and ls are available to the agent."
          : "Build mode enabled. The agent's previous tool permissions were restored.",
        "info",
      );
    }
  }

  pi.registerCommand("plan", {
    description: "Switch the primary agent to read-only plan mode",
    handler: async (_args, ctx) => setMode("plan", ctx),
  });

  pi.registerCommand("build", {
    description: "Switch the primary agent to build mode with write and execution tools",
    handler: async (_args, ctx) => setMode("build", ctx),
  });

  pi.registerCommand("mode", {
    description: "Show or select the primary agent mode",
    handler: async (args, ctx) => {
      const requested = args.trim().toLowerCase();
      if (requested === "plan" || requested === "build") {
        setMode(requested, ctx);
        return;
      }

      if (!ctx.hasUI) {
        ctx.ui.notify(`Current mode: ${mode}`, "info");
        return;
      }

      const choice = await ctx.ui.select(`Current mode: ${mode}`, [
        "plan — read-only exploration",
        "build — full configured tool access",
      ]);
      if (choice?.startsWith("plan")) setMode("plan", ctx);
      if (choice?.startsWith("build")) setMode("build", ctx);
    },
  });

  pi.registerShortcut("ctrl+shift+m", {
    description: "Toggle plan/build mode",
    handler: async (ctx) => setMode(mode === "plan" ? "build" : "plan", ctx),
  });

  // Defense in depth: inactive tools are hidden from the model, and this gate
  // also rejects stale or manually constructed tool calls while in plan mode.
  pi.on("tool_call", async (event) => {
    if (mode === "plan" && !PLAN_TOOLS.has(event.toolName)) {
      return {
        block: true,
        reason: `Plan mode is read-only; tool '${event.toolName}' is unavailable. Switch with /build to make changes.`,
      };
    }
  });

  pi.on("before_agent_start", async (event) => {
    const modePrompt =
      mode === "plan"
        ? `\n\n[PRIMARY AGENT MODE: PLAN]\nExplore and reason about the task using only read-only tools. Do not modify files, execute shell commands, or claim to have made changes. Produce or refine a concrete implementation plan. Ask the user to switch to /build when they want implementation to begin.`
        : `\n\n[PRIMARY AGENT MODE: BUILD]\nYou may implement the requested work using the currently configured tools. Follow any existing plan and verify the resulting changes.`;

    return { systemPrompt: event.systemPrompt + modePrompt };
  });

  pi.on("session_start", async (_event, ctx) => {
    const initiallyActive = pi.getActiveTools();
    buildTools = initiallyActive;

    const lastState = ctx.sessionManager
      .getBranch()
      .filter((entry) => entry.type === "custom" && entry.customType === STATE_ENTRY)
      .at(-1) as { data?: PersistedState } | undefined;

    let stateNeedsMigration = false;
    if (lastState?.data) {
      mode = lastState.data.mode;
      const persistedBuildTools = lastState.data.buildTools?.length ? lastState.data.buildTools : initiallyActive;
      const previouslyKnown = new Set(lastState.data.knownTools ?? persistedBuildTools);
      const newlyAvailable = initiallyActive.filter((tool) => !previouslyKnown.has(tool));
      buildTools = [...new Set([...persistedBuildTools, ...newlyAvailable])];
      stateNeedsMigration = !lastState.data.knownTools || newlyAvailable.length > 0;
    } else if (pi.getFlag("plan") === true) {
      mode = "plan";
      stateNeedsMigration = true;
    }

    if (mode === "plan") {
      pi.setActiveTools(planTools());
    } else {
      pi.setActiveTools(buildTools);
    }
    updateStatus(ctx);
    if (stateNeedsMigration) persist();
  });
}
