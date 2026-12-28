# Worked examples

What the designer noticed, and what it became. Open the MR for the images. The point is the order:
purpose and structure first, polish last.

## A form page becomes three cards and tables (!8872, Capacity forecast)

**Reference:** other report pages, with title, filters, cards.

| Before                                                   | After                                            | Why                                               |
| -------------------------------------------------------- | ------------------------------------------------ | ------------------------------------------------- |
| Everything in one card, headings floating between blocks | Page title, filters above, one card per question | The eye finds each part                           |
| Help text under two of four filters                      | `?` beside the label                             | Fields line up again                              |
| Provider name on a second line under the offering        | A Provider column                                | One value per cell                                |
| Red sentence "Not covered: Has no component for vcpu."   | "Not covered" pill, reason behind an info icon   | A status can be scanned, a sentence cannot        |
| Two tiles for a year and one total in huge type          | The same tiles, smaller                          | They support the table; they are not the headline |
| "8 vCPU · 8 GB RAM" under every price                    | An info icon                                     | Detail on request                                 |
| "Add environment" in a grey bordered box                 | Borderless brand button                          | It belongs to the table above it                  |
| Refresh on a table computed in the page                  | Removed                                          | Nothing to refresh                                |

## Tags and red numbers become plain text (!8903, Resilience)

- Site names and components were boxed tags. They are facts, so they became text.
- "2" and "99.85%" were red. The number is now neutral, and only the badge "Misses 99.90%" is red.
- Three stacked lines in a cell became Role and Kind columns.
- "How it works" had a row to itself. It moved beside the title.
- A note below the table moved under the table's title, where it is read first.

## Tall rows become a scannable list (!8777, Sent emails)

- Rows had two to four lines: proposal and its code, mail and step, person, address and role.
- One line per value. Review then asked for Step and Audience back as columns, because two mails had become
  impossible to tell apart. **Moving data out of a cell must not lose it.**
- "Opted out" and "Switched off" were green, as if good. They are now grey.
- Nested toolbar buttons were `lg`, larger than the content. They are now `sm`.
- A lint rule with a baseline stops new cases.

## A custom editor becomes a table with a dialog (!8905, Call designer)

A draft when this was written: check what was merged.

- Drag cards beside a settings panel: a layout found nowhere else in the app.
- **Reference:** Steps & settings, the neighbouring page. Questions are rows, each edited in a dialog, and
  moved or deleted from its ⋮ menu.
- Three header buttons became Actions + Add.
- The gain is that a user who knows one page now knows both.

## One pattern, tried until it fits (#689, Feature rules)

Add rule sat in the dialog footer, then under the table, then in its header. The nested-table header won
because other editable tables in the app do that. When you are unsure between two placements, count which
one the app already uses.

## Say no, with a reason and another way

- Two rows of tabs: "the second row just looks like sub-tabs". Offered: one row that scrolls (!6601).
- A usage cell with ten bars: rows become different heights. Offered: the component closest to its limit and
  "+N", with the full list on click (!7965).
- A brand-coloured sidebar in any colour: it can break contrast. Offered: brand colour as the accent (!6284).
- Hiding empty categories: a category that vanishes after it is created looks like a bug. Kept, with
  "0 offerings" (!7247).
