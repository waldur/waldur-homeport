import { renderWithProviders } from '@/test/harness';
import { screen } from '@testing-library/react';
import { Form } from 'react-final-form';
import { describe, expect, it, vi } from 'vitest';

import { STEP_KINDS } from '../workflow/stepKinds.fixture';

import { StepCheckPage } from './StepCheckPage';
import { EMPTY_STEP_VALUES } from './stepForm';

vi.mock('../roles/queries', () => ({
  useCallProposalRoles: () => ({ data: [] }),
  useCallStepsNamingRoles: () => ({ data: [] }),
}));
vi.mock('../workflow-description/queries', () => ({
  useCallWorkflowDescription: () => ({ data: undefined }),
}));

const decision = STEP_KINDS.find((kind) => kind.id === 'decision')!;
const DECISION = {
  ...decision,
  config_fields: [...decision.config_fields, 'evaluation_tracks'],
};

describe('StepCheckPage', () => {
  it('lists the evaluation tracks with their priorities', () => {
    renderWithProviders(
      <Form
        onSubmit={() => undefined}
        render={() => (
          <StepCheckPage
            pages={['evaluation', 'check']}
            kind={DECISION}
            values={{
              ...EMPTY_STEP_VALUES,
              evaluation_tracks: [
                { key: 'standard', name: 'Standard', is_default: true },
                { key: 'eu', name: 'EU funding priority', priority: 1 },
              ],
            }}
            callUuid="call"
            showEnableSwitch={false}
            onChange={() => undefined}
          />
        )}
      />,
    );
    expect(
      screen.getByText('Standard, EU funding priority (priority 1)'),
    ).toBeInTheDocument();
  });
});
