import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import Alert, { AlertType } from './Alert';

describe('Alert Component', () => {
  it('renders with correct type styles', () => {
    const { rerender } = render(
      <Alert type="success">Content</Alert>
    );
    expect(screen.getByRole('alert')).toHaveClass('bg-green-50');
    expect(screen.getByRole('alert')).toHaveClass('border-green-200');

    rerender(<Alert type="error">Content</Alert>);
    expect(screen.getByRole('alert')).toHaveClass('bg-red-50');
    expect(screen.getByRole('alert')).toHaveClass('border-red-200');

    rerender(<Alert type="warning">Content</Alert>);
    expect(screen.getByRole('alert')).toHaveClass('bg-yellow-50');
    expect(screen.getByRole('alert')).toHaveClass('border-yellow-200');

    rerender(<Alert type="info">Content</Alert>);
    expect(screen.getByRole('alert')).toHaveClass('bg-blue-50');
    expect(screen.getByRole('alert')).toHaveClass('border-blue-200');
  });

  it('renders content correctly', () => {
    render(<Alert type="info">This is the alert message</Alert>);
    expect(screen.getByText('This is the alert message')).toBeInTheDocument();
  });

  it('renders title when provided', () => {
    render(
      <Alert type="success" title="Success Title">
        Content
      </Alert>
    );
    expect(screen.getByText('Success Title')).toBeInTheDocument();
    expect(screen.getByText('Success Title')).toHaveClass('font-semibold');
  });

  it('renders dismiss button when dismissible is true', () => {
    render(
      <Alert type="info" dismissible>
        Content
      </Alert>
    );
    expect(screen.getByRole('button', { name: /cerrar/i })).toBeInTheDocument();
  });

  it('does not render dismiss button when dismissible is false', () => {
    render(
      <Alert type="info" dismissible={false}>
        Content
      </Alert>
    );
    expect(screen.queryByRole('button', { name: /cerrar/i })).not.toBeInTheDocument();
  });

  it('calls onDismiss when dismiss button is clicked', () => {
    const handleDismiss = vi.fn();
    render(
      <Alert type="info" dismissible onDismiss={handleDismiss}>
        Content
      </Alert>
    );
    fireEvent.click(screen.getByRole('button', { name: /cerrar/i }));
    expect(handleDismiss).toHaveBeenCalledTimes(1);
  });

  it('removes alert from DOM when dismiss button is clicked', () => {
    render(
      <Alert type="info" dismissible>
        Content
      </Alert>
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /cerrar/i }));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('renders correct icon for each type', () => {
    const { rerender } = render(<Alert type="success">Content</Alert>);
    let svg = screen.getByRole('alert').querySelector('svg');
    expect(svg).toBeInTheDocument();

    rerender(<Alert type="error">Content</Alert>);
    svg = screen.getByRole('alert').querySelector('svg');
    expect(svg).toBeInTheDocument();

    rerender(<Alert type="warning">Content</Alert>);
    svg = screen.getByRole('alert').querySelector('svg');
    expect(svg).toBeInTheDocument();

    rerender(<Alert type="info">Content</Alert>);
    svg = screen.getByRole('alert').querySelector('svg');
    expect(svg).toBeInTheDocument();
  });

  it('renders custom icon when provided', () => {
    render(
      <Alert type="info" icon={<span data-testid="custom-icon">★</span>}>
        Content
      </Alert>
    );
    expect(screen.getByTestId('custom-icon')).toBeInTheDocument();
  });

  it('applies custom className', () => {
    render(
      <Alert type="info" className="custom-alert">
        Content
      </Alert>
    );
    expect(screen.getByRole('alert')).toHaveClass('custom-alert');
  });

  it('applies custom title class', () => {
    render(
      <Alert type="info" title="Title" titleClass="custom-title">
        Content
      </Alert>
    );
    expect(screen.getByText('Title')).toHaveClass('custom-title');
  });

  it('has correct role attribute', () => {
    render(<Alert type="info">Content</Alert>);
    expect(screen.getByRole('alert')).toBeInTheDocument();
  });

  it('renders with proper spacing and layout', () => {
    render(
      <Alert type="success" title="Title" dismissible>
        Content
      </Alert>
    );
    const alert = screen.getByRole('alert');
    expect(alert).toHaveClass('p-4');
    expect(alert).toHaveClass('rounded-lg');
    expect(alert).toHaveClass('border');
  });
});