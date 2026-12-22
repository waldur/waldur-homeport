import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { EmbeddedTabs } from './EmbeddedTabs';

const tabs = [
  { key: 'one', title: 'One', content: <p>First panel</p>, count: 3 },
  {
    key: 'two',
    title: 'Two',
    content: <p>Second panel</p>,
    countLoading: true,
  },
  { key: 'three', title: 'Three', content: <p>Third panel</p>, hidden: true },
  { key: 'four', title: 'Four', content: <p>Fourth panel</p> },
];

describe('EmbeddedTabs', () => {
  it('opens the default tab and, without keepTallest, mounts only its panel', () => {
    render(<EmbeddedTabs tabs={tabs} defaultValue="one" keepTallest={false} />);

    expect(screen.getByText('First panel')).toBeInTheDocument();
    expect(screen.queryByText('Second panel')).not.toBeInTheDocument();
  });

  it('leaves hidden tabs out', () => {
    render(<EmbeddedTabs tabs={tabs} defaultValue="one" />);

    expect(screen.getAllByRole('tab')).toHaveLength(3);
    expect(
      screen.queryByRole('tab', { name: /Three/ }),
    ).not.toBeInTheDocument();
  });

  it('shows the count, and a spinner instead while it loads', () => {
    render(<EmbeddedTabs tabs={tabs} defaultValue="one" />);

    expect(screen.getByRole('tab', { name: /One/ })).toHaveTextContent('3');
    expect(screen.getByRole('tab', { name: /Two/ })).not.toHaveTextContent(
      /\d/,
    );
    expect(screen.getByRole('tab', { name: 'Four' })).toBeInTheDocument();
  });

  it('without keepTallest, switches panels on click and unmounts the one it leaves', async () => {
    render(<EmbeddedTabs tabs={tabs} defaultValue="one" keepTallest={false} />);

    await userEvent.click(screen.getByRole('tab', { name: /Four/ }));

    expect(screen.getByText('Fourth panel')).toBeInTheDocument();
    expect(screen.queryByText('First panel')).not.toBeInTheDocument();
  });

  it('opens the first visible tab when no default is given', () => {
    render(<EmbeddedTabs tabs={tabs} />);

    expect(screen.getByText('First panel')).toBeInTheDocument();
  });

  it('opens the first visible tab when the default is hidden', () => {
    render(<EmbeddedTabs tabs={tabs} defaultValue="three" />);

    expect(screen.queryByText('Third panel')).not.toBeInTheDocument();
    expect(screen.getByText('First panel')).toBeInTheDocument();
  });

  it('falls back when the open tab becomes hidden', () => {
    const { rerender } = render(
      <EmbeddedTabs tabs={tabs} defaultValue="four" />,
    );
    expect(screen.getByText('Fourth panel')).toBeInTheDocument();

    rerender(
      <EmbeddedTabs
        tabs={tabs.map((tab) =>
          tab.key === 'four' ? { ...tab, hidden: true } : tab,
        )}
        defaultValue="four"
      />,
    );

    expect(screen.getByText('First panel')).toBeInTheDocument();
  });

  it('renders the header above the strip', () => {
    render(
      <EmbeddedTabs tabs={tabs} defaultValue="one" header={<h3>Team</h3>} />,
    );

    expect(screen.getByRole('heading', { name: 'Team' })).toBeInTheDocument();
  });

  it('closes the frame below the strip only when framed without a header', () => {
    const { rerender } = render(
      <EmbeddedTabs tabs={tabs} defaultValue="one" framed />,
    );
    // The frame sits on the wrapper around the panels, which has no role.
    // eslint-disable-next-line testing-library/no-node-access
    const panels = () => screen.getByRole('tabpanel').parentElement;
    expect(panels()).toHaveClass(
      'border',
      'border-t-0',
      '[&>*>[data-variant=table]]:rounded-none',
    );

    rerender(
      <EmbeddedTabs
        tabs={tabs}
        defaultValue="one"
        framed
        header={<h3>Team</h3>}
      />,
    );
    expect(panels()).not.toHaveClass('border');
  });

  it('mounts a panel the first time its tab opens and keeps it laid out after', async () => {
    const user = userEvent.setup();
    render(<EmbeddedTabs tabs={tabs} defaultValue="one" />);
    // A tab's panel is the one labelled by that tab.
    const panelOf = (name: RegExp) => {
      const tab = screen.getByRole('tab', { name });
      return screen
        .getAllByRole('tabpanel', { hidden: true })
        .find((panel) => panel.getAttribute('aria-labelledby') === tab.id);
    };

    // Before any switch only the open panel is mounted, so it alone sizes the
    // block and the others do not fetch.
    expect(panelOf(/One/)).toHaveTextContent('First panel');
    expect(panelOf(/One/)).toHaveAttribute('aria-hidden', 'false');
    expect(panelOf(/Two/)).toBeEmptyDOMElement();
    expect(screen.queryByText('Fourth panel')).not.toBeInTheDocument();
    expect(screen.getByRole('tab', { name: /One/ })).toHaveAttribute(
      'aria-controls',
      panelOf(/One/).id,
    );

    await user.click(screen.getByRole('tab', { name: /Two/ }));
    await user.click(screen.getByRole('tab', { name: /One/ }));

    // The tab opened before stays laid out, invisible, to keep its height;
    // the one never opened is still not mounted.
    expect(panelOf(/One/)).toHaveAttribute('aria-hidden', 'false');
    expect(panelOf(/Two/)).toHaveTextContent('Second panel');
    expect(panelOf(/Two/)).toHaveAttribute('aria-hidden', 'true');
    expect(screen.queryByText('Fourth panel')).not.toBeInTheDocument();
  });

  it('mounts a tab opened through a controlled value', () => {
    const { rerender } = render(<EmbeddedTabs tabs={tabs} value="one" />);
    expect(screen.queryByText('Fourth panel')).not.toBeInTheDocument();

    rerender(<EmbeddedTabs tabs={tabs} value="four" />);
    rerender(<EmbeddedTabs tabs={tabs} value="one" />);

    expect(screen.getByText('Fourth panel')).toBeInTheDocument();
    expect(screen.queryByText('Second panel')).not.toBeInTheDocument();
  });
});
