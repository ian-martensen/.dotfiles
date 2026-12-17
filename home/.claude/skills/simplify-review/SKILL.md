---
name: simplify-review
description: "Review recent changes for clear, behavior-preserving simplifications that make the code easier to follow and maintain. Reports findings from a fresh-context reviewer subagent, then asks which to apply. Invoke explicitly with /simplify-review [fixed-point]."
argument-hint: "[fixed-point]"
disable-model-invocation: true
---

Review the current work for simplification opportunities by invoking one fresh-context reviewer subagent, then let the user choose which findings to apply.

## Usage

```text
/simplify-review [fixed-point]
```

The optional `fixed-point` may be a commit, branch, tag, or other Git revision.

## Process

1. Invoke exactly one `general-purpose` subagent. Never use a fork: the reviewer must start with fresh context.
2. Keep the subagent prompt free of conversation context. Do not summarize prior discussion, describe intent, explain why the code was written, or mention any opinions about it. The reviewer must judge the code on its own. The prompt contains only:
   - The absolute path of the repository root.
   - The review range: "all changes from `<fixed-point>` through the current worktree" if the user supplied one; otherwise "infer the review range yourself".
   - An instruction to read `~/.claude/skills/simplify-review/REVIEWER.md` first and follow it exactly.
3. Relay the reviewer's report to the user as returned, preserving the review range, `file:line` references, and snippets. If it found nothing worth simplifying, say so and stop.
4. Ask the user which findings to apply (by number, "all", or "none"). Do not edit anything before they answer.
5. Apply only the chosen findings, keeping behavior identical. Then run the project's tests, type-check, or linter if you can identify them, and report the results faithfully, including failures.
