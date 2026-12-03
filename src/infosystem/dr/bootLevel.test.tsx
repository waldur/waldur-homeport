import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { infosystemEnvironmentsDrRecoveryPlanRetrieve } from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import { ComponentBootLevel, getBootLevel } from './bootLevel';

const ROWS = [
  {
    type: 'step',
    key: 'boot-1',
    stage: 'boot',
    title: 'Boot level 1',
    level: 1,
    phase: 'infrastructure',
    components: ['is-db-1'],
    estimate_seconds: 38,
  },
  {
    type: 'step',
    key: 'boot-2',
    stage: 'boot',
    title: 'Boot level 2',
    level: 2,
    phase: 'applications',
    components: ['is-app-1', 'is-app-2'],
    estimate_seconds: 38,
  },
] as any;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(infosystemEnvironmentsDrRecoveryPlanRetrieve).mockResolvedValue({
    data: { rows: ROWS, slots: [], findings: [] },
  } as any);
});

describe('Boot level', () => {
  it('finds the level a component boots at', () => {
    expect(getBootLevel(ROWS, 'is-app-2')).toBe(2);
    expect(getBootLevel(ROWS, 'is-db-1')).toBe(1);
    expect(getBootLevel(ROWS, 'is-web-9')).toBeNull();
  });

  it('shows the level in the component details, with where it comes from', async () => {
    renderWithProviders(
      <ComponentBootLevel infosystemUuid="is-1" component="is-app-1" />,
    );
    const level = await screen.findByTestId('component-boot-level');
    expect(level).toHaveTextContent('Boot level 2');
    expect(level).toHaveTextContent(
      "Boot order comes from the components' depends-on connections.",
    );
    expect(
      within(level).getByRole('link', { name: 'Open the connections' }),
    ).toBeInTheDocument();
  });

  it('shows nothing for a component the plan does not boot', async () => {
    renderWithProviders(
      <ComponentBootLevel infosystemUuid="is-1" component="is-web-9" />,
    );
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(
      screen.queryByTestId('component-boot-level'),
    ).not.toBeInTheDocument();
  });
});
