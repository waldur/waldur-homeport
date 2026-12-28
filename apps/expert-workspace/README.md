# Expert workspace

The few screens a call's expert needs — lead and second rapporteurs, domain
panel chairs, pre-assigned experts, reviewer pool members — as a standalone
micro-app on `waldur-shell` (see `docs/micro-apps.md`). The plan is
waldur/waldur-homeport#799; this app has its Tasks page
(waldur/waldur-homeport#801), the proposals open to the expert with a
page to read each (waldur/waldur-homeport#802), the expert's profile and
availability (waldur/waldur-homeport#805), and, for domain panel chairs,
picking their panel's rapporteurs (waldur/waldur-homeport#804).

Every image holds it; users are offered it in Administration → User interface
→ Micro-apps. The menu lists it for holders of `CALL.REVIEWER` or
`CALL.PANEL_MEMBER`, and for anyone holding an expert position on a call that
is not archived (`visibleTo.positions`, from `users/me` `call_positions`).

## Tasks

One page, grouped by kind and, within each, by call and cut-off. A group with
nothing in it is left out; with nothing at all the page says so.

| Group                                    | From                                                                                                                                                                                                                                                            | Action                                                                                       |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Waiting for your contract                | `proposal-expert-contracts/?user_uuid=<me>&is_signed=false`, and the roles of `proposal-role-assignments/?user_uuid=<me>&is_active=true` with `awaits_expert_contract`, with no conflict on record, on a proposal still under evaluation (submitted, in review) | none: the office records the signature                                                       |
| Confirm you have no conflict of interest | `proposal-role-assignments/?user_uuid=<me>&is_active=true`, those awaiting confirmation and not awaiting an expert contract, with no conflict on record, on a proposal still under evaluation (submitted, in review)                                            | `confirm_no_conflict` or `report_conflict`                                                   |
| Invitations                              | `call-reviewer-pools/?my_invitations=true&invitation_status=pending`, and the pending items of `my-assignment-batches/?status=sent`                                                                                                                             | accept (with the declaration, or a reported conflict, where the call asks for it) or decline |
| Reports to write                         | `proposal-my-tasks/`, the contributions, reviews, steps and round reports                                                                                                                                                                                       | a report on a proposal: its panel here; a review or a round report: the portal               |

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

## Writing a report

Beside the tabs, a panel holds the reports the user writes on the
proposal (`ReportPanel`, `report/reportSteps.ts`), apart from an
offering's assessment:

- each contribution the user holds (`contributions/`; the backend makes
  one per contributor when the step starts, so a lead-only step has none
  for a second rapporteur), each in a card of its own: one handed to them
  is a second card on its step. A review's slot (`review_uuid`) is the
  review's, written in the portal, and a step where the user holds one
  opens no blank report either;
- each started step they write with no contribution yet, as their role,
  or its lead, came after the step started: their role names the step's
  contributors (`contributor_proposal_role_uuid`, `contributors_lead_only`)
  or their tasks ask them to contribute to it (the step's own task,
  `step:<step>:contribute`, or a contribute task about a slot new to the
  page; one about a slot the contributions hold, or the user held on the
  page before, is stale, as after a hand-back). The form is the step's blank one; the
  first save, file or submission makes their slot, as in the portal, and
  the slot takes over the card: while its form holds answers not saved,
  or is being submitted, it stays the blank one, and its answers stay in
  view as it turns into the slot's;
- each step not started yet that the user's roles will write.

A contribution taken away (withdrawn, expired) opens no new one; a form
with answers not saved stays while its report is read as gone, and a
report the user withdrew (a call manager's decline) stays, saying so. No
blank report opens while the contributions are unknown or their last read
failed: the panel says it could not load them, with a retry. A task on
Tasks to write a report, or to take over one handed to the user, opens
the panel at its card (`proposals/<uuid>/#report-<call step>-<slot>`, or
`#report-<call step>` for the step's first), kept in view while the forms
around it load, until the user scrolls; an offering's assessment, a
review and a step to complete still open in the portal. On an archived
call the form is read-only, with the portal's reason on the card, and
Accept and Hand back are disabled with it; a report the user handed on
says to whom, and one handed back leaves the panel, answers not saved
and all. The steps and the contributions are read again when the user
comes back to the tab, as the tasks are, so what a report waits for and
which reports are theirs follow; the forms themselves are not, and a
form with answers not saved holds its card. After a failed read the
reports load again in their own column, the tab open staying.

| Part            | From                                                                                                                                                                                                                                                                                         |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Earlier reports | the step's inputs (`step_inputs`), an offering's assessment left to the Technical assessment tab: a consolidated report's individual ones                                                                                                                                                    |
| The form        | `step_checklist/`, through `waldur-proposals`' `StepChecklistForm`, the portal's; Save draft sends `submit_step_checklist_answers/`                                                                                                                                                          |
| Submit report   | saves what is not saved yet, then `submit_contribution/` (with an outcome when the step has outcomes); disabled, naming them, while a required answer is missing or an answer is to correct, and while a file uploads; not offered when the form failed to load (it says so, with Try again) |
| Decline         | `decline_contribution/`: with a reason, taking it out of the step's work; for a report handed to the user, Hand back returns it to its holder, keeping no reason. It warns when answers are not saved, and waits for a submission under way                                                  |
| Handed to you   | a report handed to the user and not accepted yet: Accept (`accept_contribution/`) or Hand back                                                                                                                                                                                               |
| Discussion      | a link to the step's discussion in the portal, where the call has one: its room is the portal's chat                                                                                                                                                                                         |

Leaving the page with answers not saved asks first, once however many forms
hold them: the browser's prompt on closing the tab or following a portal
link, the app's on its own links (`block` in the app router), which says
the answers are kept in the tab but not saved. The browser's back and
forward are not intercepted, and one while the app asks closes the
question and drops the move asked about. Instead a form keeps a draft of
the answers not saved in the tab's `sessionStorage`
(`report/reportDraft.tsx`), per user and per report (the slot, or the
proposal's step for a report with no slot yet, which the slot takes over
once a save or a file makes it), written shortly after each change and as
the form goes, each answer with the saved one it was typed over. Coming
back, the form's answers are read afresh, and the form takes back as
unsaved only the answers whose saved one is still the one they were typed
over, saying so, with Discard; one saved since, elsewhere, shows the saved
version, and the notice says so. A successful save or submission,
Discard, a decline or hand-back, and the report turning read-only
(submitted, declined, closed, archived) drop the draft. Files are not
kept: a file question, or a group with one, is left out of it. The drafts
are kept under waldur-auth-core's `USER_SESSION_PREFIX`: signing out on
purpose (the portal's logout page) forgets them, a session that expires
keeps them for the user's return, and signing in, as the app opens,
forgets any other user's. Only the user's own slot, never one handed to
them, takes over a blank report's draft.

A step not started yet shows "Not open yet" and what it waits for: the
reports of the steps it reads, or, where the backend says they are all in
(`ready_to_complete`, given to whoever completes the step), the step's
completion, with a link to the portal for them. A submitted report shows its answers read-only, a declined
one the reason given.

Not yet here, each with its own issue: viewing a PDF in the page (the API
serves documents inline with waldur/waldur-mastermind#1624; until then each
document has Download, and its row has room for a View action), and a
rating scale's step (waldur/waldur-mastermind#1725: `ratingStep` in
`packages/projects` reads it).

## Profile & availability

`profile/`: what the call's managers and panel chairs pick experts by.

| Section                          | From                                                                                                                                                                          | Action                                                                                                              |
| -------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| Availability                     | `proposal-expert-availability/`: the coming rounds of the calls whose panels the user sits on, until their results are out, the soonest first (waldur/waldur-mastermind#1630) | Answer or Change answer: available or not, with a note (`answer/`)                                                  |
| ORCID                            | `reviewer-profiles/me/`                                                                                                                                                       | Connect, Sync, Disconnect (`connect_orcid`, `sync_orcid`, `disconnect_orcid`)                                       |
| Expertise and keywords           | the profile's `expertise_set`                                                                                                                                                 | Add keyword (the portal's dialog), remove one                                                                       |
| Publications                     | the profile's `publications`, newest first                                                                                                                                    | Import from ORCID (`import_publications`); editing one is the portal's                                              |
| Conflict-of-interest disclosures | `coi-disclosures/?reviewer_uuid=<profile>`: the list also holds the disclosures of calls the user manages, so it is asked for the user's own                                  | File a disclosure: a person or organization, another conflict, or nothing (no conflict), for one call or in general |

A round shows what counts for it: the call managers' decision when they made
one (with their note, and the user's own answer beside it), else the user's
answer; with neither, "Not answered", which the backend reads as not
available. A call that needs availability offers only the experts available
for the round in its rapporteur picker.

A disclosure is a certified statement: the API takes no change or removal of
one once filed, so the page lists them and files new ones. One that declares
nothing certifies that the expert has no conflict. A call that requires a
disclosure before review (`COI_DISCLOSURE_REQUIRED`) counts only a current one
filed for that call, so the call picker lists the calls the user serves (of
their panels' coming cut-offs and the proposals their roles open), starts on
the call when there is only one, and names the general disclosure as not
counted for a call. A disclosure is current while `is_current` holds and
`valid_until` has not passed (the backend does not clear `is_current` when it
runs out), expired after that, and withdrawn once `is_current` is cleared.

Without a reviewer profile the page offers to create one (the portal's
prompt) and still shows availability, which does not need one.
Affiliations, the biography, alternative names and publishing the profile
stay in the portal's reviewer profile, which the page links to. ORCID
returns every connection to the deployment's `ORCID_REDIRECT_URI`, the
portal's `/orcid-callback/`; Connect ORCID remembers the page it started on
(`orcidReturn`, in the tab's session storage) and the callback sends the
user back to it.

The pieces the portal shows too live in `packages/proposals` (`reviewer/`):
the ORCID logo and actions, the add-keyword dialog, the create-profile prompt
and the profile query.

## Panels

`panels/`, in the sidebar only for a user who chairs a domain panel in a
coming cut-off: the panels come from their own availability rows
(`proposal-expert-availability/`, `panels[].is_chair`, as the backend
decides the chair per round), one per round whose results are not out.
`panels/<round>/<panel>/` opens one; an address naming a panel the user
does not chair reads as not theirs, without asking the API.

| Part                                                           | From                                                                                                                                                                                                                                                                                          |
| -------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Proposals                                                      | `proposal-proposals/?round_uuid=&panel_uuid=`                                                                                                                                                                                                                                                 |
| Lead, second and where each pick stands; what is still to pick | the panel's `assignment-summary` on the protected call (`round_uuid`, `panel_uuid`): each expert's holdings, and the gaps                                                                                                                                                                     |
| Experts and their load                                         | the same summary: availability, proposals of the cut-off held as lead and as second, the call's workload limit                                                                                                                                                                                |
| A proposal's picker                                            | the call's roles held by the panel's members (`proposal_roles`, `eligible_from=panel:member`), the proposal's holders with the rejected picks (`role_assignments/?include_revoked=true`) and the candidates (`role_assignment_candidates/?role_uuid=`), each with their availability and load |

Lead and Second (`planPick` in `packages/proposals`) assign the expert
(`role_assignments`), make a second the lead while the role has none
(`set_role_lead`), and replace a pick of the chair's still waiting for a
call manager's approval by withdrawing it first (`revoke_role_assignment`,
after a confirmation). As the backend has it, a pick that took effect, and
a lead that is set, are the call manager's to change: the buttons say so.
A candidate holding another role on the proposal, or with a conflict of
interest recorded, has both buttons disabled with the reason in the row;
whether a conflict is recorded is for those overseeing the call, so for a
chair the API leaves it out and refuses the pick itself. A pick the call
managers rejected shows with their reason.

Where a pick stands: waiting for approval, rejected, or picked. Whether the
expert's contract is signed and their conflict confirmed is for the holder
and those overseeing the call; the API leaves it out for a chair, and the
page shows it only to those who read it. An expert's access to the
proposal waits for their signed contract whatever the page shows: the
backend decides it.

## Run it

Under the portal's dev server, so it shares the portal's login:

```bash
yarn workspace waldur-expert-workspace dev:subpath   # this app on :5187, base /expert-workspace/
yarn start                                           # the portal, which proxies /expert-workspace to it
```

Then log in to the portal and open `http://localhost:8001/expert-workspace/`.
`EXPERT_WORKSPACE_PORT` moves the app's dev server, for both commands.
