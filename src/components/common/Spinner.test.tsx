import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import Spinner from './Spinner';

describe('Spinner Component', () => {
  it('renders spinner with default size', () => {
    render(<Spinner />);
    const spinner = screen.getByRole('status');
    expect(spinner).toBeInTheDocument();
    expect(spinner).toHaveClass('h-8');
    expect(spinner).toHaveClass('w-8');
  });

  it('renders spinner with different sizes', () => {
    const { rerender } = render(<Spinner size="sm" />);
    expect(screen.getByRole('status')).toHaveClass('h-4');
    expect(screen.getByRole('status')).toHaveClass('w-4');

    rerender(<Spinner size="md" />);
    expect(screen.getByRole('status')).toHaveClass('h-8');
    expect(screen.getByRole('status')).toHaveClass('w-8');

    rerender(<Spinner size="lg" />);
    expect(screen.getByRole('status')).toHaveClass('h-12');
    expect(screen.getByRole('status')).toHaveClass('w-12');

    rerender(<Spinner size="xl" />);
    expect(screen.getByRole('status')).toHaveClass('h-16');
    expect(screen.getByRole('status')).toHaveClass('w-16');
  });

  it('has correct aria-label', () => {
    render(<Spinner label="Cargando datos" />);
    expect(screen.getByRole('status')).toHaveAttribute('aria-label', 'Cargando datos');
  });

  it('uses default label when not provided', () => {
    render(<Spinner />);
    expect(screen.getByRole('status')).toHaveAttribute('aria-label', 'Cargando');
  });

  it('renders message below spinner when provided', () => {
    render(<Spinner message="Cargando..." />);
    expect(screen.getByText('Cargando...')).toBeInTheDocument();
  });

  it('does not show message when not provided', () => {
    render(<Spinner />);
    expect(screen.queryByText('Cargando...')).not.toBeInTheDocument();
  });

  it('applies custom className', () => {
    render(<Spinner className="custom-spinner" />);
    expect(screen.getByRole('status')).toHaveClass('custom-spinner');
  });

  it('renders overlay spinner when overlay is true', () => {
    render(<Spinner overlay />);
    const overlay = screen.getByRole('status');
    expect(overlay).toHaveClass('fixed');
    expect(overlay).toHaveClass('inset-0');
    expect(overlay).toHaveClass('z-50');
  });

  it('shows message in overlay mode', () => {
    render(<Spinner overlay message="Procesando..." />);
    expect(screen.getByText('Procesando...')).toBeInTheDocument();
  });

  it('does not have overlay classes when overlay is false', () => {
    render(<Spinner />);
    const spinner = screen.getByRole('status');
    expect(spinner).not.toHaveClass('fixed');
    expect(spinner).not.toHaveClass('inset-0');
  });

  it('has animate-spin class on svg', () => {
    render(<Spinner />);
    const svg = screen.getByRole('status').querySelector('svg');
    expect(svg).toHaveClass('animate-spin');
  });

  it('renders with green color', () => {
    render(<Spinner />);
    const svg = screen.getByRole('status').querySelector('svg');
    expect(svg).toHaveClass('text-green-600');
  });

  it('renders inline message with margin', () => {
    render(<Spinner message="Loading" />);
    const message = screen.getByText('Loading');
    expect(message).toHaveClass('ml-2');
  });
});