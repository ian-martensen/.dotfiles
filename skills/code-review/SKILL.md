---
name: code-review
description: "Review a change for general correctness with one reviewer subagent. Accepts an optional fixed point; when omitted, the reviewer infers the appropriate review range. Invoke explicitly with /skill:code-review [fixed-point]."
disable-model-invocation: true
---

Review the current work solely for general correctness by invoking the `reviewer` subagent exactly once.

## Usage

```text
/skill:code-review [fixed-point]
```

The optional `fixed-point` may be a commit, branch, tag, or other Git revision.

## Process

1. Invoke one `reviewer` subagent. Do not perform separate standards, spec, or other review passes.
2. If the user supplied a fixed point, tell the reviewer to review all changes from that fixed point through the current worktree.
3. If the user omitted the fixed point, do not ask for one and do not infer the range yourself. Tell the reviewer to inspect the repository and infer the appropriate review range, including committed and uncommitted changes where relevant.
4. Ask the reviewer to focus only on concrete correctness defects and regressions introduced by the reviewed changes. Exclude style preferences, standards-only findings, scope commentary, and speculative improvements.
5. Return the reviewer's findings to the user, preserving file and line references. If it finds no correctness issues, say so.
