# Call forms

Where a call manager works on a call's application form, as a standalone
micro-app on `waldur-shell` (see `docs/micro-apps.md`). It shows which form
the chosen call uses and how many questions it has; editing comes with
waldur/waldur-homeport#780.

Every image holds it; users are offered it in Administration → User interface
→ Micro-apps.

- **Calls.** The picker lists the draft and active calls the user may update
  (`CALL.UPDATE` on the call or its managing organization, all of them for
  staff). Archived calls are read-only and left out.
- **URL.** `?call=<uuid>` names the call. Without it the first call opens; a
  call the user cannot edit gets an explanation, never another call.
- **Data.** `proposal-protected-calls/` and, for the number of questions,
  `proposal-protected-calls/available_compliance_checklists/`.

## Run it

Under the portal's dev server, so it shares the portal's login:

```bash
yarn workspace waldur-call-forms dev:subpath   # this app on :5186, base /call-forms/
yarn start                                     # the portal, which proxies /call-forms to it
```

Then log in to the portal and open `http://localhost:8001/call-forms/`.
