import '@testing-library/jest-dom';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { TagList } from './TagList';

const moreLabel = (count: number) => `+${count} more`;

describe('TagList', () => {
  it('renders nothing for no items', () => {
    const { container } = render(<TagList items={[]} moreLabel={moreLabel} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('shows every item when they fit', () => {
    render(<TagList items={['a', 'b']} max={3} moreLabel={moreLabel} />);
    expect(screen.getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('puts the rest behind a focusable +N button', async () => {
    render(
      <TagList
        items={['alpha', 'beta', 'gamma', 'delta']}
        max={2}
        moreLabel={moreLabel}
        moreAriaLabel={(count) => `${count} more systems`}
      />,
    );
    expect(screen.getByText('alpha')).toBeInTheDocument();
    expect(screen.getByText('beta')).toBeInTheDocument();
    const button = screen.getByRole('button', { name: '2 more systems' });
    expect(button).toHaveTextContent('+2 more');

    await userEvent.tab();
    expect(button).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent(
      'gamma and delta',
    );
  });

  it('can name the hidden items in the trigger and draw it as a badge', () => {
    render(
      <TagList
        items={['alpha', 'beta', 'gamma']}
        max={1}
        moreLabel={moreLabel}
        moreAriaLabel={(_count, hiddenText) => hiddenText}
        moreAs="badge"
      />,
    );
    const button = screen.getByRole('button', { name: 'beta and gamma' });
    expect(button).toHaveTextContent('+2 more');
    expect(button).toHaveAttribute('data-variant', 'neutral');
    expect(button).toHaveAttribute('data-tone', 'outline');
  });

  it('lists the hidden items for screen readers', () => {
    render(
      <TagList
        items={['alpha', 'beta', 'gamma', 'delta']}
        max={1}
        moreLabel={moreLabel}
      />,
    );
    expect(screen.getByText('beta, gamma and delta')).toHaveClass('sr-only');
  });

  it('uses the text of rich items', () => {
    render(
      <TagList
        items={[
          { key: 1, label: <b>one</b>, text: 'one' },
          { key: 2, label: <b>two</b>, text: 'two' },
        ]}
        max={1}
        moreLabel={moreLabel}
      />,
    );
    expect(screen.getByText('two', { selector: '.sr-only' })).toBeVisible();
  });

  it('opens the hidden items in a popover', async () => {
    render(
      <TagList
        items={['alpha', 'beta', 'gamma']}
        max={1}
        overflow="popover"
        moreLabel={moreLabel}
        renderItem={(item) => <a href="#x">{item.label}</a>}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: '+2 more' }));
    expect(
      await screen.findByRole('link', { name: 'gamma' }),
    ).toBeInTheDocument();
  });

  it('draws the trigger as a text link beside plain-text items', () => {
    render(
      <TagList
        items={['a', 'b', 'c']}
        max={1}
        moreAs="link"
        moreLabel={(count) => `+${count} more`}
      />,
    );
    const more = screen.getByRole('button', { name: '+2 more' });
    expect(more).toHaveTextContent('+2 more');
    expect(more).not.toHaveAttribute('data-slot', 'tag');
  });
});
