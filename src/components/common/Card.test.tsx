import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import Card from './Card';

describe('Card Component', () => {
  it('renders children correctly', () => {
    render(<Card><p>Card content</p></Card>);
    expect(screen.getByText('Card content')).toBeInTheDocument();
  });

  it('applies base classes correctly', () => {
    render(<Card>Content</Card>);
    const card = screen.getByText('Content');
    expect(card).toHaveClass('bg-white');
    expect(card).toHaveClass('rounded-xl');
    expect(card).toHaveClass('border');
  });

  it('renders header when provided', () => {
    render(<Card header={<h3>Card Header</h3>}>Content</Card>);
    expect(screen.getByText('Card Header')).toBeInTheDocument();
    expect(screen.getByText('Card Header')).toHaveClass('font-semibold');
  });

  it('renders footer when provided', () => {
    render(<Card footer={<button>Action</button>}>Content</Card>);
    expect(screen.getByRole('button', { name: /action/i })).toBeInTheDocument();
  });

  it('applies clickable class and hover effects', () => {
    render(<Card clickable onClick={vi.fn()}>Clickable</Card>);
    const card = screen.getByText('Clickable');
    expect(card).toHaveClass('cursor-pointer');
    expect(card).toHaveClass('hover:shadow-lg');
    expect(card).toHaveClass('transition-all');
  });

  it('calls onClick when clicked and is clickable', () => {
    const handleClick = vi.fn();
    render(<Card clickable onClick={handleClick}>Clickable</Card>);
    fireEvent.click(screen.getByText('Clickable'));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('does not have clickable class when clickable is false', () => {
    render(<Card clickable={false}>Not Clickable</Card>);
    expect(screen.getByText('Not Clickable')).not.toHaveClass('cursor-pointer');
  });

  it('does not call onClick when not clickable', () => {
    const handleClick = vi.fn();
    render(<Card onClick={handleClick}>Not Clickable</Card>);
    fireEvent.click(screen.getByText('Not Clickable'));
    expect(handleClick).not.toHaveBeenCalled();
  });

  it('applies custom className', () => {
    render(<Card className="custom-card">Content</Card>);
    expect(screen.getByText('Content')).toHaveClass('custom-card');
  });

  it('applies different padding sizes', () => {
    const { rerender } = render(<Card padding="none">None</Card>);
    expect(screen.getByText('None')).toHaveClass('p-0');

    rerender(<Card padding="sm">Small</Card>);
    expect(screen.getByText('Small')).toHaveClass('p-3');

    rerender(<Card padding="lg">Large</Card>);
    expect(screen.getByText('Large')).toHaveClass('p-6');
  });

  it('applies different shadow sizes', () => {
    const { rerender } = render(<Card shadow="none">None</Card>);
    expect(screen.getByText('None')).toHaveClass('shadow-none');

    rerender(<Card shadow="sm">Small</Card>);
    expect(screen.getByText('Small')).toHaveClass('shadow-sm');

    rerender(<Card shadow="lg">Large</Card>);
    expect(screen.getByText('Large')).toHaveClass('shadow-lg');
  });

  it('renders as div element regardless of clickable prop', () => {
    const { rerender } = render(<Card>Default</Card>);
    expect(screen.getByText('Default').tagName).toBe('DIV');

    rerender(<Card clickable onClick={vi.fn()}>Clickable</Card>);
    expect(screen.getByText('Clickable').tagName).toBe('DIV');
  });
});