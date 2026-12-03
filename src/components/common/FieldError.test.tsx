import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { FieldError } from './FieldError';

describe('FieldError Component', () => {
  it('should render nothing when error is null', () => {
    const { container } = render(<FieldError error={null} />);
    expect(container.querySelector('p')).toBeNull();
  });

  it('should render nothing when error is empty string', () => {
    const { container } = render(<FieldError error="" />);
    expect(container.querySelector('p')).toBeNull();
  });

  it('should render nothing when error is undefined', () => {
    const { container } = render(<FieldError error={undefined} />);
    expect(container.querySelector('p')).toBeNull();
  });

  it('should render error message when error is provided', () => {
    render(<FieldError error="El campo es requerido" />);
    expect(screen.getByText('El campo es requerido')).toBeInTheDocument();
  });

  it('should have role="alert" attribute for accessibility', () => {
    render(<FieldError error="Error message" />);
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('should include error icon', () => {
    render(<FieldError error="Error message" />);
    const svg = screen.getByRole('img', { hidden: true });
    expect(svg).toBeInTheDocument();
  });

  it('should have correct classes', () => {
    const { container } = render(<FieldError error="Error" className="custom-class" />);
    const p = container.querySelector('p');
    expect(p).toHaveClass('mt-1', 'text-sm', 'text-red-600', 'flex', 'items-center', 'gap-1', 'custom-class');
  });

  it('should have correct id when custom id is provided', () => {
    render(<FieldError error="Error" id="custom-id" />);
    expect(screen.getByText('Error')).toHaveAttribute('id', 'custom-id');
  });
});