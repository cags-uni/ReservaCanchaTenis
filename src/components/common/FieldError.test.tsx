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
    const { container } = render(<FieldError error="Error message" />);
    // Decorative icon: present but hidden from assistive technology
    const svg = container.querySelector('svg');
    expect(svg).toBeInTheDocument();
    expect(svg).toHaveAttribute('aria-hidden', 'true');
  });

  it('should have correct classes', () => {
    const { container } = render(<FieldError error="Error" className="custom-class" />);
    const p = container.querySelector('p');
    expect(p).toHaveClass('mt-1', 'text-sm', 'text-red-600', 'flex', 'items-center', 'gap-1', 'custom-class');
  });

  it('should have correct id when custom id is provided', () => {
    render(<FieldError error="Error" id="custom-id" />);
    // The id is on the <p role="alert">, not on the inner <span>
    expect(screen.getByRole('alert')).toHaveAttribute('id', 'custom-id');
  });
});