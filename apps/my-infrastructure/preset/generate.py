"""Builds my_infrastructure.json from mastermind's openstack_cloud preset.

    python3 generate.py <waldur-mastermind>/src/waldur_mastermind/marketplace/demo_presets/presets/openstack_cloud.json my_infrastructure.json
"""
import copy, json, sys
src, out = sys.argv[1], sys.argv[2]
d = json.load(open(src))
p = copy.deepcopy(d)
p['_metadata'] = {
    'title': 'My infrastructure',
    'description': 'openstack_cloud plus what the My infrastructure micro-app shows: '
                   'a second project with no platform, and two months of invoices '
                   'for the compute quotas of Demo Project, billed by their limits.',
    'version': '1.0.0',
    'scenarios': ['My infrastructure micro-app'],
    'rebase_billing_history': True,
}
CUST = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'
PROJ = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb'
EMPTY = 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb2'
p['customers'][0]['display_billing_info_in_projects'] = True
p['projects'].append({'uuid': EMPTY, 'name': 'ML Research',
    'description': 'A project with no platform ordered yet', 'customer_uuid': CUST})
p['user_roles'] += [
    {'uuid': 'ae000000000000000000000000000004', 'user_uuid': '00000000000000000000000000000005',
     'role_name': 'PROJECT.MEMBER', 'scope_type': 'structure.project', 'scope_uuid': EMPTY},
    {'uuid': 'ae000000000000000000000000000005', 'user_uuid': '00000000000000000000000000000004',
     'role_name': 'PROJECT.MANAGER', 'scope_type': 'structure.project', 'scope_uuid': EMPTY},
]
types = {o['uuid']: o['type'] for o in p['offerings']}
# Anchored on Oct/Nov 2026; the loader moves them to the month it loads in.
months = [(2026, 10, 'created', 31, 1.0), (2026, 11, 'pending', 16, 16 / 30)]
invoices, items = [], []
n = 0
for i, (year, month, state, days, share) in enumerate(months):
    inv = f'1e{i:030d}'
    invoices.append({'uuid': inv, 'customer_uuid': CUST, 'year': year, 'month': month,
                     'state': state, 'created': f'{year}-{month:02d}-01T00:00:00+00:00',
                     'invoice_date': f'{year}-{month:02d}-01'})
    start, end = f'{year}-{month:02d}-01T00:00:00+00:00', f'{year}-{month:02d}-{days:02d}T23:59:59+00:00'
    def item(res, name, qty, unit, price):
        global n
        n += 1
        items.append({'uuid': f'1f{n:030d}', 'invoice_uuid': inv, 'resource_uuid': res['uuid'],
                      'project_uuid': PROJ, 'name': f"{res['name']} / {name}",
                      'quantity': round(qty, 2), 'measured_unit': unit,
                      'unit_price': price, 'unit': 'quantity', 'start': start, 'end': end})
    for res in p['resources']:
        if res.get('project_uuid') != PROJ:
            continue
        t = types.get(res['offering_uuid'])
        lim = res.get('limits') or {}
        if t == 'OpenStack.Tenant':
            item(res, 'vCPU quota', lim.get('cores', 0) * share, 'cores', 4.0)
            item(res, 'RAM quota', lim.get('ram', 0) / 1024 * share, 'GB', 1.5)
            item(res, 'Storage quota', lim.get('storage', 0) / 1024 * share, 'GB', 0.05)
        # VMs and volumes on a tenant are not billed on their own: the
        # tenant is, by its quota limits, as Waldur bills OpenStack.
p['invoices'], p['invoice_items'] = invoices, items
json.dump(p, open(out, 'w'), indent=2)
print(len(invoices), 'invoices', len(items), 'items', len(p['resources']), 'resources')
