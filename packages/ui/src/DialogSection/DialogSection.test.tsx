import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { DialogSection } from './DialogSection';

describe('DialogSection', () => {
  it('is a region named by its heading', () => {
    render(<DialogSection title="Findings">content</DialogSection>);
    const region = screen.getByRole('region', { name: 'Findings' });
    expect(region).toHaveTextContent('content');
    expect(
      screen.getByRole('heading', { level: 3, name: 'Findings' }),
    ).toBeInTheDocument();
  });

  it('takes another heading level', () => {
    render(<DialogSection title="Gates" headingLevel={4} />);
    expect(
      screen.getByRole('heading', { level: 4, name: 'Gates' }),
    ).toBeInTheDocument();
  });

  it('shows a count in the heading, zero included', () => {
    render(<DialogSection title="Findings" count={0} />);
    expect(screen.getByRole('heading')).toHaveTextContent('Findings0');
  });

  it('formats a large count', () => {
    render(<DialogSection title="Events" count={12345} />);
    expect(screen.getByRole('heading')).toHaveTextContent('12,345');
  });

  it('draws the description, actions and the aside box', () => {
    render(
      <DialogSection
        title="Availability"
        description="The share of the time it is up."
        actions={<button type="button">Edit</button>}
        asideTitle="This system"
        aside="99.9%"
      >
        body
      </DialogSection>,
    );
    expect(
      screen.getByText('The share of the time it is up.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(screen.getByText('This system')).toBeInTheDocument();
    expect(screen.getByText('99.9%')).toBeInTheDocument();
  });
});
