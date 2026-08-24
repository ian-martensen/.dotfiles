import { spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import type { ThinkingLevel } from "@earendil-works/pi-agent-core";
import type { Message } from "@earendil-works/pi-ai";
import {
  type ExtensionAPI,
  getAgentDir,
  getMarkdownTheme,
  keyHint,
} from "@earendil-works/pi-coding-agent";
import { Container, Markdown, Spacer, Text } from "@earendil-works/pi-tui";
import { Type } from "typebox";
import { type AgentConfig, discoverAgents } from "./agents.ts";

const MAX_MODEL_OUTPUT_BYTES = 50 * 1024;

interface UsageStats {
  input: number;
  output: number;
  cacheRead: number;
  cacheWrite: number;
  cost: number;
  contextTokens: number;
  turns: number;
}

interface SubagentDetails {
  agent: string;
  task: string;
  messages: Message[];
  stderr: string;
  exitCode: number;
  model?: string;
  stopReason?: string;
  errorMessage?: string;
  usage: UsageStats;
}

interface DispatchDefaults {
  model?: string;
  thinkingLevel?: ThinkingLevel;
}

function emptyUsage(): UsageStats {
  return { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, cost: 0, contextTokens: 0, turns: 0 };
}

function finalOutput(messages: Message[]): string {
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (message.role !== "assistant") continue;
    for (const part of message.content) {
      if (part.type === "text") return part.text;
    }
  }
  return "";
}

function truncateForParent(output: string): string {
  const bytes = Buffer.byteLength(output, "utf8");
  if (bytes <= MAX_MODEL_OUTPUT_BYTES) return output;

  let end = Math.min(output.length, MAX_MODEL_OUTPUT_BYTES);
  while (Buffer.byteLength(output.slice(0, end), "utf8") > MAX_MODEL_OUTPUT_BYTES) end--;
  return `${output.slice(0, end)}\n\n[Output truncated from ${bytes} bytes. The complete review remains available in the expanded tool result.]`;
}

function formatCount(value: number): string {
  if (value < 1_000) return String(value);
  if (value < 1_000_000) return `${(value / 1_000).toFixed(value < 10_000 ? 1 : 0)}k`;
  return `${(value / 1_000_000).toFixed(1)}M`;
}

function formatUsage(usage: UsageStats, model?: string): string {
  const values = [`${usage.turns} turn${usage.turns === 1 ? "" : "s"}`];
  if (usage.input) values.push(`↑${formatCount(usage.input)}`);
  if (usage.output) values.push(`↓${formatCount(usage.output)}`);
  if (usage.cacheRead) values.push(`R${formatCount(usage.cacheRead)}`);
  if (usage.cacheWrite) values.push(`W${formatCount(usage.cacheWrite)}`);
  if (usage.cost) values.push(`$${usage.cost.toFixed(4)}`);
  if (usage.contextTokens) values.push(`ctx:${formatCount(usage.contextTokens)}`);
  if (model) values.push(model);
  return values.join(" ");
}

function piInvocation(args: string[]): { command: string; args: string[] } {
  const currentScript = process.argv[1];
  if (currentScript && !currentScript.startsWith("/$bunfs/root/") && fs.existsSync(currentScript)) {
    return { command: process.execPath, args: [currentScript, ...args] };
  }

  const executable = path.basename(process.execPath).toLowerCase();
  return /^(node|bun)(\.exe)?$/.test(executable)
    ? { command: "pi", args }
    : { command: process.execPath, args };
}

async function runAgent(
  agent: AgentConfig,
  task: string,
  cwd: string,
  defaults: DispatchDefaults,
  signal: AbortSignal | undefined,
  onUpdate: ((details: SubagentDetails) => void) | undefined,
): Promise<SubagentDetails> {
  const args = ["--mode", "json", "-p", "--no-session"];
  const inheritsModel = !agent.model;
  const model = agent.model ?? defaults.model;
  if (model) args.push("--model", model);
  if (inheritsModel && defaults.thinkingLevel) args.push("--thinking", defaults.thinkingLevel);
  if (agent.tools?.length) args.push("--tools", agent.tools.join(","));

  const tempDir = await fs.promises.mkdtemp(path.join(os.tmpdir(), "pi-subagent-"));
  const promptPath = path.join(tempDir, "system-prompt.md");
  await fs.promises.writeFile(promptPath, agent.systemPrompt, { encoding: "utf8", mode: 0o600 });
  args.push("--append-system-prompt", promptPath, `Task: ${task}`);

  const details: SubagentDetails = {
    agent: agent.name,
    task,
    messages: [],
    stderr: "",
    exitCode: 0,
    model,
    usage: emptyUsage(),
  };

  try {
    const invocation = piInvocation(args);
    details.exitCode = await new Promise<number>((resolve) => {
      const child = spawn(invocation.command, invocation.args, {
        cwd,
        shell: false,
        stdio: ["ignore", "pipe", "pipe"],
      });
      let stdout = "";
      let aborted = false;
      let killTimer: NodeJS.Timeout | undefined;

      const emit = () => onUpdate?.({ ...details, messages: [...details.messages], usage: { ...details.usage } });
      const processLine = (line: string) => {
        if (!line.trim()) return;
        try {
          const event = JSON.parse(line);
          if ((event.type === "message_end" || event.type === "tool_result_end") && event.message) {
            const message = event.message as Message;
            details.messages.push(message);
            if (message.role === "assistant") {
              details.usage.turns++;
              const usage = message.usage;
              if (usage) {
                details.usage.input += usage.input || 0;
                details.usage.output += usage.output || 0;
                details.usage.cacheRead += usage.cacheRead || 0;
                details.usage.cacheWrite += usage.cacheWrite || 0;
                details.usage.cost += usage.cost?.total || 0;
                details.usage.contextTokens = usage.totalTokens || 0;
              }
              details.model ||= message.model;
              details.stopReason = message.stopReason;
              details.errorMessage = message.errorMessage;
            }
            emit();
          }
        } catch {
          // JSON mode should emit one object per line; ignore unrelated stdout.
        }
      };

      child.stdout.on("data", (chunk) => {
        stdout += chunk.toString();
        const lines = stdout.split("\n");
        stdout = lines.pop() ?? "";
        for (const line of lines) processLine(line);
      });
      child.stderr.on("data", (chunk) => {
        details.stderr += chunk.toString();
      });
      child.on("error", (error) => {
        details.errorMessage = error.message;
      });
      child.on("close", (code) => {
        if (stdout.trim()) processLine(stdout);
        if (killTimer) clearTimeout(killTimer);
        signal?.removeEventListener("abort", abort);
        if (aborted) details.stopReason = "aborted";
        resolve(code ?? 1);
      });

      const abort = () => {
        aborted = true;
        child.kill("SIGTERM");
        killTimer = setTimeout(() => {
          if (child.exitCode === null) child.kill("SIGKILL");
        }, 5_000);
      };
      if (signal?.aborted) abort();
      else signal?.addEventListener("abort", abort, { once: true });
    });

    return details;
  } finally {
    await fs.promises.rm(tempDir, { recursive: true, force: true });
  }
}

