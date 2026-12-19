# Expert workspace

The few screens a call's expert needs — lead and second rapporteurs, domain
panel chairs, pre-assigned experts, reviewer pool members — as a standalone
micro-app on `waldur-shell` (see `docs/micro-apps.md`). The plan is
waldur/waldur-homeport#799; this app has its Tasks page
(waldur/waldur-homeport#801), and the proposals open to the expert with a
page to read each (waldur/waldur-homeport#802).

Every image holds it; users are offered it in Administration → User interface
→ Micro-apps. The menu lists it for holders of `CALL.REVIEWER` or
`CALL.PANEL_MEMBER`, and for anyone holding an expert position on a call that
is not archived (`visibleTo.positions`, from `users/me` `call_positions`).

## Tasks

One page, grouped by kind and, within each, by call and cut-off. A group with
nothing in it is left out; with nothing at all the page says so.

| Group                                    | From                                                                                                                                                                                                                                                            | Action                                                   |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------- |
| Waiting for your contract                | `proposal-expert-contracts/?user_uuid=<me>&is_signed=false`, and the roles of `proposal-role-assignments/?user_uuid=<me>&is_active=true` with `awaits_expert_contract`, with no conflict on record, on a proposal still under evaluation (submitted, in review) | none: the office records the signature                   |
| Confirm you have no conflict of interest | `proposal-role-assignments/?user_uuid=<me>&is_active=true`, those awaiting confirmation and not awaiting an expert contract, with no conflict on record, on a proposal still under evaluation (submitted, in review)                                            | `confirm_no_conflict` or `report_conflict`               |
| Invitations                              | `call-reviewer-pools/?my_invitations=true&invitation_status=pending`, and the pending items of `my-assignment-batches/?status=sent`                                                                                                                             | accept or decline                                        |
| Reports to write                         | `proposal-my-tasks/`, the contributions, reviews, steps and round reports                                                                                                                                                                                       | reads the proposal here, writes the report in the portal |

The unsigned contracts and the roles waiting for one are grouped by call: a
role names no cut-off, so it shares the heading of a contract for the whole
call, while a contract for one cut-off has a heading of its own. A waiting role says what opens its proposal: the
signature alone, or, when the role also awaits the conflict-of-interest
confirmation, the signature and then that confirmation, which the backend
takes only once the contract is signed.

The sidebar counts the unsigned contracts and every item the user can act
on: the roles to confirm, the invitations and the reports. A role waiting
for its contract is not counted, as nothing on it is the user's to do.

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

## My proposals

`proposals/`: the proposals the user's evaluator roles open now, by call,
from `proposal-role-assignments/?user_uuid=<me>&is_active=true`. A role in
effect is neither waiting for a signed expert contract nor for the
conflict-of-interest confirmation, nor under a standing conflict
(`isRoleInEffect` in `packages/proposals`); a role still waiting is on
Tasks instead.

## A proposal

`proposals/<uuid>/`, from a report on Tasks or from My proposals. An
address that names no UUID reads as not open, without asking the API. The
page first reads the user's roles on the proposal
(`proposal-role-assignments/?user_uuid=<me>&proposal_uuid=<uuid>`):

- a role waiting for a signed expert contract, on a call that requires
  one, says so and shows nothing of the proposal; the contract comes first,
  as the backend refuses the confirmation until it is signed, so a role that
  also awaits the confirmation says it is asked for once the contract is
  signed;
- a role waiting for the conflict-of-interest confirmation shows nothing of
  the proposal, only a link back to Tasks;
- a role with a conflict standing, or a 403 or 404 on the proposal, reads
  "This proposal is not open to you", never as an error;
- otherwise (a role in effect, or none, when the API decides) it loads the
  proposal and shows it in four tabs:

| Tab                  | From                                                                                                                                    |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Summary              | the proposal, its requested resources, the user's roles and their open tasks on it (`proposal-my-tasks/`)                               |
| Application form     | the description and the form's answers (`checklist/?include_all=true`), through `waldur-projects`' `ChecklistAnswerList`                |
| Documents            | the files answering the questions the answers show, a repeating group's included, and the supporting documentation, each to download    |
| Technical assessment | the outputs of earlier steps released to the user's steps (`step_inputs`) and the released reports, through `waldur-proposals`' readers |

The contract is the backend's to check (waldur/waldur-mastermind#1736): on
a call that requires contracts, an evaluator role opens nothing until a
signed contract covers the proposal's cut-off, whenever the role was
granted, and the API says so with `awaits_expert_contract`. Experts cannot
read `requires_expert_contract`; the page goes by that flag alone.

A call with no application form (the checklist's 400) has an empty form
tab, and its supporting documents still list; a form that fails to load
leaves them listed too. The page shows the proposal's content, never its
applicant team: what the API returns about the team follows the call's
disclosure setting, and none of it is put on the page.

Not yet here, each with its own issue: viewing a PDF in the page (the API
serves documents inline with waldur/waldur-mastermind#1624; until then each
document has Download, and its row has room for a View action), writing the
report (#803: Tasks links each report to the portal's form, "Write in the
portal"), availability for the next cut-off (waldur/waldur-mastermind#1630),
panels (#804) and the profile (#805). Until then the sidebar links to the
portal's reviewer profile.

## Run it

Under the portal's dev server, so it shares the portal's login:

```bash
yarn workspace waldur-expert-workspace dev:subpath   # this app on :5187, base /expert-workspace/
yarn start                                           # the portal, which proxies /expert-workspace to it
```

Then log in to the portal and open `http://localhost:8001/expert-workspace/`.
`EXPERT_WORKSPACE_PORT` moves the app's dev server, for both commands.
