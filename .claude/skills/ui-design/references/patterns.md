# House patterns

Decisions already made. Newest wins: when an older MR, a Figma mock or a doc disagrees with a row here,
follow this file, then check the component on `develop`. APIs and props live in `docs/`; this file says
which to use and why.

Contents: [Page](#page) · [Cards](#cards) · [Tables](#tables) · [Expanded rows](#expanded-rows) ·
[Tabs](#tabs) · [Filters](#filters-and-toolbars) · [Dialogs](#dialogs) · [Buttons](#buttons-and-menus) ·
[Badges and colour](#badges-and-colour) · [Alerts and help](#alerts-and-help) ·
[Empty states](#empty-states) · [Forms](#forms) · [Charts and figures](#charts-and-figures) ·
[Wording](#wording) · [Phones](#phones) · [Accessibility](#accessibility)

## Page

- Order: title with its description, filters, cards or figures, tables. 16px between blocks (!8903).
- No icon beside a page title. The description is 14px `text-quaternary` under it (!8749).
- Page actions sit beside the title, not on a line of their own (!8903).
- On organization-style tabs whose content is one table, the title goes in the table header and there is
  no page title above it (!8384, !8419). Copy whichever the sibling pages do.
- Breadcrumbs live in the top bar, in micro-apps too (!8867).
- Body text is 14px. No 12px notes to squeeze more in: cut the text or move it (!8768).
- A panel's status (last run, counts) goes in its header subtitle, and its controls beside the title. The
  table then sits right under the header (!8768).
- Remove a page that only repeats what another place already shows (!8762). Merge sibling pages about one
  object into one page with tabs (!7646, !8608).

## Cards

- One frame around one thing. A table in a card has no border of its own, and sits right under the header
  divider with no gap (!8765, !8778, !7799).
- The card description goes in the header, under the title and above the divider (!8509). Use `Panel`
  with `title`, `subtitle`, `actions`.
- Split a page of mixed content into cards that read in order. The price calculator became: what you run,
  where it runs, what it costs (!8780).
- A card that links somewhere is clickable as a whole, with no "View all" inside (!8280). Hover is a 1px
  brand border, pressed is 2px, with no shadow (!8263).
- Cards in a row have equal height, and equal width columns.

## Tables

Read `docs/table/column-setup.md` and `docs/table/migration-guide.md` for the API.

- One value per cell, one line, 14px, regular weight. Stacked lines make rows two or three times taller,
  and the reader scans a pile of grey text. The only stacked cell is a person's name + email (!8777).
- The first column identifies the row and is `text-primary`; the others are `text-quaternary`. `Table`
  does this itself, so do not add colour or weight classes (!8500, !8735).
- Same row height for every row (44px). A cell that could grow shows one item and "+N more" (!7965).
- Hide low-signal columns by default (`optional`) instead of squeezing every column (!7298).
- State sits near the name, not in the last column, where it is lost on narrow screens (!7318).
- Text is left-aligned.
- A total in a summary lines up with the last column (!6525).
- Export and Add are buttons in the header. When buttons no longer fit on one row, keep Add and move the
  rest into the Actions menu (!7716).
- Drop Refresh where nothing changes while the user watches (a dialog, a wizard, a results summary).
- One page of up to ten rows shows no pager. A paged table keeps its tallest page's height, so the pager
  does not move (!8472, !8304).
- Label/value facts about one object are a `PropertyList`, never a table and never bordered (!7880).

## Expanded rows

- For details that explain a row, not for data needed to compare rows (!7974).
- Do not repeat the row's own cells. If there is nothing to add, the row has no expander (!8347).
- Facts: `ExpandableContainer asTable` with summary rows. Tables: a nested table with `sm` buttons.
  Several of them: `EmbeddedTabs` with `framed` (!8115).

## Tabs

- One row, never two: a second row reads as sub-tabs. The strip scrolls (!6601, !8569).
- Hide the tab bar when there is only one tab (!8262), and do not stack tab levels (!7324).
- Use tabs only for equal parts of one thing. Page switches in a hero are navigation links (!7776).
- Use the `count` prop for counts, never a badge in the title: brand on the active tab, grey on the
  others (!7931).
- Options a user compares (plans, tiers) go side by side, never in tabs (!7394).
- The tab name is not repeated as a heading inside the tab.

## Filters and toolbars

- Search and filters belong together on the left; actions such as Export and Add go on the right. Finding
  is one task, acting is another.
- Every control in one toolbar has the same height: `lg` for page tables, `sm` for nested ones (!8755,
  !8777).
- Filters have a fixed width. Picking a value must not resize them or push a button to a new line (!7694,
  !8268).
- Applied values are grey badges, not coloured pills (!8188).
- Clear filters really clears, including defaults (!8751).
- Filters stay visible when the result is empty.

## Dialogs

- The size follows the content: `sm` for a short question, `md` by default, `lg` or `xl` only for tables.
  A dialog keeps its size whichever option is chosen (!8752).
- The title says the action and the object. A confirmation also says what will happen: "Delete project",
  "'Name' will be permanently deleted. This action cannot be undone."
- The action label carries meaning, so pick it by what happens next. Never Yes / No.

  | Label   | When                                            |
  | ------- | ----------------------------------------------- |
  | Create  | A new object is made                            |
  | Save    | Changes to an existing object are kept          |
  | Remove  | Something is taken away (destructive, `danger`) |
  | Submit  | It goes to someone else for approval            |
  | Confirm | Only when no other label says what happens      |

- Footer: Cancel, then one action. Buttons are as wide as their label, with a shared minimum (!8265).
- A dialog that only shows something closes with the X. It has no Close button (!8867, !6525).
- Never two buttons that both read as "cancel". Name the destructive one: Revoke, Withdraw (!6870).
- A header icon only for actions that change something, matching the action (!8867).
- Say which object is affected: the order, the round, the person (!7300, !8678).
- A table in a dialog has one frame around toolbar and rows (!8867).
- Number inputs are as wide as a number, not the whole dialog.
- Long or structured editing gets a page of its own; a small edit gets a small dialog (!7974, !8183).

## Buttons and menus

Sizes and variants: `docs/button-ui-guide.md`.

- `primary`: the one main action. `secondary`: supporting. `tertiary`: Export, Filter, Settings, History,
  Support, Back. Borderless text buttons: actions inside an alert, a form section or a card, such as "Add
  environment" (!8872).
- `success` only as the Approve or Accept button beside its Reject or Decline. A deployment can set any brand
  colour, and with a pink or red one a `primary` Approve looks like Reject. Anywhere else a green button is
  wrong: the outcome is told by a toast (!6375).
- Reduce competing buttons. Four header buttons became one Actions menu, with the one action that fits the
  state beside it (!7529, !8680).
- Order a menu from cheapest to most destructive, divider before the last, destructive item in red (!7529).
- Never render a menu with nothing in it (!7722).
- Two ways to do one task become one button with a menu.
- Bulk actions are the "All actions" menu beside the search, not extra buttons (!8301).
- Edit in a label/value row is the pencil `CompactEditButton`.
- Row actions (Edit, Remove, Approve) go in the ⋮ menu, even when there is only one, so every table works the
  same way. Showing up to three as icons was considered and turned down for that reason.
- The exception is a list that exists for one button, such as Retry in a list of failures. That button
  is a column in a `SimpleTable`. Picking rows, as in a picker, is a checkbox in the first column, never a
  Select button.
- The same action uses the same icon everywhere: Add is `PlusCircleIcon`, Support is `HeadsetIcon`.
  Assigning is not adding, so it does not take the plus (!8839).
- An action stays in one place for every user. Moving it between visitors and signed-in users loses people
  who learned the first place (!7473).

## Badges and colour

- A badge shows a status or a category. Counts, places and names in a figure card are plain text (!8903).
- Status colours: green good, amber needs attention, red wrong. Neutral outcomes such as Opted out, Off or
  No change are grey (!8777).
- A status with a reason is one pill, with the reason behind an info icon (!8906, !8872).
- Yes/No columns use the shared `BooleanField` (!7932).
- Categories that are not statuses use the palette colours, never status colours (!7792).
- Badges on one row have one size. Labels are "Active", never `ACTIVE` or `active` (!7809, !7957).
- Translate raw values and codes into labels. The colour and the word must agree: a red badge never says
  "OK" (!7890).
- Solid tokens only: no opacity for disabled, no shadows for states.

## Alerts and help

- `AlertItem` for a message about the page. One alert lists all its reasons; do not stack several (!8867).
- A gap that affects the whole list, such as uncovered paths, is a standard warning alert above it, not small
  loose text (!8768). A note that is not a warning is one muted line.
- Dismiss is the X at the top right (!8630).
- Move explanations out of the reading path: `hint` on a tab, `HelpIcon` beside a label, `ExplainerButton`
  for "How it works". Delete text that repeats the title.
- A warning appears only when the user can act on it (!8180).

## Empty states

`docs/ui-consistency-guidelines.md` section 1 covers the components. In addition:

- The empty state sits in the card where the content will be, not on the bare page (!8721, !8870).
- One Add button: not in both the header and the empty state (!8388).
- No action that cannot help, such as "Search again" with no search (!7235).
- A block with nothing to act on is hidden (the "current step" card); a list the user expects is shown
  empty.
- Zero is a fact and is printed; missing is a dash. Never print a zero that was not fetched (!7230).

## Forms

- Controls use the button heights, so a field and a button in one row line up (!8279).
- 16px between fields (!8863).
- Radio cards only for two to four short choices; a longer list is a select (!8752).
- Errors appear under the field, not only on Submit (!7789).
- Ask for missing data in place instead of sending the user to another page (!7893).
- A locked step says why at its top, and its controls are disabled (!7546).
- Settings that depend on a type go in a second step, so the common fields stay in view (!7581).

## Charts and figures

- Neutral or palette colours. Status and brand colours suggest a judgement that is not there.
- Legend dots at the top right; controls in the card header (!8872, !8267).
- A figure's supporting text is smaller and quieter than the figure. Red goes on the badge, not the number
  (!8903).
- Show real charges in their real period. Do not extrapolate a monthly price to a day, and do not add
  monthly and one-time amounts into one total (!6997).

## Wording

`docs/terminology_policy.md` has the terms.

- Capital only on the first word: "View all".
- Short labels, no full stop in titles, labels or one-line descriptions.
- Use the user's word, not the system's: "call for proposals", not "access schema" (!7221).
- One name per thing across menu, breadcrumb, title and button.
- A label says what happens: "Connect to Matrix…" opens settings, so it must not say "Open" (!7529).
- Write for the reader: event codes become a title and one line of description (!7879).
- Dates name the month, "5 Jul 2027": numeric dates are ambiguous.
- Every string goes through `translate()`. Check that a longer German text still fits.

## Phones

Check at 390px. Desktop must not change unless that is the task.

- Dialog buttons stack full width: main action on top, Cancel last (!8652).
- Table header: title with ⋮, then buttons that fit, then search on its own row. `Table` does this (!8661).
- Icons without a label become labelled menu items, since a phone has no hover (!8568).
- Tabs stay on one scrolling row (!8569, !8570).
- A view switcher that does not fit becomes a dropdown (!8768).
- Actions go below a long title, not squeezed beside it (!8681).
- Bar charts turn sideways; small decoration such as sparklines goes (!8551).
- Touch targets of standalone buttons are 44px.

## Accessibility

`docs/a11y-decision-matrix.md` decides roles and keys. A design is not finished until:

- everything clickable is a real button or link, reachable with Tab, with a visible brand focus ring
- focus and selection look different: ring and underline (!7580)
- every menu opens on click, Enter and Space; hover is an extra on desktop
- icon buttons have a name, and small table controls are at least 24×24px (!7790)
