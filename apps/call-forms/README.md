# Call forms

Where a call manager edits a call's application form, as a standalone
micro-app on `waldur-shell` (see `docs/micro-apps.md`). The page shows the
application in the order applicants fill it in: the built-in parts (project
details, resource requests, project team) as cards linking to their settings
in the portal, and between them the form's sections, repeating groups,
titles, instructions and questions. The shared question editor
(`waldur-projects/question-editor`) opens beside the outline.

Every image holds it; users are offered it in Administration → User interface
→ Micro-apps.

- **Calls.** The picker lists the draft and active calls the user may update
  (`CALL.UPDATE` on the call or its managing organization, all of them for
  staff). Archived calls are read-only and left out.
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
yarn workspace waldur-call-forms dev:subpath   # this app on :5186, base /call-forms/
yarn start                                     # the portal, which proxies /call-forms to it
```

Then log in to the portal and open `http://localhost:8001/call-forms/`.
