import React from 'react';

export type TimeSlotStatus = 'available' | 'reserved' | 'blocked';

// New interface for the component
interface TimeSlotNewProps {
  /** Time slot display string (e.g., "08:00 - 09:00") */
  time: string;
  /** Status of the time slot */
  status: TimeSlotStatus;
  /** Optional click handler - only triggered for available slots */
  onClick?: () => void;
  /** Name of the person who reserved this slot (only for reserved status) */
  reservedBy?: string;
  /** Optional price to display */
  price?: number;
  /** Optional custom CSS class */
  className?: string;
  /** Optional reason for blocked status */
  blockReason?: string;
}

// Legacy interface for backward compatibility
interface TimeSlotLegacyProps {
  /** Hour number (e.g., 8 for 08:00 - 09:00) - legacy prop */
  hour: number;
  /** Whether the slot is available - legacy prop */
  isAvailable: boolean;
  /** Optional price to display - legacy prop */
  price?: number;
  /** Optional click handler - legacy prop */
  onClick?: () => void;
  /** Optional custom CSS class - legacy prop */
  className?: string;
}

type TimeSlotProps = TimeSlotNewProps | TimeSlotLegacyProps;

// Type guard to check if using new interface
const isNewInterface = (props: TimeSlotProps): props is TimeSlotNewProps => {
  return 'status' in props;
};

/**
 * TimeSlot Component
 *
 * Displays an individual time slot with visual states based on availability:
 * - Available: Green, clickable with hover effects
 * - Reserved: Grayed out with yellow indicator, shows reservedBy name
 * - Blocked: Grayed out with red indicator, shows block reason
 *
 * Supports two interfaces:
 * - New: time (string) + status
 * - Legacy: hour (number) + isAvailable (boolean)
 */
