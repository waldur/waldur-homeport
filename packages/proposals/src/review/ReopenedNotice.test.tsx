import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StepContributionReopening } from 'waldur-js-client';

import { ReopenedNotice } from './ReopenedNotice';

const reopening: StepContributionReopening = {
  change_request_uuid: 'request-1',
  message: 'Explain the impact score.',
  reopened_at: '2026-12-01T10:00:00Z',
  reopened_by_name: 'Ada Manager',
  due_at: '2026-12-08T10:00:00Z',
  is_being_revised: true,
  resubmitted_at: null,
};

describe('ReopenedNotice', () => {
  it('tells readers what is being revised, by whose request and until when', () => {
    render(<ReopenedNotice reopening={reopening} />);
    const notice = screen.getByTestId('being-revised');
    expect(notice).toHaveTextContent('Being revised');
    expect(notice).toHaveTextContent('Explain the impact score.');
    expect(notice).toHaveTextContent(/Reopened .* by Ada Manager\./);
    expect(notice).toHaveTextContent(/Due /);
  });

  it('tells its author that changes are requested', () => {
    render(<ReopenedNotice own reopening={reopening} />);
    expect(screen.getByTestId('being-revised')).toHaveTextContent(
      'Changes requested',
    );
  });

  it('names nobody where the viewer may not know who asked', () => {
    render(
      <ReopenedNotice reopening={{ ...reopening, reopened_by_name: null }} />,
    );
    expect(screen.getByTestId('being-revised')).not.toHaveTextContent(' by ');
  });

  it('keeps only the date once it is submitted again', () => {
    render(
      <ReopenedNotice
        reopening={{
          ...reopening,
          is_being_revised: false,
          resubmitted_at: '2026-12-05T10:00:00Z',
        }}
      />,
    );
    expect(screen.queryByTestId('being-revised')).toBeNull();
    expect(screen.getByTestId('revised-after-reopening')).toHaveTextContent(
      /Revised and submitted again/,
    );
  });

  it('shows nothing where it never was reopened or ended unrevised', () => {
    const { container, rerender } = render(<ReopenedNotice reopening={null} />);
    expect(container).toBeEmptyDOMElement();
    rerender(
      <ReopenedNotice reopening={{ ...reopening, is_being_revised: false }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
