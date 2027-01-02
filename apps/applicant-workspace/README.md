# Applicant workspace

What someone applying to calls for proposals needs, as a standalone micro-app
on `waldur-shell` (see `docs/micro-apps.md`). The plan is
waldur/waldur-homeport#913. It holds My proposals, Open calls and the page of one
proposal, where it is written and submitted (waldur/waldur-homeport#920).

Every image holds it; users are offered it in Administration → User interface
→ Micro-apps. The menu lists it for every signed-in user where call management
is on (`marketplace.show_call_management_functionality`): a first-time
applicant holds no role yet, so none is asked for.

## My proposals

| Section             | From                                                                                                                 |
| ------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Waiting for you     | `proposal-my-tasks/`, the tasks whose `view` is `applicant`: changes to submit, a step to answer, an award to accept |
| Drafts              | `proposal-proposals/?as_role=applicant&state=draft`, the one that closes first on top                                |
| Submitted proposals | `proposal-proposals/?as_role=applicant`, every other state, newest first                                             |

`as_role=applicant` keeps to the proposals whose team the user is on: someone
who also evaluates or runs calls does not see those here. The section of tasks
is left out when nothing waits, and the sidebar counts them. Changes to submit,
a response to reviews and an award to answer open here; every other task opens
the portal at the section it is done in.

## A proposal

`proposals/<uuid>/`. A draft, or a proposal sent back for changes, is the
portal's form (`ProposalDraftForm` in `packages/proposals`) for whoever on its
team may edit it: project details, the call's application form, resource
requests and the team. A draft is saved a couple of seconds after
the last change (`Autosave`), changed fields only; a proposal sent back for
changes is saved by its button. When two people change the same field, the
second is shown both versions and picks one (`SaveConflicts`).
Leaving with unsaved changes asks first, and what was
typed is kept in the tab until it is saved (`KeptInTab` in
`packages/proposals`), files aside. Anything else is read: where the proposal is in its
evaluation, what was asked for, and once the decision is released, what was
awarded or why it was rejected.

The response to reviews (`ResponseStepCard`) shows what the reviews say and the
form to answer them, and the reports released to the applicant are read below
it. The proposal's author gives the response: the API keeps one per person and
takes that of whoever submits, so a second manager's answers would be dropped.
The others read it once it is submitted.

A manager of the proposal withdraws it while it is evaluated
(`WithdrawProposalAction`), and accepts or declines its award
(`AwardResponseActions`), by the portal's own rules. An accepted proposal links
to its project in the portal.

In the portal, which the page links to:

- comments on a field, and the work after the award: extensions and final
  reports;
- a proposal the user is not on the team of, staff included: this app never
  changes one for its applicant;
- a resource request whose offering asks for one of the option types only the
  portal draws. Its dialog links there.

## Open calls

`calls/`: the public calls with a round open now or opening later
(`has_active_round`), as the portal's cards. Apply opens the portal's own
dialog (`CreateProposalDialog` in `packages/proposals`), then the new proposal
here.
It is disabled, with the reason, when the user is not eligible, holds as many
proposals as the call allows, or no round is open. On a portal that only lists
calls (`marketplace.call_only`) it leads to the call's external site instead,
and is left out for a call that names none. Details opens the call in the
portal.

## Run it

Under the portal's dev server, so it shares the portal's login:

```bash
yarn workspace waldur-applicant-workspace dev:subpath   # this app on :5188, base /applicant-workspace/
yarn start                                              # the portal, which proxies /applicant-workspace to it
```

Then log in to the portal and open
`http://localhost:8001/applicant-workspace/`. `APPLICANT_WORKSPACE_PORT` moves
the app's dev server, for both commands.
