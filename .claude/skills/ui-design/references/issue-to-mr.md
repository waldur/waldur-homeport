# From a UI issue to a merge request

1. **Read the issue** with comments and links: `glab issue view <n> --repo waldur/waldur-homeport -c`.
   Issue ids are per project, so confirm the title matches what was asked. Use `glab`, not the GitLab MCP
   tools.
2. **Reproduce it on current `develop`**, in the browser. If it is already fixed, report the commit and stop.
   If the report describes a symptom, find the cause: a "missing name" can be a table with too many columns.
3. **Ask only what you cannot find out.** State your reading and carry on, unless two readings lead to
   different screens or step 4 of the loop applies (no pattern fits).
4. **Branch** from `origin/develop`: `fix/123-short-desc`, or without a number when the issue lives in another
   repo. Set the issue to `workflow::in-progress`.
5. **Run the loop** in SKILL.md, steps 1 to 6. Take the _before_ screenshot before you change anything.
6. **Check:** `yarn tsgo --noEmit`, `yarn lint:check`, `yarn format:check`, `yarn deps:unused`,
   `yarn table-cells:check`, and `yarn vitest run <touched folders>`. Changed strings need
   `yarn i18n:extract`. Changed button or tab labels can break the E2E suite, which finds them by text:
   search `waldur-integration-testing` for the old label.
7. **Commit** with a subject that says what the user now sees, not what the code does:
   "Keep dialog footer buttons as wide as their label [#123]". Another repo's issue is
   `[waldur/waldur-mastermind#46]`.
8. **Open a draft MR** to `develop`. The description is one to three sentences: what looked wrong, what it
   does now, and which other screens change. Then the before/after image, and the phone if it changed.
   `Closes #123` only for an issue in this repo.
9. **Suggest a guard** (step 7 of the loop) if nothing would have caught this.

Upload images so they render in the description, and paste the returned `markdown`:

```bash
glab api --method POST projects/waldur%2Fwaldur-homeport/uploads --form "file=@before-after.png"
```
