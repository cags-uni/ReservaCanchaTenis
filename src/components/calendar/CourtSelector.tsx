import React from 'react';

export interface CourtAvailabilitySummary {
  courtId: number;
  courtName: string;
  available: number;
  reserved: number;
  blocked: number;
}

interface CourtSelectorProps {
  /** Currently selected court ID (1 or 2) */
  selectedCourtId: number;
  /** Callback when court selection changes (preferred name) */
  onSelectCourt?: (courtId: number) => void;
  /** Callback when court selection changes (alias for backward compatibility) */
  onCourtSelect?: (courtId: number) => void;
  /** Availability summary for both courts */
  availabilitySummary?: {
    court1: CourtAvailabilitySummary;
    court2: CourtAvailabilitySummary;
  };
  /** Optional className for custom styling */
  className?: string;
}

const CourtSelector: React.FC<CourtSelectorProps> = ({
  selectedCourtId,
  onSelectCourt,
  onCourtSelect,
  availabilitySummary,
  className = '',
}) => {
  const handleSelectCourt = (courtId: number) => {
    if (onSelectCourt) {
      onSelectCourt(courtId);
    }
    if (onCourtSelect) {
      onCourtSelect(courtId);
    }
  };

  // Default availability data when not provided
  const defaultSummary = {
    court1: { courtId: 1, courtName: 'Cancha 1', available: 0, reserved: 0, blocked: 0 },
    court2: { courtId: 2, courtName: 'Cancha 2', available: 0, reserved: 0, blocked: 0 },
  };

  const { court1, court2 } = availabilitySummary || defaultSummary;

  const courts = [
    {
      id: 1,
      name: 'Cancha 1',
      summary: court1,
    },
    {
      id: 2,
      name: 'Cancha 2',
      summary: court2,
    },
  ];

  const formatAvailability = (summary: CourtAvailabilitySummary) => (
    <div className="flex flex-wrap gap-3 text-sm">
      <span className="flex items-center gap-1">
        <span className="w-2 h-2 rounded-full bg-green-500" />
        <span className="text-green-700 font-medium">{summary.available} disponibles</span>
      </span>
      <span className="flex items-center gap-1">
        <span className="w-2 h-2 rounded-full bg-orange-500" />
        <span className="text-orange-700">{summary.reserved} ocupadas</span>
      </span>
      <span className="flex items-center gap-1">
        <span className="w-2 h-2 rounded-full bg-red-500" />
        <span className="text-red-700">{summary.blocked} bloqueadas</span>
      </span>
    </div>
  );

  return (
    <div className={`space-y-3 ${className}`}>
      {/* Court Selection Tabs */}
      <div className="flex gap-2">
        {courts.map((court) => {
          const isSelected = selectedCourtId === court.id;

          return (
            <button
              key={court.id}
              type="button"
              onClick={() => handleSelectCourt(court.id)}
              className={`
                flex-1 px-4 py-3 rounded-lg text-left transition-all duration-200
                focus:outline-none focus:ring-2 focus:ring-green-500 focus:ring-offset-2
                ${isSelected
                  ? 'bg-green-600 text-white shadow-md'
                  : 'bg-white text-gray-700 border border-gray-200 hover:border-green-300 hover:bg-green-50'
                }
              `}
              aria-pressed={isSelected}
            >
              <div className="flex items-center justify-between">
                <span className={`font-semibold ${isSelected ? 'text-white' : 'text-gray-800'}`}>
                  {court.name}
                </span>
                {isSelected && (
                  <svg
                    className="w-5 h-5 text-white"
                    fill="currentColor"
                    viewBox="0 0 20 20"
                    aria-hidden="true"
                  >
                    <path
                      fillRule="evenodd"
                      d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                      clipRule="evenodd"
                    />
                  </svg>
                )}
              </div>
              <div className={`mt-1 ${isSelected ? 'text-green-100' : 'text-gray-500'}`}>
                {formatAvailability(court.summary)}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

export default CourtSelector;