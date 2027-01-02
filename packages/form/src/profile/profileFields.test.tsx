import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { EditFieldProvider } from '../editField';

import { getProfileField } from './profileFields';

describe('getProfileField', () => {
  it('names a field as the list of field labels does', () => {
    expect(getProfileField('job_title', true).label).toBe('Job position');
  });

  it('words the description for whose profile it is', () => {
    expect(getProfileField('gender', true).description).toBe('Your gender');
    expect(getProfileField('gender', false).description).toBe(
      "The user's gender",
    );
  });

  it('submits a cleared select as a blank string, not null', () => {
    const { inputProps } = getProfileField('organization_type', true);
    expect((inputProps?.parse as (value: unknown) => unknown)(null)).toBe('');
  });

  it('shows a stored choice by its label', () => {
    const { EditField, label, inputProps } = getProfileField('gender', true);
    render(
      <EditFieldProvider scope={{ gender: 'female' }} callback={vi.fn()}>
        <EditField name="gender" label={label} {...inputProps} />
      </EditFieldProvider>,
    );
    expect(screen.getByText('Female')).toBeInTheDocument();
  });
});
