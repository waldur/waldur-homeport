---
name: ui-design
description: How to design, improve and review screens in Waldur HomePort so they look and behave like the rest of the app. Use when building a new page, dialog, table, card, form or micro-app screen; when a screen looks off, cluttered or inconsistent; when mocking up a feature; when reviewing the design or UX of a merge request; or when taking a UI issue to a merge request. Covers layout, tables, dialogs, buttons, badges, empty states, wording, phone widths and dark mode.
---

# UI design for HomePort

A screen is right when a user cannot tell it was built by someone else. Most design work here is not
inventing a look. It is finding the screen that already solves the same problem and matching it.

The rules come from the team designer's merge requests and reviews. Where a rule cites `!1234`, open
that MR to see the before/after.

## Pick the job

| Asked to…                       | Do                                                                                |
| ------------------------------- | --------------------------------------------------------------------------------- |
| Design a new screen or feature  | The loop below, starting from the user's question                                 |
| Improve a screen that looks off | The loop below, starting from a screenshot                                        |
| Review someone's MR             | [references/review.md](references/review.md)                                      |
| Take a UI issue to an MR        | [references/issue-to-mr.md](references/issue-to-mr.md), which uses the loop below |

Read [references/patterns.md](references/patterns.md) before you change or judge a screen. Read
[references/examples.md](references/examples.md) when you improve one: it shows what to notice.

## The loop

### 1. Say what the screen is for

Write one sentence: who opens it, and what they need to find out or do. It decides what goes in the
first column, which button is primary, and what can move out of sight. If you cannot write it from the
issue and the code, ask.

Check that the problem is still there on current `develop`. Older UI issues are often already fixed;
then close the issue with the commit that fixed it.

### 2. Find the reference screen

Find one or two existing screens that do the same job, and name them before designing: "like Steps &
settings", "as in an organization's expanded row".

- Look at siblings first: the other tabs of the page, the other pages of the section, the same object
  in another workspace. A user compares those directly.
- Then search by shared component: `git grep -ln "EmbeddedTabs" -- src apps packages`.
- Prefer a screen changed recently (`git log -3 -- <file>`). Old screens carry retired patterns.
- Open it in the browser next to yours. Code alone does not show size, weight or gaps.

**App patterns come first, Figma second.** Use Figma for a new feature, or when the issue links a mock.
If the mock and the shared components disagree, follow the components and report the mismatch. Never
restyle a component locally to match a mock.

### 3. List the differences

Compare your screen with the reference in this order. Structure first, because it often removes the
details you would otherwise polish.

1. **Purpose** – anything repeated, or not needed for the sentence from step 1? Remove it.
2. **Structure** – title, filters, cards, tables in the same order and places as the reference?
3. **Component** – anything hand-made that the library has?
4. **Hierarchy** – one primary action? Does the main content stand out, and the rest stay quiet?
5. **Detail** – sizes, spacing, alignment, borders, icons, wording.
6. **States** – empty, loading, error, long text, many rows, no permission, dark mode, phone, keyboard.

Write each as _what is there → what it should be → which screen or rule says so_. An item without the
third part is an opinion: drop it or ask.

### 4. If no pattern fits, stop and propose

Do not build a new pattern on your own. Show two or three options with a sketch or screenshot, what
each costs, and which you recommend. Wait for a choice from the user or the designer. At least one
option must use only existing components.

A new pattern is a new component, variant, layout or colour meaning, or a known component used for a
new purpose. Vertical tabs were turned down for one page because users know them only for scrolling
(!6601).

### 5. Fix it at the right level

- Wrong on one screen: fix the screen.
- Wrong in a shared component: fix the component, and list the other screens that change.
- Do not add local classes to hide a shared bug, and do not change a shared component for one screen.
- Before finishing, search for the same problem elsewhere. Fix it, or name it in the MR.
- One MR carries one concern. Split unrelated fixes.

### 6. Look at it

Lint and types do not see a crooked row. Open the real page and check:

- desktop at 1440px, and phone at 390px
- light and dark
- empty, one row, and many rows with long names
- the least privileged role that can open it
- Tab, Enter and Escape through every control
- switching a tab, filter, option or page: **nothing around it may move or change size**

Put before and after side by side, with the reference screen if it helps. If something still looks
different from the reference, go back to step 3. If you could not run the app, say so; do not claim
the screen was checked.

### 7. Make it stick

If a rule was broken because nothing stops it, suggest a lint rule with a baseline for existing cases,
as `table-cell-one-line` does (!8777). A lint rule outlasts a paragraph in a guide. If you settled a
new rule, add it to `references/patterns.md` with the MR number.

## Rules broken most often

1. **One line per table cell**, 14px, regular weight. Only name + email may stack. More goes into its
   own column or the expanded row.
2. **One frame.** Never a border inside a border, or a title repeated by the card, tab or page above it.
3. **One primary button** per page or dialog. Buttons in one row share one size.
4. **Row actions live in the ⋮ menu**, even when there is only one. Only a button that is the reason the list
   exists, such as Retry in a list of failures, stays visible. Picking rows is a checkbox in the first column.
5. **A badge is a status.** Plain facts, counts and names are plain text. Green and red mean good and
   bad; "no change" and "not sent" are grey.
6. **Nothing jumps.** Fixed widths for filters, stable heights for tabs and paged tables, and controls
   are disabled with a reason rather than removed when a view changes.
7. **Dialogs never say Yes / No.** `confirm()` defaults to "Yes", so always pass `positiveButton`: Create,
   Save, Remove, Submit (someone else approves) or Confirm (only when
   no other label fits).
8. **Every empty value is a dash; every empty list is the library's empty state.**
9. **Library components, no local restyling**: no opacity, no shadows on states, no extra colours.
10. **Phones are part of the change**, not a follow-up.

## Report

End with: the reference screen used, what changed and why, a before/after image, what was checked and
what was not, and other places with the same problem.
