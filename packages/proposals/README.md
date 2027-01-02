# waldur-proposals

Proposal workflow pieces shared by the portal (`src/`) and the micro-apps
(`apps/*`). It sits one level above `waldur-ui`: `waldur-ui` holds building
blocks that know nothing about Waldur, this package holds a slice of the
proposal domain built from them.

## What is here

| Module                                             | What it holds                                                                                                                                                                                                          |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `contributions/queries.ts`                         | Query hooks and keys for a proposal's contributions, their form answers, offering assessments and reopenings                                                                                                           |
| `workflow/queries.ts`                              | Workflow state and step queries, `latestInstanceOfEachStep`                                                                                                                                                            |
| `outcomes.ts`                                      | Wording of step and contribution outcomes and statuses                                                                                                                                                                 |
| `CoiDeclaration`                                   | The conflict-of-interest declaration a contributor confirms                                                                                                                                                            |
| `conflicts/ConflictCheckCard`                      | What an evaluator reads before the proposal opens: title, summary, applicants, requested resources                                                                                                                     |
| `conflicts/ReportConflictDialog`                   | Report a conflict of interest with a proposal one holds a role on, or is asked to review                                                                                                                               |
| `conflicts/AcceptAssignmentDialog`                 | Accept a review assignment with the conflict-of-interest declaration, or report a conflict instead                                                                                                                     |
| `conflicts/coiTypes`                               | The types of conflict of interest, for a call's settings and a report                                                                                                                                                  |
| `contributions/ContributionOutcomeBadge`           | An outcome as a badge                                                                                                                                                                                                  |
| `contributions/ContributionStatusBadge`            | How far the work on a contribution is                                                                                                                                                                                  |
| `contributions/ContributionDetails`                | A contribution's open row: its holder, amounts, what is asked, what was said; the page adds the rest below                                                                                                             |
| `contributions/StepContributionsTable`             | A step's contributions as the body of its card; the page draws a row's details and actions                                                                                                                             |
| `contributions/ContributionRowActions`             | What the viewer may do with a contribution: its row's menu, and the lock and submit button ending its open row; the page adds its own items                                                                            |
| `contributions/ContributionRowDetails`             | A contribution's whole open row: details, form or answers, approvals, lock and submit; with `useContributionRowStates` for what is open or unlocked                                                                    |
| `contributions/SubmitContributionDialog`           | Submit a contribution with its outcome, conditions and comment                                                                                                                                                         |
| `contributions/DelegateContributionDialog`         | Hand a contribution on to one of its candidates                                                                                                                                                                        |
| `contributions/useContributionActions`             | Accept, decline and take back a handed-on contribution                                                                                                                                                                 |
| `configuration/ProposalFieldsSection`              | A call's Project details fields, supporting document formats and PDF page limit, with their wording                                                                                                                    |
| `inputs/queries.ts`                                | Queries and rules for what earlier steps produced (`step_inputs`) and the reports released to the applicant                                                                                                            |
| `inputs/StepOutputs`                               | Those outputs read-only: `StepInputsList`, `ContributionOutput`, `ReleasedReportBody`                                                                                                                                  |
| `inputs/ResponseStepCard`                          | The applicant's response to what earlier steps produced: those outputs, the form the page draws, and its submission                                                                                                    |
| `inputs/StepAnswerValue`                           | A step answer as its reader sees it, a stored file as a download                                                                                                                                                       |
| `facts/ProposalFactRows`                           | A proposal's facts as `PropertyList` rows, each with its one label                                                                                                                                                     |
| `facts/ProposalOverviewCard`                       | Those facts as the "Details overview" card; a page adds rows, links and buttons                                                                                                                                        |
| `facts/EndingField`, `facts/roundCutoff`           | A deadline as text, and a round without a cut-off                                                                                                                                                                      |
| `facts/ProposalBadge`                              | A proposal's state as a badge, and its name                                                                                                                                                                            |
| `facts/ProposalStateBadge`                         | That state in a list, with changes requested and a decision held for the round's publication                                                                                                                           |
| `facts/SubmissionDeadlineField`                    | By when a draft must be submitted                                                                                                                                                                                      |
| `facts/projectDuration`                            | How long the awarded project will run: `useProjectDuration`, `formatProjectDuration`                                                                                                                                   |
| `applicationForm/answeredForm`                     | A form as its saved answers show it: hidden questions left out, a group's too                                                                                                                                          |
| `applicationForm/ProjectDetailsCard`               | The Project details to fill in, with how many are filled; `ProjectDetailsFields` are its fields. Without a proposal every field can be tried, as in the Call designer's preview                                        |
| `applicationForm/ProposalSidebar`                  | Beside an application being filled in: Progress, the cost, Submit and Save as draft, and what is still needed. The page passes its router's links (`renderStepLink`) and the terms (`footer`)                          |
| `applicationForm/ComplianceFormStep`               | The application form without sections, loaded and drawn as one card to fill in                                                                                                                                         |
| `applicationForm/DocumentationFiles`               | A proposal's attached documents, read-only; `UploadDocumentationFiles` adds and removes them, and the page says what to ask before a removal (`confirmRemoval`)                                                        |
| `applicationForm/ComplianceAnswers`                | The application form's answers read-only, under its headings                                                                                                                                                           |
| `review/reviewScale.ts`                            | The scale a call scores reviews on, and a score written against it                                                                                                                                                     |
| `files`                                            | Stored files of answers and documents: `isFileUpload`, `FileLink`, `downloadApiFile`                                                                                                                                   |
| `expert/proposalRoles.ts`                          | An expert's evaluator roles, and whether one opens its proposal now (`isRoleInEffect`)                                                                                                                                 |
| `stepForm/StepChecklistForm`                       | A step's form (`step_checklist`) with Save, and the actions an app adds below it (`renderActions`)                                                                                                                     |
| `stepForm/answers.ts`                              | A form's answers: which are filled, which required ones are missing, what to send                                                                                                                                      |
| `stepForm/answerFileUploader.ts`                   | Upload of a file answer, and its error wording                                                                                                                                                                         |
| `requestedLines.ts`                                | What a proposal asks of an offering, named and in units with their period (`getRequestedLines`)                                                                                                                        |
| `RequestedLinesCell`                               | Those lines in a table cell, one compact line per component                                                                                                                                                            |
| `demand/offeringDemand.ts`                         | Demand rows: pending, accepted and closed groups of a round side by side, per component, with pools                                                                                                                    |
| `demand/DemandComponentsRow`                       | A demand row opened: each component's asks, awards and what the call's pools have left                                                                                                                                 |
| `offering-requests/OfferingRequestCommitments`     | What a provider commits to by accepting a call's request: plan, per-proposal bounds, pools                                                                                                                             |
| `offering-requests/AcceptOfferingRequestDialog`    | Accept a call's request with those commitments, warning when the offering has no managers                                                                                                                              |
| `offering-requests/offeringManagers.ts`            | `needsOfferingManagers`: the call hands steps to the offering's team and nobody is on it                                                                                                                               |
| `calls/CallCard`                                   | A call in a grid; the frontend passes what it offers there (Apply, Details) and where the call opens                                                                                                                   |
| `create/CreateProposalDialog`                      | Starts a proposal in a call's round; the frontend passes its configuration and opens the new proposal                                                                                                                  |
| `create/useCallApplication`                        | Whether the user may apply to a call now, in which round, and why not                                                                                                                                                  |
| `requests/ResourceRequestsSummary`                 | The resources a proposal asks for, read-only, as a card; the page adds the award and comments                                                                                                                          |
| `draft/formAnswers.ts`                             | What a draft's save leaves out or refuses, and a refused save or submit as errors on the form's fields                                                                                                                 |
| `draft/changeRequests.ts`                          | The changes asked of an applicant, and which parts of the proposal they may edit now (`isPartEditable`)                                                                                                                |
| `draft/ChangeRequestNotice`                        | What the applicant is asked to change, above the reopened form                                                                                                                                                         |
| `draft/DeleteDraftButton`                          | Deletes a draft after asking; the page passes where to go then (`onDeleted`)                                                                                                                                           |
| `draft/saveDraft.ts`                               | What saving a draft sends, one part at a time, and what the backend refused of each part                                                                                                                               |
| `draft/useProposalCanSubmit`                       | The backend's verdict on submitting, reloaded apart from the proposal                                                                                                                                                  |
| `draft/useProposalDraft`                           | A proposal as its applicant edits it: the form's answers, its starting values, the parts open for editing                                                                                                              |
| `draft/useSaveProposalDraft`                       | Saving and submitting it, with each refusal reported and marked on its field                                                                                                                                           |
| `draft/ProposalDraftForm`                          | The whole form: sections, progress, saving and submitting. The page passes its frame, sections, sidebar and router (`block`, `onSubmitted`)                                                                            |
| `draft/KeptInTab`                                  | In a form: keeps what is typed and not saved yet in the tab, and brings it back, saying so, when the form opens again. The page passes the fields and the data they are drawn from; files are left out (`isKeptInTab`) |
| `draft/useVersionedSave`                           | Saves only the changed fields, each with the version it was changed from. One someone else saved meanwhile is held back until the user picks a version; `SaveConflicts` shows both                                     |
| `draft/Autosave`                                   | Saves the form a while after the last change, and again after a failure; `AutosaveStatus` says whether all is saved. On with the form's `autosave`, for drafts only and never for someone acting for the applicant     |
| `team/ProposalTeamCard`                            | The card around the team of an application being filled in                                                                                                                                                             |
| `draft/proposalSteps`                              | The sections of an application being filled in, drawn by the components a page passes (`createProposalSteps`)                                                                                                          |
| `draft/useProposalDraftSections`                   | Which of them are shown, complete and open; the open ones are kept in the URL                                                                                                                                          |
| `reviewer/`                                        | The reviewer profile: `useReviewerProfile`, ORCID logo and actions, create profile, and the expert's keywords and publications (`ReviewerExpertiseList`, `ReviewerPublicationsList` and their dialogs)                 |
| `awards/awardLimits`                               | An award's amounts per component, granted against requested (`getAwardLimitLines`, `OrderAwardLimits`)                                                                                                                 |
| `workflow-steps/WorkflowStepsSection`              | A call's workflow steps: phases, stages, row actions, expanded rows, Add/Configure dialogs, sequence                                                                                                                   |
| `workflow-steps/WorkflowStepsContext`              | What a page adds to the steps: the evaluators under a step (`renderEvaluators`), the link to its form                                                                                                                  |
| `workflow-steps/stepForm.ts`                       | A step's settings as a form: pages, fields, values, request body; `setMatrixChatCheck` for chat                                                                                                                        |
| `roleNames`, `useRoleNames`                        | The roles named in messages, as staff named them; the portal sets `setRoleNameSource`, an app calls `useRoleNames`                                                                                                     |
| `workflow/constants`, `stages`, `statusLabels`     | Step kinds, roles, transition modes and their wording; which steps run together; status labels                                                                                                                         |
| `workflow/StepGroupHeader`, `WorkflowStepLabel`    | The phase and parallel-stage headers of a steps table; a step's name with its details                                                                                                                                  |
| `workflow/WorkflowTimeline`                        | The tracker of a proposal's steps, for the call team, an offering's team, the applicant or an evaluator                                                                                                                |
| `workflow/resultsPublication`, `applicantTimeline` | What the applicant is told of a step, and when                                                                                                                                                                         |
| `workflow/StepScore`, `heldDecision`, `runPhase`   | A step's score and passing line; a decision held for the round; what a step after the award belongs to                                                                                                                 |
| `workflow-description/`                            | The call's workflow description, check and history queries; a step in words (`summary`, `explain`)                                                                                                                     |
| `notifications/`                                   | The mail a call's steps send: a step's rules and previews (`StepNotificationsDialog`), the rules matrix                                                                                                                |
| `workflow-check/`                                  | What the workflow check found: where each finding is fixed (`findingTarget`), and its summary alert                                                                                                                    |
| `review/criteriaScore`                             | Weighted review criteria: each one's share and label                                                                                                                                                                   |
| `roles/`                                           | A call's evaluator roles (`useCallProposalRoles`), and the warning that a role or step lacks people                                                                                                                    |
| `team/`                                            | A proposal's team as a card (`ProposalTeamSection`) and its Add menu; any team's members, invitations and adding one (`TeamMembersList`, `AddMemberDialog`); who may (`useProposalTeamRules`)                          |

