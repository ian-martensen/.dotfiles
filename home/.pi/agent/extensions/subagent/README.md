# Fresh-context subagents

This extension exposes one generic tool:

```text
subagent({ agent, task, cwd? })
```

Each invocation starts a separate, sessionless Pi process. Agent profiles live in
`~/.pi/agent/agents/*.md` and are discovered again for every invocation, so
profile prompt edits do not require reloading the extension.

## Current agents

- `reviewer` — reviews repository changes for concrete correctness defects

Example request to the primary agent:

> Use the reviewer subagent to review the current branch against main.

The delegated task should name the intended branch, commit, or working-tree
range. The child inherits the primary session's model and thinking level unless
the profile specifies a model.

## Adding an agent

Create another Markdown file in `~/.pi/agent/agents`:

```markdown
---
name: adversarial-reviewer
description: Attempts to disprove an implementation's correctness
tools: read, grep, find, ls, bash
---

Agent-specific system instructions go here.
```

Run `/reload` when adding a profile so its name appears in the parent tool's
description. Existing profile content is read fresh on every invocation.

## Primary-agent modes

The local `agent-modes` extension includes custom tools only in build mode. Use
`/build` before asking the primary agent to invoke `subagent`. Plan mode hides
and blocks the tool.

## Trust model

Agent prompts restrict behavior but are not an operating-system sandbox. The
reviewer receives `bash` so it can inspect Git history and diffs; its prompt
limits bash usage to read-only commands.
