import '@testing-library/jest-dom';
import { renderWithProviders } from '@/test/harness';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  nestedReviewerProfileExpertiseCreate,
  nestedReviewerProfileExpertiseDestroy,
  nestedReviewerProfileExpertiseList,
  nestedReviewerProfilePublicationsDestroy,
  nestedReviewerProfilePublicationsList,
  nestedReviewerProfilePublicationsPartialUpdate,
} from 'waldur-js-client';
import { createTablesStore } from 'waldur-table';

import { ExpertiseFormDialog } from './ExpertiseFormDialog';
import { PublicationFormDialog } from './PublicationFormDialog';
import { ReviewerExpertiseList } from './ReviewerExpertiseList';
import { ReviewerPublicationsList } from './ReviewerPublicationsList';

const page = (data: unknown[]) =>
  ({
    data,
    response: {
      headers: new Headers({
        'content-type': 'application/json',
        'x-result-count': `${data.length}`,
      }),
    },
  }) as any;

const profile = { uuid: 'p1' };
const keyword = {
  uuid: 'e1',
  expertise_keyword: 'Turbulence',
  expertise_category_name: 'Physics',
  proficiency_level: 'expert',
  years_experience: 0,
};
const publication = {
  uuid: 'pub1',
  title: 'A paper',
  venue: 'A journal',
  publication_year: 2024,
  doi: '10.1000/xyz',
  abstract: 'Text',
  is_excluded_from_matching: true,
};

const draw = (ui: React.ReactNode) =>
  renderWithProviders(<Provider store={createTablesStore()}>{ui}</Provider>);

const headers = () =>
  screen
    .getAllByRole('columnheader')
    .map((header) => header.textContent)
    .filter(Boolean);

describe("a reviewer's own lists", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(nestedReviewerProfileExpertiseList).mockResolvedValue(
      page([keyword]),
    );
    vi.mocked(nestedReviewerProfilePublicationsList).mockResolvedValue(
      page([publication]),
    );
  });

  it('show the keywords of the profile given', async () => {
    draw(<ReviewerExpertiseList profile={profile} />);
    const row = await screen.findByRole('row', { name: /Turbulence/ });
    expect(headers()).toEqual(
      expect.arrayContaining([
        'Keyword',
        'Category',
        'Proficiency',
        'Years of experience',
      ]),
    );
    expect(within(row).getByText('Expert')).toBeInTheDocument();
    // No year is an answer too.
    expect(within(row).getByText('0')).toBeInTheDocument();
    expect(
      vi.mocked(nestedReviewerProfileExpertiseList).mock.calls[0][0].path,
    ).toEqual({ reviewer_profile_uuid: 'p1' });
  });

  it("show the page's own words when there is nothing to list", async () => {
    vi.mocked(nestedReviewerProfileExpertiseList).mockResolvedValue(page([]));
    vi.mocked(nestedReviewerProfilePublicationsList).mockResolvedValue(
      page([]),
    );
    draw(
      <>
        <ReviewerExpertiseList profile={profile} placeholder="No keywords" />
        <ReviewerPublicationsList profile={profile} />
      </>,
    );
    expect(await screen.findByText('No keywords')).toBeInTheDocument();
    expect(
      await screen.findByText('No publications found'),
    ).toBeInTheDocument();
  });

  it('show a keyword just added', async () => {
    const user = userEvent.setup();
    vi.mocked(nestedReviewerProfileExpertiseCreate).mockResolvedValue(
      {} as any,
    );
    draw(
      <>
        <ReviewerExpertiseList profile={profile} />
        <ExpertiseFormDialog resolve={{ profile }} />
      </>,
    );
    await screen.findByRole('row', { name: /Turbulence/ });
    vi.mocked(nestedReviewerProfileExpertiseList).mockResolvedValue(
      page([keyword, { ...keyword, uuid: 'e2', expertise_keyword: 'Plasma' }]),
    );
    await user.type(screen.getAllByRole('textbox')[0], 'Plasma');
    await user.click(screen.getByRole('button', { name: 'Add' }));
    expect(
      await screen.findByRole('row', { name: /Plasma/ }),
    ).toBeInTheDocument();
  });

  it('show a publication with its DOI, and one edited as saved', async () => {
    const user = userEvent.setup();
    vi.mocked(nestedReviewerProfilePublicationsPartialUpdate).mockResolvedValue(
      {} as any,
    );
    draw(
      <>
        <ReviewerPublicationsList profile={profile} />
        <PublicationFormDialog
          resolve={{ profile, publication: publication as any }}
        />
      </>,
    );
    const row = await screen.findByRole('row', { name: /A paper/ });
    expect(
      within(row).getByRole('link', { name: /10\.1000\/xyz/ }),
    ).toHaveAttribute('href', 'https://doi.org/10.1000/xyz');
    expect(within(row).getByText('Excluded')).toBeInTheDocument();
    vi.mocked(nestedReviewerProfilePublicationsList).mockResolvedValue(
      page([{ ...publication, title: 'A better paper' }]),
    );
    await user.click(screen.getByRole('button', { name: 'Update' }));
    expect(
      await screen.findByRole('row', { name: /A better paper/ }),
    ).toBeInTheDocument();
    expect(
      vi.mocked(nestedReviewerProfilePublicationsPartialUpdate).mock.calls[0][0]
        .path,
    ).toEqual({ reviewer_profile_uuid: 'p1', uuid: 'pub1' });
  });

  it('remove a publication once confirmed', async () => {
    const user = userEvent.setup();
    vi.mocked(nestedReviewerProfilePublicationsDestroy).mockResolvedValue(
      {} as any,
    );
    draw(<ReviewerPublicationsList profile={profile} />);
    const row = await screen.findByRole('row', { name: /A paper/ });
    await user.click(within(row).getByRole('button', { name: 'Actions' }));
    expect(await screen.findByText('Edit')).toBeInTheDocument();
    await user.click(screen.getByText('Remove'));
    // The confirmation is the modal mock's, which says yes.
    await waitFor(() =>
      expect(nestedReviewerProfilePublicationsDestroy).toHaveBeenCalledWith({
        path: { reviewer_profile_uuid: 'p1', uuid: 'pub1' },
      }),
    );
  });

  it('remove the keywords ticked', async () => {
    const user = userEvent.setup();
    vi.mocked(nestedReviewerProfileExpertiseDestroy).mockResolvedValue(
      {} as any,
    );
    draw(<ReviewerExpertiseList profile={profile} />);
    const row = await screen.findByRole('row', { name: /Turbulence/ });
    expect(screen.queryByRole('button', { name: 'Remove' })).toBeNull();
    await user.click(within(row).getByRole('checkbox'));
    await user.click(await screen.findByRole('button', { name: 'Remove' }));
    await waitFor(() =>
      expect(nestedReviewerProfileExpertiseDestroy).toHaveBeenCalledWith({
        path: { reviewer_profile_uuid: 'p1', uuid: 'e1' },
      }),
    );
  });
});