export default function subagentExtension(pi: ExtensionAPI): void {
  const knownAgents = discoverAgents();
  const available = knownAgents.length
    ? knownAgents.map((agent) => `${agent.name}: ${agent.description}`).join("; ")
    : `none found in ${path.join(getAgentDir(), "agents")}`;

  pi.registerTool({
    name: "subagent",
    label: "Subagent",
    description: `Delegate one task to a fresh-context agent process. Available agents: ${available}. Output is capped at 50 KB for the parent context; complete output is retained in tool details.`,
    promptSnippet: "Delegate an independent task to a named fresh-context agent",
    promptGuidelines: [
      "Use subagent when the user requests an independent or fresh-context review by a named agent.",
    ],
    parameters: Type.Object({
      agent: Type.String({ description: "Agent profile name, such as reviewer" }),
      task: Type.String({ description: "Self-contained task, including the intended review range or base branch" }),
      cwd: Type.Optional(Type.String({ description: "Working directory; defaults to the current project" })),
    }),

    async execute(_toolCallId, params, signal, onUpdate, ctx) {
      const agent = discoverAgents().find((candidate) => candidate.name === params.agent);
      if (!agent) {
        const names = discoverAgents().map((candidate) => candidate.name).join(", ") || "none";
        throw new Error(`Unknown subagent '${params.agent}'. Available agents: ${names}.`);
      }

      const details = await runAgent(
        agent,
        params.task,
        params.cwd ? path.resolve(ctx.cwd, params.cwd) : ctx.cwd,
        {
          model: ctx.model ? `${ctx.model.provider}/${ctx.model.id}` : undefined,
          thinkingLevel: ctx.thinkingLevel,
        },
        signal,
        (partial) => onUpdate?.({
          content: [{ type: "text", text: finalOutput(partial.messages) || "Reviewing…" }],
          details: partial,
        }),
      );

      const output = finalOutput(details.messages);
      if (details.exitCode !== 0 || details.stopReason === "error" || details.stopReason === "aborted") {
        throw new Error(details.errorMessage || details.stderr.trim() || output || `Subagent exited with code ${details.exitCode}`);
      }

      return {
        content: [{ type: "text", text: truncateForParent(output || "(no output)") }],
        details,
      };
    },

    renderCall(args, theme) {
      const task = args.task || "…";
      const preview = task.length > 80 ? `${task.slice(0, 80)}…` : task;
      return new Text(
        `${theme.fg("toolTitle", theme.bold("subagent "))}${theme.fg("accent", args.agent || "…")}\n${theme.fg("dim", preview)}`,
        0,
        0,
      );
    },

    renderResult(result, { expanded, isPartial }, theme) {
      const details = result.details as SubagentDetails | undefined;
      if (!details) {
        const content = result.content[0];
        return new Text(content?.type === "text" ? content.text : "(no output)", 0, 0);
      }

      const output = finalOutput(details.messages);
      if (expanded && output) {
        const container = new Container();
        container.addChild(new Text(theme.fg("success", "✓ ") + theme.bold(details.agent), 0, 0));
        container.addChild(new Spacer(1));
        container.addChild(new Text(theme.fg("muted", "Task: ") + theme.fg("dim", details.task), 0, 0));
        container.addChild(new Spacer(1));
        container.addChild(new Markdown(output, 0, 0, getMarkdownTheme()));
        container.addChild(new Spacer(1));
        container.addChild(new Text(theme.fg("dim", formatUsage(details.usage, details.model)), 0, 0));
        return container;
      }

      const status = isPartial ? theme.fg("warning", "⏳") : theme.fg("success", "✓");
      const preview = output ? output.split("\n").slice(0, 8).join("\n") : "Reviewing…";
      const hint = !isPartial && output ? `\n${theme.fg("muted", keyHint("app.tools.expand", "to expand"))}` : "";
      return new Text(
        `${status} ${theme.bold(details.agent)}\n${theme.fg("toolOutput", preview)}\n${theme.fg("dim", formatUsage(details.usage, details.model))}${hint}`,
        0,
        0,
      );
    },
  });
}
