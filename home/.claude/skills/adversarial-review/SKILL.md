---
name: adversarial-review
description: "Adversarially review recent changes: contest the implementation and find real holes (failure modes, broken assumptions, regressions) that have a concrete negative impact. Reports findings from a fresh-context reviewer subagent, then asks which to fix. Invoke explicitly with /adversarial-review [fixed-point]."
argument-hint: "[fixed-point]"
disable-model-invocation: true
---

Challenge the current work by invoking one fresh-context adversarial reviewer subagent, then let the user choose which findings to fix.

## Usage

```text
/adversarial-review [fixed-point]
```

The optional `fixed-point` may be a commit, branch, tag, or other Git revision.

## Process

1. Invoke exactly one `general-purpose` subagent. Never use a fork: the reviewer must start with fresh context.
2. Keep the subagent prompt free of conversation context. Do not summarize prior discussion, describe intent, defend the design, explain trade-offs already made, or mention any opinions about the code. The reviewer must judge the code on its own. The prompt contains only:
   - The absolute path of the repository root.
   - The review range: "all changes from `<fixed-point>` through the current worktree" if the user supplied one; otherwise "infer the review range yourself".
   - An instruction to read `~/.claude/skills/adversarial-review/REVIEWER.md` first and follow it exactly.
3. Relay the reviewer's report to the user as returned, preserving the review range, severities, `file:line` references, and failure scenarios. If it found nothing, say so and stop.
4. Do not argue with or pre-emptively dismiss findings on the user's behalf. If you have context that bears on a finding (e.g. a requirement discussed earlier), add it as a short note under that finding, clearly marked as yours.
5. Ask the user which findings to fix (by number, "all", or "none"). Do not edit anything before they answer.
6. Fix only the chosen findings. Add or update a test that reproduces each fixed issue where practical. Then run the project's tests, type-check, or linter if you can identify them, and report the results faithfully, including failures.
