# Expert workspace

The few screens a call's expert needs — lead and second rapporteurs, domain
panel chairs, pre-assigned experts, reviewer pool members — as a standalone
micro-app on `waldur-shell` (see `docs/micro-apps.md`). The plan is
waldur/waldur-homeport#799; this app starts with its Tasks page
(waldur/waldur-homeport#801).

Every image holds it; users are offered it in Administration → User interface
→ Micro-apps. The menu lists it for holders of `CALL.REVIEWER` or
`CALL.PANEL_MEMBER`, and for anyone holding an expert position on a call that
is not archived (`visibleTo.positions`, from `users/me` `call_positions`).

## Tasks

One page, grouped by kind and, within each, by call and cut-off. A group with
nothing in it is left out; with nothing at all the page says so.

| Group                                    | From                                                                                                                                                                            | Action                                     |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Waiting for your contract                | `proposal-expert-contracts/?user_uuid=<me>&is_signed=false`                                                                                                                     | none: the office records the signature     |
| Confirm you have no conflict of interest | `proposal-role-assignments/?user_uuid=<me>&is_active=true`, those awaiting confirmation with no conflict on record, on a proposal still under evaluation (submitted, in review) | `confirm_no_conflict` or `report_conflict` |
| Invitations                              | `call-reviewer-pools/?my_invitations=true&invitation_status=pending`, and the pending items of `my-assignment-batches/?status=sent`                                             | accept or decline                          |
| Reports to write                         | `proposal-my-tasks/`, the contributions, reviews, steps and round reports                                                                                                       | opens the portal page where it is written  |

A role to confirm shows what its `conflict_check` holds: the expert's part,
the applicant team with their organisations and affiliations, and the
resources requested, as far as the call shows applicants to its evaluators.
Nothing more is fetched. "No conflict" shows the same with the proposal's
summary and the declaration; "Report a conflict" opens the dialog the portal uses
(`ReportConflictDialog` in `packages/proposals`), and the role then leaves
the list while the call's managers settle the conflict.

Other open tasks (an applicant's response, a call team's decision) are counted
under the groups, with a link to the portal's task list. The fetchers live in
`packages/proposals` (`expert/queries.ts`), and the portal's Reviews pages use
the same filters.

Not yet here, each with its own issue: availability for the next cut-off
(waldur/waldur-mastermind#1630), the proposal and report pages
(waldur/waldur-homeport#802, #803), panels (#804) and the profile (#805).
Until then the sidebar links to the portal's evaluator roles and reviewer
profile.

## Run it

Under the portal's dev server, so it shares the portal's login:

```bash
yarn workspace waldur-expert-workspace dev:subpath   # this app on :5187, base /expert-workspace/
yarn start                                           # the portal, which proxies /expert-workspace to it
```

Then log in to the portal and open `http://localhost:8001/expert-workspace/`.
`EXPERT_WORKSPACE_PORT` moves the app's dev server, for both commands.
