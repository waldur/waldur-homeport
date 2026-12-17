import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '@/test/harness';

import {
  CallOfferingRequestChecklistField,
  formatRequestChecklist,
  normalizeRequestChecklist,
} from './CallOfferingRequestChecklistField';

const call = { uuid: 'call-1', customer_uuid: 'org-1' };

describe('formatRequestChecklist', () => {
  it('shows a stored UUID under the offering’s form name', () => {
    expect(
      formatRequestChecklist('form-1', {
        request_checklist_name: 'Partition details',
      }),
    ).toEqual({ uuid: 'form-1', name: 'Partition details' });
  });

  it('keeps an option picked in the dialog, and nothing as nothing', () => {
    const option = { uuid: 'form-2', name: 'Other' };
    expect(formatRequestChecklist(option, {} as any)).toBe(option);
    expect(formatRequestChecklist(null, {} as any)).toBeNull();
  });
});

describe('normalizeRequestChecklist', () => {
  it('sends a bare UUID, or null to ask nothing', () => {
    expect(normalizeRequestChecklist({ uuid: 'form-1' })).toBe('form-1');
    expect(normalizeRequestChecklist('form-1')).toBe('form-1');
    expect(normalizeRequestChecklist(null)).toBeNull();
    expect(normalizeRequestChecklist(undefined)).toBeNull();
  });
});

describe('CallOfferingRequestChecklistField', () => {
  it('names the form the offering asks', () => {
    renderWithProviders(
      <CallOfferingRequestChecklistField
        offering={
          {
            uuid: 'ro-1',
            request_checklist: 'form-1',
            request_checklist_name: 'Partition details',
          } as any
        }
        call={call}
        refetch={() => undefined}
      />,
    );
    expect(screen.getByText('Request questions')).toBeInTheDocument();
    expect(screen.getByText('Partition details')).toBeInTheDocument();
  });

  it('says when the offering asks nothing', () => {
    renderWithProviders(
      <CallOfferingRequestChecklistField
        offering={{ uuid: 'ro-1', request_checklist: null } as any}
        call={call}
        refetch={() => undefined}
      />,
    );
    expect(screen.getByText('No questions')).toBeInTheDocument();
  });
});
