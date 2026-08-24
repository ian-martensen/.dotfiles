import * as fs from "node:fs";
import * as path from "node:path";
import { getAgentDir, parseFrontmatter } from "@earendil-works/pi-coding-agent";

export interface AgentConfig {
  name: string;
  description: string;
  tools?: string[];
  model?: string;
  systemPrompt: string;
  filePath: string;
}

type AgentFrontmatter = {
  name?: unknown;
  description?: unknown;
  tools?: unknown;
  model?: unknown;
};

function parseTools(value: unknown): string[] | undefined {
  const values = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(",")
      : [];
  const tools = values
    .filter((tool): tool is string => typeof tool === "string")
    .map((tool) => tool.trim())
    .filter(Boolean);
  return tools.length > 0 ? tools : undefined;
}

export function discoverAgents(): AgentConfig[] {
  const agentsDir = path.join(getAgentDir(), "agents");
  let entries: fs.Dirent[];

  try {
    entries = fs.readdirSync(agentsDir, { withFileTypes: true });
  } catch {
    return [];
  }

  const agents: AgentConfig[] = [];
  for (const entry of entries) {
    if (!entry.name.endsWith(".md") || (!entry.isFile() && !entry.isSymbolicLink())) continue;

    const filePath = path.join(agentsDir, entry.name);
    try {
      const content = fs.readFileSync(filePath, "utf8");
      const { frontmatter, body } = parseFrontmatter<AgentFrontmatter>(content);
      if (typeof frontmatter.name !== "string" || typeof frontmatter.description !== "string") continue;

      agents.push({
        name: frontmatter.name,
        description: frontmatter.description,
        tools: parseTools(frontmatter.tools),
        model: typeof frontmatter.model === "string" ? frontmatter.model : undefined,
        systemPrompt: body,
        filePath,
      });
    } catch {
      // One malformed or unreadable profile must not hide the other agents.
    }
  }

  return agents;
}
