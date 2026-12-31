import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PropertyList } from 'waldur-ui';

import {
  CreatedByRow,
  ProjectDurationRow,
  RoundDeadlineRow,
  ScienceFieldsRow,
} from './ProposalFactRows';

const renderRow = (row: JSX.Element) =>
  render(<PropertyList variant="summary">{row}</PropertyList>);

describe('proposal fact rows', () => {
  it('says a round without a cut-off is continuously open', () => {
    renderRow(<RoundDeadlineRow round={{ cutoff_time: null }} />);
    expect(screen.getByText(/^Round deadline/)).toBeInTheDocument();
    expect(screen.getByText('Continuously open')).toBeInTheDocument();
  });

  it('names no round where the deployment hides calls', () => {
    renderRow(
      <RoundDeadlineRow round={{ cutoff_time: null }} callVocabulary={false} />,
    );
    expect(screen.getByText(/^Submission closes/)).toBeInTheDocument();
    expect(screen.queryByText(/Round/)).not.toBeInTheDocument();
  });

  it('explains a duration that a subscription decides', () => {
    renderRow(<ProjectDurationRow duration={{ months: 6 }} />);
    expect(screen.getByText('6 months')).toBeInTheDocument();
    expect(
      screen.getByText('Set by the longest subscription requested.'),
    ).toBeInTheDocument();
  });

  it('explains nothing where the call fixes the duration', () => {
    renderRow(<ProjectDurationRow duration={{ days: 365 }} />);
    expect(screen.getByText('365 days')).toBeInTheDocument();
    expect(screen.queryByText(/subscription|options/)).not.toBeInTheDocument();
  });

  it('leaves out an applicant the call conceals', () => {
    renderRow(<CreatedByRow proposal={{ created_by_name: null }} />);
    expect(screen.queryByText(/Created by/)).not.toBeInTheDocument();
  });

  it("names the science fields in the call's own words", () => {
    renderRow(
      <ScienceFieldsRow
        proposal={{
          science_fields: [
            {
              sub_domain: 'physics',
              sub_domain_name: 'Physical sciences',
              sub_domain_code: '1.3',
              domain_uuid: 'natural',
              domain_name: 'Natural sciences',
              share: 100,
              is_primary: true,
            },
          ],
        }}
        labels={{ science_fields: 'Research areas' }}
      />,
    );
    expect(screen.getByText(/^Research areas/)).toBeInTheDocument();
    expect(screen.getByText(/Physical sciences/)).toBeInTheDocument();
    expect(screen.queryByText(/Science fields/)).not.toBeInTheDocument();
  });
});
