import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  infosystemComponentsBind,
  infosystemComponentsCreate,
  infosystemDependenciesCreate,
  infosystemDependenciesList,
  infosystemDependenciesPartialUpdate,
  infosystemEnvironmentsDetectDependencies,
} from 'waldur-js-client';

import { DraftConnection, emptyDraft, WizardDraft } from './model';
import { saveDiscoveredComponents } from './persist';

const connection = (
  key: string,
  from: string,
  to: string,
  port: number | null,
  origin: DraftConnection['origin'],
  status: DraftConnection['status'],
): DraftConnection => ({
  key,
  from,
  to,
  port,
  protocol: 'tcp',
  origin,
  status,
  type: 'depends_on',
  criticality: 'hard',
});

const draft = (connections: DraftConnection[]): WizardDraft => ({
  ...emptyDraft('customer-1', 'Agency'),
  name: 'Registry',
  infosystemUuid: 'is-1',
  components: ['web', 'api', 'db'].map((name) => ({
    key: name,
    name,
    role: 'application',
    selector: { type: 'resource', name_glob: `${name}*` },
    resources: [{ uuid: `r-${name}`, name: `${name}-1` }],
  })),
  connections,
});

const stored = (
  uuid: string,
  from: string,
  to: string,
  port: number,
  origin = 'detected',
) => ({
  uuid,
  from_component: `c-${from}`,
  to_component: `c-${to}`,
  port,
  origin,
  confirmed: false,
  dismissed: false,
  detail: { via: { network: 'net' } },
});

describe('saveDiscoveredComponents connections', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(infosystemComponentsCreate).mockImplementation(({ body }) =>
      Promise.resolve({ data: { uuid: `c-${body.name}` } } as any),
    );
    vi.mocked(infosystemDependenciesPartialUpdate).mockResolvedValue({} as any);
    vi.mocked(infosystemDependenciesCreate).mockResolvedValue({
      data: { uuid: 'dep-new' },
    } as any);
    vi.mocked(infosystemEnvironmentsDetectDependencies).mockResolvedValue(
      {} as any,
    );
  });

  it('confirms the detected connection the server stored instead of drawing a new one', async () => {
    vi.mocked(infosystemDependenciesList).mockResolvedValue({
      data: [stored('dep-1', 'web', 'api', 8443)],
    } as any);

    const outcome = await saveDiscoveredComponents(
      draft([connection('k1', 'web', 'api', 8443, 'detected', 'confirmed')]),
    );

    expect(infosystemEnvironmentsDetectDependencies).toHaveBeenCalledWith({
      path: { uuid: 'is-1' },
    });
    expect(infosystemDependenciesPartialUpdate).toHaveBeenCalledWith({
      path: { uuid: 'dep-1' },
      body: {
        type: 'depends_on',
        criticality: 'hard',
        confirmed: true,
        dismissed: false,
      },
    });
    expect(infosystemDependenciesCreate).not.toHaveBeenCalled();
    expect(outcome.ok).toBe(true);
    expect(outcome.draft.connections[0].uuid).toBe('dep-1');
  });

  it('dismisses a detected connection the user rejected, so detection does not suggest it again', async () => {
    vi.mocked(infosystemDependenciesList).mockResolvedValue({
      data: [stored('dep-2', 'api', 'db', 5432)],
    } as any);

    await saveDiscoveredComponents(
      draft([connection('k2', 'api', 'db', 5432, 'detected', 'dismissed')]),
    );

    expect(infosystemDependenciesPartialUpdate).toHaveBeenCalledWith({
      path: { uuid: 'dep-2' },
      body: { confirmed: false, dismissed: true },
    });
  });

  it('leaves a detected connection not yet reviewed as the stored suggestion', async () => {
    vi.mocked(infosystemDependenciesList).mockResolvedValue({
      data: [stored('dep-3', 'web', 'db', 5432)],
    } as any);

    const outcome = await saveDiscoveredComponents(
      draft([connection('k3', 'web', 'db', 5432, 'detected', 'pending')]),
    );

    expect(infosystemDependenciesPartialUpdate).not.toHaveBeenCalled();
    expect(infosystemDependenciesCreate).not.toHaveBeenCalled();
    expect(outcome.draft.connections[0].uuid).toBe('dep-3');
  });

  it("creates the user's own connection, and skips detection without detected ones", async () => {
    vi.mocked(infosystemDependenciesList).mockResolvedValue({
      data: [],
    } as any);

    await saveDiscoveredComponents(
      draft([connection('k4', 'web', 'db', null, 'user', 'confirmed')]),
    );

    expect(infosystemEnvironmentsDetectDependencies).not.toHaveBeenCalled();
    expect(infosystemDependenciesCreate).toHaveBeenCalledWith({
      body: expect.objectContaining({
        from_component: 'c-web',
        to_component: 'c-db',
        port: null,
        confirmed: true,
      }),
    });
  });

  it('saves a confirmed detected connection as the user’s own when detection finds nothing', async () => {
    vi.mocked(infosystemEnvironmentsDetectDependencies).mockRejectedValue(
      new Error('down'),
    );
    vi.mocked(infosystemDependenciesList).mockResolvedValue({
      data: [],
    } as any);

    const outcome = await saveDiscoveredComponents(
      draft([connection('k5', 'web', 'api', 8443, 'detected', 'confirmed')]),
    );

    expect(infosystemDependenciesCreate).toHaveBeenCalledTimes(1);
    expect(outcome.ok).toBe(true);
  });
});

describe('saveDiscoveredComponents shared components', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(infosystemComponentsCreate).mockImplementation(({ body }) =>
      Promise.resolve({ data: { uuid: `c-${body.name}` } } as any),
    );
    vi.mocked(infosystemDependenciesList).mockResolvedValue({
      data: [],
    } as any);
  });

  it('creates a reference to the owner component and binds nothing', async () => {
    const outcome = await saveDiscoveredComponents({
      ...emptyDraft('customer-1', 'Agency'),
      name: 'Analytics',
      infosystemUuid: 'is-2',
      references: ['owner-lb'],
      components: [
        {
          key: 'r-ownerlb',
          name: 'shared lb',
          role: 'load-balancer',
          selector: { type: 'manual' },
          resources: [{ uuid: 'r-lb', name: 'registry-lb-1' }],
          reference: {
            componentUuid: 'owner-lb',
            componentName: 'registry-lb',
            infosystemUuid: 'is-1',
            infosystemName: 'Population registry',
          },
        },
      ],
      connections: [],
    });

    expect(infosystemComponentsCreate).toHaveBeenCalledWith({
      body: {
        environment: 'is-2',
        name: 'shared lb',
        role: 'load-balancer',
        kind: 'reference',
        referenced: 'owner-lb',
      },
    });
    expect(infosystemComponentsBind).not.toHaveBeenCalled();
    expect(outcome.ok).toBe(true);
    expect(outcome.draft.components[0].uuid).toBe('c-shared lb');
  });
});
