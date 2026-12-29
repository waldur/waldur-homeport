import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import { ProjectUsageReport } from './ProjectUsageReport';
import { UsageReportVis } from './UsageReportVis';

const HOUR = { name: 'CPUHR', counts_per_unit: 3600 };

const makeReport = (project: string, seconds: number, usage_unit?: object) =>
  ProjectUsageReport.fromApiResponse({
    id: 1,
    year: 2026,
    month: 8,
    project_identifier: project,
    resource: 'cluster-a',
    is_complete: true,
    report: {
      project,
      users: {},
      reports: {
        '2026-08-01': {
          is_complete: true,
          reports: { alice: { seconds } },
          components: { cpu: { alice: { seconds: 3600 } } },
        },
      },
      usage_unit,
      component_units: { cpu: HOUR },
    },
  } as any);

const GBP = { name: 'GBP', counts_per_unit: 1_000_000 };
const pounds = makeReport('a.portal', 12_500_000, GBP);
const morePounds = makeReport('c.portal', 1_000_000, GBP);
const hours = makeReport('b.portal', 7200);

describe('UsageReportVis', () => {
  it('shows one unit at a time when the reports differ in unit', async () => {
    renderWithProviders(<UsageReportVis reports={[pounds, hours]} />);
    expect(screen.getByText(/2\.0 h across/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'GBP' }));

    expect(screen.getByText(/12\.5 GBP across/)).toBeInTheDocument();
    expect(screen.queryByText(/ h across/)).not.toBeInTheDocument();
    expect(screen.getByText('Usage (GBP)')).toBeInTheDocument();
  });

  it('groups by project when the chosen unit has several', async () => {
    renderWithProviders(
      <UsageReportVis reports={[hours, pounds, morePounds]} />,
    );
    expect(screen.queryByRole('radio', { name: 'By project' })).toBeNull();

    await userEvent.click(screen.getByRole('radio', { name: 'GBP' }));

    expect(screen.getByRole('radio', { name: 'By project' })).toBeChecked();
  });

  it('labels the pie by project with the unit it shows', async () => {
    renderWithProviders(<UsageReportVis reports={[pounds, morePounds]} />);
    await userEvent.click(screen.getByRole('radio', { name: 'By user' }));
    await userEvent.selectOptions(screen.getByRole('combobox'), 'cpu');
    expect(screen.getByText('Usage (h)')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'By project' }));
    await userEvent.click(screen.getByRole('radio', { name: 'Pie' }));

    expect(screen.getByText('Usage (GBP)')).toBeInTheDocument();
  });

  it('offers no choice of unit when there is only one', () => {
    renderWithProviders(<UsageReportVis reports={[pounds]} />);
    expect(screen.getByText(/12\.5 GBP across/)).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'GBP' })).toBeNull();
  });
});
