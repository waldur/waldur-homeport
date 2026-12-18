import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { renderWithProviders } from '../test/render';

import { SharedComponents } from './EstimateParts';

const estimate = (change: Record<string, unknown>) =>
  ({ included: [], shared: [], ...change }) as any;

describe('SharedComponents', () => {
  it('says a reference costs nothing here and is paid by its owner', async () => {
    renderWithProviders(
      <SharedComponents
        estimate={estimate({
          included: [
            {
              component_uuid: 'c-lb',
              component_name: 'shared lb',
              owner_component_uuid: 'owner-lb',
              owner_component_name: 'registry-lb',
              owner_environment_uuid: 'is-7',
              owner_environment_name: 'Population registry',
              broken: false,
            },
            {
              component_uuid: 'c-mq',
              component_name: 'old queue',
              owner_component_uuid: null,
              owner_component_name: null,
              owner_environment_uuid: null,
              owner_environment_name: null,
              broken: true,
            },
          ],
        })}
      />,
    );
    await userEvent.click(
      screen.getByRole('button', { name: /Shared components \(2\)/ }),
    );
    expect(screen.getByText('shared lb')).toBeInTheDocument();
    expect(screen.getByTestId('shared-from')).toHaveTextContent(
      'registry-lb in Population registry',
    );
    expect(screen.getByTestId('broken-reference')).toHaveTextContent(
      'Broken reference',
    );
    expect(screen.getAllByText('None: paid by its owner')).toHaveLength(2);
  });

  it('tells the owner which infosystems also use its component', async () => {
    renderWithProviders(
      <SharedComponents
        estimate={estimate({
          shared: [
            {
              component_uuid: 'owner-lb',
              component_name: 'registry-lb',
              used_by_count: 3,
              used_by: [{ uuid: 'is-2', name: 'Analytics platform' }],
            },
          ],
        })}
      />,
    );
    await userEvent.click(
      screen.getByRole('button', { name: /Shared components \(1\)/ }),
    );
    expect(
      screen.getByText('Also used by Analytics platform and 2 more'),
    ).toBeInTheDocument();
  });

  it('shows nothing when no component is shared', () => {
    const { container } = renderWithProviders(
      <SharedComponents estimate={estimate({})} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
