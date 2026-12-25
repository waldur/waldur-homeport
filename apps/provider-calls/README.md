# Provider call desk (`waldur-provider-calls`, proof of concept)

A service provider's work in calls for proposals, as a standalone micro-app
on `waldur-shell`: the calls asking for the provider's offerings, the
assessments the calls hand to its offering teams, what applicants request,
and the demand per call and round.

It is built around the **offering manager**. The provider's owners get the
same app: they answer requests and see the team's slots, but have no
assessments of their own unless an offering has no manager and they stand
in. Offering evaluators, who hold no organisation role, see their tasks on
the Inbox and Technical assessments pages.

Every image holds it; users are offered it in Administration → User
interface → Micro-apps.

## Pages

The sidebar groups the pages by what they are about: the calls the provider's
offerings take part in, the proposals that ask for them, and what awards deliver.

| Section   | Page                  | What it shows                                                                                                                                                 | Endpoints                                                                                                                            |
| --------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
|           | Inbox                 | Task counts, the user's tasks, calls waiting for an answer, team slots soonest due                                                                            | `proposal-my-tasks/` (+ `summary/`), `proposal-requested-offerings/?state=requested`, `…/team_slots/`                                |
| Calls     | Call invitations      | Every call that asked for an offering; accept, or decline with a reason                                                                                       | `proposal-requested-offerings/` (+ `accept/`, `cancel/`)                                                                             |
| Calls     | Offerings in calls    | The accepted offerings of open calls: rounds, plan, limits per proposal, budget, and the questions on each request                                            | `proposal-requested-offerings/?state=accepted&call_state=`, `proposal-public-calls/…/offerings/…/request_checklist/`                 |
| Proposals | Proposals             | What applicants request of the provider's offerings                                                                                                           | `proposal-requested-resources/`                                                                                                      |
| Proposals | Technical assessments | Every open slot of the provider's offerings, and the user's own tasks                                                                                         | `…/team_slots/`, `proposal-my-tasks/`                                                                                                |
| Proposals | Demand overview       | Proposals and requested/awarded amounts per offering, call and round                                                                                          | `proposal-offering-demand/`                                                                                                          |
| Awards    | Awards to provision   | Orders awards placed on the provider's offerings: awarded vs requested amounts; approve to provision, or refuse with a reason                                 | `marketplace-orders/?provider_uuid=&from_award=true&state=`, `approve_by_provider/`, `reject_by_provider/`                           |
| Awards    | Awarded allocations   | The resources delivered for awards: awarded amounts, state, start and end, and the extension or final report open on each; filtered by call, offering and end | `marketplace-provider-resources/?provider_uuid=&from_award=true` (+ `award_call_uuid`, `effective_end_date_before`), `…/team_slots/` |

The URLs keep the pages' earlier keys (`requests/`, `team/`, `awards/`,
`demand/`; Offerings in calls is `offerings/`), so links made before the renaming still open them.

A proposal opens here too (`proposals/<uuid>/`), as the offering team sees
it: the team's contributions with what each asks of its offering, submitted,
handed on, accepted or declined in place; the details; the steps. The cards
and dialogs come from `waldur-proposals` (`packages/proposals`), which the
portal uses as well. The step's form, the rest of the proposal and the
award's orders stay on the portal's pages, linked.

The provider switcher lists the organisations whose call invitations the
user answers: through a role on one of its offerings (the team), or through
a role on the organisation itself once a call has asked for one of its
offerings. Some users look into every service provider:

- staff, who may do anything;
- support, who read everything and act nowhere: the backend refuses their
  actions, so the desk offers none and labels the provider "read-only";
- whoever holds a site-wide role that answers call invitations, which the
  backend lets act on every offering.

Requests and slots carry no provider of their own, so one provider is
always selected (the user's own team, else the first, until the user
picks), and it is kept in the URL as `?provider=`.

## Run it

Under the portal's dev server, so it shares the portal's login (same origin,
same `waldur/auth/*` storage keys):

```bash
yarn workspace waldur-provider-calls dev:subpath   # this app on :5181, base /provider-calls/
yarn start                                         # the portal, which proxies /provider-calls to it
```

Then open `http://localhost:8001/provider-calls/` after logging in to the
portal. The `call_management` demo preset has providers to try:
`centre_north_admin` and `centre_south_admin` (owner and offering manager)
and `centre_south_evaluator` (offering evaluator), password `demo`.

Standalone (`yarn workspace waldur-provider-calls dev`, `:5181`) is a
different origin and so has no login of its own; it is only useful for
layout work. Set `VITE_ROOT_APP_URL` in `.env` (see `.env.example`) so its
links to the portal resolve.

## After the award

A provider has two checkpoints after a proposal is awarded:

- **The award's orders.** Allocation places an ordinary marketplace order on
  each awarded offering, consumer side already approved. The provider
  approves it (the resource is provisioned) or refuses it (nothing is, and
  that offering drops out of the award's extensions and final report). This
  is the Awards to provision page.
- **Extension and closing steps.** A call can add an extension phase
  (applicant request, then e.g. a per-offering feasibility assessment by the
  offering team, then a decision) and a closing phase (final report). Their
  offering-team steps go to the managers of the offerings the award
  _provisioned_, not the ones requested. Their slots and tasks appear on the
  Inbox and Technical assessments pages, badged Extension or Closing from the
  `phase` that `OfferingTeamSlot` and `MyTask` carry.

Awarded allocations brings the two together, one row per resource. A row links
the team's own open extension or closing slots; while the step is with somebody
else (the applicant writing the final report, say) it names the open phase from
the resource's `award.open_run_phase`. An order still to be approved, or refused, is
not there: those stay on Awards to provision.

## Known gaps

- **No router dependency.** `src/router.ts` is a small History API router
  for eight flat pages. Swap it for react-router once pages nest or load data
  per route.
- **Two lists and the inbox are still fetched whole.** Call invitations,
  Awards to provision, Awarded allocations, Proposals and My tasks are `waldur-table`'s `Table` fetching its own pages
  (`useTable` with `createFetcher`), with sorting where the endpoint orders
  and search on Awards and Proposals. Team slots and Demand come from
  endpoints that are not paginated, so `QueryTable` (`src/components.tsx`)
  pages them in the browser. The inbox's previews and the sidebar's counts
  still fetch the whole Call invitations, Awards to provision, My tasks and
  team slots lists; they need a
  count of their own first.
- **The sidebar counts what waits for the provider:** the user's tasks on
  Inbox, requests to answer on Call invitations, open team slots on Technical
  assessments, and award orders to approve on Awards to provision. With no
  provider selected the lists hold everything the user can see, so only Inbox
  is counted.
- **A list without a title bar has no Refresh.** Call invitations, My tasks and the
  in-memory lists show the table's error view if they fail to load, and are
  retried by reloading the page.
- **A step's form is filled in the portal.** The card links there while
  required answers are missing; the form moves to `waldur-proposals` once
  `waldur-form` has file upload (see that package's README).
