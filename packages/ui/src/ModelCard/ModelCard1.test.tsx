import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { ModelCard1 } from './ModelCard1';

describe('ModelCard1', () => {
  it('opens on a click on the card, but not on a control inside it', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const onMore = vi.fn();
    render(
      <ModelCard1
        title="Resource"
        clickable
        onClick={onClick}
        body={
          <div>
            <span>Plain text</span>
            <button type="button" onClick={onMore}>
              +2 more
            </button>
          </div>
        }
      />,
    );

    await user.click(screen.getByRole('button', { name: '+2 more' }));
    expect(onMore).toHaveBeenCalledTimes(1);
    expect(onClick).not.toHaveBeenCalled();

    await user.click(screen.getByText('Plain text'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
