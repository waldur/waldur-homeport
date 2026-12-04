import { screen, waitFor } from '@testing-library/react';
import { Field, Form } from 'react-final-form';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  marketplaceProviderResourcesList,
  marketplacePublicOfferingsRetrieve,
  marketplaceResourcesList,
  ResourceReferenceConfig,
} from 'waldur-js-client';

import { renderWithProviders } from '@/test/harness';

import {
  ResourceReferenceField,
  validateResourceReference,
} from './ResourceReferenceField';

const CONFIG: ResourceReferenceConfig = {
  offering_uuids: ['platform'],
  scope: 'project',
  allowed_states: ['OK'],
  max_count: 1,
};

const renderField = (
  config = CONFIG,
  initialValue?: unknown,
  props: Record<string, unknown> = {},
) =>
  renderWithProviders(
    <Form
      onSubmit={vi.fn()}
      initialValues={{ platform: initialValue }}
      render={({ values }) => (
        <>
          <Field
            name="platform"
            component={ResourceReferenceField}
            config={config}
            projectUuid="project"
            customerUuid="customer"
            {...props}
          />
          <output data-testid="value">{JSON.stringify(values.platform)}</output>
        </>
      )}
    />,
  );

describe('ResourceReferenceField', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(marketplacePublicOfferingsRetrieve).mockResolvedValue({
      data: { uuid: 'platform', name: 'Platform B' },
    } as any);
  });

  it("lists the project's resources of the listed offerings", async () => {
    vi.mocked(marketplaceResourcesList).mockResolvedValue({
      data: [{ uuid: 'r1', name: 'prod', project_name: 'Web' }],
    } as any);

    renderField();

    await waitFor(() =>
      expect(marketplaceResourcesList).toHaveBeenCalledWith({
        query: expect.objectContaining({
          offering_uuid: ['platform'],
          project_uuid: 'project',
          state: ['OK'],
        }),
      }),
    );
    expect(await screen.findByText('Select resource...')).toBeInTheDocument();
  });

  it('looks in the organization for organization scope', async () => {
    vi.mocked(marketplaceResourcesList).mockResolvedValue({ data: [] } as any);

    renderField({ ...CONFIG, scope: 'organization' });

    await waitFor(() =>
      expect(marketplaceResourcesList).toHaveBeenCalledWith({
        query: expect.objectContaining({ customer_uuid: 'customer' }),
      }),
    );
  });

  it('says which offering is needed when there is no resource', async () => {
    vi.mocked(marketplaceResourcesList).mockResolvedValue({ data: [] } as any);

    renderField();

    expect(
      await screen.findByText(
        'This offering needs an existing resource of the following offerings in this project.',
      ),
    ).toBeInTheDocument();
    expect(await screen.findByText('Platform B')).toBeInTheDocument();
  });

  it('shows a stored reference as selected', async () => {
    vi.mocked(marketplaceResourcesList).mockResolvedValue({
      data: [{ uuid: 'r1', name: 'prod', project_name: 'Web' }],
    } as any);

    renderField(CONFIG, [{ uuid: 'r1', name: 'prod' }]);

    expect(await screen.findByText('prod')).toBeInTheDocument();
  });
});

describe('ResourceReferenceField with several offerings and stored values', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('asks for the resources of every listed offering in one filter', async () => {
    vi.mocked(marketplaceResourcesList).mockResolvedValue({ data: [] } as any);

    renderField({ ...CONFIG, offering_uuids: ['a', 'b'] });

    await waitFor(() =>
      expect(marketplaceResourcesList).toHaveBeenCalledWith({
        query: expect.objectContaining({ offering_uuid: ['a,b'] }),
      }),
    );
  });

  it("lists through the provider's view on a provider's form", async () => {
    vi.mocked(marketplaceProviderResourcesList).mockResolvedValue({
      data: [{ uuid: 'r1', name: 'prod' }],
    } as any);

    renderField(CONFIG, undefined, { providerSide: true });

    await waitFor(() =>
      expect(marketplaceProviderResourcesList).toHaveBeenCalled(),
    );
    expect(marketplaceResourcesList).not.toHaveBeenCalled();
  });

  it('keeps showing a stored reference the list no longer offers', async () => {
    vi.mocked(marketplaceResourcesList).mockResolvedValue({ data: [] } as any);

    renderField(CONFIG, [{ uuid: 'gone', name: 'old-vpc' }]);

    expect(await screen.findByText('old-vpc')).toBeInTheDocument();
    expect(
      screen.queryByText(
        'This offering needs an existing resource of the following offerings in this project.',
      ),
    ).not.toBeInTheDocument();
  });

  it('clears the pick when the project changes', async () => {
    // One object for both renders, so the form is not initialized again.
    const PICKED = { platform: ['r1'] };
    vi.mocked(marketplaceResourcesList).mockResolvedValue({
      data: [{ uuid: 'r1', name: 'prod' }],
    } as any);
    const { rerender } = renderWithProviders(
      <Form
        onSubmit={vi.fn()}
        initialValues={PICKED}
        render={({ values }) => (
          <>
            <Field
              name="platform"
              component={ResourceReferenceField}
              config={CONFIG}
              projectUuid="project"
            />
            <output data-testid="value">
              {JSON.stringify(values.platform)}
            </output>
          </>
        )}
      />,
    );
    await screen.findByText('prod');

    rerender(
      <Form
        onSubmit={vi.fn()}
        initialValues={PICKED}
        render={({ values }) => (
          <>
            <Field
              name="platform"
              component={ResourceReferenceField}
              config={CONFIG}
              projectUuid="another"
            />
            <output data-testid="value">
              {JSON.stringify(values.platform)}
            </output>
          </>
        )}
      />,
    );

    await waitFor(() =>
      expect(screen.getByTestId('value').textContent).toBe('[]'),
    );
  });
});

describe('validateResourceReference', () => {
  it('needs a resource when required', () => {
    expect(validateResourceReference(CONFIG, true)([])).toBe(
      'Select at least one resource.',
    );
    expect(validateResourceReference(CONFIG, false)([])).toBeUndefined();
  });

  it('keeps to the minimum and maximum', () => {
    const config = { ...CONFIG, min_count: 2, max_count: 3 };
    expect(validateResourceReference(config, true)(['a'])).toBe(
      'Select at least 2 resources.',
    );
    expect(validateResourceReference(config, true)(['a', 'b'])).toBeUndefined();
    expect(validateResourceReference(config, true)(['a', 'b', 'c', 'd'])).toBe(
      'Select at most 3 resources.',
    );
  });

  it('allows one when no maximum is set', () => {
    expect(
      validateResourceReference({ offering_uuids: ['x'] }, true)(['a', 'b']),
    ).toBe('Select only one resource.');
  });
});
