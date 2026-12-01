# waldur-my-infrastructure (proof of concept)

The "My infrastructure" view as a standalone micro-app on `waldur-shell`: for
people whose projects come with a platform already preordered, who create
what they need on top of it and never see offerings, plans or orders.

It covers **compute**: the project's OpenStack tenant (shown as a "compute
quota") and the virtual machines on it, and, read-only, the project's
**Kubernetes** cluster and its namespaces. Creating namespaces and
object-storage buckets need backend work first (see Known gaps).

`waldur.deploy` is `false`: CI and MR previews build it, production images
leave it out.

## Pages

| Page                | What it shows                                                                                                                                                                                                                                               | Endpoints                                                                                                                                                                                                    |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Overview            | VM count, cost this month, a card per compute quota and cluster (or "Not ordered")                                                                                                                                                                          | `projects/` (`billing_price_estimate`), `marketplace-resources/?offering_type=OpenStack.Tenant`, `openstack-instances/` (count)                                                                              |
| Virtual machines    | Every VM of the project and every request for one in one list: search by name, address or OS; filter by status (running, stopped, changing, error, requested) with counts; an erred VM shows its error; the list re-checks every 5 s while a VM changes     | `openstack-instances/?project_uuid=&field=…` (only the fields the list shows: the whole instance took 7 s for 19 VMs, these 0.6 s), `marketplace-resources/?offering_type=OpenStack.Instance&state=Creating` |
| New virtual machine | `vms/new/`: the create form on its own page (from the VM list and the overview); Cancel goes back to the list, a request waiting for approval opens on its own page                                                                                         | see below                                                                                                                                                                                                    |
| A VM                | Status, Restart/Stop/Start, Connect; cost this month and last, share of the quota, how to connect (with the login name the image suggests), specifications, recent activity, Delete; tabs for disks, network & firewall, the invoice lines and all activity | `openstack-instances/<uuid>/`, `marketplace-resources/<uuid>/` (creation order), `invoice-items/?resource_uuid=`, `events/?scope=`, `restart/`, `marketplace-resources/<uuid>/terminate/`                    |
| A requested VM      | What was asked for and the quota it will use, progress from request to ready; Approve or Decline (with a reason) for whoever the backend lets approve, Cancel for whoever asked; moves on to the VM once it exists                                          | `marketplace-resources/<uuid>/` (`order_in_progress`), `marketplace-orders/?can_approve_as_consumer=true&resource_uuid=`, `approve_by_consumer/`, `reject_by_consumer/`, `cancel/`                           |
| Kubernetes          | Each cluster's API endpoint, version and nodes, and its namespaces (read-only)                                                                                                                                                                              | `rancher-clusters/?project_uuid=`, `rancher-namespaces/?cluster_uuid=`, `rancher-projects/?cluster_uuid=`                                                                                                    |
| Usage & billing     | This or last month's invoice items per resource, totals per type                                                                                                                                                                                            | `invoice-items/?project_uuid=&year=&month=`, `marketplace-resources/?project_uuid=` (names and types by URL)                                                                                                 |

Creating a VM is a marketplace order on a tenant's instance offering (the form
asks which compute quota first when the project has several), found
the way the portal's `AddResourceButton` finds it
(`marketplace-resources/<tenant>/offering_for_subresources/`). The form asks
only for name, size, operating system, network and SSH key; the rest takes the
tenant's defaults (the `default` security group, a system disk as large as
the image and size need). A tenant's VM offering is private and is ordered
without a plan, as the portal's own VM form does: its public details list the
parent tenant offering's plans, which the backend refuses for it.

A request that waits for someone (a project manager's approval, the
provider, a start date) has no VM yet. It is listed under **Requested** above
the VM table, with who it waits for, from the marketplace resource in
`Creating` and its `order_in_progress` (a project member cannot see the order
itself).

## Run it

Under the portal's dev server, so it shares the portal's login:

```bash
yarn workspace waldur-my-infrastructure dev:subpath   # this app on :5182, base /my-infrastructure/
yarn start                                            # the portal, which proxies /my-infrastructure to it
```

Then open `http://localhost:8001/my-infrastructure/` after logging in to the
portal.

`dev:subpath` sets `VITE_API_URL=/`: under the portal the API is same-origin.

### With demo data

`preset/my_infrastructure.json` is mastermind's `openstack_cloud` preset (one
project with three compute quotas, 19 VMs, volumes, networks) plus a second
project with nothing ordered (ML Research) and two months of invoices for every
compute quota, VM and volume. Its months move to the current ones on load
(`rebase_billing_history`). Rebuild it with `preset/generate.py`. It has no
Kubernetes cluster: the preset loader cannot import Rancher clusters.

Mastermind reads extra presets from `WALDUR_CORE["DEMO_PRESETS_EXTRA_DIRS"]`.
With the workspace hub's dev stack, a settings module outside mastermind sets
it, and `HOMEPORT_DIR` makes the stack's portal this checkout:

```python
# <somewhere>/myinfra_settings.py
from waldur_core.server.dev_settings import *  # noqa

WALDUR_CORE["DEMO_PRESETS_EXTRA_DIRS"] = ["<this checkout>/apps/my-infrastructure/preset"]
```

```bash
HOMEPORT_DIR=<this checkout> PYTHONPATH=<somewhere> DJANGO_SETTINGS_MODULE=myinfra_settings \
  ./scripts/start-dev-stack.sh --preset my_infrastructure      # from waldur-claude-workspace
yarn workspace waldur-my-infrastructure dev:subpath             # from this checkout
```

Then sign in at `http://localhost:10781/` as `member`, `manager` or `owner`
(password `demo`) and open `/my-infrastructure/`.

## Known gaps

- **Kubernetes namespaces** can be listed (`rancher-namespaces/`) but not
  created: the API has no create endpoint, nor a kubeconfig download.
- **Object-storage buckets** have no model in the API.
- **Identity-aware proxy access** (the mockup's "Via identity-aware proxy"
  tab) is not modelled; the access dialog shows addresses, the SSH key and a command to copy.
- **Cost.** A VM on a compute quota has no price of its own: the quota is
  billed by its limits, so the create form says "No extra charge" and what the
  VM takes of the quota, and blocks a size that does not fit. A price shows
  only where the VM offering has a priced plan of its own. "Cost this month so
  far" is the invoice on every page; the project estimate stands in only when
  no invoice lines are visible, labelled as an estimate.
- **Approval.** The form says before Create whether a request needs approval
  and who gives it, and afterwards what happened (created, or waiting and
  opened on its request page). The rule mirrors the backend's (`ORDER.APPROVE`
  approves; `ORDER.APPROVE_PRIVATE` on the project skips approval for a
  private VM offering), read from the roles, not their names.
- **Billing visibility.** A project member sees invoice items only when the
  organisation shares billing with its projects
  (`display_billing_info_in_projects`); otherwise Usage & billing shows
  "Nothing billed" with a hint, since an empty list and a hidden one look the
  same from here. Owners always see them.
- **Cost per VM** is not shown in the VM list: it is on Usage & billing, from
  the invoice, not as a live "cost so far".
- **Who approves** is asked of the backend (`can_approve_as_consumer`), not
  read from role names: it is a permission each deployment gives its own
  roles. In the demo preset an organisation owner approves, a project
  manager does not.
- **The SSH login name** is a hint read from the image name (`ubuntu` for
  Ubuntu); the API does not report it.
- **No router dependency.** `src/router.ts` is the same small History API
  router as provider-calls.
