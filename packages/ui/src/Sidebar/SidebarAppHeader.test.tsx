import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SidebarAppHeader } from './SidebarConvenience';

describe('SidebarAppHeader', () => {
  it('names the app and says what it is for, without being a control', () => {
    render(
      <SidebarAppHeader
        icon={<svg data-testid="icon" />}
        title="My infrastructure"
        description="Your projects' compute quota and virtual machines."
      />,
    );
    expect(
      screen.getByRole('heading', { name: 'My infrastructure' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText("Your projects' compute quota and virtual machines."),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
