import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { load } from 'js-yaml';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { infosystemEnvironmentsDrManifestRetrieve } from 'waldur-js-client';

import { saveFile } from '../../../../packages/ui/src/saveFile';
import { renderWithProviders } from '../test/render';

import { ManifestDialog } from './manifest';

// The manifest saves through waldur-ui's own module.
vi.mock('../../../../packages/ui/src/saveFile', () => ({ saveFile: vi.fn() }));

const INFOSYSTEM = { uuid: 'is-1', name: 'Lab three-tier' } as any;

const MANIFEST = {
  apiVersion: 'drim.waldur.com/v1beta1',
  kind: 'Infosystem',
  metadata: { name: 'lab-three-tier' },
  spec: {
    components: [{ name: 'is-db-1', type: 'vm', dependsOn: [] }],
    secrets: [{ name: 'vault-unseal' }],
  },
};

const renderDialog = () =>
  renderWithProviders(<ManifestDialog resolve={{ infosystem: INFOSYSTEM }} />);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ManifestDialog', () => {
  it('shows the manifest as YAML, as the endpoint gives it', async () => {
    vi.mocked(infosystemEnvironmentsDrManifestRetrieve).mockResolvedValue({
      data: { manifest: MANIFEST, errors: [] },
    } as any);
    renderDialog();
    const yaml = await screen.findByTestId('dr-manifest-yaml');
    expect(yaml).toHaveTextContent('apiVersion: drim.waldur.com/v1beta1');
    // Nothing added and nothing lost on the way.
    expect(load(yaml.textContent)).toEqual(MANIFEST);
    expect(screen.queryByTestId('dr-manifest-error')).not.toBeInTheDocument();
  });

  it('downloads it as a YAML file', async () => {
    vi.mocked(infosystemEnvironmentsDrManifestRetrieve).mockResolvedValue({
      data: { manifest: MANIFEST, errors: [] },
    } as any);
    renderDialog();
    await screen.findByTestId('dr-manifest-yaml');
    await userEvent.click(screen.getByRole('button', { name: 'Download' }));
    expect(saveFile).toHaveBeenCalledWith(
      expect.any(Blob),
      'Lab three-tier-drim-manifest.yaml',
    );
    expect(screen.getByRole('button', { name: 'Copy' })).toBeInTheDocument();
  });

  it('lists the errors over the manifest', async () => {
    vi.mocked(infosystemEnvironmentsDrManifestRetrieve).mockResolvedValue({
      data: {
        manifest: MANIFEST,
        errors: ['spec/components/0: is-db-1 has no disk.'],
      },
    } as any);
    renderDialog();
    expect(await screen.findByTestId('dr-manifest-error')).toHaveTextContent(
      'is-db-1 has no disk.',
    );
    expect(screen.getByTestId('dr-manifest-yaml')).toBeInTheDocument();
  });

  it('shows only the errors when no manifest can be derived', async () => {
    vi.mocked(infosystemEnvironmentsDrManifestRetrieve).mockResolvedValue({
      data: { manifest: null, errors: ['The infosystem has no component.'] },
    } as any);
    renderDialog();
    const manifest = await screen.findByTestId('dr-manifest');
    expect(within(manifest).getByTestId('dr-manifest-error')).toHaveTextContent(
      'The infosystem has no component.',
    );
    expect(screen.queryByTestId('dr-manifest-yaml')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Download' }),
    ).not.toBeInTheDocument();
  });
});
