import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { useModal } from '@/modal/actions';

import { ServiceProviderCommentModal } from './ServiceProviderCommentModal';
import { ServiceProviderCommentText } from './ServiceProviderCommentText';

describe('ServiceProviderCommentText', () => {
  it('shows a short comment without a link in full', () => {
    render(<ServiceProviderCommentText comment="Please link your account" />);

    expect(screen.getByText('Please link your account')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull();
  });

  it('cuts a long comment and opens the full text', async () => {
    const comment = 'x'.repeat(150);
    render(<ServiceProviderCommentText comment={comment} />);

    expect(screen.queryByText(comment)).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));

    expect(useModal().openDialog).toHaveBeenCalledWith(
      ServiceProviderCommentModal,
      expect.objectContaining({ comment }),
    );
  });

  // The link is shown only in the dialog, so a short comment with one must
  // still offer a way to reach it.
  it('offers the dialog for a short comment with a link', async () => {
    render(
      <ServiceProviderCommentText
        comment="Please link your account"
        commentUrl="https://help.example.com/link"
      />,
    );

    await userEvent.click(screen.getByRole('button', { name: 'Show more' }));

    expect(useModal().openDialog).toHaveBeenCalledWith(
      ServiceProviderCommentModal,
      expect.objectContaining({
        commentUrl: 'https://help.example.com/link',
      }),
    );
  });
});
