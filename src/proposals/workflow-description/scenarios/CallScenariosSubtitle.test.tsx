import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { CallScenariosSubtitle } from './CallScenariosSubtitle';

const data = (overrides = {}) =>
  ({
    status: 'idle',
    error: null,
    template: { uuid: 'template-uuid', name: 'Benchmark', version: 1 },
    scenarios: [{ key: 'accepted', name: 'Accepted', description: '' }],
    version: 2,
    checked_at: '2026-10-10T10:00:00Z',
    results: [{ key: 'accepted', status: 'passed' }],
    totals: { total: 1, passed: 1, failed: 0, error: 0 },
    coverage: {
      steps: 1,
      exercised: [],
      unexercised: [],
      untried_outcomes: {},
    },
    ...overrides,
  }) as any;

describe('CallScenariosSubtitle', () => {
  it('says what scenarios are for when the call has no template', () => {
    render(<CallScenariosSubtitle data={data({ template: null })} />);
    expect(
      screen.getByText('Saved paths the workflow must keep passing.'),
    ).toBeInTheDocument();
  });

  it('says a run is on its way', () => {
    render(<CallScenariosSubtitle data={data({ status: 'running' })} />);
    expect(
      screen.getByText(/Dry runs from the template Benchmark/),
    ).toBeInTheDocument();
    expect(screen.getByText('Running now.')).toBeInTheDocument();
  });

  it('says the scenarios have not run yet', () => {
    render(
      <CallScenariosSubtitle data={data({ checked_at: null, totals: null })} />,
    );
    expect(screen.getByText('Not run yet.')).toBeInTheDocument();
  });

  it('says when they last ran, the result and that every step is reached', () => {
    render(<CallScenariosSubtitle data={data()} />);
    expect(
      screen.getByText(
        /^Checked .+, version 2 · 1 passed · every step reached\.$/,
      ),
    ).toBeInTheDocument();
  });

  it('leaves the steps no scenario reaches to the alert', () => {
    render(
      <CallScenariosSubtitle
        data={data({
          totals: { total: 1, passed: 0, failed: 1, error: 0 },
          coverage: {
            steps: 2,
            exercised: [],
            unexercised: ['extension'],
            untried_outcomes: {},
          },
        })}
      />,
    );
    expect(
      screen.getByText(/^Checked .+, version 2 · 1 failed\.$/),
    ).toBeInTheDocument();
  });
});
