import { describe, it, expect, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import Avatar from './Avatar';

describe('Avatar', () => {
  afterEach(cleanup);

  it('shows the initials when there is no photo', () => {
    render(<Avatar name={'Mar\u00eda Castillo'} />);
    expect(screen.getByText('MC')).toBeInTheDocument();
    expect(document.querySelector('img')).toBeNull();
  });

  it('shows the photo instead of the initials', () => {
    const { container } = render(<Avatar name="Mar\u00eda Castillo" src="https://cdn/a.jpg" />);
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn/a.jpg');
    expect(screen.queryByText('MC')).not.toBeInTheDocument();
  });

  it('goes back to the initials when the photo cannot be loaded', () => {
    const { container } = render(<Avatar name="Mar\u00eda Castillo" src="https://cdn/broken.jpg" />);
    fireEvent.error(container.querySelector('img') as HTMLImageElement);
    expect(container.querySelector('img')).toBeNull();
    expect(screen.getByText('MC')).toBeInTheDocument();
  });

  it('tries again when the photo changes', () => {
    const { container, rerender } = render(<Avatar name="Ana" src="https://cdn/broken.jpg" />);
    fireEvent.error(container.querySelector('img') as HTMLImageElement);
    rerender(<Avatar name="Ana" src="https://cdn/new.jpg" />);
    expect(container.querySelector('img')).toHaveAttribute('src', 'https://cdn/new.jpg');
  });

  it('applies the given size classes', () => {
    const { container } = render(<Avatar name="Ana" className="h-10 w-10" />);
    expect(container.firstChild).toHaveClass('h-10', 'w-10', 'rounded-full');
  });
});