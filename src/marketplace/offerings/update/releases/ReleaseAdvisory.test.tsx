import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ReleaseAdvisory } from './ReleaseAdvisory';

describe('ReleaseAdvisory', () => {
  it('shows what the backend says', () => {
    render(
      <ReleaseAdvisory
        offering={{ release_advisory: 'The agent does not install it.' }}
      />,
    );
    expect(
      screen.getByText('The agent does not install it.'),
    ).toBeInTheDocument();
  });

  it('shows nothing when there is nothing to say', () => {
    const { container } = render(
      <ReleaseAdvisory offering={{ release_advisory: null }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
