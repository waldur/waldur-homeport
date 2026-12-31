# Call designer

Where a call manager sets a call's forms and workflow, as a standalone
micro-app on `waldur-shell` (see `docs/micro-apps.md`). The application
form page shows the
application in the order applicants fill it in: the built-in parts (project
details, resource requests, project team) as cards linking to their settings
in the portal, and between them the form's sections, repeating groups,
titles, instructions and questions. The shared question editor
(`waldur-projects/question-editor`) opens beside the outline.

Every image holds it; users are offered it in Administration → User interface
→ Micro-apps.

- **Calls.** The picker lists the calls the user may update (`CALL.UPDATE`
  on the call or its managing organization, all of them for staff). Archived
  calls are marked and open read-only on every page, as in the portal.
- **Workflow.** The Steps page is the portal's Steps & settings table
  (`waldur-proposals`), without the evaluators of a step, which stay in the
  portal. A step's form opens in Step forms, and Step forms' Configure step
  opens the step's settings in place.
- **Notifications.** Who the steps mail, on which event: by step, or as a
  matrix of a phase's events and audiences, and the mail sent without a rule on
  a tab of its own. The dialogs that preview a mail, edit its rule and word it
  are the portal's (`waldur-proposals`). The step mail's two shared wordings,
  and the steps that word it themselves, are listed under the steps. The editor
  (Monaco, from `waldur-form`) loads when a wording is first opened. The
  portal's own wording is changed by staff, in the portal.
- **Checks.** Everything the workflow check finds, in the forms, the steps
  and the call's settings, each with a link to where it is fixed: here, or in
  the portal for what this app does not set.
- **URL.** `?call=<uuid>` names the call. Without it the first call opens; a
  call the user cannot edit gets an explanation, never another call.
- **Who edits what.** The checklist administration decides: staff reach every
  form, anyone else only the forms their calls own
  (waldur/waldur-mastermind#1585). A form it does not let the user reach is
  shown as shared, and read-only. The API does not yet say which forms a call
  owns, so staff can edit a shared form here as well.
- **Forms with answers.** Until waldur/waldur-mastermind#1586 the server
  refuses a call manager's change to an answered form; the editor shows its
  message.
- **Data.** `proposal-protected-calls/`, and for the form
  `checklists-admin/`, `checklists-admin-questions/` and
  `checklists-admin-question-dependencies/`.

## Run it

Under the portal's dev server, so it shares the portal's login:

```bash
yarn workspace waldur-call-designer dev:subpath   # this app on :5186, base /call-designer/
yarn start                                        # the portal, which proxies /call-designer to it
```

Then log in to the portal and open `http://localhost:8001/call-designer/`.
