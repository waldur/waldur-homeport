# Applicant workspace

What someone applying to calls for proposals needs, as a standalone micro-app
on `waldur-shell` (see `docs/micro-apps.md`). The plan is
waldur/waldur-homeport#913. This app has its first two pages, My proposals and
Open calls (waldur/waldur-homeport#919). A proposal still opens in the portal,
until it can be written here (waldur/waldur-homeport#920).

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
is left out when nothing waits, and the sidebar counts them.

## Open calls

`calls/`: the public calls with a round open now or opening later
(`has_active_round`), as the portal's cards. Apply opens the portal's own
dialog (`CreateProposalDialog` in `packages/proposals`), then the new proposal.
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
