import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  LoadScienceDomainPresetResponse,
  scienceDomainsLoadPreset,
  scienceDomainsPresetsList,
} from 'waldur-js-client';

vi.unmock('@/modal/actions');
vi.unmock('../../../packages/ui/src/Dialog/modalContext');

import { ModalProvider } from '@/modal/ModalContext';
import { ModalRoot } from '@/modal/ModalRoot';
import { useNotify } from '@/store/notify';
import { renderWithProviders } from '@/test/harness';

import { ScienceDomainLoadPresetButton } from './ScienceDomainLoadPresetButton';

const domainConflict = {
  code: '1',
  existing_name: 'Physics',
  existing_domain_code: null,
  existing_domain_name: null,
  preset_name: 'Natural Sciences',
};

const subdomainConflict = {
  code: '7.3',
  existing_name: 'Others',
  existing_domain_code: 'P1',
  existing_domain_name: 'Particle physics',
  preset_name: 'Other natural sciences',
};

const submitPreset = async () => {
  const refetch = vi.fn();
  const user = userEvent.setup();
  renderWithProviders(
    <ModalProvider>
      <ScienceDomainLoadPresetButton refetch={refetch} />
      <ModalRoot />
    </ModalProvider>,
  );
  await user.click(screen.getByRole('button', { name: 'Load preset' }));
  await user.click(await screen.findByRole('combobox'));
  await user.click(await screen.findByText('OECD Fields of Science 2007'));
  await user.click(screen.getByRole('button', { name: 'Load' }));
  return refetch;
};

const loadPreset = async (
  conflicts: LoadScienceDomainPresetResponse['conflicts'],
  alreadyLoaded: LoadScienceDomainPresetResponse['already_loaded'] = [],
  createdSubdomains = 3,
) => {
  vi.mocked(scienceDomainsLoadPreset).mockResolvedValue({
    data: {
      created_domains: 0,
      created_subdomains: createdSubdomains,
      skipped_domains: 6,
      skipped_subdomains: 40,
      already_loaded: alreadyLoaded,
      conflicts,
    },
  } as any);
  const refetch = await submitPreset();
  await waitFor(() => expect(refetch).toHaveBeenCalled());
};

const cellTexts = (row: HTMLElement) =>
  within(row)
    .getAllByRole('cell')
    .map((cell) => cell.textContent);

const sectionRows = (section: HTMLElement) =>
  within(section).getAllByRole('row').slice(1).map(cellTexts);

const SUMMARY =
  'Created 0 domains and 3 sub-domains, skipped 6 domains and 40 sub-domains.';

describe('ScienceDomainLoadPresetButton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(scienceDomainsPresetsList).mockResolvedValue({
      data: [
        {
          name: 'oecd_fos_2007',
          label: 'OECD Fields of Science 2007',
          description: 'The OECD classification.',
        },
      ],
    } as any);
  });

  it('closes with a summary when nothing conflicts', async () => {
    await loadPreset([]);

    expect(useNotify().showSuccess).toHaveBeenCalledWith(SUMMARY);
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  it('says the preset is already loaded when there was nothing to add', async () => {
    await loadPreset(
      [],
      [{ code: '7', name: 'Others', loaded_subdomains_count: 1 }],
      0,
    );

    expect(useNotify().showSuccess).toHaveBeenCalledWith(
      'This preset is already loaded, no new domains were added.',
    );
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  it('stays open when loading fails', async () => {
    vi.mocked(scienceDomainsLoadPreset).mockRejectedValue(new Error('500'));
    await submitPreset();

    await waitFor(() =>
      expect(useNotify().showErrorResponse).toHaveBeenCalled(),
    );
    expect(
      screen.getByRole('dialog', { name: 'Load science domain preset' }),
    ).toBeInTheDocument();
    expect(useNotify().showSuccess).not.toHaveBeenCalled();
  });

  it('lists the domains whose code is already in use', async () => {
    await loadPreset([domainConflict]);

    const dialog = await screen.findByRole('dialog', {
      name: 'Preset codes already in use',
    });
    expect(within(dialog).getByText(SUMMARY)).toBeInTheDocument();
    const [header, ...rows] = within(dialog).getAllByRole('row');
    expect(header).not.toHaveTextContent('Under domain');
    expect(rows.map(cellTexts)).toEqual([['1', 'Natural Sciences', 'Physics']]);
    expect(useNotify().showSuccess).not.toHaveBeenCalled();
  });

  it('lists the domains that were already loaded apart from the conflicts', async () => {
    await loadPreset(
      [domainConflict],
      [{ code: '7', name: 'Others', loaded_subdomains_count: 1 }],
    );

    const sections = await screen.findAllByRole('region');
    expect(sections).toHaveLength(2);
    const [loaded, conflicts] = sections;
    expect(loaded).toHaveAccessibleName(/Already loaded/);
    expect(
      within(loaded).getByRole('columnheader', {
        name: 'Sub-domains already loaded',
      }),
    ).toBeInTheDocument();
    expect(sectionRows(loaded)).toEqual([['7', 'Others', '1']]);
    expect(conflicts).toHaveAccessibleName(/Conflicts/);
    expect(sectionRows(conflicts)).toEqual([
      ['1', 'Natural Sciences', 'Physics'],
    ]);
  });

  it('leaves out the already loaded domains when there are none', async () => {
    await loadPreset([domainConflict]);

    expect(
      await screen.findByRole('region', { name: /Conflicts/ }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('region', { name: /Already loaded/ }),
    ).not.toBeInTheDocument();
  });

  it('has a Close button below the conflicts', async () => {
    await loadPreset([domainConflict]);
    await screen.findByText('Preset codes already in use');

    await userEvent.setup().click(screen.getByText('Close'));

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
  });

  it('returns focus to the button once the conflicts are closed', async () => {
    await loadPreset([domainConflict]);
    await screen.findByText('Preset codes already in use');

    await userEvent.setup().keyboard('{Escape}');

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Load preset' })).toHaveFocus(),
    );
  });

  it('says which domain a conflicting sub-domain is under', async () => {
    await loadPreset([domainConflict, subdomainConflict]);

    const dialog = await screen.findByRole('dialog', {
      name: 'Preset codes already in use',
    });
    const [header, ...rows] = within(dialog).getAllByRole('row');
    expect(header).toHaveTextContent('Under domain');
    expect(rows.map(cellTexts)).toEqual([
      ['1', 'Natural Sciences', 'Physics', '—'],
      ['7.3', 'Other natural sciences', 'Others', 'P1 Particle physics'],
    ]);
  });
});
