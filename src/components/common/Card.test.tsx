import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import Card from './Card';

// The styling classes live on the card's root element, not on the element
// that holds the text, so tests read the root from the render container.
const getRoot = (container: HTMLElement) => container.firstElementChild as HTMLElement;

describe('Card Component', () => {
  it('renders children correctly', () => {
    render(<Card><p>Card content</p></Card>);
    expect(screen.getByText('Card content')).toBeInTheDocument();
  });

  it('applies base classes to the root', () => {
    const { container } = render(<Card>Content</Card>);
    const card = getRoot(container);
    expect(card).toHaveClass('bg-white');
    expect(card).toHaveClass('rounded-xl');
    expect(card).toHaveClass('border');
  });

  it('renders header inside a separated header block', () => {
    render(<Card header={<h3>Card Header</h3>}>Content</Card>);
    const header = screen.getByText('Card Header');
    expect(header).toBeInTheDocument();
    expect(header.parentElement).toHaveClass('border-b');
  });

  it('renders footer inside a separated footer block', () => {
    render(<Card footer={<button>Action</button>}>Content</Card>);
    const button = screen.getByRole('button', { name: /action/i });
    expect(button).toBeInTheDocument();
    expect(button.parentElement).toHaveClass('border-t');
  });

  it('applies clickable class and hover effects', () => {
    const { container } = render(<Card clickable onClick={vi.fn()}>Clickable</Card>);
    const card = getRoot(container);
    expect(card).toHaveClass('cursor-pointer');
    expect(card).toHaveClass('hover:shadow-lg');
    expect(card).toHaveClass('transition-all');
  });

  it('calls onClick when clicked and is clickable', () => {
    const handleClick = vi.fn();
    const { container } = render(<Card clickable onClick={handleClick}>Clickable</Card>);
    fireEvent.click(getRoot(container));
    expect(handleClick).toHaveBeenCalledTimes(1);
  });

  it('does not have clickable class when clickable is false', () => {
    const { container } = render(<Card clickable={false}>Not Clickable</Card>);
    expect(getRoot(container)).not.toHaveClass('cursor-pointer');
  });

  it('does not call onClick when not clickable', () => {
    const handleClick = vi.fn();
    const { container } = render(<Card onClick={handleClick}>Not Clickable</Card>);
    fireEvent.click(getRoot(container));
    expect(handleClick).not.toHaveBeenCalled();
  });

  it('applies custom className', () => {
    const { container } = render(<Card className="custom-card">Content</Card>);
    expect(getRoot(container)).toHaveClass('custom-card');
  });

  it('applies different padding sizes', () => {
    const { container, rerender } = render(<Card padding="none">None</Card>);
    expect(getRoot(container)).not.toHaveClass('p-3');
    expect(getRoot(container)).not.toHaveClass('p-4');
    expect(getRoot(container)).not.toHaveClass('p-6');

    rerender(<Card padding="sm">Small</Card>);
    expect(getRoot(container)).toHaveClass('p-3');

    rerender(<Card padding="md">Medium</Card>);
    expect(getRoot(container)).toHaveClass('p-4');

    rerender(<Card padding="lg">Large</Card>);
    expect(getRoot(container)).toHaveClass('p-6');
  });

  it('applies different shadow sizes', () => {
    const { container, rerender } = render(<Card shadow="none">None</Card>);
    expect(getRoot(container)).not.toHaveClass('shadow-sm');
    expect(getRoot(container)).not.toHaveClass('shadow-md');
    expect(getRoot(container)).not.toHaveClass('shadow-lg');

    rerender(<Card shadow="sm">Small</Card>);
    expect(getRoot(container)).toHaveClass('shadow-sm');

    rerender(<Card shadow="md">Medium</Card>);
    expect(getRoot(container)).toHaveClass('shadow-md');

    rerender(<Card shadow="lg">Large</Card>);
    expect(getRoot(container)).toHaveClass('shadow-lg');
  });

  it('renders as div element regardless of clickable prop', () => {
    const { container, rerender } = render(<Card>Default</Card>);
    expect(getRoot(container).tagName).toBe('DIV');

    rerender(<Card clickable onClick={vi.fn()}>Clickable</Card>);
    expect(getRoot(container).tagName).toBe('DIV');
  });
});