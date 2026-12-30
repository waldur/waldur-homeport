import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ProposalBadge } from './ProposalBadge';

describe('ProposalBadge', () => {
  it('spells out the state rather than showing the raw enum', () => {
    render(<ProposalBadge state="in_review" />);
    expect(screen.getByText('In review')).toBeInTheDocument();
  });

  it('renders nothing without a state', () => {
    const { container } = render(<ProposalBadge state={undefined} />);
    expect(container).toBeEmptyDOMElement();
  });
});