## Rules

- **No router, no store, no `@/` imports.** What an app knows comes in as
  props: who is signed in (`currentUserUuid`), where its pages are
  (`formHref`). Links go through `waldur-ui`'s `AppLink`, drawn by the app's
  `LinkProvider`.
  Tables are `waldur-table`'s, whose page and sorting live in the tables
  store the app already provides (the portal's, or `mountMicroApp`'s).
- **The backend decides what a viewer may do.** A contribution carries
  `can_fill`, `can_delegate` and `can_accept`; the components show the
  actions those allow and add no permission logic of their own.
- **The SDK is not a dependency here.** `waldur-js-client` resolves through
  workspace hoisting, as in `waldur-api-client`, so every app sees the one
  pinned (or locally linked) build.

## Moving code here

Follow the `waldur-form` extraction: `git mv` the module into this
package, replace the old file in `src/` with a one-line re-export so the
portal's imports do not change, and swap the module's `@/` imports for
their package equivalents (`waldur-i18n-runtime`, `waldur-form`,
`waldur-shell`'s `useManagedMutation`, `waldur-notifications`). What only
the portal does around a moved piece stays in `src/`: the step's form there
(`StepChecklistSection.tsx`) adds its accordion card, the rich-text editor
and the navigation guard around `StepChecklistForm`.

The workflow steps keep one piece in `src/`, which the portal's
`WorkflowStepsSection` passes in: the people on each step (`StepEvaluators`,
the call's team, invitations and reviewer pool). The mail dialogs are here
(`StepNotificationsDialog`, `MailDialog`), with the editor of a mail's wording
(`MailCustomisePane`); a frontend passes them the user's rights and staff's way
to the portal's own wording. The portal words a mail sent without a rule on a
page of its own (`CallMailPage`, in `src/`), the Call designer in the dialog.

The portal's `StepContributionsSection` keeps only what it alone adds to a
step's contributions: extending a deadline, requesting changes, and what an
extension or final report asks.

A submitted proposal is read in two shared cards, `ProjectDetailsSummary` and
`ComplianceSummary` (the application form's answers). The first takes what a
frontend adds: comments and a button per field (`reviewParts`) and the call
team's changes (`panelAction`, `resubmissionAction`, `trackAction`). A page that keeps which of its cards are open puts
`SectionOpenProvider` around them; without it a card starts folded.

The award is in `awards/`: set against the request (`useAwardComparison`,
`AwardedResourcesTable`), and the applicant's answer to it
(`AwardResponseActions`) or way out before it (`WithdrawProposalAction`). Who may
act comes in as a prop, from `teamRules`. Changing an award is the call team's,
and stays in the portal's `AwardedResourcesSection`.

Still in `src/` and next in line:

- The portal's `StepInputsSection` and `ReleasedReportsSection` cards:
  their read-only parts and the applicant's response (`ResponseStepCard`) are
  here, the cards stay in `src/` with what only the portal does in them (what
  evaluators read, the release dialog).
- Resource requests: their prices, purchase order and amounts are in
  `requests/`, and read the deployment's currency, hidden prices and wording
  from `RequestPresentationProvider`. The add and
  edit dialog and its pages are here too, and take a frontend's own option
  fields and start date from `RequestFormPartsProvider`. One without option
  fields of its own gives `portalHref`: an offering with an option type the
  shared fields do not cover shows a link there in place of its options. So are the table's
  columns and expanded row (`resourceRequestColumns`,
  `requestExpandableRowFor`); put `RequestPresentationProvider` around the
  table. `ResourceRequestsStep` is the form's whole card: the table, adding,
  editing and removing. It takes the frontend's own dialog (`FormDialog`,
  the shared one inside its providers) and, where someone may change a
  proposal for its applicant, what to ask first (`confirmChange`,
  `changeNote`). On a call with templates it shows the choice of them
  instead, and `AnswersDialog` (`RequestAnswersDialog` inside the frontend's
  providers) asks what a saved template leaves open.
- Activity: needs a table. The portal's is now the `waldur-table` package,
  so it can move.
