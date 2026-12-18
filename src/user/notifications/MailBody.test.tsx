import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { MailBody } from './MailBody';

describe('MailBody', () => {
  it('marks a removed secret in a text mail', () => {
    render(<MailBody html="" text="Your password is [removed]. Welcome." />);
    expect(screen.getByText('Email only')).toBeInTheDocument();
    expect(screen.queryByText(/\[removed\]/)).not.toBeInTheDocument();
  });

  it('replaces a link whose target was removed, keeping other links', () => {
    render(
      <MailBody
        html='<p>Join us: <a href="[removed]">Accept</a>, or read <a href="https://example.com/docs">the docs</a>.</p>'
        text=""
      />,
    );
    expect(screen.getByText('Email only')).toBeInTheDocument();
    expect(screen.queryByText('Accept')).not.toBeInTheDocument();
    expect(screen.getAllByRole('link')).toHaveLength(1);
    expect(screen.getByText('the docs')).toHaveAttribute(
      'href',
      'https://example.com/docs',
    );
  });

  it('shows an untouched mail as it is', () => {
    render(<MailBody html="" text="Your order is done." />);
    expect(screen.getByText('Your order is done.')).toBeInTheDocument();
    expect(screen.queryByText('Email only')).not.toBeInTheDocument();
  });
});