const TimeSlot: React.FC<TimeSlotProps> = (props) => {
  // Handle both new and legacy interfaces
  if (isNewInterface(props)) {
    // New interface
    const { time, status, onClick, reservedBy, price, className = '', blockReason } = props;

    const timeDisplay = time;

    // Status-based styling and indicators
    const getStatusStyles = () => {
      switch (status) {
        case 'available':
          return {
            base: 'bg-green-50 border border-green-200 hover:bg-green-100 hover:border-green-300',
            text: 'text-green-800',
            indicator: 'bg-green-500',
            cursor: 'cursor-pointer',
            opacity: 'opacity-100'
          };
        case 'reserved':
          return {
            base: 'bg-gray-50 border border-gray-200',
            text: 'text-gray-600',
            indicator: 'bg-amber-500',
            cursor: 'cursor-not-allowed',
            opacity: 'opacity-75'
          };
        case 'blocked':
          return {
            base: 'bg-gray-50 border border-gray-200',
            text: 'text-gray-500',
            indicator: 'bg-red-500',
            cursor: 'cursor-not-allowed',
            opacity: 'opacity-60'
          };
        default:
          return {
            base: 'bg-gray-50 border border-gray-200',
            text: 'text-gray-600',
            indicator: 'bg-gray-400',
            cursor: 'cursor-not-allowed',
            opacity: 'opacity-75'
          };
      }
    };

    const styles = getStatusStyles();

    const handleClick = () => {
      if (status === 'available' && onClick) {
        onClick();
      }
    };

    // Build accessible label
    const getAriaLabel = () => {
      let label = `${timeDisplay}`;
      if (status === 'available') {
        label += ', disponible';
        if (price) {
          label += `, S/ ${price.toFixed(2)}`;
        }
      } else if (status === 'reserved') {
        label += ', reservado';
        if (reservedBy) {
          label += ` por ${reservedBy}`;
        }
      } else if (status === 'blocked') {
        label += ', bloqueado';
        if (blockReason) {
          label += `: ${blockReason}`;
        }
      }
      return label;
    };

    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={status !== 'available'}
        className={`
          w-full p-3 rounded-lg text-left transition-all duration-200
          flex items-center justify-between gap-3
          ${styles.base} ${styles.text} ${styles.cursor} ${styles.opacity}
          ${status === 'available' ? 'active:scale-[0.98]' : ''}
          focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2
          ${className}
        `}
        aria-label={getAriaLabel()}
        aria-pressed={status === 'available'}
        aria-disabled={status !== 'available'}
      >
        {/* Left side: Time and status info */}
        <div className="flex-1 min-w-0">
          {/* Time display */}
          <div className="font-medium text-base truncate">
            {timeDisplay}
          </div>

          {/* Status-specific info */}
          {status === 'reserved' && reservedBy && (
            <div className="text-xs truncate mt-0.5">
              <span className="font-medium">Reservado por </span>
              <span className="truncate">{reservedBy}</span>
            </div>
          )}

          {status === 'blocked' && blockReason && (
            <div className="text-xs truncate mt-0.5 truncate" title={blockReason}>
              {blockReason}
            </div>
          )}
        </div>

        {/* Right side: Status indicator and price */}
        <div className="flex items-center gap-3 flex-shrink-0">
          {/* Price for available slots */}
          {status === 'available' && price !== undefined && (
            <span className="text-sm font-semibold">
              S/ {price.toFixed(2)}
            </span>
          )}

          {/* Status indicator dot */}
          <div
            className={`
              w-2.5 h-2.5 rounded-full flex-shrink-0
              ${styles.indicator}
            `}
            aria-hidden="true"
          />
        </div>
      </button>
    );
  } else {
    // Legacy interface: hour + isAvailable
    const { hour, isAvailable, price, onClick, className = '' } = props;

    const formatTime = (h: number): string => {
      const start = h;
      const end = h + 1;
      return `${start.toString().padStart(2, '0')}:00 - ${end.toString().padStart(2, '0')}:00`;
    };

    const timeDisplay = formatTime(hour);
    const status: TimeSlotStatus = isAvailable ? 'available' : 'reserved';

    // Simplified styling for legacy interface
    const styles = isAvailable
      ? {
          base: 'bg-green-50 border border-green-200 hover:bg-green-100 hover:border-green-300',
          text: 'text-green-800',
          indicator: 'bg-green-500',
          cursor: 'cursor-pointer',
          opacity: 'opacity-100'
        }
      : {
          base: 'bg-gray-50 border border-gray-200',
          text: 'text-gray-600',
          indicator: 'bg-amber-500',
          cursor: 'cursor-not-allowed',
          opacity: 'opacity-75'
        };

    const handleClick = () => {
      if (isAvailable && onClick) {
        onClick();
      }
    };

    // Build accessible label
    const getAriaLabel = () => {
      let label = `${timeDisplay}`;
      if (isAvailable) {
        label += ', disponible';
        if (price) {
          label += `, S/ ${price.toFixed(2)}`;
        }
      } else {
        label += ', reservado';
      }
      return label;
    };

    return (
      <button
        type="button"
        onClick={handleClick}
        disabled={!isAvailable}
        className={`
          w-full p-3 rounded-lg text-left transition-all duration-200
          flex items-center justify-between gap-3
          ${styles.base} ${styles.text} ${styles.cursor} ${styles.opacity}
          ${isAvailable ? 'active:scale-[0.98]' : ''}
          focus:outline-none focus-visible:ring-2 focus-visible:ring-green-500 focus-visible:ring-offset-2
          ${className}
        `}
        aria-label={getAriaLabel()}
        aria-pressed={isAvailable}
        aria-disabled={!isAvailable}
      >
        {/* Left side: Time and status info */}
        <div className="flex-1 min-w-0">
          <div className="font-medium text-base truncate">
            {timeDisplay}
          </div>
        </div>

        {/* Right side: Status indicator and price */}
        <div className="flex items-center gap-3 flex-shrink-0">
          {isAvailable && price !== undefined && (
            <span className="text-sm font-semibold">
              S/ {price.toFixed(2)}
            </span>
          )}

          <div
            className={`
              w-2.5 h-2.5 rounded-full flex-shrink-0
              ${styles.indicator}
            `}
            aria-hidden="true"
          />
        </div>
      </button>
    );
  }
};

export default TimeSlot;