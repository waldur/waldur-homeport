import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BreadcrumbsProvider, BreadcrumbTrail } from 'waldur-ui';

import { PageHeader } from './PageHeader';
import { PageSection } from './PageSection';

describe('PageHeader', () => {
  it('is the page’s heading, with its description and actions', () => {
    render(
      <PageHeader
        title="API keys"
        description="Each key has its own limits."
        context="Alpha project"
        badge={<span>Active</span>}
        actions={<button type="button">Issue a key</button>}
      />,
    );
    expect(
      screen.getByRole('heading', { level: 1, name: 'API keys' }),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Each key has its own limits.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Alpha project')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Issue a key' }),
    ).toBeInTheDocument();
  });

  it('hands its trail to the app’s bar, not above the title', () => {
    render(
      <BreadcrumbsProvider>
        <BreadcrumbTrail />
        <PageHeader
          title="Awards"
          breadcrumbs={[
            { key: 'app', text: 'Calls', onClick: () => undefined },
            { key: 'page', text: 'Awards', active: true },
          ]}
        />
      </BreadcrumbsProvider>,
    );
    expect(screen.getByText('Calls')).toBeInTheDocument();
    // Once, in the bar: not again above the title.
    expect(screen.getAllByRole('navigation')).toHaveLength(1);
    expect(screen.getByRole('banner')).not.toHaveTextContent('Calls');
  });
});

describe('PageSection', () => {
  it('is a region named by its heading', () => {
    render(
      <PageSection title="Quick create">
        <p>Body</p>
      </PageSection>,
    );
    expect(
      screen.getByRole('region', { name: 'Quick create' }),
    ).toHaveTextContent('Body');
  });
});
