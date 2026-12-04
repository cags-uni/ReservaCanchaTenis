import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import EmptyState from './EmptyState';

describe('EmptyState Component', () => {
  it('renders with default emoji icon', () => {
    render(<EmptyState title="No items found" />);
    expect(screen.getByText('📭')).toBeInTheDocument();
  });

  it('renders title correctly', () => {
    render(<EmptyState title="No reservations" />);
    expect(screen.getByText('No reservations')).toBeInTheDocument();
  });

  it('renders description when provided', () => {
    render(
      <EmptyState
        title="No items"
        description="There are no items to display"
      />
    );
    expect(screen.getByText('There are no items to display')).toBeInTheDocument();
  });

  it('does not render description when not provided', () => {
    render(<EmptyState title="No items" />);
    expect(screen.queryByText('There are no items')).not.toBeInTheDocument();
  });

  it('renders action button when actionLabel and onAction are provided', () => {
    render(
      <EmptyState
        title="No items"
        actionLabel="Create New"
        onAction={vi.fn()}
      />
    );
    expect(screen.getByRole('button', { name: /create new/i })).toBeInTheDocument();
  });

  it('does not render action button when actionLabel is missing', () => {
    render(
      <EmptyState
        title="No items"
        onAction={vi.fn()}
      />
    );
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('calls onAction when button is clicked', () => {
    const handleAction = vi.fn();
    render(
      <EmptyState
        title="No items"
        actionLabel="Create"
        onAction={handleAction}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /create/i }));
    expect(handleAction).toHaveBeenCalledTimes(1);
  });

  it('renders custom icon when provided as string', () => {
    render(<EmptyState title="No data" icon="❌" />);
    expect(screen.getByText('❌')).toBeInTheDocument();
  });

  it('renders custom icon when provided as ReactNode', () => {
    render(
      <EmptyState
        title="No data"
        icon={<span data-testid="custom-icon">★</span>}
      />
    );
    expect(screen.getByTestId('custom-icon')).toBeInTheDocument();
  });

  it('applies different sizes', () => {
    // The size class is on the icon wrapper (the parent of the default emoji span)
    const iconWrapper = () => screen.getByText('\u{1F4ED}').parentElement;

    const { rerender } = render(<EmptyState title="Small" size="sm" />);
    expect(iconWrapper()).toHaveClass('text-3xl');

    rerender(<EmptyState title="Medium" size="md" />);
    expect(iconWrapper()).toHaveClass('text-5xl');

    rerender(<EmptyState title="Large" size="lg" />);
    expect(iconWrapper()).toHaveClass('text-6xl');
  });

  it('applies custom className', () => {
    render(
      <EmptyState
        title="Custom"
        className="custom-empty-state"
      />
    );
    expect(screen.getByText('Custom').closest('div')).toHaveClass('custom-empty-state');
  });

  it('uses primary variant by default for action button', () => {
    render(
      <EmptyState
        title="No items"
        actionLabel="Action"
        onAction={vi.fn()}
      />
    );
    const button = screen.getByRole('button', { name: /action/i });
    expect(button).toHaveClass('bg-green-600');
  });

  it('uses secondary variant when specified', () => {
    render(
      <EmptyState
        title="No items"
        actionLabel="Action"
        onAction={vi.fn()}
        actionVariant="secondary"
      />
    );
    const button = screen.getByRole('button', { name: /action/i });
    expect(button).toHaveClass('bg-gray-200');
  });

  it('uses outline variant when specified', () => {
    render(
      <EmptyState
        title="No items"
        actionLabel="Action"
        onAction={vi.fn()}
        actionVariant="outline"
      />
    );
    const button = screen.getByRole('button', { name: /action/i });
    expect(button).toHaveClass('border-green-600');
  });

  it('has centered layout with appropriate spacing', () => {
    render(
      <EmptyState
        title="Title"
        description="Description"
        actionLabel="Action"
        onAction={vi.fn()}
      />
    );
    const container = screen.getByText('Title').closest('div');
    expect(container).toHaveClass('flex');
    expect(container).toHaveClass('flex-col');
    expect(container).toHaveClass('items-center');
    expect(container).toHaveClass('justify-center');
  });

  it('has max width on description', () => {
    render(
      <EmptyState
        title="Title"
        description="Long description text"
      />
    );
    const description = screen.getByText('Long description text');
    expect(description).toHaveClass('max-w-md');
  });
});