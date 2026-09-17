---
name: publish-azure-devops-pr
description: Create and publish an Azure DevOps Repos pull request from the current branch, deriving a concise title and filling the repository's `.azuredevops/pull_request_template.md`. Use when the user asks to open, create, publish, or submit an Azure DevOps pull request for the current branch changes.
---

# Publish an Azure DevOps pull request

Create one non-draft Azure Repos pull request from the current branch to the repository's default branch. Use the live repository template as the source of truth for the description; do not copy the template into this skill.

Treat pull request creation as the final step. Do not commit, force-push, bypass policies, enable auto-complete, or delete the source branch automatically.

## Inputs and defaults

Treat any arguments supplied after `/skill:publish-azure-devops-pr` as optional context. Honor an explicitly supplied target branch or JIRA key(s). Otherwise:

- Resolve the repository root with `git rev-parse --show-toplevel` and run the workflow there.
- Use the current non-detached branch as the source branch.
- Use the branch pointed to by `refs/remotes/origin/HEAD` as the target branch. Require an explicit target if that symbolic ref is unavailable; do not silently guess a target other than the repository default.
- Use `.azuredevops/pull_request_template.md` for the description. Ignore unrelated files such as `.azuredevops/release.md`.

If the user asks only for a draft or preview, stop after presenting the proposed title and rendered description. Publish only when the request authorizes creation.

## Preflight

Run these checks before drafting or publishing:

- Verify that `az` is installed and that the `azure-devops` Azure CLI extension is installed with `az extension show --name azure-devops`. Preserve the current Azure CLI configuration, including any existing `AZURE_CONFIG_DIR`; never replace it with a new temporary directory because extensions are installed per config directory. If Azure CLI cannot read or write the current config, rerun the same check with the required filesystem access. Treat only an explicit `extension azure-devops is not installed` result as a missing extension; do not reinterpret permission errors as missing extensions, install extensions, or request credentials automatically.
- Verify that `origin` is an Azure Repos remote. Parse its organization, project, and repository from the remote URL, URL-decoding project and repository names. For this repository, `scripts/create_release_branch.sh` contains the established parsing pattern.
- Fetch the target branch and inspect `git status --short`. Stop if the worktree has staged, unstaged, or untracked changes: uncommitted local changes are not part of the remote PR and must not be committed implicitly.
- Confirm that the source and target branches differ and that `git log <target-ref>..HEAD` or `git diff <target-ref>...HEAD` contains changes. Stop if the branch has nothing to publish.
- Check for an existing active PR from the same source branch to the same target branch with `az repos pr list`. If one exists, report its URL and do not create a duplicate.
- Run the repository-required validation command `just fix`. Record the exact result for the Tests & Validations section. Stop on failure. Recheck `git status --short` afterward and stop if formatting or lint fixes changed files; never commit those changes implicitly.

Do not claim tests, validations, ticket numbers, or review focus that were not observed. If validation was already run in the current conversation, use only the reported command and result.

## Draft the title and description

Review the complete branch delta, not only the latest commit:

- Read `git log <target-ref>..HEAD`, `git diff --stat <target-ref>...HEAD`, the changed-file list, and the relevant full files or diff hunks.
- Derive a concise, user-facing title in imperative mood, normally no more than 80 characters. Replace vague commit wording such as `updating`, `changes`, or `wip` with the concrete behavior being changed. Preserve an existing JIRA prefix when the branch or commit convention already uses one; do not invent a ticket or title facts.
- Read the entire `.azuredevops/pull_request_template.md` and preserve its headings, order, and non-placeholder instructions. Replace every placeholder with concrete content and remove placeholder angle brackets; do not leave template instructions in the submitted description.
- Fill the JIRA section with a placeholder to be modified manually later.
- Fill the Change log with a short list of high-level behavioral or data changes derived from the diff. Avoid dumping filenames or restating commit subjects without explaining the change.
- Fill Tests & Validations with exact commands and observed outcomes, including `just fix` when it passes. State when a relevant validation was not run rather than implying success.
- Fill Review focus with concrete risk areas from the diff. Use `None identified.` only when review inspection found no specific focus area.

Keep the rendered body in the template's structure. Do not add generic sections such as an invented Summary unless the template already contains them.

## Publish

After the title and description are complete:

1. Push the current branch so the PR source is available remotely with `git push --set-upstream origin HEAD`. If the push is rejected because the remote branch diverged, stop; never force-push.
2. Recheck for an active source-to-target PR after pushing.
3. Create the non-draft PR with the parsed Azure Repos context and quoted multiline values:

   ```bash
   az repos pr create \
     --organization "$organization" \
     --project "$project" \
     --repository "$repository" \
     --source-branch "$source_branch" \
     --target-branch "$target_branch" \
     --title "$title" \
     --description "$description" \
     --draft false \
     --output json
   ```

   Keep title and description in variables and quote their expansions so Markdown punctuation and newlines are passed as data. Do not add `--bypass-policy`, `--auto-complete`, `--delete-source-branch`, or equivalent override flags.

Report the created PR number and web URL, along with the final title and the validation result. If Azure DevOps rejects the request, report the command error and do not retry with policy or branch-safety overrides.
