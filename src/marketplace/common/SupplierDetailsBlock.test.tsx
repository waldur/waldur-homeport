import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SupplierDetailsBlock } from './SupplierDetailsBlock';

describe('SupplierDetailsBlock', () => {
  it('renders nothing when the provider shares no details', () => {
    const { container } = render(<SupplierDetailsBlock details={null} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing when every shared value is empty', () => {
    const { container } = render(
      <SupplierDetailsBlock details={{ name: '', email: '' }} />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it('shows only the values the provider filled in', () => {
    render(
      <SupplierDetailsBlock
        details={{
          name: 'Information Services',
          street: 'Main Street',
          house_nr: '7',
          postal: '12345',
          city: 'Springfield',
          vat_code: 'GB123456789',
          contact_details: 'Fax: 01234 567890\nDepartment: Research IT',
        }}
      />,
    );

    expect(screen.getByText('Supplier')).toBeInTheDocument();
    expect(screen.getByText('Information Services')).toBeInTheDocument();
    expect(
      screen.getByText('Main Street 7, 12345 Springfield'),
    ).toBeInTheDocument();
    expect(screen.getByText('GB123456789')).toBeInTheDocument();
    expect(screen.getByText(/Fax: 01234 567890/)).toBeInTheDocument();
    // Not filled in, so not listed.
    expect(screen.queryByText('Phone')).not.toBeInTheDocument();
    expect(screen.queryByText('Registration number')).not.toBeInTheDocument();
  });
});

describe('SupplierDetailsBlock address', () => {
  it('names the country instead of showing its code', () => {
    render(
      <SupplierDetailsBlock
        details={{ name: 'Supplier', city: 'Springfield', country: 'EE' }}
      />,
    );
    expect(screen.getByText('Springfield, Estonia')).toBeInTheDocument();
  });

  it('shows the free-text address only when there are no parts', () => {
    const { rerender } = render(
      <SupplierDetailsBlock
        details={{
          address: 'Main Street 7, 12345 Springfield',
          street: 'Main Street',
          house_nr: '7',
          postal: '12345',
          city: 'Springfield',
        }}
      />,
    );
    // Not repeated: the structured parts are used alone.
    expect(
      screen.getByText('Main Street 7, 12345 Springfield'),
    ).toBeInTheDocument();

    rerender(
      <SupplierDetailsBlock details={{ address: 'PO Box 12, Springfield' }} />,
    );
    expect(screen.getByText('PO Box 12, Springfield')).toBeInTheDocument();
  });
});
