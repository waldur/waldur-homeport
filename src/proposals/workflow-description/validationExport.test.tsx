import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FC, ReactNode } from 'react';
import { describe, expect, it } from 'vitest';

import { Call } from '@/proposals/types';

import {
  useValidationDrawingExport,
  useValidationExport,
  useValidationTableExport,
  ValidationExportProvider,
} from './validationExport';

const call = { uuid: 'c1', url: 'https://example.com/calls/c1/' } as Call;

const Panel: FC<{ children?: ReactNode }> = ({ children }) => {
  const { button, slot } = useValidationExport(call);
  return (
    <>
      <header data-testid="header">{button}</header>
      <ValidationExportProvider value={slot}>
        {children}
      </ValidationExportProvider>
    </>
  );
};

let seen: ReturnType<typeof useValidationTableExport>;
const TableStub = () => {
  seen = useValidationTableExport();
  return null;
};

let inPanel: boolean;
const getSvg = () => null;
const DrawingStub = () => {
  inPanel = useValidationDrawingExport(getSvg, 'timeline');
  return null;
};

describe('validation export', () => {
  it('offers the report alone when the panel has no table', () => {
    render(<Panel />);
    expect(screen.getByRole('button', { name: 'Export' })).toBeInTheDocument();
  });

  it("gives way to the table's Export, which offers the report too", () => {
    render(
      <Panel>
        <TableStub />
      </Panel>,
    );
    expect(
      screen.queryByRole('button', { name: 'Export' }),
    ).not.toBeInTheDocument();
    expect(seen.enableExport).toBe(true);
    expect(seen.fullExport.format).toBe('pdf');
    expect(screen.getByTestId('header')).toContainElement(seen.portal.toolbar);
  });

  it('adds nothing to a table outside a validation panel', () => {
    render(<TableStub />);
    expect(seen).toEqual({});
  });

  it("puts a drawing's PNG and SVG in the panel's one Export", async () => {
    render(
      <Panel>
        <DrawingStub />
      </Panel>,
    );
    expect(inPanel).toBe(true);
    expect(screen.getAllByRole('button', { name: /Export/ })).toHaveLength(1);
    await userEvent.click(screen.getByRole('button', { name: 'Export' }));
    expect(
      screen.getAllByRole('menuitem').map((item) => item.textContent),
    ).toEqual(['PNG', 'SVG', 'Validation report']);
  });

  it('leaves a drawing outside a validation panel its own Export', () => {
    render(<DrawingStub />);
    expect(inPanel).toBe(false);
  });
});
