---
description: Run two independent code reviews and consolidate the findings
---

Perform a double independent code review of the changes currently loaded in the active Hunk session.

Do not modify repository files.

Before starting, verify that a Hunk session exists for this repository:
    `hunk session get --repo .`

If there is no active Hunk session, stop and tell the user to start one.

Launch both of these subagents:
1. `code-reviewer-base`
1. `code-reviewer-adversarial`

Each reviewer must receive only this instruction:

"Review the changes currently loaded in the active Hunk session according to your configured review methodology. Write all actional findings direclty into Hunk and report the summary."

Do not provider either reviewer with:
- Findings from the other reviewer
- Your own analysis of the changes
- Existing Hunk comments
- A summary of suspected problems

Launch both reviews independently.

DO NOT ask Reviewer B to validate Reviewer A.
DO NOT ask Reviewer A to validate Reviewer B.

After both reviewers finish, report back:
- Number of findings and the summary provided by the base reviewer
- Number of findings and the summary provided by the adversarial reviewer

Do not consolidate or modify the Hunk comments. Each reviewer comment should exist.

Tell the user the Hunk review now contains both sets of findings and is ready for manual review.
