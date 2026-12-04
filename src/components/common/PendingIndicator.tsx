import React, { useEffect, useState } from 'react';

interface PendingIndicatorProps {
  /** Number of pending items to display */
  count: number;
  /** Click handler for the indicator */
  onClick?: () => void;
  /** Maximum number to display (default: 99) */
  max?: number;
  /** Show animation when count increases */
  animate?: boolean;
  /** Additional CSS classes */
  className?: string;
  /** Accessible name of the badge (defaults to N solicitudes pendientes) */
  label?: string;
}

/**
 * PendingIndicator Component
 * Displays a red badge with the count of pending items.
 * Used to show admins when there are pending payment confirmations
 * or reservations awaiting approval.
 */
export function PendingIndicator({
  count,
  onClick,
  max = 99,
  animate = false,
  className = '',
  label,
}: PendingIndicatorProps) {
  const [prevCount, setPrevCount] = useState(count);
  const [isHighlighted, setIsHighlighted] = useState(false);

  // Reset highlight when count changes
  useEffect(() => {
    if (animate && count > prevCount) {
      setIsHighlighted(true);
      const timer = setTimeout(() => setIsHighlighted(false), 1000);
      return () => clearTimeout(timer);
    }
    setPrevCount(count);
  }, [count, prevCount, animate]);

  if (count === 0) return null;

  const displayCount = count > max ? `${max}+` : count;

  const Component = onClick ? 'button' : 'span';

  return (
    <Component
      onClick={onClick}
      className={`
        relative inline-flex items-center justify-center
        ${onClick ? 'cursor-pointer hover:scale-110 transition-transform' : ''}
        ${className}
      `.trim()}
      aria-label={label ?? `${count} solicitudes pendientes`}
      disabled={!onClick}
    >
      <span
        className={`
          flex h-5 min-w-[20px] px-1.5 items-center justify-center
          rounded-full text-xs font-bold text-white
          bg-red-500
          ${isHighlighted ? 'animate-pulse ring-2 ring-red-300 ring-offset-1' : ''}
          ${onClick ? 'hover:bg-red-600' : ''}
        `.trim()}
      >
        {displayCount}
      </span>
    </Component>
  );
}

export default PendingIndicator;