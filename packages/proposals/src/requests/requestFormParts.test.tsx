import { render, screen } from '@testing-library/react';
import { Form } from 'react-final-form';
import { describe, expect, it } from 'vitest';

import {
  PlainRequestOptions,
  RequestFormPartsProvider,
} from './requestFormParts';

const NAME = { type: 'string', label: 'Name' };
const CLUSTER = {
  type: 'k8s_cluster_config',
  label: 'Cluster',
  required: true,
};

const renderOptions = (options: Record<string, any>, portalHref?: string) =>
  render(
    <RequestFormPartsProvider value={{ vatExcluded: false, portalHref }}>
      <Form onSubmit={() => undefined}>
        {() => (
          <PlainRequestOptions
            options={{ order: Object.keys(options), options }}
          />
        )}
      </Form>
    </RequestFormPartsProvider>,
  );

describe('PlainRequestOptions', () => {
  it('asks for the options the shared fields cover', () => {
    renderOptions(
      { name: NAME, token: { type: 'secret', label: 'Token' } },
      '/proposals/p1/',
    );
    expect(screen.getByText('Name')).toBeInTheDocument();
    expect(screen.getByRole('textbox')).toBeInTheDocument();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('links to the portal in place of the form for any other type', () => {
    renderOptions({ name: NAME, cluster: CLUSTER }, '/proposals/p1/');
    expect(
      screen.getByRole('link', { name: 'Open the proposal in the portal' }),
    ).toHaveAttribute('href', '/proposals/p1/');
    expect(screen.getByText(/Not available here: Cluster\./)).toBeVisible();
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
  });

  it('still says so where the portal is not known', () => {
    renderOptions({ cluster: CLUSTER });
    expect(screen.getByText(/Not available here: Cluster\./)).toBeVisible();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
