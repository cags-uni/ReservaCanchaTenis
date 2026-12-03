import React from 'react';

interface BlockedSlotProps {
  /** Start time of the blocked range (e.g., "12:00") */
  startTime: string;
  /** End time of the blocked range (e.g., "14:00") */
  endTime: string;
  /** Reason explaining why this slot is blocked */
  reason: string;
  /** Optional: name or identifier of who created the block */
  blockedBy?: string;
  /** Optional className for custom styling */
  className?: string;
}

const BlockedSlot: React.FC<BlockedSlotProps> = ({
  startTime,
  endTime,
  reason,
  blockedBy,
  className = ''
}) => {
  return (
    <div
      className={`
        relative p-3 rounded-lg
        bg-red-50 border border-red-200
        text-red-800
        ${className}
      `}
      role="status"
      aria-label={`Bloqueado: ${startTime} - ${endTime}`}
    >
      {/* Blocked icon indicator */}
      <div className="absolute top-2 right-2">
        <svg
          className="w-5 h-5 text-red-400"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636"
          />
        </svg>
      </div>

      {/* Time range */}
      <div className="font-medium text-red-900">
        {startTime} - {endTime}
      </div>

      {/* Reason for blocking */}
      <div className="text-sm mt-1 text-red-700">
        {reason}
      </div>

      {/* Who blocked it (if available) */}
      {blockedBy && (
        <div className="text-xs mt-2 pt-2 border-t border-red-200 text-red-600 flex items-center gap-1">
          <svg
            className="w-3.5 h-3.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
            />
          </svg>
          <span>Bloqueado por: {blockedBy}</span>
        </div>
      )}
    </div>
  );
};

export default BlockedSlot;