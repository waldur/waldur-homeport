# Reviewing a merge request's design

1. **Read the issue, then use the screen.** Open the deployed preview or run the branch. Follow the real
   task from start to end, not only the changed page: create it, submit it, go back. Without a running
   screen, say the review is from code only.
2. **Compare with the reference screen** (SKILL.md, steps 2 and 3). Check 1440px and 390px, light and dark.
3. **Judge in this order:** can the user finish the task → is anything lost or misleading → structure →
   component → detail. If the structure is wrong, say that and leave the pixels for the next round.
4. **Verify before you write.** Look up the component and the call sites. "Never used elsewhere" needs a
   search behind it.

## Writing the comments

- Number them. One point each: **what is wrong, why it matters to the user, what to use instead.**
- Name the component, the token or a screen that does it right, and add a screenshot.
- Separate _must fix_ (blocks the task, loses data, breaks a house pattern or accessibility) from _nice to
  have_. Say plainly when something can go in another MR.
- Ask when it may be on purpose: "Is this only here, or in the shared component?"
- When you reject an idea, offer another one.
- Say what works. If it is fine, "looks good" is a complete review.
- Do not post without the user's go-ahead. Show the draft first.

```text
1. The usage cell shows 3 lines, so rows have different heights and the list stops scanning like our
   other tables. Show the component closest to its limit and "+N", with the full list on click.
2. `PlanBillingModeBadge` defaults to `size="sm"`, so it is 22px next to 24px badges in order details. No
   call site passes a size, so removing the default fixes all of them.
3. Nice to have: the last sentence of the alert is 12px. `AlertItem` already sets the text size.
```

## Answering a design review

Say what changed. If you kept something, give the reason: the screen it matches, or what would get worse.
"On purpose" alone is not an answer.
